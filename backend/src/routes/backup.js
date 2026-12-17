const router = require('express').Router();
const mongoose = require('mongoose');
const { requireRole } = require('../middleware/auth');
const { EJSON } = require('bson');
const { asyncHandler, HttpError, audit } = require('../utils/helpers');

router.use(requireRole('admin'));
const COLLECTIONS = () => Object.keys(mongoose.connection.collections);

router.get('/export', asyncHandler(async (req, res) => {
  const data = { app: 'pathology-lab-mern', exportedAt: new Date().toISOString(), collections: {} };
  for (const name of COLLECTIONS()) data.collections[name] = EJSON.serialize(await mongoose.connection.collections[name].find({}).toArray());
  await audit(req, 'BACKUP EXPORT', 'Full database export');
  res.setHeader('Content-Disposition', `attachment; filename="pathology-backup-${new Date().toISOString().slice(0, 10)}.json"`);
  res.json(data);
}));

router.post('/restore', asyncHandler(async (req, res) => {
  const { collections } = req.body || {};
  if (!collections || typeof collections !== 'object') throw new HttpError(400, 'Invalid backup file.');
  if (req.body.confirm !== 'RESTORE') throw new HttpError(400, 'Type RESTORE to confirm.');
  for (const [name, docs] of Object.entries(collections)) {
    if (!mongoose.connection.collections[name]) continue;
    const col = mongoose.connection.collections[name];
    await col.deleteMany({});
    if (docs.length) await col.insertMany(EJSON.deserialize(docs));
  }
  await audit(req, 'BACKUP RESTORE', 'Database restored from backup');
  res.json({ ok: true });
}));

module.exports = router;
