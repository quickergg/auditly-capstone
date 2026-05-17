/**
 * /api/classes — class section CRUD + enrolled students
 *
 *  GET    /api/classes                          Faculty
 *  POST   /api/classes                          Faculty
 *  GET    /api/classes/:id                      Faculty
 *  PUT    /api/classes/:id                      Faculty  (update metadata)
 *  PATCH  /api/classes/:id/archive              Faculty  (toggle archive)
 *  GET    /api/classes/:id/students             Faculty
 *  POST   /api/classes/:id/students             Faculty  (creates student user + record)
 *  PUT    /api/classes/:id/students/:sid        Faculty  (edit name/email)
 *  DEL    /api/classes/:id/students/:sid        Faculty
 */
const express = require("express");
const bcrypt = require("bcrypt");
const pool = require("../db/pool");
const { authRequired, requireRole } = require("../middleware/auth");

const router = express.Router();

router.use(authRequired, requireRole("Faculty"));

// list classes for this faculty + summary stats
router.get("/", async (req, res) => {
  const facultyId = req.user.subId;
  const [rows] = await pool.query(
    `SELECT c.*,
            COALESCE((SELECT COUNT(*) FROM students s WHERE s.class_id = c.class_id), 0)                                                                                                  AS student_count,
            COALESCE((SELECT COUNT(*) FROM examinations e WHERE e.class_id = c.class_id), 0)                                                                                              AS exam_count,
            COALESCE((SELECT COUNT(*) FROM exam_results er JOIN examinations ex ON ex.exam_id = er.exam_id WHERE ex.class_id = c.class_id AND er.pass_fail_status = 'Passed'), 0)          AS passed_count,
            COALESCE((SELECT COUNT(*) FROM exam_results er JOIN examinations ex ON ex.exam_id = er.exam_id WHERE ex.class_id = c.class_id AND er.pass_fail_status = 'Failed'), 0)          AS failed_count,
            COALESCE((SELECT ROUND(AVG(er.final_grade), 1) FROM exam_results er JOIN examinations ex ON ex.exam_id = er.exam_id WHERE ex.class_id = c.class_id), 0)                        AS avg_score
     FROM class_sections c
     WHERE c.faculty_id = ?
     ORDER BY c.created_at DESC`,
    [facultyId],
  );
  res.json({ classes: rows });
});

router.post("/", async (req, res) => {
  const { class_name, subject, academic_year, year_level } = req.body || {};
  if (!class_name || !subject || !academic_year || !year_level)
    return res.status(400).json({
      error: "class_name, subject, academic_year, year_level are required",
    });
  const [r] = await pool.query(
    `INSERT INTO class_sections (class_name, subject, academic_year, year_level, faculty_id)
     VALUES (?, ?, ?, ?, ?)`,
    [class_name, subject, academic_year, year_level, req.user.subId],
  );
  const [out] = await pool.query(
    "SELECT * FROM class_sections WHERE class_id = ?",
    [r.insertId],
  );
  res.status(201).json({ class: out[0] });
});

router.get("/:id", async (req, res) => {
  const [rows] = await pool.query(
    `SELECT c.*,
            COALESCE((SELECT COUNT(*) FROM students s WHERE s.class_id = c.class_id), 0)                                                                                                  AS student_count,
            COALESCE((SELECT COUNT(*) FROM examinations e WHERE e.class_id = c.class_id), 0)                                                                                              AS exam_count,
            COALESCE((SELECT COUNT(*) FROM exam_results er JOIN examinations ex ON ex.exam_id = er.exam_id WHERE ex.class_id = c.class_id AND er.pass_fail_status = 'Passed'), 0)          AS passed_count,
            COALESCE((SELECT COUNT(*) FROM exam_results er JOIN examinations ex ON ex.exam_id = er.exam_id WHERE ex.class_id = c.class_id AND er.pass_fail_status = 'Failed'), 0)          AS failed_count,
            COALESCE((SELECT ROUND(AVG(er.final_grade), 1) FROM exam_results er JOIN examinations ex ON ex.exam_id = er.exam_id WHERE ex.class_id = c.class_id), 0)                        AS avg_score
     FROM class_sections c
     WHERE c.class_id = ? AND c.faculty_id = ?`,
    [req.params.id, req.user.subId],
  );
  if (!rows[0]) return res.status(404).json({ error: "Class not found" });
  res.json({ class: rows[0] });
});

router.put("/:id", async (req, res) => {
  const { class_name, subject, academic_year, year_level } = req.body || {};
  if (!class_name || !subject || !academic_year || !year_level)
    return res.status(400).json({ error: "class_name, subject, academic_year, year_level are required" });
  const [r] = await pool.query(
    "UPDATE class_sections SET class_name=?, subject=?, academic_year=?, year_level=? WHERE class_id=? AND faculty_id=?",
    [class_name, subject, academic_year, year_level, req.params.id, req.user.subId],
  );
  if (r.affectedRows === 0) return res.status(404).json({ error: "Class not found" });
  res.json({ updated: true });
});

