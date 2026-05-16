/**
 * /api/downloads — Excel/PDF generators required by Chapter 3, Table 4.
 *
 *   GET /api/downloads/exam/:examId/scoresheet.xlsx     Faculty
 *   GET /api/downloads/exam/:examId/scoresheet.pdf      Faculty
 *   GET /api/downloads/exam/:examId/itemanalysis.xlsx   Faculty
 *   GET /api/downloads/exam/:examId/itemanalysis.pdf    Faculty
 *
 * Each endpoint also writes a row to `downloadable_reports` so that
 * the project has the audit trail required by the data dictionary.
 */
const express = require('express');
const path = require('path');
const fs = require('fs');
const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const pool = require('../db/pool');
const { authRequired, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(authRequired, requireRole('Faculty'));

const REPORT_DIR = path.resolve(__dirname, '..', 'reports');
fs.mkdirSync(REPORT_DIR, { recursive: true });

async function loadExam(examId, facultyId) {
  const [rows] = await pool.query(
    `SELECT e.*, c.class_name, c.year_level, c.academic_year
     FROM examinations e JOIN class_sections c ON c.class_id = e.class_id
     WHERE e.exam_id = ? AND e.faculty_id = ?`,
    [examId, facultyId]
  );
  return rows[0] || null;
}

async function logReport(examId, type, format, filePath) {
  await pool.query(
    `INSERT INTO downloadable_reports (exam_id, report_type, file_format, file_path)
     VALUES (?, ?, ?, ?)`,
    [examId, type, format, filePath]
  );
}

// ---------------- SCORE SHEET (Excel) ----------------
router.get('/exam/:examId/scoresheet.xlsx', async (req, res) => {
  const exam = await loadExam(req.params.examId, req.user.subId);
  if (!exam) return res.status(404).json({ error: 'Exam not found' });

  const [results] = await pool.query(
    `SELECT u.name AS student_name, s.student_number, s.year_level,
            r.raw_score, r.final_grade, r.pass_fail_status, r.computed_at
     FROM exam_results r
     JOIN students s ON s.student_id = r.student_id
     JOIN users u ON u.user_id = s.user_id
     WHERE r.exam_id = ?
     ORDER BY r.final_grade DESC`,
    [req.params.examId]
  );

  const wb = new ExcelJS.Workbook();
  wb.creator = 'AUDITLY'; wb.created = new Date();
  const ws = wb.addWorksheet('Score Sheet');

  ws.mergeCells('A1:G1');
  ws.getCell('A1').value = `${exam.title} — ${exam.subject}`;
  ws.getCell('A1').font = { bold: true, size: 16 };
  ws.mergeCells('A2:G2');
  ws.getCell('A2').value = `${exam.class_name} • ${exam.year_level} • AY ${exam.academic_year}`;
  ws.getCell('A2').font = { italic: true, color: { argb: 'FF666666' } };
  ws.addRow([]);

  ws.addRow(['#', 'Student Name', 'Student No.', 'Year Level', 'Raw Score', 'Final Grade', 'Status']);
  ws.getRow(4).font = { bold: true };
  ws.getRow(4).eachCell((c) => {
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF30352D' } };
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  });

  results.forEach((r, i) => {
    ws.addRow([i + 1, r.student_name, r.student_number, r.year_level,
               `${r.raw_score}/${exam.total_items}`, r.final_grade, r.pass_fail_status]);
  });

  ws.columns.forEach((col) => { col.width = 18; });
  ws.getColumn(2).width = 28;

  const filename = `scoresheet_exam${exam.exam_id}_${Date.now()}.xlsx`;
  const filepath = path.join(REPORT_DIR, filename);
  await wb.xlsx.writeFile(filepath);
  await logReport(exam.exam_id, 'ScoreSheet', 'Excel', filepath);

  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.sendFile(filepath);
});

// ---------------- SCORE SHEET (PDF) ----------------
router.get('/exam/:examId/scoresheet.pdf', async (req, res) => {
  const exam = await loadExam(req.params.examId, req.user.subId);
  if (!exam) return res.status(404).json({ error: 'Exam not found' });

  const [results] = await pool.query(
    `SELECT u.name AS student_name, s.student_number, r.raw_score, r.final_grade, r.pass_fail_status
     FROM exam_results r
     JOIN students s ON s.student_id = r.student_id
     JOIN users u ON u.user_id = s.user_id
     WHERE r.exam_id = ? ORDER BY r.final_grade DESC`,
    [req.params.examId]
  );

  const filename = `scoresheet_exam${exam.exam_id}_${Date.now()}.pdf`;
  const filepath = path.join(REPORT_DIR, filename);
  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  doc.pipe(fs.createWriteStream(filepath));

  doc.fontSize(20).fillColor('#30352D').text('AUDITLY — Score Sheet', { align: 'center' });
  doc.moveDown(0.3);
  doc.fontSize(12).fillColor('#737373')
     .text(`${exam.title} • ${exam.subject}`, { align: 'center' })
     .text(`${exam.class_name} • ${exam.year_level} • AY ${exam.academic_year}`, { align: 'center' });
  doc.moveDown();

  doc.fillColor('#30352D').fontSize(10);
  const startY = doc.y;
  const cols = [{ x: 40, w: 30, h: '#' }, { x: 70, w: 200, h: 'Student Name' },
                { x: 270, w: 100, h: 'Student No.' }, { x: 370, w: 60, h: 'Score' },
                { x: 430, w: 60, h: 'Grade' }, { x: 490, w: 80, h: 'Status' }];
  cols.forEach((c) => doc.font('Helvetica-Bold').text(c.h, c.x, startY, { width: c.w }));
  doc.moveTo(40, startY + 14).lineTo(570, startY + 14).strokeColor('#E0E0E0').stroke();
  doc.font('Helvetica');

  let y = startY + 20;
  results.forEach((r, i) => {
    if (y > 760) { doc.addPage(); y = 60; }
    doc.text(String(i + 1), 40, y, { width: 30 });
    doc.text(r.student_name, 70, y, { width: 200 });
    doc.text(r.student_number, 270, y, { width: 100 });
    doc.text(`${r.raw_score}/${exam.total_items}`, 370, y, { width: 60 });
    doc.text(`${r.final_grade}%`, 430, y, { width: 60 });
    doc.fillColor(r.pass_fail_status === 'Passed' ? '#99BC85' : '#E04E4E')
       .text(r.pass_fail_status, 490, y, { width: 80 });
    doc.fillColor('#30352D');
    y += 18;
  });

  doc.end();
  doc.on('end', async () => {
    await logReport(exam.exam_id, 'ScoreSheet', 'PDF', filepath);
  });

  // small wait so the file is fully flushed before sending
  setTimeout(() => {
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Type', 'application/pdf');
    res.sendFile(filepath);
  }, 300);
});

// ---------------- ITEM ANALYSIS (Excel) ----------------
router.get('/exam/:examId/itemanalysis.xlsx', async (req, res) => {
  const exam = await loadExam(req.params.examId, req.user.subId);
  if (!exam) return res.status(404).json({ error: 'Exam not found' });

  const [report] = await pool.query(
    'SELECT item_difficulty_index, error_frequency FROM ai_faculty_reports WHERE exam_id = ?',
    [exam.exam_id]
  );
  if (!report[0]) return res.status(400).json({ error: 'Generate analytics first' });

  const [keys] = await pool.query(
    'SELECT item_number, correct_answer, topic_category FROM answer_keys WHERE exam_id = ? ORDER BY item_number',
    [exam.exam_id]
  );

  const diff = new Map((report[0].item_difficulty_index || []).map((d) => [d.item, d.difficulty]));
  const err  = new Map((report[0].error_frequency || []).map((d) => [d.item, d.error_rate]));

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Item Analysis');
  ws.mergeCells('A1:E1');
  ws.getCell('A1').value = `Item Analysis — ${exam.title}`;
  ws.getCell('A1').font = { bold: true, size: 16 };
  ws.addRow([]);
  ws.addRow(['Item #', 'Correct Answer', 'Topic', 'Difficulty Index', 'Error Rate']);
  ws.getRow(3).font = { bold: true };
  ws.getRow(3).eachCell((c) => {
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF30352D' } };
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  });
  keys.forEach((k) => {
    const d = diff.get(k.item_number); const e = err.get(k.item_number);
    let level = 'Easy';
    if (d != null) { if (d < 0.4) level = 'Hard'; else if (d < 0.7) level = 'Medium'; }
    ws.addRow([k.item_number, k.correct_answer, k.topic_category,
               d != null ? `${d} (${level})` : '—',
               e != null ? `${(e * 100).toFixed(1)}%` : '—']);
  });
  ws.columns.forEach((c) => { c.width = 20; });

  const filename = `itemanalysis_exam${exam.exam_id}_${Date.now()}.xlsx`;
  const filepath = path.join(REPORT_DIR, filename);
  await wb.xlsx.writeFile(filepath);
  await logReport(exam.exam_id, 'ItemAnalysis', 'Excel', filepath);

  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.sendFile(filepath);
});

// ---------------- ITEM ANALYSIS (PDF) ----------------
router.get('/exam/:examId/itemanalysis.pdf', async (req, res) => {
  const exam = await loadExam(req.params.examId, req.user.subId);
  if (!exam) return res.status(404).json({ error: 'Exam not found' });

  const [report] = await pool.query(
    'SELECT * FROM ai_faculty_reports WHERE exam_id = ?',
    [exam.exam_id]
  );
  if (!report[0]) return res.status(400).json({ error: 'Generate analytics first' });

  const [keys] = await pool.query(
    'SELECT item_number, correct_answer, topic_category FROM answer_keys WHERE exam_id = ? ORDER BY item_number',
    [exam.exam_id]
  );

  const diff = new Map((report[0].item_difficulty_index || []).map((d) => [d.item, d.difficulty]));
  const err  = new Map((report[0].error_frequency || []).map((d) => [d.item, d.error_rate]));

  const filename = `itemanalysis_exam${exam.exam_id}_${Date.now()}.pdf`;
  const filepath = path.join(REPORT_DIR, filename);
  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  doc.pipe(fs.createWriteStream(filepath));

  doc.fontSize(20).fillColor('#30352D').text('AUDITLY — Item Analysis', { align: 'center' });
  doc.moveDown(0.3);
  doc.fontSize(12).fillColor('#737373').text(`${exam.title} • ${exam.subject}`, { align: 'center' });
  doc.moveDown();
  doc.fontSize(10).fillColor('#30352D').text(
    `Passing Rate: ${report[0].passing_rate ?? '—'}%   |   Highest: ${report[0].highest_score ?? '—'}%   |   Lowest: ${report[0].lowest_score ?? '—'}%`,
    { align: 'left' }
  );
  doc.moveDown();

  const headerY = doc.y;
  const headers = [
    { x: 40, w: 50, t: 'Item' }, { x: 90, w: 80, t: 'Correct' },
    { x: 170, w: 200, t: 'Topic' }, { x: 370, w: 100, t: 'Difficulty' },
    { x: 470, w: 100, t: 'Error Rate' },
  ];
  headers.forEach((h) => doc.font('Helvetica-Bold').text(h.t, h.x, headerY));
  doc.moveTo(40, headerY + 14).lineTo(570, headerY + 14).strokeColor('#E0E0E0').stroke();
  doc.font('Helvetica');
  let y = headerY + 20;
  keys.forEach((k) => {
    if (y > 760) { doc.addPage(); y = 60; }
    const d = diff.get(k.item_number); const e = err.get(k.item_number);
    let level = 'Easy';
    if (d != null) { if (d < 0.4) level = 'Hard'; else if (d < 0.7) level = 'Medium'; }
    doc.text(String(k.item_number), 40, y, { width: 50 });
    doc.text(k.correct_answer, 90, y, { width: 80 });
    doc.text(k.topic_category, 170, y, { width: 200 });
    doc.text(d != null ? `${d} (${level})` : '—', 370, y, { width: 100 });
    doc.text(e != null ? `${(e * 100).toFixed(1)}%` : '—', 470, y, { width: 100 });
    y += 18;
  });

  doc.end();
  doc.on('end', async () => { await logReport(exam.exam_id, 'ItemAnalysis', 'PDF', filepath); });

  setTimeout(() => {
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Type', 'application/pdf');
    res.sendFile(filepath);
  }, 300);
});

module.exports = router;
