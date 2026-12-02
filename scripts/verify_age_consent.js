/**
 * Automated Verification Suite for Elementa Age-Aware DPA Guardian Consent
 *
 * Tests both the shared UMD engine (public/js/age-consent-helper.js) and
 * the server helper (utils/ageConsentHelper.js).
 *
 * Usage: node scripts/verify_age_consent.js
 */
const assert = require('assert');
const shared = require('../public/js/age-consent-helper');
const server = require('../utils/ageConsentHelper');

let passed = 0;
function test(name, fn) {
    fn();
    passed++;
}

const REF_DATE = '2026-12-02';

// 1. Birthdate Normalization & Timezone Safety
test('normalize YYYY-MM-DD string', () => {
    assert.strictEqual(shared.normalizeBirthdate('2009-05-10'), '2009-05-10');
});

test('normalize ISO timestamp string prefix', () => {
    assert.strictEqual(shared.normalizeBirthdate('2009-05-10T00:00:00.000Z'), '2009-05-10');
});

test('normalize local midnight Date without UTC off-by-one shift', () => {
    const localMidnight = new Date(2009, 4, 10); // May 10, 2009 local midnight
    assert.strictEqual(shared.normalizeBirthdate(localMidnight), '2009-05-10');
});

test('reject invalid calendar dates', () => {
    assert.strictEqual(shared.normalizeBirthdate('2010-02-31'), null);
    assert.strictEqual(shared.normalizeBirthdate('2010-13-01'), null);
    assert.strictEqual(shared.normalizeBirthdate('not-a-date'), null);
    assert.strictEqual(shared.normalizeBirthdate(''), null);
    assert.strictEqual(shared.normalizeBirthdate(null), null);
});

// 2. Exact Age Boundaries & Leap Years
test('1 day before 18th birthday is 17 (minor)', () => {
    assert.strictEqual(shared.calculateAge('2008-12-03', REF_DATE), 17);
});

test('exact 18th birthday is 18 (adult)', () => {
    assert.strictEqual(shared.calculateAge('2008-12-02', REF_DATE), 18);
});

test('1 day after 18th birthday is 18 (adult)', () => {
    assert.strictEqual(shared.calculateAge('2008-12-01', REF_DATE), 18);
});

test('leap-year birthday (2008-02-29) on Feb 28 vs Mar 1', () => {
    assert.strictEqual(shared.calculateAge('2008-02-29', '2026-02-28'), 17);
    assert.strictEqual(shared.calculateAge('2008-02-29', '2026-03-01'), 18);
});

test('future birthdate and >120yr birthdate rejected', () => {
    assert.strictEqual(shared.calculateAge('2027-01-01', REF_DATE), null);
    assert.strictEqual(shared.calculateAge('1899-01-01', REF_DATE), null);
});

// 3. Role & Guardian Requirement Matrix
test('Teacher never requires guardian consent or DOB input', () => {
    const res = shared.evaluateGuardianRequirement({ role: 'Teacher', birthdate: null }, REF_DATE);
    assert.strictEqual(res.isStudent, false);
    assert.strictEqual(res.requiresGuardianConsent, false);
    assert.strictEqual(res.needsBirthdateInput, false);
});

test('Admin never requires guardian consent even if birthdate looks young', () => {
    const res = shared.evaluateGuardianRequirement({ role: 'Admin', birthdate: '2012-01-01' }, REF_DATE);
    assert.strictEqual(res.isStudent, false);
    assert.strictEqual(res.requiresGuardianConsent, false);
});

test('Adult Student (>= 18) hides guardian consent', () => {
    const res = shared.evaluateGuardianRequirement({ role: 'Student', birthdate: '2008-12-02' }, REF_DATE);
    assert.strictEqual(res.isStudent, true);
    assert.strictEqual(res.age, 18);
    assert.strictEqual(res.isMinor, false);
    assert.strictEqual(res.requiresGuardianConsent, false);
    assert.strictEqual(res.needsBirthdateInput, false);
});

test('Minor Student (< 18) requires guardian consent', () => {
    const res = shared.evaluateGuardianRequirement({ role: 'Student', birthdate: '2008-12-03' }, REF_DATE);
    assert.strictEqual(res.isStudent, true);
    assert.strictEqual(res.age, 17);
    assert.strictEqual(res.isMinor, true);
    assert.strictEqual(res.requiresGuardianConsent, true);
    assert.strictEqual(res.needsBirthdateInput, false);
});

test('Student with missing birthdate triggers DOB verification input', () => {
    const res = shared.evaluateGuardianRequirement({ role: 'Student', birthdate: null }, REF_DATE);
    assert.strictEqual(res.isStudent, true);
    assert.strictEqual(res.age, null);
    assert.strictEqual(res.needsBirthdateInput, true);
    assert.strictEqual(res.requiresGuardianConsent, false);
});

// 4. Server DPA Consent Submission Validation
test('reject when general or comms consent missing', () => {
    const r1 = server.validateDpaConsentSubmission({ role: 'Student', birthdate: '2006-05-01', dpaGeneral: '0', dpaComms: '1', dpaGuardian: '0', referenceDate: REF_DATE });
    const r2 = server.validateDpaConsentSubmission({ role: 'Student', birthdate: '2006-05-01', dpaGeneral: '1', dpaComms: '0', dpaGuardian: '0', referenceDate: REF_DATE });
    assert.strictEqual(r1.valid, false);
    assert.strictEqual(r2.valid, false);
});

test('reject Student with missing/invalid birthdate on finalize', () => {
    const res = server.validateDpaConsentSubmission({ role: 'Student', birthdate: '', dpaGeneral: '1', dpaComms: '1', dpaGuardian: '0', referenceDate: REF_DATE });
    assert.strictEqual(res.valid, false);
    assert.match(res.error, /valid date of birth/i);
});

test('reject Minor Student (< 18) without guardian consent', () => {
    const res = server.validateDpaConsentSubmission({ role: 'Student', birthdate: '2009-08-15', dpaGeneral: '1', dpaComms: '1', dpaGuardian: '0', referenceDate: REF_DATE });
    assert.strictEqual(res.valid, false);
    assert.match(res.error, /Parent or Legal Guardian consent is required/i);
});

test('accept Minor Student (< 18) WITH guardian consent', () => {
    const res = server.validateDpaConsentSubmission({ role: 'Student', birthdate: '2009-08-15', dpaGeneral: '1', dpaComms: '1', dpaGuardian: '1', referenceDate: REF_DATE });
    assert.strictEqual(res.valid, true);
    assert.strictEqual(res.context.isMinor, true);
});

test('accept Adult Student (>= 18) WITHOUT guardian consent', () => {
    const res = server.validateDpaConsentSubmission({ role: 'Student', birthdate: '2007-08-15', dpaGeneral: '1', dpaComms: '1', dpaGuardian: '0', referenceDate: REF_DATE });
    assert.strictEqual(res.valid, true);
    assert.strictEqual(res.context.isMinor, false);
});

test('accept Teacher WITHOUT birthdate or guardian consent', () => {
    const res = server.validateDpaConsentSubmission({ role: 'Teacher', birthdate: null, dpaGeneral: '1', dpaComms: '1', dpaGuardian: '0', referenceDate: REF_DATE });
    assert.strictEqual(res.valid, true);
});

console.log(`✅ ALL ${passed} AGE-AWARE CONSENT UNIT TESTS PASSED!`);
