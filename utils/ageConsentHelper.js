/**
 * Server-Side Age & DPA Guardian Consent Helper
 *
 * Wraps the shared UMD engine (public/js/age-consent-helper.js) so GET /registration-success
 * and POST /finalize-profile evaluate age in Asia/Manila time and strictly enforce
 * Parent/Guardian consent for minor (< 18) students.
 */
const {
    ADULT_AGE_THRESHOLD,
    normalizeBirthdate,
    getReferenceDateParts,
    calculateAge,
    evaluateGuardianRequirement
} = require('../public/js/age-consent-helper');

/**
 * Validates DPA consent fields submitted to POST /finalize-profile.
 *
 * @param {object} params
 * @param {string} params.role
 * @param {string|Date|null|undefined} params.birthdate
 * @param {string|number|boolean} params.dpaGeneral
 * @param {string|number|boolean} params.dpaComms
 * @param {string|number|boolean} params.dpaGuardian
 * @param {object|Date|string} [params.referenceDate]
 * @returns {{ valid: boolean, error: string|null, context: object }}
 */
function validateDpaConsentSubmission({
    role = '',
    birthdate = null,
    dpaGeneral = '0',
    dpaComms = '0',
    dpaGuardian = '0',
    referenceDate = null
} = {}) {
    const isChecked = (val) => val === '1' || val === 1 || val === true || val === 'true';

    const generalOk = isChecked(dpaGeneral);
    const commsOk = isChecked(dpaComms);
    const guardianOk = isChecked(dpaGuardian);

    const context = evaluateGuardianRequirement({ role, birthdate }, referenceDate);

    if (!generalOk || !commsOk) {
        return {
            valid: false,
            error: 'You must agree to both General Consent and Communications under the Data Privacy Act of 2012 before completing registration.',
            context
        };
    }

    if (context.isStudent && context.needsBirthdateInput) {
        return {
            valid: false,
            error: 'Please enter a valid date of birth so we can verify your age and Data Privacy consent requirements.',
            context
        };
    }

    if (context.requiresGuardianConsent && !guardianOk) {
        return {
            valid: false,
            error: 'Parent or Legal Guardian consent is required for students under 18 years old under the Data Privacy Act of 2012.',
            context
        };
    }

    return {
        valid: true,
        error: null,
        context
    };
}

module.exports = {
    ADULT_AGE_THRESHOLD,
    normalizeBirthdate,
    getReferenceDateParts,
    calculateAge,
    evaluateGuardianRequirement,
    validateDpaConsentSubmission
};
