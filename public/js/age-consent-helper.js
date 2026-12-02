/**
 * Elementa LMS - Shared Timezone-Safe Age & DPA Guardian Consent Helper (UMD)
 *
 * Single source of truth for age determination and minor (< 18) Parent/Guardian
 * consent rules across:
 *   - Browser (views/registration-success.ejs via window.ElementaAgeConsent)
 *   - Node.js (utils/ageConsentHelper.js via require)
 *
 * Uses Asia/Manila calendar date (year, month, day) to avoid UTC off-by-one shifts.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ElementaAgeConsent = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    var ADULT_AGE_THRESHOLD = 18;
    var MIN_VALID_AGE = 0;
    var MAX_VALID_AGE = 120;
    var DEFAULT_TIMEZONE = 'Asia/Manila';

    function pad2(num) {
        return num < 10 ? '0' + num : String(num);
    }

    function isValidCalendarDate(year, month, day) {
        if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
            return false;
        }
        if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
            return false;
        }
        var d = new Date(Date.UTC(year, month - 1, day));
        return (
            d.getUTCFullYear() === year &&
            d.getUTCMonth() === month - 1 &&
            d.getUTCDate() === day
        );
    }

    function parseDateParts(input) {
        if (input === null || input === undefined || input === '') {
            return null;
        }

        if (typeof input === 'object' && !(input instanceof Date)) {
            if (isValidCalendarDate(input.year, input.month, input.day)) {
                return { year: input.year, month: input.month, day: input.day };
            }
            return null;
        }

        if (input instanceof Date) {
            if (isNaN(input.getTime())) return null;
            // mysql2 DATE columns are hydrated as local midnight Date objects,
            // so local getters preserve the exact stored calendar date.
            var dy = input.getFullYear();
            var dm = input.getMonth() + 1;
            var dd = input.getDate();
            return isValidCalendarDate(dy, dm, dd) ? { year: dy, month: dm, day: dd } : null;
        }

        if (typeof input === 'string') {
            var trimmed = input.trim();
            var match = /^(\d{4})-(\d{2})-(\d{2})(?:$|T|\s)/.exec(trimmed);
            if (!match) return null;
            var sy = parseInt(match[1], 10);
            var sm = parseInt(match[2], 10);
            var sd = parseInt(match[3], 10);
            return isValidCalendarDate(sy, sm, sd) ? { year: sy, month: sm, day: sd } : null;
        }

        return null;
    }

    function normalizeBirthdate(input) {
        var parts = parseDateParts(input);
        if (!parts) return null;
        return parts.year + '-' + pad2(parts.month) + '-' + pad2(parts.day);
    }

    function getReferenceDateParts(referenceDate) {
        if (referenceDate) {
            var explicit = parseDateParts(referenceDate);
            if (explicit) return explicit;
        }

        var now = new Date();
        try {
            if (typeof Intl !== 'undefined' && typeof Intl.DateTimeFormat === 'function') {
                var formatter = new Intl.DateTimeFormat('en-CA', {
                    timeZone: DEFAULT_TIMEZONE,
                    year: 'numeric',
                    month: '2-digit',
                    day: '2-digit'
                });
                var formatted = formatter.format(now); // YYYY-MM-DD
                var parsed = parseDateParts(formatted);
                if (parsed) return parsed;
            }
        } catch (_) {
            // Fall through to local date getters
        }

        return {
            year: now.getFullYear(),
            month: now.getMonth() + 1,
            day: now.getDate()
        };
    }

    function calculateAge(birthdateInput, referenceDate) {
        var birth = parseDateParts(birthdateInput);
        if (!birth) return null;

        var ref = getReferenceDateParts(referenceDate);
        var age = ref.year - birth.year;

        if (ref.month < birth.month || (ref.month === birth.month && ref.day < birth.day)) {
            age -= 1;
        }

        if (age < MIN_VALID_AGE || age > MAX_VALID_AGE) {
            return null;
        }

        return age;
    }

    function evaluateGuardianRequirement(params, referenceDate) {
        var opts = params && typeof params === 'object' ? params : {};
        var isStudent = String(opts.role || '').trim().toLowerCase() === 'student';
        var birthdateNormalized = normalizeBirthdate(opts.birthdate);
        var age = birthdateNormalized ? calculateAge(birthdateNormalized, referenceDate) : null;

        if (!isStudent) {
            return {
                isStudent: false,
                birthdateNormalized: birthdateNormalized,
                age: age,
                needsBirthdateInput: false,
                isMinor: false,
                requiresGuardianConsent: false,
                adultThreshold: ADULT_AGE_THRESHOLD
            };
        }

        if (age === null) {
            return {
                isStudent: true,
                birthdateNormalized: null,
                age: null,
                needsBirthdateInput: true,
                isMinor: false,
                requiresGuardianConsent: false,
                adultThreshold: ADULT_AGE_THRESHOLD
            };
        }

        var isMinor = age < ADULT_AGE_THRESHOLD;
        return {
            isStudent: true,
            birthdateNormalized: birthdateNormalized,
            age: age,
            needsBirthdateInput: false,
            isMinor: isMinor,
            requiresGuardianConsent: isMinor,
            adultThreshold: ADULT_AGE_THRESHOLD
        };
    }

    return {
        ADULT_AGE_THRESHOLD: ADULT_AGE_THRESHOLD,
        normalizeBirthdate: normalizeBirthdate,
        getReferenceDateParts: getReferenceDateParts,
        calculateAge: calculateAge,
        evaluateGuardianRequirement: evaluateGuardianRequirement
    };
}));
