-- ============================================================
-- AUDITLY DATABASE SCHEMA
-- A Web-Based Qualifying Exam Checker with Individual Assessment
-- For BS Accountancy Students of PUP Lopez Campus
-- ============================================================
-- Engine: MySQL 8.0+
-- Charset: utf8mb4 (full Unicode incl. PH names with accents)
-- ============================================================

CREATE DATABASE IF NOT EXISTS auditly_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE auditly_db;

-- ------------------------------------------------------------
-- Drop in dependency-safe order (safe to re-run during dev)
-- ------------------------------------------------------------
SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS password_reset_tokens;
DROP TABLE IF EXISTS academic_years;
DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS downloadable_reports;
DROP TABLE IF EXISTS faculty_feedback;
DROP TABLE IF EXISTS ai_faculty_reports;
DROP TABLE IF EXISTS ai_student_reports;
DROP TABLE IF EXISTS exam_results;
DROP TABLE IF EXISTS unmatched_name_flags;
DROP TABLE IF EXISTS omr_processing_logs;
DROP TABLE IF EXISTS answer_sheets;
DROP TABLE IF EXISTS questionnaires;
DROP TABLE IF EXISTS answer_keys;
DROP TABLE IF EXISTS examinations;
DROP TABLE IF EXISTS students;
DROP TABLE IF EXISTS class_sections;
DROP TABLE IF EXISTS faculty;
DROP TABLE IF EXISTS users;
SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================
-- 1. USERS, FACULTY, STUDENTS  (identity & access)
-- ============================================================

CREATE TABLE users (
  user_id        INT AUTO_INCREMENT PRIMARY KEY,
  name           VARCHAR(255) NOT NULL,
  username       VARCHAR(100) NOT NULL UNIQUE,
  email          VARCHAR(255) NULL,
  password_hash  VARCHAR(255) NOT NULL,
  role           ENUM('Admin','Faculty','StudentAssistant','Student') NOT NULL,
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_users_role (role)
) ENGINE=InnoDB;

