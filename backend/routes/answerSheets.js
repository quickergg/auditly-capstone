/**
 * /api/answer-sheets — image upload, OMR processing, scoring, name matching.
 *
 *   POST /api/answer-sheets/:examId/upload      Faculty   (single image, multipart 'image')
 *   POST /api/answer-sheets/:examId/manual      Faculty   (manual answers fallback while OMR is being built)
 *   POST /api/answer-sheets/:sheetId/process    Faculty   (run OMR + score)
 *   GET  /api/answer-sheets/exam/:examId        Faculty   (all sheets for an exam)
 *   POST /api/answer-sheets/flags/:flagId/resolve  Faculty (assign to a student)
 *
 * --- HOW THIS FILE TALKS TO THE REAL OMR ---
 * The real OMR pipeline is a Python script (see /backend/python/omr_pipeline.py)
 * that takes an image path and prints JSON like:
 *   { "extracted_name": "Maria Santos", "answers": [{"item":1,"answer":"A"}, ...] }
 *
 * `runOmrScript(imagePath)` shells out to it. While the team is still
 * building OMR, you can flip USE_MANUAL_FALLBACK = true and use the
 * /manual endpoint, which accepts the answers as a JSON array — the rest
 * of the pipeline (scoring, AI report) works exactly the same.
 */
const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { spawn } = require('child_process');
const pool = require('../db/pool');
const { authRequired, requireRole } = require('../middleware/auth');
const { scoreSheet } = require('../services/scoring');
const { matchNameToStudent } = require('../services/nameMatcher');
const { generateStudentReport } = require('../services/aiReports');

const router = express.Router();
router.use(authRequired, requireRole('Faculty'));

// ----- file upload setup -----
const UPLOAD_DIR = path.resolve(__dirname, '..', process.env.UPLOAD_DIR || 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_, __, cb) => cb(null, UPLOAD_DIR),
  filename:    (_, file, cb) => cb(null, `${Date.now()}_${file.originalname.replace(/\s+/g, '_')}`),
});
const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 }, // 15 MB / image
  fileFilter: (_, file, cb) => {
    cb(null, /^image\/(png|jpe?g)$/.test(file.mimetype));
  },
});

// ============================================================
// ROUTES
// ============================================================

// upload one image (camera or file picker)
router.post('/:examId/upload', upload.single('image'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'image is required' });
  const examId = Number(req.params.examId);
  const own = await assertOwnExam(examId, req.user.subId);
  if (!own) return res.status(404).json({ error: 'Exam not found' });

  const publicUrl = `${process.env.PUBLIC_BASE_URL || ''}/uploads/${path.basename(req.file.path)}`;
  const [r] = await pool.query(
    `INSERT INTO answer_sheets (exam_id, image_path, is_valid)
     VALUES (?, ?, TRUE)`,
    [examId, publicUrl]
  );
  res.status(201).json({
    sheet_id: r.insertId,
    image_path: publicUrl,
    local_path: req.file.path,
  });
});

// Manual answers fallback — useful while OMR is in development.
router.post('/:examId/manual', async (req, res) => {
  const { student_id, answers } = req.body || {};
  if (!student_id || !Array.isArray(answers))
    return res.status(400).json({ error: 'student_id and answers[] required' });

  const examId = Number(req.params.examId);
  if (!(await assertOwnExam(examId, req.user.subId)))
    return res.status(404).json({ error: 'Exam not found' });

  // create a "virtual" answer sheet (no image)
  const [r] = await pool.query(
    `INSERT INTO answer_sheets
       (student_id, exam_id, image_path, is_processed, is_valid, name_match_status)
     VALUES (?, ?, ?, FALSE, TRUE, 'matched')`,
    [student_id, examId, '(manual)']
  );
  const sheetId = r.insertId;

  await pool.query(
    `INSERT INTO omr_processing_logs (sheet_id, extracted_answers, processing_status)
     VALUES (?, ?, 'success')`,
    [sheetId, JSON.stringify(answers)]
  );
  await pool.query('UPDATE answer_sheets SET is_processed = TRUE WHERE sheet_id = ?', [sheetId]);

  const result = await scoreSheet({ sheetId, examId, studentId: student_id, answers });
  // fire-and-forget AI report
  generateStudentReport(result.result_id).catch((e) => console.error('AI report failed:', e.message));
  res.status(201).json({ sheet_id: sheetId, ...result });
});

