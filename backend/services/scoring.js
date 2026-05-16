/**
 * services/scoring.js
 * Pure scoring logic — comparing OMR answers to the answer key,
 * computing raw_score, final_grade, and pass/fail.
 *
 * Final grade formula used here is the conventional percentage:
 *    final_grade = (raw_score / total_items) * 100
 *
 * The pass/fail threshold is whatever the faculty set on the exam
 * (default 75.0). Adjust this file if your university uses a custom
 * BSA Base grading formula.
 */
const pool = require('../db/pool');

async function scoreSheet({ sheetId, examId, studentId, answers }) {
  // load answer key
  const [keyRows] = await pool.query(
    'SELECT item_number, correct_answer, topic_category FROM answer_keys WHERE exam_id = ?',
    [examId]
  );
  if (keyRows.length === 0)
    throw new Error('Answer key not configured for this exam');

  const keyMap = new Map(keyRows.map((k) => [k.item_number, k.correct_answer]));
  const total = keyRows.length;

  let raw = 0;
  for (const a of answers) {
    if (keyMap.get(a.item) === a.answer) raw += 1;
  }

  const finalGrade = +((raw / total) * 100).toFixed(2);

  const [exam] = await pool.query(
    'SELECT passing_threshold FROM examinations WHERE exam_id = ?',
    [examId]
  );
  const threshold = exam[0]?.passing_threshold ?? 75.0;
  const passFail = finalGrade >= threshold ? 'Passed' : 'Failed';

  // Upsert the result row.
  const [r] = await pool.query(
    `INSERT INTO exam_results
       (student_id, exam_id, sheet_id, raw_score, final_grade,
        pass_fail_status, extracted_answers, pass_fail_determined, pass_fail_determined_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, TRUE, NOW())
     ON DUPLICATE KEY UPDATE
        sheet_id = VALUES(sheet_id),
        raw_score = VALUES(raw_score),
        final_grade = VALUES(final_grade),
        pass_fail_status = VALUES(pass_fail_status),
        extracted_answers = VALUES(extracted_answers),
        pass_fail_determined = TRUE,
        pass_fail_determined_at = NOW(),
        computed_at = NOW()`,
    [studentId, examId, sheetId, raw, finalGrade, passFail, JSON.stringify(answers)]
  );

  // Pull back the row id (insert OR update both go through ROW_COUNT)
  const [resRow] = await pool.query(
    'SELECT result_id FROM exam_results WHERE student_id = ? AND exam_id = ?',
    [studentId, examId]
  );

  return {
    result_id: resRow[0].result_id,
    raw_score: raw,
    total_items: total,
    final_grade: finalGrade,
    pass_fail_status: passFail,
  };
}

module.exports = { scoreSheet };
