const router = require('express').Router();
const { Patient, PatientTest, AuditLog } = require('../models');
const { requireRole } = require('../middleware/auth');
const { asyncHandler, isDate, normReceipt, todayStr } = require('../utils/helpers');

/* NEW / OLD: a record is OLD when an earlier record (lower seq) has the same normalised Receipt ID.
 * Checked against the WHOLE patients collection, not just the selected dates. */
async function firstSeqByReceipt() {
  const all = await Patient.find({ receiptId: { $nin: [null, ''] } }).select('receiptId seq');
  const m = new Map();
  all.forEach((p) => { const k = normReceipt(p.receiptId); if (!m.has(k) || p.seq < m.get(k)) m.set(k, p.seq); });
  return m;
}

async function buildRows(from, to) {
  const patients = await Patient.find({ reportStatus: 'ACTIVE', patientDate: { $gte: from, $lte: to } }).sort({ patientDate: 1, patientName: 1 });
  const ids = patients.map((p) => p._id);
  const pts = await PatientTest.find({ patient: { $in: ids } }).populate('test', 'name price').sort({ createdAt: 1 });
  const first = await firstSeqByReceipt();
  const byPatient = new Map();
  pts.forEach((x) => { const k = String(x.patient); (byPatient.get(k) || byPatient.set(k, []).get(k)).push(x); });
  return patients.map((p) => {
    const list = byPatient.get(String(p._id)) || [];
    const price = (x) => (p.category === 'Normal' ? x.test.price : 0);
    const k = p.receiptId ? normReceipt(p.receiptId) : '';
    return {
      id: p._id, receiptId: p.receiptId, patientCode: p.patientCode, patientDate: p.patientDate, patientName: p.patientName,
      age: p.age, gender: p.gender, phone: p.phone, category: p.category, submitted: p.submitted,
      patientType: k && first.get(k) < p.seq ? 'OLD' : 'NEW',
      testCount: list.length, completedTests: list.filter((x) => x.status === 'COMPLETED').length, pendingTests: list.filter((x) => x.status !== 'COMPLETED').length,
      totalAmount: list.reduce((s, x) => s + price(x), 0),
      tests: list.map((x) => ({ name: x.test.name, price: price(x), status: x.status })),
    };
  });
}
function totals(rows) {
  return { patients: rows.length, newPatients: rows.filter((r) => r.patientType === 'NEW').length, oldPatients: rows.filter((r) => r.patientType === 'OLD').length,
    tests: rows.reduce((s, r) => s + r.testCount, 0), amount: rows.reduce((s, r) => s + r.totalAmount, 0) };
}

router.get('/daily', asyncHandler(async (req, res) => {
  const date = isDate(req.query.date) ? req.query.date : todayStr();
  const rows = await buildRows(date, date); res.json({ date, rows, totals: totals(rows) });
}));
router.get('/weekly', asyncHandler(async (req, res) => {
  const now = new Date(); const day = (now.getDay() + 6) % 7;
  const mon = new Date(now); mon.setDate(now.getDate() - day); const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
  let from = isDate(req.query.from) ? req.query.from : mon.toISOString().slice(0, 10);
  let to = isDate(req.query.to) ? req.query.to : sun.toISOString().slice(0, 10);
  if (from > to) [from, to] = [to, from];
  const rows = await buildRows(from, to); res.json({ from, to, rows, totals: totals(rows) });
}));
router.get('/summary', asyncHandler(async (req, res) => {
  let from = isDate(req.query.from) ? req.query.from : ''; let to = isDate(req.query.to) ? req.query.to : '';
  if (from && !to) to = from; if (to && !from) from = to;
  if (!from) { from = '0000-01-01'; to = '9999-12-31'; }
  if (from > to) [from, to] = [to, from];
  const rows = await buildRows(from, to); res.json({ from: from === '0000-01-01' ? '' : from, to: to === '9999-12-31' ? '' : to, rows, totals: totals(rows) });
}));
router.get('/cancelled', asyncHandler(async (req, res) => {
  const q = { reportStatus: 'CANCELLED' };
  if (isDate(req.query.from) || isDate(req.query.to)) {
    q.cancelledAt = {};
    if (isDate(req.query.from)) q.cancelledAt.$gte = new Date(req.query.from + 'T00:00:00');
    if (isDate(req.query.to)) q.cancelledAt.$lte = new Date(req.query.to + 'T23:59:59');
  }
  const rows = await Patient.find(q).sort({ cancelledAt: -1 });
  res.json(rows.map((p) => ({ id: p._id, receiptId: p.receiptId, patientDate: p.patientDate, reportDate: p.reportDate, patientName: p.patientName, age: p.age, gender: p.gender, phone: p.phone, testCount: p.testCount, totalAmount: p.totalAmount, cancelledAt: p.cancelledAt, cancelledBy: p.cancelledBy, cancelledByRole: p.cancelledByRole, cancelReason: p.cancelReason })));
}));

/* ---- activity log (admin / hod, read-only: there is no delete) ---- */
const audit = require('express').Router();
audit.use(requireRole('admin', 'hod'));
audit.get('/', asyncHandler(async (req, res) => {
  const q = {};
  if (req.query.username) q.username = new RegExp(String(req.query.username).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  if (req.query.action) q.action = req.query.action;
  const perPage = 50; const total = await AuditLog.countDocuments(q); const pages = Math.max(1, Math.ceil(total / perPage));
  const page = Math.min(Math.max(1, +req.query.page || 1), pages);
  const rows = await AuditLog.find(q).sort({ createdAt: -1 }).skip((page - 1) * perPage).limit(perPage);
  res.json({ rows, total, page, pages, actions: await AuditLog.distinct('action') });
}));

module.exports = { router, audit };