// process an uploaded sheet through OMR
router.post('/:sheetId/process', async (req, res) => {
  const sheetId = Number(req.params.sheetId);
  const [rows] = await pool.query(
    `SELECT s.*, e.faculty_id
     FROM answer_sheets s
     JOIN examinations e ON e.exam_id = s.exam_id
     WHERE s.sheet_id = ?`,
    [sheetId]
  );
  const sheet = rows[0];
  if (!sheet) return res.status(404).json({ error: 'Sheet not found' });
  if (sheet.faculty_id !== req.user.subId)
    return res.status(403).json({ error: 'Forbidden' });

  // Find the on-disk filename from the public URL
  const localPath = path.resolve(UPLOAD_DIR, path.basename(sheet.image_path));
  let omrOutput;
  try {
    omrOutput = await runOmrScript(localPath);
  } catch (err) {
    await pool.query(
      `INSERT INTO omr_processing_logs (sheet_id, processing_status, error_message)
       VALUES (?, 'failed', ?)`,
      [sheetId, String(err.message || err).slice(0, 1000)]
    );
    return res.status(500).json({ error: 'OMR failed', detail: err.message });
  }

  await pool.query(
    `INSERT INTO omr_processing_logs (sheet_id, extracted_answers, processing_status)
     VALUES (?, ?, 'success')`,
    [sheetId, JSON.stringify(omrOutput.answers)]
  );

  // Try to match the OCR'd name to a student in this exam's class.
  let studentId = null;
  let matchStatus = 'unmatched';
  if (omrOutput.extracted_name) {
    studentId = await matchNameToStudent(omrOutput.extracted_name, sheet.exam_id);
    matchStatus = studentId ? 'matched' : 'unmatched';
  }

  await pool.query(
    `UPDATE answer_sheets
       SET is_processed = TRUE,
           ocr_extracted_name = ?,
           name_match_status = ?,
           student_id = COALESCE(student_id, ?)
     WHERE sheet_id = ?`,
    [omrOutput.extracted_name || null, matchStatus, studentId, sheetId]
  );

  if (matchStatus === 'unmatched') {
    await pool.query(
      `INSERT INTO unmatched_name_flags (sheet_id, extracted_name) VALUES (?, ?)`,
      [sheetId, omrOutput.extracted_name || null]
    );
    return res.json({ status: 'unmatched', extracted_name: omrOutput.extracted_name });
  }

  // Score and write result
  const result = await scoreSheet({
    sheetId,
    examId: sheet.exam_id,
    studentId,
    answers: omrOutput.answers,
  });
  generateStudentReport(result.result_id).catch((e) => console.error('AI report failed:', e.message));
  res.json({ status: 'scored', ...result });
});

router.get('/exam/:examId', async (req, res) => {
  const examId = Number(req.params.examId);
  if (!(await assertOwnExam(examId, req.user.subId)))
    return res.status(404).json({ error: 'Exam not found' });

  const [sheets] = await pool.query(
    `SELECT s.*, u.name AS student_name
     FROM answer_sheets s
     LEFT JOIN students st ON st.student_id = s.student_id
     LEFT JOIN users u     ON u.user_id     = st.user_id
     WHERE s.exam_id = ? ORDER BY s.uploaded_at DESC`,
    [examId]
  );
  const [flags] = await pool.query(
    `SELECT f.* FROM unmatched_name_flags f
     JOIN answer_sheets s ON s.sheet_id = f.sheet_id
     WHERE s.exam_id = ? AND f.is_resolved = FALSE`,
    [examId]
  );
  res.json({ sheets, unresolved_flags: flags });
});

router.post('/flags/:flagId/resolve', async (req, res) => {
  const { student_id } = req.body || {};
  if (!student_id) return res.status(400).json({ error: 'student_id required' });

  const [rows] = await pool.query('SELECT sheet_id FROM unmatched_name_flags WHERE flag_id = ?', [req.params.flagId]);
  if (!rows[0]) return res.status(404).json({ error: 'Flag not found' });

  const sheetId = rows[0].sheet_id;
  await pool.query(
    `UPDATE answer_sheets SET student_id = ?, name_match_status = 'matched' WHERE sheet_id = ?`,
    [student_id, sheetId]
  );
  await pool.query(
    `UPDATE unmatched_name_flags SET is_resolved = TRUE, confirmed_student_id = ?, resolved_at = NOW() WHERE flag_id = ?`,
    [student_id, req.params.flagId]
  );

  // Recover the answers from the OMR log and score
  const [logs] = await pool.query(
    'SELECT extracted_answers FROM omr_processing_logs WHERE sheet_id = ? ORDER BY processed_at DESC LIMIT 1',
    [sheetId]
  );
  if (logs[0]?.extracted_answers) {
    const [s] = await pool.query('SELECT exam_id FROM answer_sheets WHERE sheet_id = ?', [sheetId]);
    const result = await scoreSheet({
      sheetId,
      examId: s[0].exam_id,
      studentId: student_id,
      answers: logs[0].extracted_answers,
    });
    generateStudentReport(result.result_id).catch((e) => console.error('AI report failed:', e.message));
    return res.json({ resolved: true, ...result });
  }
  res.json({ resolved: true });
});

// ============================================================
// helpers
// ============================================================

async function assertOwnExam(examId, facultyId) {
  const [r] = await pool.query(
    'SELECT exam_id FROM examinations WHERE exam_id = ? AND faculty_id = ?',
    [examId, facultyId]
  );
  return !!r[0];
}

/**
 * Spawn the Python OMR pipeline.
 * Resolves with { extracted_name, answers: [{item,answer}...] }.
 *
 * The Python script is required to print exactly one line of JSON to stdout
 * containing those two keys. Errors / progress should go to stderr.
 */
function runOmrScript(imagePath) {
  return new Promise((resolve, reject) => {
    const py = process.env.PYTHON_BIN || 'python';
    const script = path.resolve(__dirname, '..', process.env.OMR_SCRIPT || 'python/omr_pipeline.py');
    if (!fs.existsSync(script))
      return reject(new Error(`OMR script not found at ${script} — see /docs/OMR_OCR_GUIDE.md`));

    const child = spawn(py, [script, imagePath], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) return reject(new Error(`OMR exited ${code}: ${stderr.trim()}`));
      try {
        const lastJsonLine = stdout.trim().split(/\r?\n/).filter(Boolean).pop();
        const parsed = JSON.parse(lastJsonLine);
        if (!Array.isArray(parsed.answers)) throw new Error('OMR output missing answers[]');
        resolve(parsed);
      } catch (e) {
        reject(new Error('OMR returned invalid JSON: ' + e.message));
      }
    });
  });
}

module.exports = router;
