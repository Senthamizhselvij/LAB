const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User } = require('../models');
const { requireAuth, requireRole } = require('../middleware/auth');
const { asyncHandler, HttpError, audit } = require('../utils/helpers');

router.post('/login', asyncHandler(async (req, res) => {
  const { username = '', password = '' } = req.body;
  const user = await User.findOne({ username: String(username).trim() });
  if (!user || !(await bcrypt.compare(String(password), user.passwordHash))) throw new HttpError(401, 'Invalid username or password.');
  const payload = { id: user._id, username: user.username, role: user.role };
  const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES || '12h' });
  req.user = payload; await audit(req, 'LOGIN', 'User logged in');
  res.json({ token, user: { id: user._id, username: user.username, role: user.role } });
}));

router.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));

/* ---- user management (admin / hod) ---- */
const users = require('express').Router();
users.use(requireAuth, requireRole('admin', 'hod'));
users.get('/', asyncHandler(async (req, res) => res.json(await User.find().select('-passwordHash').sort({ createdAt: 1 }))));
users.post('/', asyncHandler(async (req, res) => {
  const { username, password, role } = req.body;
  if (!username || !password || password.length < 6) throw new HttpError(400, 'Username and a password of at least 6 characters are required.');
  if (!['admin', 'hod', 'staff'].includes(role)) throw new HttpError(400, 'Invalid role.');
  if (await User.findOne({ username })) throw new HttpError(400, 'Username already exists.');
  const u = await User.create({ username: username.trim(), passwordHash: await bcrypt.hash(password, 10), role });
  await audit(req, 'CREATE USER', `User ${u.username} (${role})`);
  res.status(201).json({ id: u._id });
}));
users.put('/:id', asyncHandler(async (req, res) => {
  const u = await User.findById(req.params.id); if (!u) throw new HttpError(404, 'User not found.');
  const { username, password, role } = req.body;
  if (String(u._id) === req.user.id && role && role !== u.role) throw new HttpError(400, 'You cannot change your own role.');
  if (username) u.username = username.trim();
  if (role) u.role = role;
  if (password) { if (password.length < 6) throw new HttpError(400, 'Password must be at least 6 characters.'); u.passwordHash = await bcrypt.hash(password, 10); }
  await u.save(); await audit(req, 'EDIT USER', `User ${u.username}`);
  res.json({ ok: true });
}));
users.delete('/:id', asyncHandler(async (req, res) => {
  if (req.params.id === req.user.id) throw new HttpError(400, 'You cannot delete the account you are logged in with.');
  const u = await User.findByIdAndDelete(req.params.id); if (!u) throw new HttpError(404, 'User not found.');
  await audit(req, 'DELETE USER', `User ${u.username}`);
  res.json({ ok: true });
}));

module.exports = { router, users };
