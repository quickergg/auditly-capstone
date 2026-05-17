/**
 * /api/results — exam results, AI reports, analytics
 *
 *   GET   /api/results/exam/:examId               Faculty (all results for an exam)
 *   GET   /api/results/exam/:examId/analytics     Faculty (faculty-side AI report; auto-generates)
 *   POST  /api/results/exam/:examId/regenerate    Faculty (force-regenerate analytics)
 *   GET   /api/results/student/:resultId          Faculty (single result + AI student report)
 *   GET   /api/results/me                         Student (my results)
 *   GET   /api/results/me/:resultId               Student (full detail incl. AI summary)
 *   POST  /api/results/:resultId/feedback         Faculty (issue faculty feedback to student)
 */
const express = require('express');
const pool = require('../db/pool');
const { authRequired, requireRole } = require('../middleware/auth');
const { generateFacultyReport } = require('../services/aiReports');

const router = express.Router();
router.use(authRequired);

// ---------- Faculty ----------
router.get('/exam/:examId', requireRole('Faculty'), async (req, res) => {
  const examId = Number(req.params.examId);
  const own = await assertOwnExam(examId, req.user.subId);
  if (!own) return res.status(404).json({ error: 'Exam not found' });

  const [rows] = await pool.query(
    `SELECT r.result_id, r.student_id, r.raw_score, r.final_grade, r.pass_fail_status, r.computed_at,
            u.name AS student_name, s.student_number, s.year_level
     FROM exam_results r
     JOIN students s ON s.student_id = r.student_id
     JOIN users u ON u.user_id = s.user_id
     WHERE r.exam_id = ?
     ORDER BY r.final_grade DESC`,
    [examId]
  );
  res.json({ results: rows });
});

router.get('/exam/:examId/analytics', requireRole('Faculty'), async (req, res) => {
  const examId = Number(req.params.examId);
  if (!(await assertOwnExam(examId, req.user.subId)))
    return res.status(404).json({ error: 'Exam not found' });

  const [existing] = await pool.query('SELECT * FROM ai_faculty_reports WHERE exam_id = ?', [examId]);
  if (!existing[0]) {
    await generateFacultyReport(examId);
    const [r] = await pool.query('SELECT * FROM ai_faculty_reports WHERE exam_id = ?', [examId]);
    return res.json({ analytics: r[0] || null });
  }
  res.json({ analytics: existing[0] });
});

router.post('/exam/:examId/regenerate', requireRole('Faculty'), async (req, res) => {
  const examId = Number(req.params.examId);
  if (!(await assertOwnExam(examId, req.user.subId)))
    return res.status(404).json({ error: 'Exam not found' });
  await generateFacultyReport(examId);
  const [r] = await pool.query('SELECT * FROM ai_faculty_reports WHERE exam_id = ?', [examId]);
  res.json({ analytics: r[0] });
});

router.get('/student/:resultId', requireRole('Faculty'), async (req, res) => {
  const [rows] = await pool.query(
    `SELECT r.*, e.faculty_id, e.title AS exam_title, e.subject, e.total_items,
            u.name AS student_name, s.student_number
     FROM exam_results r
     JOIN examinations e ON e.exam_id = r.exam_id
     JOIN students s ON s.student_id = r.student_id
     JOIN users u ON u.user_id = s.user_id
     WHERE r.result_id = ?`,
    [req.params.resultId]
  );
  const result = rows[0];
  if (!result) return res.status(404).json({ error: 'Result not found' });
  if (result.faculty_id !== req.user.subId) return res.status(403).json({ error: 'Forbidden' });

  const [ai] = await pool.query(
    'SELECT * FROM ai_student_reports WHERE result_id = ? ORDER BY generated_at DESC LIMIT 1',
    [result.result_id]
  );
  const [fb] = await pool.query(
    'SELECT * FROM faculty_feedback WHERE student_id = ? AND exam_id = ? ORDER BY issued_at DESC LIMIT 1',
    [result.student_id, result.exam_id]
  );
  res.json({ result, ai_report: ai[0] || null, feedback: fb[0] || null });
});

