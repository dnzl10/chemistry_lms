-- ============================================================
-- Migration: Add ON DELETE CASCADE to announcements.class_id foreign key constraint
-- Resolves ER_ROW_IS_REFERENCED_2 error when deleting classes or school years
-- ============================================================

ALTER TABLE `announcements` DROP FOREIGN KEY `announcements_ibfk_1`;
ALTER TABLE `announcements` ADD CONSTRAINT `announcements_ibfk_1` FOREIGN KEY (`class_id`) REFERENCES `classes` (`class_id`) ON DELETE CASCADE;
