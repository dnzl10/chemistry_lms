/**
 * scripts/run_student_stopped_migration.js
 * ============================================================================
 * Idempotent migration runner for 20261206_add_student_stopped_failure_type.sql.
 * Defaults strictly to the isolated Staging database (`chemistry_lms_staging`).
 * Pass `--production` explicitly ONLY when promoting verified staging changes
 * to production (`chemistry_lms`).
 * ============================================================================
 */

const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const mysql = require('mysql2/promise');

async function runMigration() {
    const isProd = process.argv.includes('--production');
    const host = process.env.CLOUD_DB_HOST || process.env.DB_HOST;
    const port = Number(process.env.CLOUD_DB_PORT || process.env.DB_PORT) || 4000;
    const user = process.env.CLOUD_DB_USER || process.env.DB_USER;
    const password = process.env.CLOUD_DB_PASS || process.env.DB_PASS;
    const targetDb = isProd
        ? (process.env.CLOUD_DB_NAME || 'chemistry_lms')
        : (process.env.STAGING_DB_NAME || 'chemistry_lms_staging');

    const useSsl =
        process.env.DB_SSL === 'true' ||
        (host && (host.includes('tidbcloud.com') || host.includes('aivencloud.com')));

    console.log(`🔌 Connecting to ${host}:${port} -> target database [${targetDb}] (${isProd ? 'PRODUCTION' : 'STAGING'})...`);
    const conn = await mysql.createConnection({
        host,
        port,
        user,
        password,
        database: targetDb,
        ssl: useSsl ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined,
        multipleStatements: true
    });

    try {
        const [beforeCols] = await conn.query(
            "SHOW COLUMNS FROM elementa_customer_attempts LIKE 'failure_type'"
        );
        const beforeType = beforeCols[0] ? String(beforeCols[0].Type) : '';
        console.log(`📋 Before failure_type: ${beforeType}`);

        if (beforeType.includes("'StudentStopped'") && beforeType.includes("'GlobalTimeout'")) {
            console.log('✅ Migration already applied (StudentStopped & GlobalTimeout present).');
            return;
        }

        const sqlPath = path.join(__dirname, '../migrations/20261206_add_student_stopped_failure_type.sql');
        const sql = fs.readFileSync(sqlPath, 'utf8');
        await conn.query(sql);

        const [afterCols] = await conn.query(
            "SHOW COLUMNS FROM elementa_customer_attempts LIKE 'failure_type'"
        );
        const afterType = afterCols[0] ? String(afterCols[0].Type) : '';
        console.log(`✅ After  failure_type: ${afterType}`);

        if (!afterType.includes("'StudentStopped'") || !afterType.includes("'GlobalTimeout'")) {
            throw new Error('Verification failed: expected ENUM values missing after ALTER TABLE.');
        }
        console.log(`🎉 Successfully migrated [${targetDb}].elementa_customer_attempts.failure_type.`);
    } finally {
        await conn.end();
    }
}

runMigration().catch((err) => {
    console.error('❌ Migration failed:', err.message);
    process.exit(1);
});
