/**
 * Onboarding Official Field Lock Helper (Single Source of Truth)
 *
 * Determines which official Admin-assigned fields are locked during
 * /registration-success onboarding and enforces server-side immutability
 * on POST /finalize-profile so pre-filled registrar/admin records cannot
 * be overwritten via UI edits or tampered HTTP requests.
 */
const { normalizeBirthdate } = require('./ageConsentHelper');

function hasValue(val) {
    if (val === null || val === undefined) return false;
    return String(val).trim().length > 0;
}

function cleanOrNull(val) {
    if (val === null || val === undefined) return null;
    const trimmed = String(val).trim();
    return trimmed.length > 0 ? trimmed : null;
}

/**
 * Computes per-field lock flags for a user record.
 *
 * Fields are locked ONLY when already pre-filled by an Administrator
 * (with `middle_name` also locked when both `first_name` and `last_name`
 * are already pre-filled, and `strand` always Admin-managed for Students).
 *
 * @param {object} user
 * @returns {object} lock flags
 */
function getLockedFields(user = {}) {
    const u = user && typeof user === 'object' ? user : {};
    const isStudent = String(u.role || '').trim().toLowerCase() === 'student';
    const normalizedDob = normalizeBirthdate(u.birthdate);

    const firstNameLocked = hasValue(u.first_name);
    const lastNameLocked = hasValue(u.last_name);
    const middleNameLocked = hasValue(u.middle_name) || (firstNameLocked && lastNameLocked);
    const birthdateLocked = Boolean(normalizedDob);

    const lrnLocked = isStudent && hasValue(u.lrn_number);
    const gradeLevelLocked = isStudent && hasValue(u.grade_level);
    const strandLocked = isStudent; // Always Academic Track / Admin-managed
    const sectionLocked = isStudent && hasValue(u.section);

    const facultyIdLocked = !isStudent && hasValue(u.faculty_id);
    const departmentLocked = !isStudent && hasValue(u.department);

    const hasAnyLockedIdentity = firstNameLocked || middleNameLocked || lastNameLocked || birthdateLocked;
    const hasAnyLockedAcademic = isStudent
        ? (lrnLocked || gradeLevelLocked || sectionLocked)
        : (facultyIdLocked || departmentLocked);

    return {
        first_name: firstNameLocked,
        middle_name: middleNameLocked,
        last_name: lastNameLocked,
        birthdate: birthdateLocked,
        lrn_number: lrnLocked,
        grade_level: gradeLevelLocked,
        strand: strandLocked,
        section: sectionLocked,
        faculty_id: facultyIdLocked,
        department: departmentLocked,
        hasAnyLockedIdentity,
        hasAnyLockedAcademic
    };
}

/**
 * Resolves authoritative official field values for POST /finalize-profile,
 * silently discarding any submitted attempt to alter locked Admin-assigned values.
 *
 * @param {object} existingUser - Fresh authoritative user row from DB
 * @param {object} submittedBody - req.body from POST /finalize-profile
 * @returns {{ lockedFields: object, resolved: object, changedFlags: { lrnChanged: boolean, facultyIdChanged: boolean } }}
 */
function enforceLockedProfileFields(existingUser = {}, submittedBody = {}) {
    const u = existingUser && typeof existingUser === 'object' ? existingUser : {};
    const body = submittedBody && typeof submittedBody === 'object' ? submittedBody : {};
    const isStudent = String(u.role || '').trim().toLowerCase() === 'student';
    const lockedFields = getLockedFields(u);

    const resolved = {
        first_name: lockedFields.first_name
            ? cleanOrNull(u.first_name)
            : cleanOrNull(body.first_name),
        middle_name: lockedFields.middle_name
            ? cleanOrNull(u.middle_name)
            : cleanOrNull(body.middle_name),
        last_name: lockedFields.last_name
            ? cleanOrNull(u.last_name)
            : cleanOrNull(body.last_name),
        birthdate: lockedFields.birthdate
            ? normalizeBirthdate(u.birthdate)
            : normalizeBirthdate(body.birthdate),
        lrn_number: isStudent
            ? (lockedFields.lrn_number ? cleanOrNull(u.lrn_number) : cleanOrNull(body.lrn_number))
            : cleanOrNull(u.lrn_number),
        grade_level: isStudent
            ? (lockedFields.grade_level ? cleanOrNull(u.grade_level) : cleanOrNull(body.grade_level))
            : cleanOrNull(u.grade_level),
        section: isStudent
            ? (lockedFields.section ? cleanOrNull(u.section) : cleanOrNull(body.section))
            : cleanOrNull(u.section),
        strand: isStudent
            ? (cleanOrNull(u.strand) || 'Academic Track')
            : cleanOrNull(u.strand),
        faculty_id: !isStudent
            ? (lockedFields.faculty_id ? cleanOrNull(u.faculty_id) : cleanOrNull(body.faculty_id))
            : cleanOrNull(u.faculty_id),
        department: !isStudent
            ? (lockedFields.department ? cleanOrNull(u.department) : cleanOrNull(body.department))
            : cleanOrNull(u.department)
    };

    const changedFlags = {
        lrnChanged: isStudent && !lockedFields.lrn_number && Boolean(resolved.lrn_number),
        facultyIdChanged: !isStudent && !lockedFields.faculty_id && Boolean(resolved.faculty_id)
    };

    return {
        lockedFields,
        resolved,
        changedFlags
    };
}

module.exports = {
    getLockedFields,
    enforceLockedProfileFields
};
