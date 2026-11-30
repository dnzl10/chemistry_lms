-- Migration: 20261130_add_gradebook_weights_to_school_years.sql
-- Description: Extends `school_years` with institutional grading weights (DepEd 5-pillar + attendance)
-- Target Database: chemistry_lms_staging (and chemistry_lms on promotion)

ALTER TABLE `school_years`
  ADD COLUMN IF NOT EXISTS `weight_asmt` DECIMAL(5,2) NOT NULL DEFAULT 30.00 AFTER `passing_threshold`,
  ADD COLUMN IF NOT EXISTS `weight_asgn` DECIMAL(5,2) NOT NULL DEFAULT 30.00 AFTER `weight_asmt`,
  ADD COLUMN IF NOT EXISTS `weight_forum` DECIMAL(5,2) NOT NULL DEFAULT 10.00 AFTER `weight_asgn`,
  ADD COLUMN IF NOT EXISTS `weight_sim` DECIMAL(5,2) NOT NULL DEFAULT 20.00 AFTER `weight_forum`,
  ADD COLUMN IF NOT EXISTS `weight_syllabus` DECIMAL(5,2) NOT NULL DEFAULT 10.00 AFTER `weight_sim`,
  ADD COLUMN IF NOT EXISTS `weight_lms` DECIMAL(5,2) NOT NULL DEFAULT 80.00 AFTER `weight_syllabus`,
  ADD COLUMN IF NOT EXISTS `weight_att` DECIMAL(5,2) NOT NULL DEFAULT 20.00 AFTER `weight_lms`,
  ADD COLUMN IF NOT EXISTS `weight_q1` DECIMAL(5,2) NOT NULL DEFAULT 50.00 AFTER `weight_att`,
  ADD COLUMN IF NOT EXISTS `weight_q2` DECIMAL(5,2) NOT NULL DEFAULT 50.00 AFTER `weight_q1`,
  ADD COLUMN IF NOT EXISTS `weight_q3` DECIMAL(5,2) NOT NULL DEFAULT 50.00 AFTER `weight_q2`,
  ADD COLUMN IF NOT EXISTS `weight_q4` DECIMAL(5,2) NOT NULL DEFAULT 50.00 AFTER `weight_q3`;
