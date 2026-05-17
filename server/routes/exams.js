/**
 * /api/exams — examination CRUD + answer key configuration
 *
 *   GET    /api/exams                               Faculty (own exams) | Student (their class)
 *   POST   /api/exams                               Faculty
 *   GET    /api/exams/:id                           Faculty
 *   PUT    /api/exams/:id                           Faculty  (update metadata)
 *   DELETE /api/exams/:id                           Faculty  (guard: no processed sheets)
 *   GET    /api/exams/:id/answer-key                Faculty
 *   PUT    /api/exams/:id/answer-key                Faculty  (replaces full key)
 *   POST   /api/exams/:id/archive                   Faculty
 */
const express = require('express');
const pool = require('../db/pool');
const { authRequired, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(authRequired);

router.get('/', async (req, res) => {
  if (req.user.role === 'Faculty') {
    const [rows] = await pool.query(
      `SELECT e.*, c.class_name, c.year_level
       FROM examinations e
       JOIN class_sections c ON c.class_id = e.class_id
       WHERE e.faculty_id = ?
       ORDER BY e.date_administered DESC, e.exam_id DESC`,
      [req.user.subId]
    );
    return res.json({ exams: rows });
  }
  // Student — only exams from their class
  const [s] = await pool.query('SELECT class_id FROM students WHERE student_id = ?', [req.user.subId]);
  if (!s[0]) return res.json({ exams: [] });
  const [rows] = await pool.query(
    `SELECT e.exam_id, e.title, e.subject, e.total_items, e.date_administered
     FROM examinations e WHERE e.class_id = ? ORDER BY e.date_administered DESC`,
    [s[0].class_id]
  );
  res.json({ exams: rows });
});

router.post('/', requireRole('Faculty'), async (req, res) => {
  const { title, subject, total_items, passing_threshold, date_administered, class_id } = req.body || {};
  if (!title || !subject || !total_items || !date_administered || !class_id)
    return res.status(400).json({ error: 'Missing required fields' });

  const [own] = await pool.query(
    'SELECT class_id FROM class_sections WHERE class_id = ? AND faculty_id = ?',
    [class_id, req.user.subId]
  );
  if (!own[0]) return res.status(404).json({ error: 'Class not found' });

  const [r] = await pool.query(
    `INSERT INTO examinations
       (title, subject, total_items, passing_threshold, date_administered, class_id, faculty_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [title, subject, total_items, passing_threshold ?? 75.0, date_administered, class_id, req.user.subId]
  );
  res.status(201).json({ exam_id: r.insertId });
});

router.get('/:id', async (req, res) => {
  const [rows] = await pool.query(
    `SELECT e.*, c.class_name, c.year_level, c.subject AS class_subject
     FROM examinations e
     JOIN class_sections c ON c.class_id = e.class_id
     WHERE e.exam_id = ?`,
    [req.params.id]
  );
  const exam = rows[0];
  if (!exam) return res.status(404).json({ error: 'Exam not found' });

  // Students can only see exams from their own class
  if (req.user.role === 'Student') {
    const [s] = await pool.query('SELECT class_id FROM students WHERE student_id = ?', [req.user.subId]);
    if (!s[0] || s[0].class_id !== exam.class_id)
      return res.status(403).json({ error: 'Forbidden' });
  } else if (req.user.role === 'Faculty' && exam.faculty_id !== req.user.subId) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  res.json({ exam });
});

router.put('/:id', requireRole('Faculty'), async (req, res) => {
  const { title, subject, total_items, passing_threshold, date_administered } = req.body || {};
  if (!title || !subject || !total_items || !date_administered)
    return res.status(400).json({ error: 'title, subject, total_items, date_administered are required' });
  const [r] = await pool.query(
    `UPDATE examinations
     SET title=?, subject=?, total_items=?, passing_threshold=?, date_administered=?
     WHERE exam_id=? AND faculty_id=?`,
    [title, subject, total_items, passing_threshold ?? 75.0, date_administered, req.params.id, req.user.subId]
  );
  if (r.affectedRows === 0) return res.status(404).json({ error: 'Exam not found' });
  res.json({ updated: true });
});

router.delete('/:id', requireRole('Faculty'), async (req, res) => {
  const [[{ cnt }]] = await pool.query(
    'SELECT COUNT(*) AS cnt FROM answer_sheets WHERE exam_id=? AND is_processed=TRUE',
    [req.params.id]
  );
  if (cnt > 0)
    return res.status(409).json({ error: `Cannot delete: ${cnt} answer sheet(s) have already been processed.` });
  const [r] = await pool.query(
    'DELETE FROM examinations WHERE exam_id=? AND faculty_id=?',
    [req.params.id, req.user.subId]
  );
  if (r.affectedRows === 0) return res.status(404).json({ error: 'Exam not found' });
  res.json({ deleted: true });
});

// ---- ANSWER KEY ----
router.get('/:id/answer-key', requireRole('Faculty'), async (req, res) => {
  const [own] = await pool.query(
    'SELECT exam_id FROM examinations WHERE exam_id = ? AND faculty_id = ?',
    [req.params.id, req.user.subId]
  );
  if (!own[0]) return res.status(404).json({ error: 'Exam not found' });
  const [rows] = await pool.query(
    'SELECT item_number, correct_answer, topic_category FROM answer_keys WHERE exam_id = ? ORDER BY item_number',
    [req.params.id]
  );
  res.json({ answer_key: rows });
});

router.put('/:id/answer-key', requireRole('Faculty'), async (req, res) => {
  const { items } = req.body || {};
  if (!Array.isArray(items) || items.length === 0)
    return res.status(400).json({ error: 'items[] required' });

  const [own] = await pool.query(
    'SELECT exam_id, total_items FROM examinations WHERE exam_id = ? AND faculty_id = ?',
    [req.params.id, req.user.subId]
  );
  if (!own[0]) return res.status(404).json({ error: 'Exam not found' });

  // Sanity-check letters & ranges
  for (const it of items) {
    if (!Number.isInteger(it.item_number) || it.item_number < 1 || it.item_number > own[0].total_items)
      return res.status(400).json({ error: `Bad item_number ${it.item_number}` });
    if (!['A','B','C','D','E'].includes(it.correct_answer))
      return res.status(400).json({ error: `Bad answer at item ${it.item_number}` });
    if (!it.topic_category || !it.topic_category.trim())
      return res.status(400).json({ error: `Missing topic at item ${it.item_number}` });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('DELETE FROM answer_keys WHERE exam_id = ?', [req.params.id]);
    const values = items.map((it) => [req.params.id, it.item_number, it.correct_answer, it.topic_category.trim()]);
    await conn.query(
      'INSERT INTO answer_keys (exam_id, item_number, correct_answer, topic_category) VALUES ?',
      [values]
    );
    await conn.commit();
    res.json({ saved: items.length });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ error: 'Failed to save key' });
  } finally {
    conn.release();
  }
});

// ---- ITEM ANALYSIS ----
router.get('/:id/item-analysis', requireRole('Faculty'), async (req, res) => {
  const examId = Number(req.params.id);
  const [own] = await pool.query(
    'SELECT exam_id FROM examinations WHERE exam_id = ? AND faculty_id = ?',
    [examId, req.user.subId]
  );
  if (!own[0]) return res.status(404).json({ error: 'Exam not found' });

  const [keys] = await pool.query(
    'SELECT item_number, correct_answer FROM answer_keys WHERE exam_id = ? ORDER BY item_number',
    [examId]
  );
  if (keys.length === 0) return res.json({ items: [] });

  const keyMap = Object.fromEntries(keys.map((k) => [k.item_number, k.correct_answer]));

  const [logs] = await pool.query(
    `SELECT opl.extracted_answers
     FROM omr_processing_logs opl
     JOIN answer_sheets s ON s.sheet_id = opl.sheet_id
     WHERE s.exam_id = ? AND s.is_processed = TRUE AND opl.processing_status = 'success'`,
    [examId]
  );

  const errorCounts = {};
  const totalCounts = {};

  for (const log of logs) {
    let answers;
    try {
      answers = typeof log.extracted_answers === 'string'
        ? JSON.parse(log.extracted_answers)
        : log.extracted_answers;
    } catch { continue; }
    if (!Array.isArray(answers)) continue;
    for (const ans of answers) {
      const n = ans.item;
      if (!keyMap[n]) continue;
      totalCounts[n] = (totalCounts[n] || 0) + 1;
      if (ans.answer !== keyMap[n]) errorCounts[n] = (errorCounts[n] || 0) + 1;
    }
  }

  const items = keys.map((k) => {
    const total  = totalCounts[k.item_number] || 0;
    const errors = errorCounts[k.item_number] || 0;
    return {
      item_number:     k.item_number,
      error_count:     errors,
      total_responses: total,
      error_rate:      total > 0 ? Math.round((errors / total) * 100) : null,
    };
  });

  res.json({ items });
});

router.post('/:id/archive', requireRole('Faculty'), async (req, res) => {
  await pool.query(
    'UPDATE examinations SET is_archived = TRUE WHERE exam_id = ? AND faculty_id = ?',
    [req.params.id, req.user.subId]
  );
  res.json({ archived: true });
});

module.exports = router;
