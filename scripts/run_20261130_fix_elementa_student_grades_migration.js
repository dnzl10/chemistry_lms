/**
 * scripts/run_20261130_fix_elementa_student_grades_migration.js
 *
 * Applies the 20261130_fix_elementa_student_grades_multipoint migration to `chemistry_lms_staging`:
 * 1. Re-creates `elementa_student_grades` VIEW with dynamic question point summing and 100% cap.
 * 2. Corrects existing `student_scores` row where assessment 150002 had total_possible_score = 1 instead of 2.
 * 3. Verifies the admin reports Class Mapping query returns 100.0% instead of 125.0%.
 */

const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const mysql = require('mysql2/promise');

async function runMigration() {
    console.log('==========================================================================');
    console.log('  MIGRATION: FIX MULTI-POINT ELEMENTA STUDENT GRADES VIEW & SYNC SCORES   ');
    console.log('==========================================================================\n');

    const host = process.env.CLOUD_DB_HOST || process.env.DB_HOST;
    const port = Number(process.env.CLOUD_DB_PORT || process.env.DB_PORT) || 4000;
    const user = process.env.CLOUD_DB_USER || process.env.DB_USER;
    const password = process.env.CLOUD_DB_PASS || process.env.DB_PASS;
    const targetDatabase = 'chemistry_lms_staging';

    console.log(`Connecting to ${targetDatabase} on ${host}:${port}...`);
    const conn = await mysql.createConnection({
        host,
        port,
        user,
        password,
        database: targetDatabase,
        ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
        multipleStatements: true
    });

    try {
        console.log('Step 1: Applying SQL View Migration...');
        const sqlPath = path.resolve(__dirname, '../migrations/20261130_fix_elementa_student_grades_multipoint.sql');
        const sql = fs.readFileSync(sqlPath, 'utf8');
        await conn.query(sql);
        console.log('  ✓ elementa_student_grades view updated successfully.');

        console.log('Step 2: Correcting existing student_scores records for assessment 150002...');
        const [updateResult] = await conn.query(`
            UPDATE student_scores 
            SET total_possible_score = 2 
            WHERE assessment_id = 150002 AND total_possible_score = 1
        `);
        console.log(`  ✓ Updated ${updateResult.affectedRows} row(s) in student_scores.`);

        console.log('Step 3: Verifying Class Mapping for current school year...');
        const [[curSY]] = await conn.query("SELECT sy_id FROM school_years WHERE status = 'Current' OR is_active = 1 LIMIT 1");
        const syId = curSY ? curSY.sy_id : 60018;

        const [classMapping] = await conn.query(`
            SELECT
                c.class_id, c.class_name,
                CONCAT(u.first_name,' ',u.last_name) AS teacher_name,
                s.subject_name, s.semester,
                COUNT(DISTINCT cs.student_id) AS studentCount,
                AVG(sg.grade_percent) AS avgScore
            FROM classes c
            LEFT JOIN users u     ON u.user_id    = c.teacher_id
            LEFT JOIN subjects s  ON s.subject_id  = c.subject_id
            LEFT JOIN class_students cs ON cs.class_id = c.class_id
            LEFT JOIN elementa_student_grades sg
                ON (sg.class_id = c.class_id OR sg.student_id = cs.student_id)
            WHERE c.sy_id = ?
            GROUP BY c.class_id, s.semester
            ORDER BY s.subject_name ASC, c.class_name ASC
        `, [syId]);

        console.log('\n--- Class & Teacher Mapping Verification ---');
        console.table(classMapping);

        const atomChem1 = classMapping.find(c => c.class_name === 'Atom' && c.subject_name === 'Chemistry 1');
        console.log(`\nSection Atom (Chemistry 1) Avg Score: ${atomChem1?.avgScore}%`);

        if (atomChem1 && Number(atomChem1.avgScore) === 100.0) {
            console.log('  ✓ VERIFICATION PASSED: Avg score is now exactly 100.0% (down from 125.0%)!');
        } else {
            console.warn('  ⚠️ Unexpected avg score:', atomChem1?.avgScore);
        }

    } catch (err) {
        console.error('Migration failed:', err);
        throw err;
    } finally {
        await conn.end();
    }
}

runMigration().catch(err => {
    console.error(err);
    process.exit(1);
});
