-- Migration 001: Add choice columns and correct_answer to questionnaires table
-- Run once against an existing auditly_db database (fresh installs use schema.sql directly).

ALTER TABLE questionnaires
  MODIFY  COLUMN topic_category  VARCHAR(255) NULL,
  ADD     COLUMN choice_a        TEXT         NULL  AFTER question_text,
  ADD     COLUMN choice_b        TEXT         NULL  AFTER choice_a,
  ADD     COLUMN choice_c        TEXT         NULL  AFTER choice_b,
  ADD     COLUMN choice_d        TEXT         NULL  AFTER choice_c,
  ADD     COLUMN choice_e        TEXT         NULL  AFTER choice_d,
  ADD     COLUMN correct_answer  CHAR(1)      NULL  AFTER choice_e,
  ADD CONSTRAINT chk_q_ca CHECK (correct_answer IN ('A','B','C','D','E') OR correct_answer IS NULL);
