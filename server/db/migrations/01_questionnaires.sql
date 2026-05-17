ALTER TABLE questionnaires
  ADD COLUMN correct_answer_label TEXT NULL AFTER correct_answer,
  ADD COLUMN difficulty ENUM('Easy','Medium','Hard') NULL AFTER correct_answer_label;
