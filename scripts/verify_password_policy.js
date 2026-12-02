/**
 * Automated Verification Suite for Elementa Strict Password Policy (10+ Chars)
 *
 * Tests both the shared UMD engine (public/js/password-policy.js) and
 * the server helper (utils/passwordPolicyHelper.js), including bcrypt reuse checks.
 *
 * Usage: node scripts/verify_password_policy.js
 */
const assert = require('assert');
const bcrypt = require('bcrypt');
const policy = require('../public/js/password-policy');
const helper = require('../utils/passwordPolicyHelper');

const sampleUser = {
    email: 'singtoruangroj010@gmail.com',
    firstName: 'Denzel',
    lastName: 'Villaflores',
    middleName: 'Santos'
};

async function runTests() {
    let passed = 0;

    function test(name, fn) {
        fn();
        passed++;
    }

    // 1. Rejection Cases
    const rejectCases = [
        ['empty string', ''],
        ['9 chars (below 10-char min)', 'Ab1!defgh'],
        ['8 chars (old minimum)', 'Ab1!defg'],
        ['73 chars (above 72-char max)', 'M0lecule#Lab92' + 'x'.repeat(60)],
        ['>72 UTF-8 bytes (multi-byte chars)', 'M0lecule#Lab92' + '🧪'.repeat(16)],
        ['missing uppercase', 'm0lecule#lab92'],
        ['missing lowercase', 'M0LECULE#LAB92'],
        ['missing number', 'Molecule#Lab!@'],
        ['missing special character', 'M0leculeLab92'],
        ['contains space', 'M0lecule #Lab92'],
        ['leading space', ' M0lecule#Lab92'],
        ['trailing space', 'M0lecule#Lab92 '],
        ['common password (Password123!)', 'Password123!'],
        ['leetspeak common (P@ssw0rd2026!)', 'P@ssw0rd2026!'],
        ['leetspeak welcome (W3lc0m3#2026!)', 'W3lc0m3#2026!'],
        ['LMS predictable (Elementa2026!)', 'Elementa2026!'],
        ['LMS leetspeak (El3m3nt@2026!)', 'El3m3nt@2026!'],
        ['LMS predictable (Ch3m1stry#99!)', 'Ch3m1stry#99!'],
        ['LMS predictable (Student#2026!)', 'Student#2026!'],
        ['contains email local-part', 'Singtoruangroj!9A'],
        ['contains email full prefix', 'Singtoruangroj010!A'],
        ['contains first name', 'Denzel#Lab92!'],
        ['contains last name (leetspeak)', 'V1llafl0res#9!'],
        ['contains middle name', 'Santos#Orb74!'],
        ['4+ repeated chars (####)', 'M0lecule####9A'],
        ['4+ repeated letters (aaaa)', 'M0leculeAAAA9!'],
        ['ascending numeric run (1234)', 'M0lecule#1234A'],
        ['descending numeric run (9876)', 'M0lecule#9876A'],
        ['ascending alpha run (abcd)', 'M0lecule#Abcd9'],
        ['descending alpha run (dcba)', 'M0lecule#Dcba9'],
        ['keyboard walk forward (qwer)', 'M0lecule#Qwer9'],
        ['keyboard walk reverse (fdsa)', 'M0lecule#Fdsa9']
    ];

    for (const [label, pwd] of rejectCases) {
        test('reject: ' + label, () => {
            const evalRes = policy.evaluatePassword(pwd, sampleUser);
            assert.strictEqual(evalRes.valid, false, `Expected evaluatePassword to reject [${label}] ("${pwd}")`);
            assert.ok(evalRes.firstError && typeof evalRes.firstError === 'string', `Missing error message for [${label}]`);
            assert.ok(
                evalRes.strength !== 'good' && evalRes.strength !== 'strong',
                `Invalid password [${label}] must never be rated good/strong (got ${evalRes.strength})`
            );

            const serverRes = helper.validateAccountPassword({
                password: pwd,
                confirmPassword: pwd,
                ...sampleUser
            });
            assert.strictEqual(serverRes.valid, false, `Expected server helper to reject [${label}]`);
        });
    }

    // 2. Non-string & Mismatch Guards
    test('reject: non-string password', () => {
        const res = helper.validateAccountPassword({ password: null, confirmPassword: null, ...sampleUser });
        assert.strictEqual(res.valid, false);
    });

    test('reject: password confirmation mismatch', () => {
        const res = helper.validateAccountPassword({
            password: 'M0lecule#Lab92',
            confirmPassword: 'M0lecule#Lab93',
            ...sampleUser
        });
        assert.strictEqual(res.valid, false);
        assert.match(res.error, /do not match/i);
    });

    // 3. Acceptance Cases (Strong Unique Passwords)
    const acceptCases = [
        ['10-char strong password', 'K!net1c@9Z', ['good', 'strong']],
        ['12-char strong password', 'C0balt!Orb57', ['strong']],
        ['14-char strong password', 'M0lecule#Lab92', ['strong']],
        ['hyphenated strong password', 'K!netic-Atom74', ['strong']],
        ['ampersand strong password', 'V3l0city&Ion99', ['strong']],
        ['underscore strong password', 'N3bula_Spark8!', ['strong']],
        ['asterisk strong password', 'Qu@ntum*Flux82', ['strong']]
    ];

    for (const [label, pwd, expectedLevels] of acceptCases) {
        test('accept: ' + label, () => {
            const evalRes = policy.evaluatePassword(pwd, sampleUser);
            assert.strictEqual(evalRes.valid, true, `Expected accept for [${label}] ("${pwd}"), got: ${evalRes.firstError}`);
            assert.ok(
                expectedLevels.includes(evalRes.strength),
                `Unexpected strength level for [${label}]: got ${evalRes.strength}, expected ${expectedLevels.join('/')}`
            );

            const serverRes = helper.validateAccountPassword({
                password: pwd,
                confirmPassword: pwd,
                ...sampleUser
            });
            assert.strictEqual(serverRes.valid, true, `Expected server helper to accept [${label}]`);
        });
    }

    // 4. Password Reuse Check (bcrypt)
    const existingHash = await bcrypt.hash('M0lecule#Lab92', 4);
    assert.strictEqual(await helper.isReusingCurrentPassword('M0lecule#Lab92', existingHash), true, 'Expected reuse detection = true');
    assert.strictEqual(await helper.isReusingCurrentPassword('K!netic-Atom74', existingHash), false, 'Expected reuse detection = false for different password');
    assert.strictEqual(await helper.isReusingCurrentPassword('K!netic-Atom74', null), false, 'Expected safe false when hash is null');
    passed += 3;

    console.log(`✅ ALL ${passed} PASSWORD POLICY VERIFICATION TESTS PASSED!`);
}

runTests().catch((err) => {
    console.error('❌ Verification failed:', err.message);
    process.exit(1);
});
