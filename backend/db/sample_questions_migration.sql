-- Migration: Sample Questions support
-- Purpose: Add questions.question_type so a question can be flagged as a
--          'sample' (practice) question instead of a 'normal' exam question.
-- Safe to run more than once: the column is only added when it is missing.
-- Existing rows are backfilled to 'normal' by the column default.

START TRANSACTION;

SET @exist_question_type := (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'questions' AND column_name = 'question_type');
SET @query_question_type := IF(@exist_question_type = 0, 'ALTER TABLE questions ADD COLUMN question_type varchar(10) NOT NULL DEFAULT ''normal'' AFTER difficulty', 'SELECT 1');
PREPARE stmt FROM @query_question_type;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

COMMIT;
