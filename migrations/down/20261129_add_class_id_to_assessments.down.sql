-- ============================================================================
-- DOWN MIGRATION: 20261129_add_class_id_to_assessments.down.sql
-- Rollback class_id column from assessments table
-- ============================================================================

ALTER TABLE `assessments` 
DROP FOREIGN KEY `fk_assessments_class`;

ALTER TABLE `assessments` 
DROP INDEX `idx_assessments_class_id`;

ALTER TABLE `assessments` 
DROP COLUMN `class_id`;
