-- Migration Down: 20261130_add_gradebook_weights_to_school_years_down.sql
-- Description: Reverts institutional grading weights columns from `school_years`

ALTER TABLE `school_years`
  DROP COLUMN IF EXISTS `weight_asmt`,
  DROP COLUMN IF EXISTS `weight_asgn`,
  DROP COLUMN IF EXISTS `weight_forum`,
  DROP COLUMN IF EXISTS `weight_sim`,
  DROP COLUMN IF EXISTS `weight_syllabus`,
  DROP COLUMN IF EXISTS `weight_lms`,
  DROP COLUMN IF EXISTS `weight_att`,
  DROP COLUMN IF EXISTS `weight_q1`,
  DROP COLUMN IF EXISTS `weight_q2`,
  DROP COLUMN IF EXISTS `weight_q3`,
  DROP COLUMN IF EXISTS `weight_q4`;
