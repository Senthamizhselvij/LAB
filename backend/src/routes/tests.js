const router = require('express').Router();
const { Test, RangeChange } = require('../models');
const { requireRole } = require('../middleware/auth');
const { asyncHandler, HttpError, hydrateTests, getTestCategory, audit } = require('../utils/helpers');

/* Test catalog (id, name, price, category) */
router.get('/', asyncHandler(async (req, res) => {
  const tests = await Test.find({ isActive: true }).sort({ isPackage: 1, name: 1 }).select('name price isPackage');
  res.json(tests.map((t) => ({ id: t._id, name: t.name, price: t.price, isPackage: t.isPackage, category: getTestCategory(t.name) })));
}));

/* One test with LIVE reference ranges (package params inherit from components) */
router.get('/:id', asyncHandler(async (req, res) => {
  const t = await Test.findById(req.params.id); if (!t) throw new HttpError(404, 'Test not found.');
  const [h] = await hydrateTests(t);
  res.json({ id: h._id, name: h.name, price: h.price, isPackage: h.isPackage, parameters: h.parameters.filter((p) => p.isActive) });
}));

/* ======================= REFERENCE RANGE EDITOR =======================
 * Saves the new range/unit on the master parameter. Because reports and
 * result forms read the range live (no per-result copy), the change shows up
 * in ALL reports - old and new - immediately.                           */
router.put('/:id/ranges', requireRole('admin', 'hod'), asyncHandler(async (req, res) => {
  const test = await Test.findById(req.params.id); if (!test) throw new HttpError(404, 'Test not found.');
  if (test.isPackage) throw new HttpError(400, 'Package ranges are inherited from the individual tests. Edit the component test instead.');
  const changes = Array.isArray(req.body.changes) ? req.body.changes : [];
  let count = 0;
  for (const c of changes) {
    const p = test.parameters.id(c.parameterId); if (!p) continue;
    for (const field of ['referenceRange', 'unit']) {
      if (c[field] === undefined) continue;
      const nv = String(c[field]).trim();
      if (nv.length > 200) throw new HttpError(400, 'Value is too long (max 200 characters).');
      if (nv !== (p[field] || '')) {
        await RangeChange.create({ test: test._id, testName: test.name, parameter: p._id, description: p.description, field, oldValue: p[field] || '', newValue: nv, changedBy: req.user.username });
        p[field] = nv; count++;
      }
    }
  }
  if (count) { await test.save(); await audit(req, 'EDIT REFERENCE RANGE', `${test.name}: ${count} value(s) changed`); }
  res.json({ changed: count });
}));

router.get('/:id/range-history', asyncHandler(async (req, res) => {
  const rows = await RangeChange.find({ test: req.params.id }).sort({ changedAt: -1 }).limit(200);
  res.json(rows);
}));

router.put('/:id/price', requireRole('admin', 'hod'), asyncHandler(async (req, res) => {
  const price = Number(req.body.price);
  if (!(price >= 0)) throw new HttpError(400, 'Enter a valid price.');
  const t = await Test.findByIdAndUpdate(req.params.id, { price }, { new: true });
  await audit(req, 'EDIT TEST PRICE', `${t.name} => ${price}`);
  res.json({ ok: true });
}));

module.exports = router;
