-- ============================================================================
-- 20261206_add_student_stopped_failure_type.sql
-- Extends elementa_customer_attempts.failure_type ENUM to record voluntary
-- early-stop forfeits ('StudentStopped') and global session timeouts
-- ('GlobalTimeout') cleanly without truncating to NULL or failing strict SQL.
-- Execute against chemistry_lms_staging first before promoting to production.
-- ============================================================================

ALTER TABLE `elementa_customer_attempts`
  MODIFY COLUMN `failure_type`
  ENUM(
    'WrongElement',
    'WrongNumber',
    'WrongUnit',
    'WrongConfig',
    'WrongVerification',
    'Timeout',
    'GlobalTimeout',
    'StudentStopped',
    'Other'
  ) DEFAULT NULL;
