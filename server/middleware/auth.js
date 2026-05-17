/**
 * Auth middleware — verifies the JWT in the Authorization header.
 * Attaches { id, role, name } to req.user.
 *
 * Use:
 *    router.get('/me', authRequired, handler)
 *    router.post('/exams', authRequired, requireRole('Faculty'), handler)
 */
const jwt = require('jsonwebtoken');
require('dotenv').config();

function authRequired(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Missing token' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = payload; // { id, role, name, ...subId }
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
    if (!roles.includes(req.user.role))
      return res.status(403).json({ error: 'Forbidden' });
    next();
  };
}

module.exports = { authRequired, requireRole };
