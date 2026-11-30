-- =============================================================================
-- Migration: 20261130_fix_elementa_student_grades_multipoint.sql
-- Target Database: chemistry_lms_staging (and chemistry_lms on promotion)
-- Purpose: Fix elementa_student_grades view so that points_possible reflects
--          actual question points (custom_points / points) rather than assuming
--          every question is 1 point (COUNT(attempt_id)). Also caps grade_percent
--          at 100.00 to prevent overflow scores (>100%) on multi-point questions.
-- =============================================================================

CREATE OR REPLACE VIEW `elementa_student_grades` AS
SELECT
    `s`.`session_id` AS `session_id`,
    `s`.`class_id` AS `class_id`,
    `s`.`sy_id` AS `sy_id`,
    `s`.`assessment_id` AS `assessment_id`,
    (CASE `r`.`player_number` WHEN 1 THEN `s`.`student_id_p1` ELSE `s`.`student_id_p2` END) AS `student_id`,
    `r`.`player_number` AS `player_number`,
    `r`.`level_number` AS `assessment_number`,
    `r`.`level_topic` AS `level_topic`,
    `s`.`play_mode` AS `play_mode`,
    `r`.`run_status` AS `run_status`,
    COUNT(`a`.`attempt_id`) AS `questions_attempted`,
    SUM((CASE WHEN (`a`.`is_correct` = 1) THEN 1 ELSE 0 END)) AS `correct_answers`,
    COALESCE(SUM(`a`.`points_awarded`), 0) AS `points_earned`,
    (CASE 
        WHEN COUNT(`a`.`attempt_id`) = 0 THEN 0 
        ELSE COALESCE(SUM(CASE WHEN `a`.`attempt_id` IS NOT NULL THEN COALESCE(`eaq`.`custom_points`, `eq`.`points`, 1) ELSE 0 END), COUNT(`a`.`attempt_id`)) 
    END) AS `points_possible`,
    (CASE 
        WHEN COUNT(`a`.`attempt_id`) = 0 THEN NULL
        ELSE LEAST(100.00, ROUND(((COALESCE(SUM(`a`.`points_awarded`), 0) / NULLIF(COALESCE(SUM(CASE WHEN `a`.`attempt_id` IS NOT NULL THEN COALESCE(`eaq`.`custom_points`, `eq`.`points`, 1) ELSE 0 END), COUNT(`a`.`attempt_id`)), 0)) * 100), 2))
    END) AS `grade_percent`,
    ROUND(AVG(`a`.`response_time_s`), 2) AS `avg_response_time_s`,
    SUM((CASE WHEN (`a`.`is_timeout` = 1) THEN 1 ELSE 0 END)) AS `timeouts`,
    `r`.`started_at` AS `started_at`,
    `r`.`ended_at` AS `ended_at`
FROM (`elementa_level_runs` `r`
JOIN `elementa_game_sessions` `s` ON (`s`.`session_id` = `r`.`session_id`))
LEFT JOIN `elementa_customer_attempts` `a` ON (`a`.`run_id` = `r`.`run_id`)
LEFT JOIN `elementa_assessment_questions` `eaq` ON (`eaq`.`assessment_id` = `s`.`assessment_id` AND `eaq`.`question_id` = `a`.`question_id`)
LEFT JOIN `elementa_questions` `eq` ON (`eq`.`question_id` = `a`.`question_id`)
GROUP BY
    `s`.`session_id`,
    `s`.`class_id`,
    `s`.`sy_id`,
    `s`.`assessment_id`,
    (CASE `r`.`player_number` WHEN 1 THEN `s`.`student_id_p1` ELSE `s`.`student_id_p2` END),
    `r`.`player_number`,
    `r`.`level_number`,
    `r`.`level_topic`,
    `s`.`play_mode`,
    `r`.`run_status`,
    `r`.`started_at`,
    `r`.`ended_at`;
