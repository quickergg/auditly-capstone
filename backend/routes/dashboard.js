/**
 * /api/dashboard — summary stats for the Faculty + Student dashboards.
 *
 *   GET /api/dashboard/faculty   Faculty
 *   GET /api/dashboard/student   Student
 */
const express = require('express');
const pool = require('../db/pool');
const { authRequired, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(authRequired);

router.get('/faculty', requireRole('Faculty'), async (req, res) => {
  const fid = req.user.subId;
  const [[counts]] = await pool.query(
    `SELECT
        (SELECT COUNT(*) FROM students s
            JOIN class_sections c ON c.class_id = s.class_id WHERE c.faculty_id = ?) AS total_students,
        (SELECT COUNT(*) FROM class_sections c WHERE c.faculty_id = ?) AS active_classes,
        (SELECT COUNT(*) FROM examinations e WHERE e.faculty_id = ? AND e.is_archived = FALSE) AS active_exams,
        (SELECT COUNT(*) FROM unmatched_name_flags f
            JOIN answer_sheets s ON s.sheet_id = f.sheet_id
            JOIN examinations e ON e.exam_id = s.exam_id
            WHERE e.faculty_id = ? AND f.is_resolved = FALSE) AS pending_reviews`,
    [fid, fid, fid, fid]
  );

  const [[passRate]] = await pool.query(
    `SELECT
        ROUND(SUM(CASE WHEN r.pass_fail_status='Passed' THEN 1 ELSE 0 END) /
              NULLIF(COUNT(*), 0) * 100, 1) AS overall_pass_rate
     FROM exam_results r
     JOIN examinations e ON e.exam_id = r.exam_id
     WHERE e.faculty_id = ?`,
    [fid]
  );

  const [yearLevel] = await pool.query(
    `SELECT s.year_level,
            ROUND(AVG(r.final_grade), 1) AS avg_grade,
            COUNT(*) AS n
     FROM exam_results r
     JOIN students s ON s.student_id = r.student_id
     JOIN examinations e ON e.exam_id = r.exam_id
     WHERE e.faculty_id = ?
     GROUP BY s.year_level
     ORDER BY FIELD(s.year_level,'First Year','Second Year','Third Year','Fourth Year')`,
    [fid]
  );

  const [topStudents] = await pool.query(
    `SELECT u.name, s.year_level, ROUND(AVG(r.final_grade), 1) AS avg_grade
     FROM exam_results r
     JOIN students s ON s.student_id = r.student_id
     JOIN users u ON u.user_id = s.user_id
     JOIN examinations e ON e.exam_id = r.exam_id
     WHERE e.faculty_id = ?
     GROUP BY s.student_id, u.name, s.year_level
     ORDER BY avg_grade DESC
     LIMIT 5`,
    [fid]
  );

  const [recentExams] = await pool.query(
    `SELECT e.exam_id, e.title, e.subject, e.date_administered, c.year_level,
            ROUND(AVG(r.final_grade), 1) AS avg_score,
            COUNT(r.result_id) AS submitted,
            (SELECT COUNT(*) FROM students st WHERE st.class_id = e.class_id) AS class_size
     FROM examinations e
     JOIN class_sections c ON c.class_id = e.class_id
     LEFT JOIN exam_results r ON r.exam_id = e.exam_id
     WHERE e.faculty_id = ?
     GROUP BY e.exam_id
     ORDER BY e.date_administered DESC LIMIT 6`,
    [fid]
  );

  const [topicDifficulty] = await pool.query(
    `SELECT ak.topic_category AS topic,
            ROUND(SUM(CASE WHEN JSON_UNQUOTE(JSON_EXTRACT(r.extracted_answers,
                  CONCAT('$[', n.idx, '].answer'))) = ak.correct_answer THEN 0 ELSE 1 END) /
            NULLIF(COUNT(*), 0) * 100, 1) AS error_rate
     FROM exam_results r
     JOIN examinations e ON e.exam_id = r.exam_id
     JOIN answer_keys ak ON ak.exam_id = r.exam_id
     JOIN (
        SELECT 0 idx UNION SELECT 1 UNION SELECT 2 UNION SELECT 3 UNION SELECT 4
        UNION SELECT 5 UNION SELECT 6 UNION SELECT 7 UNION SELECT 8 UNION SELECT 9
     ) n ON n.idx = ak.item_number - 1
     WHERE e.faculty_id = ?
     GROUP BY ak.topic_category
     ORDER BY error_rate DESC
     LIMIT 5`,
    [fid]
  );

  res.json({
    counts: { ...counts, overall_pass_rate: passRate.overall_pass_rate },
    year_level_performance: yearLevel,
    top_students: topStudents,
    recent_exams: recentExams,
    topic_difficulty: topicDifficulty,
  });
});

router.get('/student', requireRole('Student'), async (req, res) => {
  const sid = req.user.subId;
  const [[summary]] = await pool.query(
    `SELECT COUNT(*) AS total_exams,
            ROUND(AVG(final_grade), 1) AS avg_score,
            SUM(CASE WHEN pass_fail_status='Passed' THEN 1 ELSE 0 END) AS passed,
            SUM(CASE WHEN pass_fail_status='Failed' THEN 1 ELSE 0 END) AS failed
     FROM exam_results WHERE student_id = ?`,
    [sid]
  );
  const [latest] = await pool.query(
    `SELECT r.*, e.title, e.subject, e.total_items, e.passing_threshold
     FROM exam_results r JOIN examinations e ON e.exam_id = r.exam_id
     WHERE r.student_id = ? ORDER BY r.computed_at DESC LIMIT 1`,
    [sid]
  );

  let latestAi = null, latestFb = null;
  if (latest[0]) {
    const [ai] = await pool.query(
      'SELECT * FROM ai_student_reports WHERE result_id = ? ORDER BY generated_at DESC LIMIT 1',
      [latest[0].result_id]
    );
    latestAi = ai[0] || null;
    const [fb] = await pool.query(
      'SELECT feedback_text, issued_at FROM faculty_feedback WHERE student_id = ? AND exam_id = ? ORDER BY issued_at DESC LIMIT 1',
      [sid, latest[0].exam_id]
    );
    latestFb = fb[0] || null;
    delete latest[0].extracted_answers;
  }

  res.json({
    summary,
    latest_result: latest[0] || null,
    latest_ai_report: latestAi,
    latest_feedback: latestFb,
  });
});

module.exports = router;
