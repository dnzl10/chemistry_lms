/**
 * scripts/run_auto_publish_qbank_migration.js
 * Phase 1 Migration Runner: Auto-publish Question Bank & Data Hygiene
 *
 * Defaults strictly to `chemistry_lms_staging` per Staging-First Workflow Rule.
 * Only targets production (`chemistry_lms`) when explicitly invoked with `--prod`.
 */
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const mysql = require('mysql2/promise');

const APPROVAL_NOTIFICATION_EVENTS = [
    'question_pending_review',
    'pending_question',
    'question_approved',
    'question_rejected',
    'question_bulk_approved'
];

async function runMigration() {
    const isProd = process.argv.includes('--prod');
    const database = isProd ? 'chemistry_lms' : 'chemistry_lms_staging';

    const host = process.env.CLOUD_DB_HOST || process.env.DB_HOST;
    const port = Number(process.env.CLOUD_DB_PORT || process.env.DB_PORT) || 4000;
    const user = process.env.CLOUD_DB_USER || process.env.DB_USER;
    const password = process.env.CLOUD_DB_PASS || process.env.DB_PASS;

    console.log(`🔌 Connecting to TiDB Cloud (${host}:${port}/${database})...`);
    const conn = await mysql.createConnection({
        host,
        port,
        user,
        password,
        database,
        ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
        multipleStatements: true
    });

    try {
        console.log('\n1. Pre-migration snapshot:');
        const [colsBefore] = await conn.query(
            "SHOW COLUMNS FROM `elementa_questions` LIKE 'verification_status'"
        );
        console.log('   elementa_questions.verification_status:', colsBefore[0]);

        const [countsBefore] = await conn.query(`
            SELECT is_active, verification_status, COUNT(*) AS cnt
            FROM elementa_questions
            GROUP BY is_active, verification_status
            ORDER BY is_active DESC, verification_status
        `);
        console.table(countsBefore);

        const [notifsBefore] = await conn.query(
            `SELECT event_type, is_dismissed, is_read, COUNT(*) AS cnt
             FROM notifications
             WHERE event_type IN (?)
             GROUP BY event_type, is_dismissed, is_read`,
            [APPROVAL_NOTIFICATION_EVENTS]
        );
        console.log('   Approval notifications before:');
        console.table(notifsBefore);

        console.log('\n2. Step 1: Ensuring elementa_questions.verification_status defaults to Approved...');
        await conn.query(`
            ALTER TABLE \`elementa_questions\`
            MODIFY COLUMN \`verification_status\` ENUM('Pending','Approved','Rejected') NOT NULL DEFAULT 'Approved'
        `);
        console.log('   ✅ Column default verified/set to Approved.');

        console.log('\n3. Step 2: Backfilling active Pending questions to Approved...');
        const [pendingUpd] = await conn.query(`
            UPDATE \`elementa_questions\`
            SET \`verification_status\` = 'Approved',
                \`rejection_reason\` = NULL
            WHERE \`is_active\` = 1
              AND \`verification_status\` = 'Pending'
        `);
        console.log(`   ✅ Auto-approved ${pendingUpd.affectedRows} active Pending question(s).`);

        console.log('\n4. Step 3: Soft-deactivating existing active Rejected questions (Option A)...');
        const [rejectedUpd] = await conn.query(`
            UPDATE \`elementa_questions\`
            SET \`is_active\` = 0
            WHERE \`is_active\` = 1
              AND \`verification_status\` = 'Rejected'
        `);
        console.log(`   ✅ Soft-deactivated ${rejectedUpd.affectedRows} active Rejected question(s).`);

        console.log('\n5. Step 4: Dismissing stale approval/rejection notifications...');
        const [notifUpd] = await conn.query(
            `UPDATE \`notifications\`
             SET \`is_read\` = 1,
                 \`is_dismissed\` = 1
             WHERE \`event_type\` IN (?)
               AND \`is_dismissed\` = 0`,
            [APPROVAL_NOTIFICATION_EVENTS]
        );
        console.log(`   ✅ Dismissed ${notifUpd.affectedRows} stale notification(s).`);

        console.log('\n6. Post-migration verification:');
        const [colsAfter] = await conn.query(
            "SHOW COLUMNS FROM `elementa_questions` LIKE 'verification_status'"
        );
        console.log('   elementa_questions.verification_status:', colsAfter[0]);

        const [countsAfter] = await conn.query(`
            SELECT is_active, verification_status, COUNT(*) AS cnt
            FROM elementa_questions
            GROUP BY is_active, verification_status
            ORDER BY is_active DESC, verification_status
        `);
        console.table(countsAfter);

        const [[remainingActiveNonApproved]] = await conn.query(`
            SELECT COUNT(*) AS cnt
            FROM elementa_questions
            WHERE is_active = 1 AND verification_status <> 'Approved'
        `);
        const [[remainingUndismissedNotifs]] = await conn.query(
            `SELECT COUNT(*) AS cnt
             FROM notifications
             WHERE event_type IN (?) AND is_dismissed = 0`,
            [APPROVAL_NOTIFICATION_EVENTS]
        );

        if (colsAfter[0]?.Default !== 'Approved') {
            throw new Error(`Verification failed: Default is '${colsAfter[0]?.Default}', expected 'Approved'.`);
        }
        if (Number(remainingActiveNonApproved.cnt) > 0) {
            throw new Error(`Verification failed: ${remainingActiveNonApproved.cnt} active non-Approved question(s) remain!`);
        }
        if (Number(remainingUndismissedNotifs.cnt) > 0) {
            throw new Error(`Verification failed: ${remainingUndismissedNotifs.cnt} undismissed approval notification(s) remain!`);
        }

        console.log(`\n🎉 Phase 1 migration on ${database} completed and passed 100% verification!`);
    } catch (err) {
        console.error('❌ Migration failed:', err);
        throw err;
    } finally {
        await conn.end();
    }
}

runMigration().catch(() => {
    process.exit(1);
});
