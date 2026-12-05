-- ============================================================================
-- ROLLBACK MIGRATION: 20261205_auto_publish_question_bank.down.sql
-- Restores schema default on elementa_questions.verification_status to 'Pending'.
-- Note: Data backfill of previously Pending/Rejected rows and dismissed
-- notifications is non-destructive (no rows deleted) and not automatically
-- reverted to avoid breaking live assessments created after migration.
-- ============================================================================

ALTER TABLE `elementa_questions`
MODIFY COLUMN `verification_status` ENUM('Pending','Approved','Rejected') NOT NULL DEFAULT 'Pending';
