/**
 * scripts/run_add_gradebook_weights_to_school_years_migration.js
 *
 * Applies the 20261130_add_gradebook_weights_to_school_years migration:
 * 1. Safely checks and adds 11 institutional weighting columns to `school_years` in `chemistry_lms_staging`.
 * 2. Seeds standard DepEd defaults (30/30/10/20/10 for LMS, 80/20 for Composite, 50/50 for Semestral).
 * 3. Verifies schema and displays all configured school years.
 */

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const mysql = require('mysql2/promise');

const TARGET_COLUMNS = [
    { name: 'weight_asmt', type: 'DECIMAL(5,2) NOT NULL DEFAULT 30.00', comment: 'Written Works weight percentage (default 30%)' },
    { name: 'weight_asgn', type: 'DECIMAL(5,2) NOT NULL DEFAULT 30.00', comment: 'Performance Tasks weight percentage (default 30%)' },
    { name: 'weight_forum', type: 'DECIMAL(5,2) NOT NULL DEFAULT 10.00', comment: 'Discussion Forums weight percentage (default 10%)' },
    { name: 'weight_sim', type: 'DECIMAL(5,2) NOT NULL DEFAULT 20.00', comment: 'Virtual Simulations weight percentage (default 20%)' },
    { name: 'weight_syllabus', type: 'DECIMAL(5,2) NOT NULL DEFAULT 10.00', comment: 'Syllabus Progress weight percentage (default 10%)' },
    { name: 'weight_lms', type: 'DECIMAL(5,2) NOT NULL DEFAULT 80.00', comment: 'LMS Coursework composite weight (default 80%)' },
    { name: 'weight_att', type: 'DECIMAL(5,2) NOT NULL DEFAULT 20.00', comment: 'Roll-Call Attendance composite weight (default 20%)' },
    { name: 'weight_q1', type: 'DECIMAL(5,2) NOT NULL DEFAULT 50.00', comment: 'Quarter 1 semestral weight (default 50%)' },
    { name: 'weight_q2', type: 'DECIMAL(5,2) NOT NULL DEFAULT 50.00', comment: 'Quarter 2 semestral weight (default 50%)' },
    { name: 'weight_q3', type: 'DECIMAL(5,2) NOT NULL DEFAULT 50.00', comment: 'Quarter 3 semestral weight (default 50%)' },
    { name: 'weight_q4', type: 'DECIMAL(5,2) NOT NULL DEFAULT 50.00', comment: 'Quarter 4 semestral weight (default 50%)' }
];

async function runMigration() {
    console.log('==========================================================================');
    console.log('  MIGRATION: ADD INSTITUTIONAL GRADEBOOK WEIGHTS TO SCHOOL_YEARS          ');
    console.log('==========================================================================\n');

    const host = process.env.CLOUD_DB_HOST || process.env.DB_HOST;
    const port = Number(process.env.CLOUD_DB_PORT || process.env.DB_PORT) || 4000;
    const user = process.env.CLOUD_DB_USER || process.env.DB_USER;
    const password = process.env.CLOUD_DB_PASS || process.env.DB_PASS;
    const targetDatabase = process.env.TARGET_DB || 'chemistry_lms_staging';

    console.log(`Connecting to ${targetDatabase} on ${host}:${port}...`);
    const conn = await mysql.createConnection({
        host,
        port,
        user,
        password,
        database: targetDatabase,
        ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true }
    });

    try {
        console.log('\nStep 1: Inspecting existing columns in `school_years`...');
        const [existingCols] = await conn.query(`
            SELECT COLUMN_NAME
            FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'school_years'
        `, [targetDatabase]);

        const existingSet = new Set(existingCols.map(c => c.COLUMN_NAME.toLowerCase()));
        console.log(`  Found ${existingSet.size} total columns in \`school_years\`.`);

        console.log('\nStep 2: Adding missing weighting columns...');
        for (const col of TARGET_COLUMNS) {
            if (!existingSet.has(col.name.toLowerCase())) {
                console.log(`  + Adding column \`${col.name}\` (${col.type})...`);
                await conn.query(`ALTER TABLE \`school_years\` ADD COLUMN \`${col.name}\` ${col.type}`);
                console.log(`    ✓ \`${col.name}\` added.`);
            } else {
                console.log(`  ✓ Column \`${col.name}\` already exists. Skipping.`);
            }
        }

        console.log('\nStep 3: Ensuring non-null DepEd default values for existing records...');
        const [updateRes] = await conn.query(`
            UPDATE \`school_years\`
            SET
                weight_asmt = COALESCE(weight_asmt, 30.00),
                weight_asgn = COALESCE(weight_asgn, 30.00),
                weight_forum = COALESCE(weight_forum, 10.00),
                weight_sim = COALESCE(weight_sim, 20.00),
                weight_syllabus = COALESCE(weight_syllabus, 10.00),
                weight_lms = COALESCE(weight_lms, 80.00),
                weight_att = COALESCE(weight_att, 20.00),
                weight_q1 = COALESCE(weight_q1, 50.00),
                weight_q2 = COALESCE(weight_q2, 50.00),
                weight_q3 = COALESCE(weight_q3, 50.00),
                weight_q4 = COALESCE(weight_q4, 50.00)
        `);
        console.log(`  ✓ Synchronized default weights on ${updateRes.affectedRows} school year row(s).`);

        console.log('\nStep 4: Verification of `school_years` records in database:');
        const [rows] = await conn.query(`
            SELECT sy_id, sy_range, status, is_active,
                   weight_asmt, weight_asgn, weight_forum, weight_sim, weight_syllabus,
                   weight_lms, weight_att, weight_q1, weight_q2, passing_threshold
            FROM \`school_years\`
            ORDER BY is_active DESC, sy_id DESC
        `);

        console.table(rows);

        console.log('\n==========================================================================');
        console.log('>>> SCHEMA EXTENSION COMPLETED SUCCESSFULLY ON ' + targetDatabase + ' <<<');
        console.log('==========================================================================\n');
    } finally {
        await conn.end();
    }
}

runMigration().catch(err => {
    console.error('\n❌ Migration Failed:', err);
    process.exit(1);
});
