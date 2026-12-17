const { AuditLog, Patient, PatientTest, Test } = require('../models');

const ZERO_BILL = ['Blind', 'Member'];
const isZeroBill = (p) => !!p && ZERO_BILL.includes(p.category);
const billedPrice = (p, price) => (isZeroBill(p) ? 0 : Number(price) || 0);
const todayStr = () => new Date().toISOString().slice(0, 10);
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !isNaN(Date.parse(s));
const normReceipt = (r) => String(r ?? '').replace(/\s+/g, '').toUpperCase();

async function audit(req, action, details = '') {
  try {
    await AuditLog.create({ userId: req.user?.id, username: req.user?.username || 'unknown', action, details });
  } catch (_) { /* auditing must never break the workflow */ }
}

function getTestCategory(testName) {
  const name = String(testName).toLowerCase().trim();
  if (name.includes('health checkup package') || name.includes('full body checkup')) return 'HEALTH CHECKUP PACKAGES';
  const sero = ['widal', 'ra factor', 'vdrl', 'blood group', 'sputum for afb', 'crp', 'pregnancy', 'malaria', 'typhidot', 'viral marker', 'hiv / hcv', 'p/s for mp'];
  if (sero.some((n) => name.includes(n))) return 'SEROLOGY & IMMUNOLOGY';
  const bio = ['thyroid', 'tsh', 'blood sugar', 'hba1c', 'vitamin', 'kidney', 'urea', 'creatinine', 'calcium', 'uric acid', 'liver', 'bilirubin', 's.g.o.t', 's.g.p.t', 'protein', 'albumin', 'lipid', 'cholesterol', 'triglyceride', 'l.d.l'];
  if (bio.some((n) => name.includes(n))) return 'BIOCHEMISTRY';
  return 'HEMATOLOGY';
}

/**
 * Parameters of a test with unit / referenceRange resolved LIVE.
 * Package parameters read from the component test's parameter, so one edit
 * to a component range is reflected everywhere (reports, packages, forms).
 */
async function hydrateTests(tests) {
  const list = Array.isArray(tests) ? tests : [tests];
  const needed = new Set();
  list.forEach((t) => t.parameters.forEach((p) => p.sourceTest && needed.add(String(p.sourceTest))));
  const have = new Map(list.map((t) => [String(t._id), t]));
  const missing = [...needed].filter((id) => !have.has(id));
  if (missing.length) (await Test.find({ _id: { $in: missing } })).forEach((t) => have.set(String(t._id), t));
  return list.map((t) => {
    const obj = t.toObject();
    obj.parameters = obj.parameters.map((p) => {
      if (p.sourceTest && p.sourceParam) {
        const src = have.get(String(p.sourceTest));
        const sp = src && src.parameters.id(p.sourceParam);
        if (sp) return { ...p, unit: sp.unit, referenceRange: sp.referenceRange, price: sp.price, inherited: true };
      }
      return { ...p, inherited: false };
    });
    return obj;
  });
}

async function recalcTotals(patientId) {
  const patient = await Patient.findById(patientId);
  if (!patient) return;
  const pts = await PatientTest.find({ patient: patientId, status: 'COMPLETED' }).populate('test');
  let total = 0;
  if (!isZeroBill(patient)) {
    const hyd = await hydrateTests(pts.map((x) => x.test));
    const map = new Map(hyd.map((t) => [String(t._id), t]));
    for (const pt of pts) {
      const t = map.get(String(pt.test._id));
      if (/^bt \/ ct$/i.test(t.name.trim())) { total += t.price; continue; }
      const entered = new Set(pt.results.filter((r) => String(r.value).trim() !== '').map((r) => String(r.parameter)));
      const paramTotal = t.parameters.filter((p) => entered.has(String(p._id))).reduce((s, p) => s + (p.price || 0), 0);
      total += t.parameters.length && paramTotal > 0 ? paramTotal : t.price;
    }
  }
  patient.testCount = pts.length;
  patient.totalAmount = total;
  await patient.save();
}

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }

module.exports = { isZeroBill, billedPrice, todayStr, isDate, normReceipt, audit, getTestCategory, hydrateTests, recalcTotals, asyncHandler, HttpError };
