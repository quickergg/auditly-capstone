/**
 * /api/admin — Super Admin routes
 *
 *  POST  /api/admin/faculty                    Admin
 *  GET   /api/admin/faculty                    Admin
 *  PATCH /api/admin/faculty/:id/deactivate     Admin
 *  POST  /api/admin/academic-years             Admin
 *  GET   /api/admin/academic-years             Admin | Faculty
 *  PATCH /api/admin/academic-years/:id/activate Admin
 */
const express = require('express');
const bcrypt = require('bcrypt');
const pool = require('../db/pool');
const { authRequired, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(authRequired);

// ---- Faculty management ----

router.post('/faculty', requireRole('Admin'), async (req, res) => {
  const { name, username, email, department, temp_password } = req.body || {};
  if (!name || !username || !temp_password)
    return res.status(400).json({ error: 'name, username, temp_password are required' });

  const pwHash = await bcrypt.hash(temp_password, Number(process.env.BCRYPT_ROUNDS) || 10);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [u] = await conn.query(
      `INSERT INTO users (name, username, email, password_hash, role) VALUES (?, ?, ?, ?, 'Faculty')`,
      [name, username, email || null, pwHash]
    );
    const [f] = await conn.query(
      `INSERT INTO faculty (user_id, department) VALUES (?, ?)`,
      [u.insertId, department || 'BS Accountancy']
    );
    await conn.commit();
    res.status(201).json({ faculty_id: f.insertId, user_id: u.insertId });
  } catch (err) {
    await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY')
      return res.status(409).json({ error: 'Username already exists' });
    console.error(err);
    res.status(500).json({ error: 'Could not create faculty account' });
  } finally {
    conn.release();
  }
});

router.get('/faculty', requireRole('Admin'), async (req, res) => {
  const [rows] = await pool.query(
    `SELECT f.faculty_id, u.user_id, u.name, u.username, u.email, u.is_active, f.department,
            (SELECT COUNT(*) FROM class_sections c WHERE c.faculty_id = f.faculty_id) AS class_count,
            (SELECT COUNT(*) FROM examinations e  WHERE e.faculty_id = f.faculty_id) AS exam_count
     FROM faculty f
     JOIN users u ON u.user_id = f.user_id
     ORDER BY u.name`
  );
  res.json({ faculty: rows });
});

router.patch('/faculty/:id/deactivate', requireRole('Admin'), async (req, res) => {
  const [f] = await pool.query('SELECT user_id FROM faculty WHERE faculty_id = ?', [req.params.id]);
  if (!f[0]) return res.status(404).json({ error: 'Faculty not found' });
  await pool.query('UPDATE users SET is_active = FALSE WHERE user_id = ?', [f[0].user_id]);
  res.json({ deactivated: true });
});

// ---- Academic years ----

router.post('/academic-years', requireRole('Admin'), async (req, res) => {
  const { year_label, start_date, end_date, is_active } = req.body || {};
  if (!year_label || !start_date || !end_date)
    return res.status(400).json({ error: 'year_label, start_date, end_date are required' });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    if (is_active) await conn.query('UPDATE academic_years SET is_active = FALSE');
    const [r] = await conn.query(
      `INSERT INTO academic_years (year_label, start_date, end_date, is_active) VALUES (?, ?, ?, ?)`,
      [year_label, start_date, end_date, is_active ? 1 : 0]
    );
    await conn.commit();
    res.status(201).json({ academic_year_id: r.insertId });
  } catch (err) {
    await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY')
      return res.status(409).json({ error: 'Year label already exists' });
    console.error(err);
    res.status(500).json({ error: 'Could not create academic year' });
  } finally {
    conn.release();
  }
});

// Faculty can also read academic years (for class creation dropdown)
router.get('/academic-years', requireRole('Admin', 'Faculty'), async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM academic_years ORDER BY start_date DESC');
  res.json({ academic_years: rows });
});

router.patch('/academic-years/:id/activate', requireRole('Admin'), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('UPDATE academic_years SET is_active = FALSE');
    const [r] = await conn.query(
      'UPDATE academic_years SET is_active = TRUE WHERE academic_year_id = ?',
      [req.params.id]
    );
    await conn.commit();
    if (r.affectedRows === 0) return res.status(404).json({ error: 'Academic year not found' });
    res.json({ activated: true });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ error: 'Could not activate academic year' });
  } finally {
    conn.release();
  }
});

module.exports = router;
