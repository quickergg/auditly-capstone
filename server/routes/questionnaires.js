/**
 * /api/questionnaires — questionnaire upload, OCR extraction, item management
 *
 *   GET   /api/questionnaires/:examId                    Faculty  (list items)
 *   POST  /api/questionnaires/:examId/upload-questions   Faculty  (parse doc → preview)
 *   POST  /api/questionnaires/:examId/confirm-upload     Faculty  (save parsed items)
 *   PUT   /api/questionnaires/:examId/items              Faculty  (save all items + order)
 */
'use strict';

const express  = require('express');
const path     = require('path');
const fs       = require('fs');
const multer   = require('multer');
const pool     = require('../db/pool');
const { authRequired, requireRole } = require('../middleware/auth');
const { parsePdf, parseDocx }       = require('../services/questionnaireParser');

const router = express.Router();
router.use(authRequired, requireRole('Faculty'));

// ── Multer: temp disk storage for uploaded questionnaire files ──────────────
const UPLOAD_DIR = path.resolve(__dirname, '..', 'uploads', 'questionnaires');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (_, __, cb) => cb(null, UPLOAD_DIR),
    filename:    (_, file, cb) => cb(null, `${Date.now()}_${file.originalname.replace(/\s+/g, '_')}`),
  }),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_, file, cb) => {
    const allowed = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ];
    cb(null, allowed.includes(file.mimetype));
  },
});

// ── Helper: verify exam ownership ──────────────────────────────────────────
async function ownsExam(examId, facultyId) {
  const [[row]] = await pool.query(
    'SELECT exam_id FROM examinations WHERE exam_id=? AND faculty_id=?',
    [examId, facultyId],
  );
  return !!row;
}

// ── GET /api/questionnaires/:examId ────────────────────────────────────────
router.get('/:examId', async (req, res) => {
  if (!(await ownsExam(req.params.examId, req.user.subId)))
    return res.status(404).json({ error: 'Exam not found' });

  const [items] = await pool.query(
    `SELECT questionnaire_id, item_number, question_text,
            choice_a, choice_b, choice_c, choice_d, choice_e,
            correct_answer, topic_category
     FROM questionnaires
     WHERE exam_id = ?
     ORDER BY item_number`,
    [req.params.examId],
  );
  res.json({ items });
});

// ── POST /api/questionnaires/:examId/upload-questions ──────────────────────
// Accepts multipart/form-data with field name "file".
// Parses the document and returns a preview — does NOT write to the DB.
router.post('/:examId/upload-questions', upload.single('file'), async (req, res) => {
  if (!req.file)
    return res.status(400).json({ error: 'No file uploaded. Send a .pdf or .docx.' });

  if (!(await ownsExam(req.params.examId, req.user.subId))) {
    fs.unlinkSync(req.file.path);
    return res.status(404).json({ error: 'Exam not found' });
  }

  try {
    let result;
    if (req.file.mimetype === 'application/pdf') {
      result = await parsePdf(req.file.path);
    } else {
      result = await parseDocx(req.file.path);
    }
    res.json(result);
  } catch (err) {
    console.error('Questionnaire parse error:', err);
    res.status(500).json({ error: 'Failed to parse document: ' + err.message });
  } finally {
    fs.unlinkSync(req.file.path);
  }
});

// ── POST /api/questionnaires/:examId/confirm-upload ────────────────────────
// Body: { sections: [{section_label, items: [{item_number, question_text, choices}]}],
//         section_to_topic: { "PART I -- Theories": "Tax Theories", ... } }
// Clears existing items for this exam and inserts the reviewed set.
router.post('/:examId/confirm-upload', async (req, res) => {
  const { sections, section_to_topic } = req.body || {};
  if (!Array.isArray(sections) || typeof section_to_topic !== 'object')
    return res.status(400).json({ error: 'sections[] and section_to_topic are required' });

  if (!(await ownsExam(req.params.examId, req.user.subId)))
    return res.status(404).json({ error: 'Exam not found' });

  // Flatten sections → items, assigning topic from the mapping
  const allItems = [];
  for (const section of sections) {
    const topic = (section_to_topic[section.section_label] || section.section_label || '').trim();
    for (const item of section.items || []) {
      const ch = item.choices || {};
      allItems.push({
        item_number:   item.item_number,
        question_text: item.question_text,
        choice_a:      ch.A || null,
        choice_b:      ch.B || null,
        choice_c:      ch.C || null,
        choice_d:      ch.D || null,
        choice_e:      ch.E || null,
        topic_category: topic,
      });
    }
  }

  if (allItems.length === 0)
    return res.status(400).json({ error: 'No items to import' });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('DELETE FROM questionnaires WHERE exam_id=?', [req.params.examId]);
    for (const it of allItems) {
      await conn.query(
        `INSERT INTO questionnaires
           (exam_id, item_number, question_text,
            choice_a, choice_b, choice_c, choice_d, choice_e,
            topic_category, correct_answer)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        [req.params.examId, it.item_number, it.question_text,
         it.choice_a, it.choice_b, it.choice_c, it.choice_d, it.choice_e,
         it.topic_category],
      );
    }
    await conn.commit();
    res.json({ imported: allItems.length });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ error: 'Import failed' });
  } finally {
    conn.release();
  }
});

// ── PUT /api/questionnaires/:examId/items ──────────────────────────────────
// Body: { items: [{question_text, choice_a..e, topic_category, correct_answer}] }
// Replaces all items for this exam and renumbers them 1…N.
router.put('/:examId/items', async (req, res) => {
  const { items } = req.body || {};
  if (!Array.isArray(items))
    return res.status(400).json({ error: 'items[] required' });

  if (!(await ownsExam(req.params.examId, req.user.subId)))
    return res.status(404).json({ error: 'Exam not found' });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('DELETE FROM questionnaires WHERE exam_id=?', [req.params.examId]);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const ca = it.correct_answer && ['A','B','C','D','E'].includes(it.correct_answer)
        ? it.correct_answer : null;
      await conn.query(
        `INSERT INTO questionnaires
           (exam_id, item_number, question_text,
            choice_a, choice_b, choice_c, choice_d, choice_e,
            topic_category, correct_answer)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [req.params.examId, i + 1, it.question_text,
         it.choice_a || null, it.choice_b || null, it.choice_c || null,
         it.choice_d || null, it.choice_e || null,
         it.topic_category || null, ca],
      );
    }
    await conn.commit();
    res.json({ saved: items.length });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ error: 'Save failed' });
  } finally {
    conn.release();
  }
});

module.exports = router;
