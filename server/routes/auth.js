/**
 * /api/auth — login & whoami
 *  - POST /api/auth/login        public
 *  - GET  /api/auth/me           authenticated
 *
 * Faculty log in with `username`. Students log in with their `student_number`
 * (which is also their username). Same endpoint handles both — we look up
 * by username in the unified `users` table.
 */
const express = require('express');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const pool = require('../db/pool');
const { authRequired } = require('../middleware/auth');

const mailer = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 587,
  secure: false,
  auth: { user: process.env.MAIL_USER, pass: process.env.MAIL_PASS },
});

const router = express.Router();

router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password)
      return res.status(400).json({ error: 'username and password are required' });

    const [rows] = await pool.query(
      'SELECT user_id, name, username, password_hash, role, is_active FROM users WHERE username = ? LIMIT 1',
      [username.trim()]
    );
    const user = rows[0];
    if (!user || !user.is_active)
      return res.status(401).json({ error: 'Invalid credentials' });

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

    // Fetch role-specific id (faculty_id / student_id) so we can scope queries.
    let subId = null;
    if (user.role === 'Faculty') {
      const [f] = await pool.query('SELECT faculty_id FROM faculty WHERE user_id = ?', [user.user_id]);
      subId = f[0]?.faculty_id ?? null;
    } else if (user.role === 'Student') {
      const [s] = await pool.query('SELECT student_id FROM students WHERE user_id = ?', [user.user_id]);
      subId = s[0]?.student_id ?? null;
    }

    const token = jwt.sign(
      { id: user.user_id, role: user.role, name: user.name, subId },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
    );

    return res.json({
      token,
      user: { id: user.user_id, name: user.name, username: user.username, role: user.role, subId },
    });
  } catch (err) {
    console.error('login error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/me', authRequired, (req, res) => {
  res.json({ user: req.user });
});

router.post('/forgot-password', async (req, res) => {
  const { email } = req.body || {};
  // Always respond the same way — don't reveal whether the email is registered
  const success = () => res.json({ message: 'If that email is registered, a reset link has been sent.' });

  if (!email || !email.trim()) return success();

  try {
    const [rows] = await pool.query(
      'SELECT user_id FROM users WHERE email = ? AND is_active = TRUE LIMIT 1',
      [email.trim().toLowerCase()]
    );
    if (!rows[0]) return success();

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await pool.query(
      'INSERT INTO password_reset_tokens (user_id, token, expires_at) VALUES (?, ?, ?)',
      [rows[0].user_id, token, expiresAt]
    );

    const resetLink = `http://localhost:5173/reset-password?token=${token}`;
    await mailer.sendMail({
      from: `"Auditly" <${process.env.MAIL_USER}>`,
      to: email.trim(),
      subject: 'Reset your Auditly password',
      text: `Click the link below to reset your password. It expires in 1 hour.\n\n${resetLink}\n\nIf you did not request this, you can safely ignore this email.`,
      html: `<p>Click the link below to reset your password. It expires in <strong>1 hour</strong>.</p>
             <p><a href="${resetLink}">${resetLink}</a></p>
             <p style="color:#888;font-size:13px">If you did not request this, you can safely ignore this email.</p>`,
    });
  } catch (err) {
    console.error('forgot-password error:', err);
  }

  return success();
});

router.post('/reset-password', async (req, res) => {
  const { token, new_password } = req.body || {};
  if (!token || !new_password || new_password.length < 6)
    return res.status(400).json({ error: 'token and new_password (min 6 chars) are required' });

  const [rows] = await pool.query(
    `SELECT t.token_id, t.user_id FROM password_reset_tokens t
     WHERE t.token = ? AND t.used = FALSE AND t.expires_at > NOW() LIMIT 1`,
    [token]
  );
  if (!rows[0]) return res.status(400).json({ error: 'This reset link is invalid or has expired.' });

  const { token_id, user_id } = rows[0];
  const hash = await bcrypt.hash(new_password, Number(process.env.BCRYPT_ROUNDS) || 10);

  await pool.query('UPDATE users SET password_hash = ? WHERE user_id = ?', [hash, user_id]);
  await pool.query('UPDATE password_reset_tokens SET used = TRUE WHERE token_id = ?', [token_id]);

  res.json({ message: 'Password updated successfully. You can now sign in.' });
});

module.exports = router;
