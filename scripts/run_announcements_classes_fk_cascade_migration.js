/**
 * scripts/run_announcements_classes_fk_cascade_migration.js
 *
 * Updates announcements_ibfk_1 to ON DELETE CASCADE so class/SY deletions
 * cascade cleanly without throwing ER_ROW_IS_REFERENCED_2.
 * Adheres strictly to staging-workflow.md rule.
 */

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const mysql = require('mysql2/promise');

async function runMigration() {
    console.log('══════════════════════════════════════════════════════════════════════════');
    console.log('   MIGRATION: UPDATE announcements_ibfk_1 TO ON DELETE CASCADE            ');
    console.log('══════════════════════════════════════════════════════════════════════════\n');

    const host = process.env.CLOUD_DB_HOST || process.env.DB_HOST;
    const port = Number(process.env.CLOUD_DB_PORT || process.env.DB_PORT) || 4000;
    const user = process.env.CLOUD_DB_USER || process.env.DB_USER;
    const password = process.env.CLOUD_DB_PASS || process.env.DB_PASS;
    const targetDatabase = process.env.TARGET_DB || 'chemistry_lms_staging';

    console.log(`Connecting to database: ${targetDatabase} on ${host}:${port}...`);
    const conn = await mysql.createConnection({
        host,
        port,
        user,
        password,
        database: targetDatabase,
        ssl: { rejectUnauthorized: false }
    });

    try {
        // Inspect current constraint rule
        const [rc] = await conn.query(`
            SELECT CONSTRAINT_NAME, TABLE_NAME, REFERENCED_TABLE_NAME, DELETE_RULE
            FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS
            WHERE CONSTRAINT_SCHEMA = ? AND CONSTRAINT_NAME = 'announcements_ibfk_1'
        `, [targetDatabase]);

        if (rc.length > 0 && rc[0].DELETE_RULE === 'CASCADE') {
            console.log('Constraint announcements_ibfk_1 is already set to ON DELETE CASCADE.');
        } else {
            console.log('Updating announcements_ibfk_1 to ON DELETE CASCADE...');
            if (rc.length > 0) {
                await conn.query(`ALTER TABLE announcements DROP FOREIGN KEY announcements_ibfk_1`);
            }
            await conn.query(`
                ALTER TABLE announcements
                ADD CONSTRAINT announcements_ibfk_1
                FOREIGN KEY (class_id) REFERENCES classes (class_id) ON DELETE CASCADE
            `);
            console.log('Successfully applied ON DELETE CASCADE to announcements_ibfk_1.');
        }

        console.log('\nMigration completed successfully!');
    } catch (err) {
        console.error('Migration failed:', err);
        throw err;
    } finally {
        await conn.end();
    }
}

if (require.main === module) {
    runMigration().then(() => process.exit(0)).catch(() => process.exit(1));
}

module.exports = runMigration;
