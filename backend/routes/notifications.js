/**
 * /api/notifications
 *  GET    /api/notifications              — all (or ?unread=true) for current user
 *  PATCH  /api/notifications/read-all    — mark all as read
 *  PATCH  /api/notifications/:id/read    — mark one as read
 */
const express = require('express');
const pool = require('../db/pool');
const { authRequired } = require('../middleware/auth');

const router = express.Router();
router.use(authRequired);

router.get('/', async (req, res) => {
  const unreadOnly = req.query.unread === 'true';
  const [rows] = await pool.query(
    `SELECT * FROM notifications WHERE user_id = ?${unreadOnly ? ' AND is_read = FALSE' : ''} ORDER BY created_at DESC`,
    [req.user.id]
  );
  res.json({ notifications: rows });
});

// read-all must be registered before /:id to avoid Express matching it as an id
router.patch('/read-all', async (req, res) => {
  await pool.query('UPDATE notifications SET is_read = TRUE WHERE user_id = ?', [req.user.id]);
  res.json({ updated: true });
});

router.patch('/:id/read', async (req, res) => {
  const [r] = await pool.query(
    'UPDATE notifications SET is_read = TRUE WHERE notification_id = ? AND user_id = ?',
    [req.params.id, req.user.id]
  );
  if (r.affectedRows === 0) return res.status(404).json({ error: 'Not found' });
  res.json({ updated: true });
});

module.exports = router;
