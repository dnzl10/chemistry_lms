/**
 * Automated Verification Suite for Elementa Pre-Filled Official Field Locks
 *
 * Verifies utils/onboardingFieldLockHelper.js across pre-filled Students,
 * no-middle-name Students, partially filled Students, blank-invite Students,
 * and pre-filled Teachers/Admins.
 *
 * Usage: node scripts/verify_onboarding_field_locks.js
 */
const assert = require('assert');
const { getLockedFields, enforceLockedProfileFields } = require('../utils/onboardingFieldLockHelper');

let passed = 0;
function test(name, fn) {
    fn();
    passed++;
}

// 1. Fully pre-filled Student
test('fully pre-filled Student locks all official identity & academic fields', () => {
    const user = {
        role: 'Student',
        first_name: 'Denzel',
        middle_name: 'Santos',
        last_name: 'Villaflores',
        birthdate: new Date(2007, 4, 10),
        lrn_number: '123456789012',
        grade_level: 'Grade 11',
        section: 'Atom',
        strand: 'Academic Track'
    };
    const locks = getLockedFields(user);
    assert.strictEqual(locks.first_name, true);
    assert.strictEqual(locks.middle_name, true);
    assert.strictEqual(locks.last_name, true);
    assert.strictEqual(locks.birthdate, true);
    assert.strictEqual(locks.lrn_number, true);
    assert.strictEqual(locks.grade_level, true);
    assert.strictEqual(locks.section, true);
    assert.strictEqual(locks.strand, true);
    assert.strictEqual(locks.hasAnyLockedIdentity, true);
    assert.strictEqual(locks.hasAnyLockedAcademic, true);

    const { resolved, changedFlags } = enforceLockedProfileFields(user, {
        first_name: 'Tampered',
        middle_name: 'Tampered',
        last_name: 'Tampered',
        birthdate: '2000-01-01',
        lrn_number: '999999999999',
        grade_level: 'Grade 12',
        section: 'Molecule',
        strand: 'HUMSS'
    });
    assert.strictEqual(resolved.first_name, 'Denzel');
    assert.strictEqual(resolved.middle_name, 'Santos');
    assert.strictEqual(resolved.last_name, 'Villaflores');
    assert.strictEqual(resolved.birthdate, '2007-05-10');
    assert.strictEqual(resolved.lrn_number, '123456789012');
    assert.strictEqual(resolved.grade_level, 'Grade 11');
    assert.strictEqual(resolved.section, 'Atom');
    assert.strictEqual(resolved.strand, 'Academic Track');
    assert.strictEqual(changedFlags.lrnChanged, false);
});

// 2. Pre-filled Student with NO middle name
test('Student with first+last set and null middle_name locks middle_name to prevent fake text', () => {
    const user = {
        role: 'Student',
        first_name: 'Denzel',
        middle_name: null,
        last_name: 'Villaflores',
        birthdate: '2010-05-10'
    };
    const locks = getLockedFields(user);
    assert.strictEqual(locks.middle_name, true);

    const { resolved } = enforceLockedProfileFields(user, {
        first_name: 'Fake',
        middle_name: 'InjectedJoke',
        last_name: 'Fake',
        birthdate: '2000-01-01'
    });
    assert.strictEqual(resolved.first_name, 'Denzel');
    assert.strictEqual(resolved.middle_name, null);
    assert.strictEqual(resolved.last_name, 'Villaflores');
    assert.strictEqual(resolved.birthdate, '2010-05-10');
});

// 3. Partially pre-filled Student
test('partially pre-filled Student locks only pre-filled fields and accepts blank ones', () => {
    const user = {
        role: 'Student',
        first_name: 'Ana',
        middle_name: null,
        last_name: 'Cruz',
        birthdate: null,
        lrn_number: null,
        grade_level: 'Grade 11',
        section: 'Atom',
        strand: 'Academic Track'
    };
    const locks = getLockedFields(user);
    assert.strictEqual(locks.first_name, true);
    assert.strictEqual(locks.last_name, true);
    assert.strictEqual(locks.middle_name, true);
    assert.strictEqual(locks.birthdate, false);
    assert.strictEqual(locks.lrn_number, false);
    assert.strictEqual(locks.grade_level, true);
    assert.strictEqual(locks.section, true);

    const { resolved, changedFlags } = enforceLockedProfileFields(user, {
        first_name: 'OverwriteAttempt',
        last_name: 'OverwriteAttempt',
        birthdate: '2008-03-20',
        lrn_number: '111122223333',
        grade_level: 'Grade 12',
        section: 'WrongSection'
    });
    assert.strictEqual(resolved.first_name, 'Ana');
    assert.strictEqual(resolved.last_name, 'Cruz');
    assert.strictEqual(resolved.birthdate, '2008-03-20');
    assert.strictEqual(resolved.lrn_number, '111122223333');
    assert.strictEqual(resolved.grade_level, 'Grade 11');
    assert.strictEqual(resolved.section, 'Atom');
    assert.strictEqual(changedFlags.lrnChanged, true);
});