router.patch("/:id/archive", async (req, res) => {
  const [r] = await pool.query(
    "UPDATE class_sections SET is_archived = NOT is_archived WHERE class_id=? AND faculty_id=?",
    [req.params.id, req.user.subId],
  );
  if (r.affectedRows === 0) return res.status(404).json({ error: "Class not found" });
  const [[row]] = await pool.query("SELECT is_archived FROM class_sections WHERE class_id=?", [req.params.id]);
  res.json({ is_archived: row.is_archived });
});

router.get("/:id/students", async (req, res) => {
  // Confirm the class belongs to this faculty.
  const [own] = await pool.query(
    "SELECT class_id FROM class_sections WHERE class_id = ? AND faculty_id = ?",
    [req.params.id, req.user.subId],
  );
  if (!own[0]) return res.status(404).json({ error: "Class not found" });

  const [students] = await pool.query(
    `SELECT s.student_id, s.student_number, s.year_level,
            u.name, u.email, u.is_active
     FROM students s
     JOIN users u ON u.user_id = s.user_id
     WHERE s.class_id = ?
     ORDER BY u.name`,
    [req.params.id],
  );
  res.json({ students });
});

router.post("/:id/students", async (req, res) => {
  const { name, student_number, email } = req.body || {};
  if (!name || !student_number)
    return res
      .status(400)
      .json({ error: "name and student_number are required" });
  if (!/^\d{4}-\d{5}-LQ-0$/.test(student_number))
    return res
      .status(400)
      .json({ error: "Invalid student number format. Use YYYY-XXXXX-LQ-0" });

  const [own] = await pool.query(
    "SELECT class_id, year_level FROM class_sections WHERE class_id = ? AND faculty_id = ?",
    [req.params.id, req.user.subId],
  );
  if (!own[0]) return res.status(404).json({ error: "Class not found" });

  // Default password = student_number (the student is told to change it on first login)
  const pwHash = await bcrypt.hash(
    student_number,
    Number(process.env.BCRYPT_ROUNDS) || 10,
  );

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [u] = await conn.query(
      `INSERT INTO users (name, username, email, password_hash, role)
       VALUES (?, ?, ?, ?, 'Student')`,
      [name, student_number, email || null, pwHash],
    );
    const [s] = await conn.query(
      `INSERT INTO students (user_id, student_number, year_level, class_id)
       VALUES (?, ?, ?, ?)`,
      [u.insertId, student_number, own[0].year_level, req.params.id],
    );
    await conn.commit();
    res
      .status(201)
      .json({ student_id: s.insertId, default_password: student_number });
  } catch (err) {
    await conn.rollback();
    if (err.code === "ER_DUP_ENTRY")
      return res
        .status(409)
        .json({ error: "Username or student_number already exists" });
    console.error(err);
    res.status(500).json({ error: "Could not create student" });
  } finally {
    conn.release();
  }
});

router.put("/:id/students/:sid", async (req, res) => {
  const { name, email } = req.body || {};
  if (!name) return res.status(400).json({ error: "name is required" });
  const [own] = await pool.query(
    "SELECT class_id FROM class_sections WHERE class_id=? AND faculty_id=?",
    [req.params.id, req.user.subId],
  );
  if (!own[0]) return res.status(404).json({ error: "Class not found" });
  const [[s]] = await pool.query(
    "SELECT user_id FROM students WHERE student_id=? AND class_id=?",
    [req.params.sid, req.params.id],
  );
  if (!s) return res.status(404).json({ error: "Student not in this class" });
  await pool.query("UPDATE users SET name=?, email=? WHERE user_id=?", [name, email || null, s.user_id]);
  res.json({ updated: true });
});

router.delete("/:id/students/:sid", async (req, res) => {
  const [own] = await pool.query(
    "SELECT class_id FROM class_sections WHERE class_id = ? AND faculty_id = ?",
    [req.params.id, req.user.subId],
  );
  if (!own[0]) return res.status(404).json({ error: "Class not found" });

  const [s] = await pool.query(
    "SELECT user_id FROM students WHERE student_id = ? AND class_id = ?",
    [req.params.sid, req.params.id],
  );
  if (!s[0])
    return res.status(404).json({ error: "Student not in this class" });

  // Removing the user cascades through students / answer_sheets etc.
  await pool.query("DELETE FROM users WHERE user_id = ?", [s[0].user_id]);
  res.json({ deleted: true });
});

module.exports = router;