router.post('/:resultId/feedback', requireRole('Faculty'), async (req, res) => {
  const { feedback_text } = req.body || {};
  if (!feedback_text || !feedback_text.trim())
    return res.status(400).json({ error: 'feedback_text required' });

  const [rows] = await pool.query(
    `SELECT r.student_id, r.exam_id, e.faculty_id, e.title AS exam_title,
            s.user_id AS student_user_id
     FROM exam_results r
     JOIN examinations e ON e.exam_id = r.exam_id
     JOIN students s ON s.student_id = r.student_id
     WHERE r.result_id = ?`,
    [req.params.resultId]
  );
  const r = rows[0];
  if (!r) return res.status(404).json({ error: 'Result not found' });
  if (r.faculty_id !== req.user.subId) return res.status(403).json({ error: 'Forbidden' });

  const [ai] = await pool.query(
    'SELECT report_id FROM ai_student_reports WHERE result_id = ? ORDER BY generated_at DESC LIMIT 1',
    [req.params.resultId]
  );
  if (!ai[0]) return res.status(400).json({ error: 'AI report not generated yet' });

  await pool.query(
    `INSERT INTO faculty_feedback (student_id, exam_id, faculty_id, ai_report_id, feedback_text)
     VALUES (?, ?, ?, ?, ?)`,
    [r.student_id, r.exam_id, req.user.subId, ai[0].report_id, feedback_text.trim()]
  );

  await pool.query(
    `INSERT INTO notifications (user_id, title, message, type) VALUES (?, 'New Feedback from Faculty', ?, 'feedback')`,
    [r.student_user_id, r.exam_title]
  );

  res.status(201).json({ issued: true });
});

// ---------- Student ----------
router.get('/me', requireRole('Student'), async (req, res) => {
  const [rows] = await pool.query(
    `SELECT r.result_id, r.raw_score, r.final_grade, r.pass_fail_status, r.computed_at,
            e.title, e.subject, e.total_items, e.passing_threshold, e.date_administered
     FROM exam_results r
     JOIN examinations e ON e.exam_id = r.exam_id
     WHERE r.student_id = ?
     ORDER BY r.computed_at DESC`,
    [req.user.subId]
  );
  res.json({ results: rows });
});

router.get('/me/:resultId', requireRole('Student'), async (req, res) => {
  const [rows] = await pool.query(
    `SELECT r.*, e.title, e.subject, e.total_items, e.passing_threshold
     FROM exam_results r
     JOIN examinations e ON e.exam_id = r.exam_id
     WHERE r.result_id = ? AND r.student_id = ?`,
    [req.params.resultId, req.user.subId]
  );
  const result = rows[0];
  if (!result) return res.status(404).json({ error: 'Not found' });

  const [ai] = await pool.query(
    'SELECT strength_weakness_summary, topic_evaluation, improvement_suggestions, generated_at FROM ai_student_reports WHERE result_id = ? ORDER BY generated_at DESC LIMIT 1',
    [result.result_id]
  );
  const [fb] = await pool.query(
    `SELECT ff.feedback_text, ff.issued_at, u.name AS faculty_name
     FROM faculty_feedback ff
     JOIN faculty f ON f.faculty_id = ff.faculty_id
     JOIN users u ON u.user_id = f.user_id
     WHERE ff.student_id = ? AND ff.exam_id = ? ORDER BY ff.issued_at DESC LIMIT 1`,
    [req.user.subId, result.exam_id]
  );

  // SECURITY: Strip raw extracted_answers — students see only summary, not the
  // exam content itself. Required by the research scope.
  delete result.extracted_answers;

  res.json({
    result,
    ai_report: ai[0] || null,
    feedback:  fb[0] || null,
  });
});

// ---------- helpers ----------
async function assertOwnExam(examId, facultyId) {
  const [r] = await pool.query(
    'SELECT exam_id FROM examinations WHERE exam_id = ? AND faculty_id = ?',
    [examId, facultyId]
  );
  return !!r[0];
}

module.exports = router;