CREATE TABLE faculty (
  faculty_id  INT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT NOT NULL UNIQUE,
  department  VARCHAR(255) NOT NULL DEFAULT 'BS Accountancy',
  CONSTRAINT fk_faculty_user FOREIGN KEY (user_id)
    REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE class_sections (
  class_id        INT AUTO_INCREMENT PRIMARY KEY,
  class_name      VARCHAR(100) NOT NULL,
  subject         VARCHAR(255) NOT NULL,
  academic_year   VARCHAR(20)  NOT NULL,  -- e.g. '2025-2026'
  year_level      VARCHAR(20)  NOT NULL,  -- 'First Year' .. 'Fourth Year'
  faculty_id      INT NOT NULL,
  is_archived     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_class_faculty FOREIGN KEY (faculty_id)
    REFERENCES faculty(faculty_id) ON DELETE RESTRICT,
  INDEX idx_class_year (academic_year, year_level)
) ENGINE=InnoDB;

CREATE TABLE students (
  student_id      INT AUTO_INCREMENT PRIMARY KEY,
  user_id         INT NOT NULL UNIQUE,
  student_number  VARCHAR(50) NOT NULL UNIQUE,
  year_level      VARCHAR(20) NOT NULL,
  class_id        INT NOT NULL,
  CONSTRAINT fk_student_user  FOREIGN KEY (user_id)  REFERENCES users(user_id)        ON DELETE CASCADE,
  CONSTRAINT fk_student_class FOREIGN KEY (class_id) REFERENCES class_sections(class_id) ON DELETE RESTRICT,
  INDEX idx_students_class (class_id)
) ENGINE=InnoDB;

-- ============================================================
-- 2. EXAMINATIONS, ANSWER KEYS, QUESTIONNAIRES
-- ============================================================

CREATE TABLE examinations (
  exam_id           INT AUTO_INCREMENT PRIMARY KEY,
  title             VARCHAR(255) NOT NULL,
  subject           VARCHAR(255) NOT NULL,
  total_items       INT NOT NULL CHECK (total_items BETWEEN 1 AND 75),
  passing_threshold FLOAT NOT NULL DEFAULT 75.0, -- final_grade >= threshold => Passed
  date_administered DATE NOT NULL,
  class_id          INT NOT NULL,
  faculty_id        INT NOT NULL,
  is_archived       BOOLEAN NOT NULL DEFAULT FALSE,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_exam_class   FOREIGN KEY (class_id)   REFERENCES class_sections(class_id) ON DELETE RESTRICT,
  CONSTRAINT fk_exam_faculty FOREIGN KEY (faculty_id) REFERENCES faculty(faculty_id)      ON DELETE RESTRICT,
  INDEX idx_exam_class (class_id),
  INDEX idx_exam_archived (is_archived)
) ENGINE=InnoDB;

CREATE TABLE answer_keys (
  answer_key_id   INT AUTO_INCREMENT PRIMARY KEY,
  exam_id         INT NOT NULL,
  item_number     INT NOT NULL,
  correct_answer  CHAR(1) NOT NULL,                 -- A,B,C,D,E
  topic_category  VARCHAR(255) NOT NULL,
  CONSTRAINT fk_ak_exam FOREIGN KEY (exam_id) REFERENCES examinations(exam_id) ON DELETE CASCADE,
  UNIQUE KEY uq_ak (exam_id, item_number),
  CONSTRAINT chk_ak_letter CHECK (correct_answer IN ('A','B','C','D','E'))
) ENGINE=InnoDB;

CREATE TABLE questionnaires (
  questionnaire_id INT AUTO_INCREMENT PRIMARY KEY,
  exam_id          INT NOT NULL,
  item_number      INT NOT NULL,
  question_text    TEXT NOT NULL,
  choice_a         TEXT         NULL,
  choice_b         TEXT         NULL,
  choice_c         TEXT         NULL,
  choice_d         TEXT         NULL,
  choice_e         TEXT         NULL,  -- only present for 5-choice questions
  correct_answer   CHAR(1)      NULL,  -- NULL until faculty fills in the key
  correct_answer_label TEXT         NULL,   -- ← add this
  difficulty           ENUM('Easy','Medium','Hard') NULL,  -- ← add this
  topic_category   VARCHAR(255) NULL,
  CONSTRAINT fk_q_exam FOREIGN KEY (exam_id) REFERENCES examinations(exam_id) ON DELETE CASCADE,
  CONSTRAINT chk_q_ca CHECK (correct_answer IN ('A','B','C','D','E') OR correct_answer IS NULL),
  UNIQUE KEY uq_q (exam_id, item_number)
) ENGINE=InnoDB;

-- ============================================================
-- 3. PROCESSING, RESULTS, REPORTS
-- ============================================================

CREATE TABLE answer_sheets (
  sheet_id            INT AUTO_INCREMENT PRIMARY KEY,
  student_id          INT NULL,                                  -- null until name match
  exam_id             INT NOT NULL,
  image_path          VARCHAR(500) NOT NULL,                     -- Firebase / local URL
  is_processed        BOOLEAN NOT NULL DEFAULT FALSE,
  is_valid            BOOLEAN NOT NULL DEFAULT FALSE,
  ocr_extracted_name  VARCHAR(255) NULL,
  name_match_status   ENUM('pending','matched','unmatched') NOT NULL DEFAULT 'pending',
  uploaded_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sheet_student FOREIGN KEY (student_id) REFERENCES students(student_id)   ON DELETE SET NULL,
  CONSTRAINT fk_sheet_exam    FOREIGN KEY (exam_id)    REFERENCES examinations(exam_id) ON DELETE CASCADE,
  INDEX idx_sheets_exam (exam_id),
  INDEX idx_sheets_match (name_match_status)
) ENGINE=InnoDB;

CREATE TABLE omr_processing_logs (
  log_id              INT AUTO_INCREMENT PRIMARY KEY,
  sheet_id            INT NOT NULL,
  extracted_answers   JSON NULL,                                 -- [{item:1,answer:'A'},...]
  processed_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  processing_status   ENUM('success','failed','partial') NOT NULL,
  error_message       TEXT NULL,
  CONSTRAINT fk_log_sheet FOREIGN KEY (sheet_id) REFERENCES answer_sheets(sheet_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE unmatched_name_flags (
  flag_id              INT AUTO_INCREMENT PRIMARY KEY,
  sheet_id             INT NOT NULL,
  extracted_name       VARCHAR(255) NULL,
  is_resolved          BOOLEAN NOT NULL DEFAULT FALSE,
  confirmed_student_id INT NULL,
  resolved_at          DATETIME NULL,
  created_at           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_flag_sheet   FOREIGN KEY (sheet_id)             REFERENCES answer_sheets(sheet_id) ON DELETE CASCADE,
  CONSTRAINT fk_flag_student FOREIGN KEY (confirmed_student_id) REFERENCES students(student_id)    ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE exam_results (
  result_id              INT AUTO_INCREMENT PRIMARY KEY,
  student_id             INT NOT NULL,
  exam_id                INT NOT NULL,
  sheet_id               INT NOT NULL,
  raw_score              INT NOT NULL,
  final_grade            FLOAT NOT NULL,
  pass_fail_status       ENUM('Passed','Failed') NOT NULL,
  extracted_answers      JSON NOT NULL,
  pass_fail_determined   BOOLEAN NOT NULL DEFAULT FALSE,
  pass_fail_determined_at DATETIME NULL,
  computed_at            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_res_student FOREIGN KEY (student_id) REFERENCES students(student_id)       ON DELETE CASCADE,
  CONSTRAINT fk_res_exam    FOREIGN KEY (exam_id)    REFERENCES examinations(exam_id)     ON DELETE CASCADE,
  CONSTRAINT fk_res_sheet   FOREIGN KEY (sheet_id)   REFERENCES answer_sheets(sheet_id)   ON DELETE CASCADE,
  UNIQUE KEY uq_res (student_id, exam_id),
  INDEX idx_res_exam (exam_id)
) ENGINE=InnoDB;

CREATE TABLE ai_student_reports (
  report_id                  INT AUTO_INCREMENT PRIMARY KEY,
  student_id                 INT NOT NULL,
  exam_id                    INT NOT NULL,
  result_id                  INT NOT NULL,
  strength_weakness_summary  TEXT NULL,
  topic_evaluation           JSON NULL,        -- [{topic,score,level}]
  improvement_suggestions    TEXT NULL,
  generated_at               DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_aisr_student FOREIGN KEY (student_id) REFERENCES students(student_id)    ON DELETE CASCADE,
  CONSTRAINT fk_aisr_exam    FOREIGN KEY (exam_id)    REFERENCES examinations(exam_id) ON DELETE CASCADE,
  CONSTRAINT fk_aisr_result  FOREIGN KEY (result_id)  REFERENCES exam_results(result_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE ai_faculty_reports (
  report_id                INT AUTO_INCREMENT PRIMARY KEY,
  exam_id                  INT NOT NULL UNIQUE,
  passing_rate             FLOAT NULL,
  highest_score            FLOAT NULL,
  lowest_score             FLOAT NULL,
  subject_difficulty_ranking JSON NULL,
  class_year_level_summary  JSON NULL,
  top_students_per_year     JSON NULL,
  item_difficulty_index     JSON NULL,
  error_frequency           JSON NULL,
  topic_error_patterns      JSON NULL,
  graph_explanations        JSON NULL,
  generated_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_aifr_exam FOREIGN KEY (exam_id) REFERENCES examinations(exam_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE faculty_feedback (
  feedback_id    INT AUTO_INCREMENT PRIMARY KEY,
  student_id     INT NOT NULL,
  exam_id        INT NOT NULL,
  faculty_id     INT NOT NULL,
  ai_report_id   INT NOT NULL,
  feedback_text  TEXT NOT NULL,
  issued_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_fb_student FOREIGN KEY (student_id)   REFERENCES students(student_id)         ON DELETE CASCADE,
  CONSTRAINT fk_fb_exam    FOREIGN KEY (exam_id)      REFERENCES examinations(exam_id)       ON DELETE CASCADE,
  CONSTRAINT fk_fb_faculty FOREIGN KEY (faculty_id)   REFERENCES faculty(faculty_id)         ON DELETE RESTRICT,
  CONSTRAINT fk_fb_ai      FOREIGN KEY (ai_report_id) REFERENCES ai_student_reports(report_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE password_reset_tokens (
  token_id    INT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT NOT NULL,
  token       VARCHAR(64) NOT NULL UNIQUE,
  expires_at  DATETIME NOT NULL,
  used        BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_prt_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  INDEX idx_prt_token (token)
) ENGINE=InnoDB;

CREATE TABLE academic_years (
  academic_year_id INT AUTO_INCREMENT PRIMARY KEY,
  year_label       VARCHAR(20) NOT NULL UNIQUE,
  start_date       DATE NOT NULL,
  end_date         DATE NOT NULL,
  is_active        BOOLEAN NOT NULL DEFAULT FALSE,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE notifications (
  notification_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id         INT NOT NULL,
  title           VARCHAR(255) NOT NULL,
  message         TEXT NOT NULL,
  type            ENUM('result','feedback','system') NOT NULL DEFAULT 'system',
  is_read         BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  INDEX idx_notif_user (user_id)
) ENGINE=InnoDB;

CREATE TABLE downloadable_reports (
  report_id     INT AUTO_INCREMENT PRIMARY KEY,
  exam_id       INT NOT NULL,
  report_type   ENUM('ScoreSheet','ItemAnalysis') NOT NULL,
  file_format   ENUM('Excel','PDF') NOT NULL,
  file_path     VARCHAR(500) NOT NULL,
  generated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_dr_exam FOREIGN KEY (exam_id) REFERENCES examinations(exam_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- SEED DATA  (safe demo content for development & defense demo)
-- Default password for ALL seeded users: "auditly123"
-- bcrypt hash below was generated with cost=10
-- ============================================================

-- bcrypt hash for "auditly123"
SET @pw_hash := '$2b$10$ywVYQqDRfdwSsQxHw7FewO9nwvWfKU9agl6YSpFNI0JSrIVjRzfjG';

-- Admin user (username: admin, password: auditly123)
INSERT INTO users (name, username, email, password_hash, role)
VALUES ('System Admin', 'admin', 'admin@auditly.edu.ph', @pw_hash, 'Admin');

-- Default active academic year
INSERT INTO academic_years (year_label, start_date, end_date, is_active)
VALUES ('2025-2026', '2025-06-01', '2026-05-31', TRUE);

-- Faculty user
INSERT INTO users (name, username, email, password_hash, role)
VALUES ('Prof. Ana Reyes', 'ana.reyes', 'ana.reyes@pup.edu.ph', @pw_hash, 'Faculty');
SET @ana_uid := LAST_INSERT_ID();
INSERT INTO faculty (user_id, department) VALUES (@ana_uid, 'BS Accountancy');
SET @ana_fid := LAST_INSERT_ID();

-- Class
INSERT INTO class_sections (class_name, subject, academic_year, year_level, faculty_id)
VALUES ('BSA 3-A', 'Auditing Theory', '2025-2026', 'Third Year', @ana_fid);
SET @class_id := LAST_INSERT_ID();

-- Sample students
INSERT INTO users (name, username, password_hash, role) VALUES
  ('Maria Santos',   '2021-0001', @pw_hash, 'Student'),
  ('Juan Dela Cruz', '2021-0045', @pw_hash, 'Student'),
  ('Carlo Lim',      '2021-0078', @pw_hash, 'Student');

INSERT INTO students (user_id, student_number, year_level, class_id)
SELECT user_id, username, 'Third Year', @class_id
FROM users WHERE role='Student' AND username IN ('2021-0001','2021-0045','2021-0078');

-- Sample examination 
INSERT INTO examinations (title, subject, total_items, passing_threshold, date_administered, class_id, faculty_id)
VALUES ('Qualifying Exam 2026', 'Auditing Theory', 10, 75.0, CURDATE(), @class_id, @ana_fid);
SET @exam_id := LAST_INSERT_ID();

-- Tiny answer key (10 items so the sample data is meaningful)
INSERT INTO answer_keys (exam_id, item_number, correct_answer, topic_category) VALUES
  (@exam_id,  1, 'A', 'Auditing Standards'),
  (@exam_id,  2, 'C', 'Auditing Standards'),
  (@exam_id,  3, 'B', 'Internal Controls'),
  (@exam_id,  4, 'D', 'Internal Controls'),
  (@exam_id,  5, 'A', 'Risk Assessment'),
  (@exam_id,  6, 'C', 'Risk Assessment'),
  (@exam_id,  7, 'B', 'Audit Evidence'),
  (@exam_id,  8, 'A', 'Audit Evidence'),
  (@exam_id,  9, 'D', 'Audit Reporting'),
  (@exam_id, 10, 'C', 'Audit Reporting');
