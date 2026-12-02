/**
 * Server-Side Strict Password Policy Helper
 *
 * Wraps the shared UMD engine (public/js/password-policy.js) so backend routes
 * (POST /setup-profile and POST /reset-password) enforce the exact same rules
 * as the browser UI, plus server-only safeguards (type guards & password reuse check).
 */
const bcrypt = require('bcrypt');
const {
    POLICY_CONFIG,
    evaluatePassword
} = require('../public/js/password-policy');

/**
 * Validates a submitted password + confirmation against the strict LMS policy.
 *
 * @param {object} params
 * @param {string} params.password
 * @param {string} params.confirmPassword
 * @param {string} [params.email]
 * @param {string} [params.firstName]
 * @param {string} [params.lastName]
 * @param {string} [params.middleName]
 * @returns {{ valid: boolean, error: string|null, errors: string[], evaluation: object|null }}
 */
function validateAccountPassword({
    password,
    confirmPassword,
    email = '',
    firstName = '',
    lastName = '',
    middleName = ''
} = {}) {
    if (typeof password !== 'string' || password.length === 0) {
        const msg = 'Password is required.';
        return { valid: false, error: msg, errors: [msg], evaluation: null };
    }

    if (typeof confirmPassword !== 'string' || password !== confirmPassword) {
        const msg = 'Passwords do not match! Please try again.';
        return { valid: false, error: msg, errors: [msg], evaluation: null };
    }

    const evaluation = evaluatePassword(password, {
        email,
        firstName,
        lastName,
        middleName
    });

    if (!evaluation.valid) {
        return {
            valid: false,
            error: evaluation.firstError,
            errors: evaluation.errors,
            evaluation
        };
    }

    return {
        valid: true,
        error: null,
        errors: [],
        evaluation
    };
}

/**
 * Checks whether a candidate new password matches the user's existing bcrypt hash.
 *
 * @param {string} newPassword
 * @param {string|null|undefined} existingHash
 * @returns {Promise<boolean>} true if the password is being reused
 */
async function isReusingCurrentPassword(newPassword, existingHash) {
    if (!newPassword || !existingHash || typeof existingHash !== 'string') {
        return false;
    }
    try {
        return await bcrypt.compare(newPassword, existingHash);
    } catch (_) {
        return false;
    }
}

module.exports = {
    POLICY_CONFIG,
    evaluatePassword,
    validateAccountPassword,
    isReusingCurrentPassword
};
