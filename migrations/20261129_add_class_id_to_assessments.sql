-- ============================================================================
-- MIGRATION: 20261129_add_class_id_to_assessments.sql
-- Add class_id column and foreign key to assessments table
-- Ensures assessments belong to the intended class, enabling:
-- 1. Class isolation (different sections don't leak each other's assessments)
-- 2. Teacher succession (replacing a teacher retains all class-intended assessments)
-- Target DB: chemistry_lms_staging / chemistry_lms
-- ============================================================================

-- 1. Add class_id column to assessments (after sy_id)
ALTER TABLE `assessments` 
ADD COLUMN `class_id` INT NULL AFTER `sy_id`;

-- 2. Add Foreign Key to classes table
ALTER TABLE `assessments` 
ADD CONSTRAINT `fk_assessments_class` 
FOREIGN KEY (`class_id`) REFERENCES `classes`(`class_id`) 
ON DELETE CASCADE ON UPDATE CASCADE;

-- 3. Add index for query performance
CREATE INDEX `idx_assessments_class_id` ON `assessments`(`class_id`);
