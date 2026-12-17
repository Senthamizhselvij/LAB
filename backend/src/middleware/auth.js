const jwt = require('jsonwebtoken');
const { HttpError } = require('../utils/helpers');

function requireAuth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return next(new HttpError(401, 'Please log in.'));
  try {
    const p = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: p.id, username: p.username, role: p.role };
    next();
  } catch { next(new HttpError(401, 'Session expired. Please log in again.')); }
}
const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user?.role) ? next() : next(new HttpError(403, 'You do not have permission for this action.'));

module.exports = { requireAuth, requireRole };
