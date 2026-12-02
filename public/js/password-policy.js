/**
 * Elementa LMS - Shared Strict Password Policy Engine (UMD)
 *
 * Single source of truth for password strength & uniqueness rules across:
 *   - Browser (views/setup-profile.ejs via window.ElementaPasswordPolicy)
 *   - Node.js (utils/passwordPolicyHelper.js via require)
 *
 * Enforced Policy (Minimum 10 characters):
 *   1. Length: 10 to 72 characters (and <= 72 UTF-8 bytes for bcrypt compatibility)
 *   2. At least 1 uppercase letter (A-Z)
 *   3. At least 1 lowercase letter (a-z)
 *   4. At least 1 number (0-9)
 *   5. At least 1 special character / symbol
 *   6. No whitespace characters (spaces, tabs, newlines)
 *   7. Not a common, breached, or LMS-predictable word (including leetspeak variants)
 *   8. Does not contain the user's email username, first name, or last name
 *   9. No 4+ repeated characters, alphanumeric sequences (1234/abcd), or keyboard walks (qwerty)
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ElementaPasswordPolicy = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    var POLICY_CONFIG = Object.freeze({
        minLength: 10,
        maxLength: 72,
        maxBytes: 72
    });

    // Curated blocklist of common/breached base words & LMS-specific predictable terms.
    // All entries are lowercase alphanumeric (>= 5 chars) to prevent false positives on normal words.
    var BANNED_BASE_WORDS = [
        'password', 'passw0rd', 'p@ssword', 'qwerty', 'qwertyuiop', 'asdfgh', 'zxcvbn',
        'letmein', 'welcome', 'iloveyou', 'admin', 'administrator', 'rootuser', 'superuser',
        'changeme', 'default', 'secret', 'trustno1', 'master', 'dragon', 'monkey', 'shadow',
        'sunshine', 'princess', 'football', 'baseball', 'superman', 'batman', 'pokemon',
        'minecraft', 'roblox', 'valorant', 'mobilelegends', 'genshin', 'naruto', 'onepiece',
        'elementa', 'chemistry', 'chemical', 'student', 'teacher', 'faculty', 'classroom',
        'school', 'science', 'arcade', 'portal', 'grade11', 'grade12', 'deped', 'philippines',
        'manila', 'testing', 'sample', 'demo123', 'account', 'login123', 'access'
    ];

    var KEYBOARD_ROWS = [
        'qwertyuiop',
        'asdfghjkl',
        'zxcvbnm',
        '1234567890'
    ];

    function getUtf8ByteLength(str) {
        if (typeof Buffer !== 'undefined' && typeof Buffer.byteLength === 'function') {
            return Buffer.byteLength(str, 'utf8');
        }
        if (typeof TextEncoder !== 'undefined') {
            return new TextEncoder().encode(str).length;
        }
        // Fallback byte count for older environments
        return unescape(encodeURIComponent(str)).length;
    }

    function normalizeLeetVariants(str) {
        var lower = str.toLowerCase();
        var mapI = {
            '@': 'a', '4': 'a',
            '0': 'o',
            '1': 'i', '!': 'i', '|': 'i',
            '3': 'e',
            '$': 's', '5': 's',
            '7': 't',
            '8': 'b',
            '9': 'g'
        };
        var mapL = {
            '@': 'a', '4': 'a',
            '0': 'o',
            '1': 'l', '!': 'l', '|': 'l',
            '3': 'e',
            '$': 's', '5': 's',
            '7': 't',
            '8': 'b',
            '9': 'g'
        };

        var variantI = '';
        var variantL = '';
        for (var i = 0; i < lower.length; i++) {
            var ch = lower[i];
            variantI += mapI[ch] || ch;
            variantL += mapL[ch] || ch;
        }

        // Also strip non-alphanumeric separators (e.g., "p@ss-w0rd!" -> "password")
        var compactI = variantI.replace(/[^a-z0-9]/g, '');
        var compactL = variantL.replace(/[^a-z0-9]/g, '');
        var alphaI = variantI.replace(/[^a-z]/g, '');
        var alphaL = variantL.replace(/[^a-z]/g, '');

        return [lower, variantI, variantL, compactI, compactL, alphaI, alphaL];
    }

    function isCommonOrWeakPassword(password) {
        var variants = normalizeLeetVariants(password);
        for (var i = 0; i < BANNED_BASE_WORDS.length; i++) {
            var word = BANNED_BASE_WORDS[i];
            for (var v = 0; v < variants.length; v++) {
                if (variants[v].indexOf(word) !== -1) {
                    return true;
                }
            }
        }
        return false;
    }

    function extractPersonalTokens(context) {
        var tokens = [];
        if (!context || typeof context !== 'object') return tokens;

        var seen = Object.create(null);
        function addToken(raw, minLen, allowLeet) {
            if (typeof raw !== 'string') return;
            var cleaned = raw.trim().toLowerCase();
            if (cleaned.length >= minLen && !seen[cleaned]) {
                seen[cleaned] = true;
                tokens.push({ value: cleaned, allowLeet: allowLeet });
            }
        }

        if (typeof context.email === 'string' && context.email.indexOf('@') !== -1) {
            var localPart = context.email.split('@')[0].trim().toLowerCase();
            addToken(localPart, 4, true);

            // Split email local part into sub-segments (e.g., john.doe_2026 -> john, doe, 2026)
            var emailParts = localPart.split(/[._\-+]+/);
            for (var e = 0; e < emailParts.length; e++) {
                addToken(emailParts[e], 4, true);
                var alphaOnly = emailParts[e].replace(/[^a-z]/g, '');
                addToken(alphaOnly, 4, true);
            }
        }

        var nameFields = [context.firstName, context.lastName, context.middleName];
        for (var n = 0; n < nameFields.length; n++) {
            var field = nameFields[n];
            if (typeof field !== 'string' || !field.trim()) continue;
            var parts = field.trim().toLowerCase().split(/[\s\-_']+/).filter(Boolean);
            for (var p = 0; p < parts.length; p++) {
                // Match 3+ char names on raw lowercase; only run leet-match on 4+ char names to avoid false positives
                addToken(parts[p], 3, parts[p].length >= 4);
            }
        }

        return tokens;
    }

    function containsPersonalInfo(password, context) {
        var tokens = extractPersonalTokens(context);
        if (tokens.length === 0) return false;

        var lower = password.toLowerCase();
        var variants = normalizeLeetVariants(password);

        for (var i = 0; i < tokens.length; i++) {
            var token = tokens[i];
            if (lower.indexOf(token.value) !== -1) {
                return true;
            }
            if (token.allowLeet) {
                for (var v = 1; v < variants.length; v++) {
                    if (variants[v].indexOf(token.value) !== -1) {
                        return true;
                    }
                }
            }
        }
        return false;
    }

    function hasRepeatedChars(password) {
        // 4 or more identical consecutive characters (case-insensitive), e.g. "aaaa", "1111", "!!!!"
        return /(.)\1{3,}/i.test(password);
    }

    function hasSequentialRun(password) {
        // 4 or more consecutive ascending or descending ASCII letters or digits (e.g. 1234, 4321, abcd, dcba)
        var lower = password.toLowerCase();
        var ascStreak = 1;
        var descStreak = 1;

        for (var i = 1; i < lower.length; i++) {
            var prev = lower.charCodeAt(i - 1);
            var curr = lower.charCodeAt(i);
            var prevIsAlpha = prev >= 97 && prev <= 122;
            var currIsAlpha = curr >= 97 && curr <= 122;
            var prevIsDigit = prev >= 48 && prev <= 57;
            var currIsDigit = curr >= 48 && curr <= 57;
            var sameGroup = (prevIsAlpha && currIsAlpha) || (prevIsDigit && currIsDigit);

            if (sameGroup && curr === prev + 1) {
                ascStreak++;
                descStreak = 1;
            } else if (sameGroup && curr === prev - 1) {
                descStreak++;
                ascStreak = 1;
            } else {
                ascStreak = 1;
                descStreak = 1;
            }

            if (ascStreak >= 4 || descStreak >= 4) {
                return true;
            }
        }
        return false;
    }

    function hasKeyboardWalk(password) {
        var lower = password.toLowerCase();
        for (var r = 0; r < KEYBOARD_ROWS.length; r++) {
            var row = KEYBOARD_ROWS[r];
            var reversed = row.split('').reverse().join('');
            for (var start = 0; start <= row.length - 4; start++) {
                var chunk = row.slice(start, start + 4);
                var revChunk = reversed.slice(start, start + 4);
                if (lower.indexOf(chunk) !== -1 || lower.indexOf(revChunk) !== -1) {
                    return true;
                }
            }
        }
        return false;
    }

    function evaluatePassword(password, context) {
        var pwd = typeof password === 'string' ? password : '';
        var byteLength = getUtf8ByteLength(pwd);

        var checks = {
            minLength: pwd.length >= POLICY_CONFIG.minLength,
            maxLength: pwd.length <= POLICY_CONFIG.maxLength && byteLength <= POLICY_CONFIG.maxBytes,
            hasUppercase: /[A-Z]/.test(pwd),
            hasLowercase: /[a-z]/.test(pwd),
            hasNumber: /[0-9]/.test(pwd),
            hasSymbol: /[^A-Za-z0-9\s]/.test(pwd),
            noWhitespace: pwd.length > 0 && !/\s/.test(pwd),
            notCommon: pwd.length > 0 && !isCommonOrWeakPassword(pwd),
            noPersonalInfo: pwd.length > 0 && !containsPersonalInfo(pwd, context),
            noWeakPattern: pwd.length > 0 && !hasRepeatedChars(pwd) && !hasSequentialRun(pwd) && !hasKeyboardWalk(pwd)
        };

        // Combined uniqueness indicator for compact UI checklist
        checks.isUnique = checks.noWhitespace && checks.notCommon && checks.noPersonalInfo && checks.noWeakPattern;

        var errors = [];
        var uniqueWarning = null;

        if (!checks.minLength) {
            errors.push('Password must be at least ' + POLICY_CONFIG.minLength + ' characters long.');
        }
        if (!checks.maxLength) {
            errors.push('Password must not exceed ' + POLICY_CONFIG.maxLength + ' characters (72 bytes max).');
        }
        if (!checks.noWhitespace && pwd.length > 0) {
            uniqueWarning = 'Password cannot contain spaces or whitespace.';
            errors.push(uniqueWarning);
        }
        if (!checks.hasUppercase) {
            errors.push('Password must include at least one uppercase letter (A–Z).');
        }
        if (!checks.hasLowercase) {
            errors.push('Password must include at least one lowercase letter (a–z).');
        }
        if (!checks.hasNumber) {
            errors.push('Password must include at least one number (0–9).');
        }
        if (!checks.hasSymbol) {
            errors.push('Password must include at least one special character (e.g., !@#$%^&*).');
        }
        if (pwd.length > 0 && !checks.noPersonalInfo) {
            var personalMsg = 'Password cannot contain your email address or name.';
            if (!uniqueWarning) uniqueWarning = personalMsg;
            errors.push(personalMsg);
        }
        if (pwd.length > 0 && !checks.notCommon) {
            var commonMsg = 'This password is too common or predictable. Choose a more unique password.';
            if (!uniqueWarning) uniqueWarning = commonMsg;
            errors.push(commonMsg);
        }
        if (pwd.length > 0 && !checks.noWeakPattern) {
            var patternMsg = 'Avoid repeated characters or sequences like 1234, abcd, or qwerty.';
            if (!uniqueWarning) uniqueWarning = patternMsg;
            errors.push(patternMsg);
        }

        var valid = errors.length === 0;

        // Compute strength score (0-100) and level
        var score = 0;
        var strength = 'empty';
        var label = '';

        if (pwd.length > 0) {
            if (checks.minLength) {
                score += 25;
            } else if (pwd.length >= 6) {
                score += 10;
            }
            if (checks.hasUppercase) score += 12;
            if (checks.hasLowercase) score += 12;
            if (checks.hasNumber) score += 12;
            if (checks.hasSymbol) score += 14;
            if (checks.noWhitespace) score += 5;
            if (checks.notCommon && checks.noPersonalInfo && checks.noWeakPattern) score += 15;

            // Bonus for extra length & high character diversity
            if (pwd.length >= 12) score += 5;
            if (pwd.length >= 14) score += 5;
            var uniqueChars = Object.create(null);
            var uniqueCount = 0;
            for (var c = 0; c < pwd.length; c++) {
                if (!uniqueChars[pwd[c]]) {
                    uniqueChars[pwd[c]] = true;
                    uniqueCount++;
                }
            }
            if (uniqueCount >= 9) score += 5;

            if (score > 100) score = 100;

            // Never report "Good" or "Strong" if any mandatory requirement fails
            if (!valid) {
                if (!checks.notCommon || !checks.noPersonalInfo || !checks.noWeakPattern || score < 55) {
                    strength = 'weak';
                    label = 'Weak';
                    if (score > 45) score = 45;
                } else {
                    strength = 'fair';
                    label = 'Fair';
                    if (score > 65) score = 65;
                }
            } else if (score >= 95 || pwd.length >= 12) {
                strength = 'strong';
                label = 'Strong';
            } else {
                strength = 'good';
                label = 'Good';
            }
        }

        return {
            valid: valid,
            checks: checks,
            errors: errors,
            firstError: errors.length > 0 ? errors[0] : null,
            uniqueWarning: uniqueWarning,
            score: score,
            strength: strength,
            label: label,
            config: POLICY_CONFIG
        };
    }

    return {
        POLICY_CONFIG: POLICY_CONFIG,
        evaluatePassword: evaluatePassword,
        isCommonOrWeakPassword: isCommonOrWeakPassword,
        containsPersonalInfo: containsPersonalInfo,
        hasRepeatedChars: hasRepeatedChars,
        hasSequentialRun: hasSequentialRun,
        hasKeyboardWalk: hasKeyboardWalk
    };
}));
