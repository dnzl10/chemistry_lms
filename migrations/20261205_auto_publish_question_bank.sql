-- ============================================================================
-- MIGRATION: 20261205_auto_publish_question_bank.sql
-- Removes pre-approval gating on Question Bank items (non-destructive):
--   1. Guarantees elementa_questions.verification_status defaults to 'Approved'
--   2. Backfills all active 'Pending' questions to 'Approved'
--   3. Soft-deactivates (is_active = 0) existing active 'Rejected' drafts
--      so previously rejected/cancelled questions do not leak into gameplay
--   4. Marks stale approval/rejection notifications as read & dismissed
-- Target DB: chemistry_lms_staging (first) -> chemistry_lms (on promotion)
-- Note: `question_bank` is a VIEW over `elementa_questions` and updates automatically.
-- ============================================================================

-- 1. Ensure verification_status column defaults to 'Approved'
ALTER TABLE `elementa_questions`
MODIFY COLUMN `verification_status` ENUM('Pending','Approved','Rejected') NOT NULL DEFAULT 'Approved';

-- 2. Auto-publish any active Pending questions
UPDATE `elementa_questions`
SET `verification_status` = 'Approved',
    `rejection_reason` = NULL
WHERE `is_active` = 1
  AND `verification_status` = 'Pending';

-- 3. Soft-deactivate existing active Rejected questions (Option A)
UPDATE `elementa_questions`
SET `is_active` = 0
WHERE `is_active` = 1
  AND `verification_status` = 'Rejected';

-- 4. Dismiss stale Question Bank approval/rejection notifications
UPDATE `notifications`
SET `is_read` = 1,
    `is_dismissed` = 1
WHERE `event_type` IN (
    'question_pending_review',
    'pending_question',
    'question_approved',
    'question_rejected',
    'question_bulk_approved'
)
  AND `is_dismissed` = 0;