// 4. Blank-invite Student
test('blank-invite Student allows filling name, birthdate, and academic fields (except Track)', () => {
    const user = {
        role: 'Student',
        first_name: null,
        middle_name: null,
        last_name: null,
        birthdate: null,
        lrn_number: null,
        grade_level: null,
        section: null,
        strand: null
    };
    const locks = getLockedFields(user);
    assert.strictEqual(locks.first_name, false);
    assert.strictEqual(locks.middle_name, false);
    assert.strictEqual(locks.last_name, false);
    assert.strictEqual(locks.birthdate, false);
    assert.strictEqual(locks.lrn_number, false);
    assert.strictEqual(locks.grade_level, false);
    assert.strictEqual(locks.section, false);
    assert.strictEqual(locks.strand, true);
    assert.strictEqual(locks.hasAnyLockedIdentity, false);
    assert.strictEqual(locks.hasAnyLockedAcademic, false);

    const { resolved, changedFlags } = enforceLockedProfileFields(user, {
        first_name: 'Juan',
        middle_name: 'Dela',
        last_name: 'Cruz',
        birthdate: '2009-09-01',
        lrn_number: '555566667777',
        grade_level: 'Grade 11',
        section: 'Molecule',
        strand: 'ABM'
    });
    assert.strictEqual(resolved.first_name, 'Juan');
    assert.strictEqual(resolved.middle_name, 'Dela');
    assert.strictEqual(resolved.last_name, 'Cruz');
    assert.strictEqual(resolved.birthdate, '2009-09-01');
    assert.strictEqual(resolved.lrn_number, '555566667777');
    assert.strictEqual(resolved.grade_level, 'Grade 11');
    assert.strictEqual(resolved.section, 'Molecule');
    assert.strictEqual(resolved.strand, 'Academic Track');
    assert.strictEqual(changedFlags.lrnChanged, true);
});

// 5. Pre-filled Teacher
test('pre-filled Teacher locks name, birthdate, faculty_id, and department', () => {
    const user = {
        role: 'Teacher',
        first_name: 'Justin',
        middle_name: 'M.',
        last_name: 'Torres',
        birthdate: '1992-07-04',
        faculty_id: 'FAC-2026-001',
        department: 'Science Department'
    };
    const locks = getLockedFields(user);
    assert.strictEqual(locks.first_name, true);
    assert.strictEqual(locks.middle_name, true);
    assert.strictEqual(locks.last_name, true);
    assert.strictEqual(locks.birthdate, true);
    assert.strictEqual(locks.faculty_id, true);
    assert.strictEqual(locks.department, true);
    assert.strictEqual(locks.lrn_number, false);
    assert.strictEqual(locks.hasAnyLockedIdentity, true);
    assert.strictEqual(locks.hasAnyLockedAcademic, true);

    const { resolved, changedFlags } = enforceLockedProfileFields(user, {
        first_name: 'Fake',
        middle_name: 'X',
        last_name: 'Fake',
        birthdate: '1980-01-01',
        faculty_id: 'FAC-9999',
        department: 'Math'
    });
    assert.strictEqual(resolved.first_name, 'Justin');
    assert.strictEqual(resolved.middle_name, 'M.');
    assert.strictEqual(resolved.last_name, 'Torres');
    assert.strictEqual(resolved.birthdate, '1992-07-04');
    assert.strictEqual(resolved.faculty_id, 'FAC-2026-001');
    assert.strictEqual(resolved.department, 'Science Department');
    assert.strictEqual(changedFlags.facultyIdChanged, false);
});

// 6. Blank-invite Teacher allows supplying faculty_id & department
test('blank-invite Teacher marks facultyIdChanged = true when newly entered', () => {
    const user = { role: 'Teacher', first_name: null, last_name: null, faculty_id: null, department: null };
    const { resolved, changedFlags } = enforceLockedProfileFields(user, {
        first_name: 'Maria',
        last_name: 'Santos',
        faculty_id: 'FAC-2026-099',
        department: 'STEM'
    });
    assert.strictEqual(resolved.first_name, 'Maria');
    assert.strictEqual(resolved.faculty_id, 'FAC-2026-099');
    assert.strictEqual(resolved.department, 'STEM');
    assert.strictEqual(changedFlags.facultyIdChanged, true);
});

console.log(`✅ ALL ${passed} ONBOARDING FIELD LOCK UNIT TESTS PASSED!`);
