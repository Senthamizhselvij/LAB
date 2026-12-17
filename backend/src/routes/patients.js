const router = require('express').Router();
const { Patient, PatientTest, Test, ResultHistory, nextSeq } = require('../models');
const { requireRole } = require('../middleware/auth');
const { referenceRangeForGender, isResultOutOfReferenceRange } = require('../utils/rangeUtils');
const { asyncHandler, HttpError, audit, isZeroBill, billedPrice, todayStr, isDate, hydrateTests, getTestCategory, recalcTotals } = require('../utils/helpers');

const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/* ---------- validation shared by create / edit ---------- */
function validatePatient(b) {
  const errors = [];
  const receiptId = String(b.receiptId ?? '').trim().toUpperCase() || null;
  const patientCode = String(b.patientCode ?? '').trim() || null;
  const age = Number(b.age);
  const phone = String(b.phone ?? '').replace(/[\s\-()+]/g, '');
  if (receiptId && (receiptId.length > 100 || !/^[A-Z0-9]+$/.test(receiptId))) errors.push('Receipt ID can contain letters and numbers only.');
  if (patientCode && patientCode.length > 255) errors.push('Patient ID can contain up to 255 characters.');
  if (!String(b.patientName ?? '').trim()) errors.push('Please enter the patient name.');
  if (!(age >= 1 && age <= 120) || Math.round(age * 10) / 10 !== age) errors.push('Please enter a valid age between 1 and 120 (up to one decimal place, e.g. 4.5).');
  if (!/^[0-9]{10,15}$/.test(phone)) errors.push('Please enter a valid phone number (10 to 15 digits).');
  if (!['Normal', 'Blind', 'Member'].includes(b.category || 'Normal')) errors.push('Please select a valid patient category.');
  const patientDate = b.patientDate || todayStr();
  if (!isDate(patientDate)) errors.push('Please select a valid registration date.');
  else if (patientDate > todayStr()) errors.push('Registration date cannot be in the future.');
  if (errors.length) throw new HttpError(400, errors.join(' '));
  return {
    receiptId, patientCode, age, phone, patientDate,
    patientName: String(b.patientName).trim(),
    gender: ['Male', 'Female', 'Other'].includes(b.gender) ? b.gender : 'Male',
    category: b.category || 'Normal',
    address: String(b.address ?? '').trim(),
  };
}

const view = (p) => ({ id: p._id, seq: p.seq, receiptId: p.receiptId, patientDate: p.patientDate, reportDate: p.reportDate, patientName: p.patientName, patientCode: p.patientCode, age: p.age, gender: p.gender, category: p.category, phone: p.phone, address: p.address, referredBy: p.referredBy, testCount: p.testCount, totalAmount: p.totalAmount, testBudget: p.testBudget, submitted: p.submitted, reportStatus: p.reportStatus, cancelledAt: p.cancelledAt, cancelledBy: p.cancelledBy, cancelReason: p.cancelReason });

async function loadPatient(id) {
  const p = await Patient.findById(id).catch(() => null);
  if (!p) throw new HttpError(404, 'Patient record not found.');
  return p;
}

/* ---------- dashboard ---------- */
router.get('/dashboard', asyncHandler(async (req, res) => {
  const q = { reportStatus: 'ACTIVE' };
  if (req.query.receiptId) q.receiptId = new RegExp(esc(req.query.receiptId.trim()), 'i');
  const [recent, patients, tests, pending] = await Promise.all([
    Patient.find(q).sort({ seq: -1 }).limit(25),
    Patient.countDocuments(), PatientTest.countDocuments({ status: 'COMPLETED' }), PatientTest.countDocuments({ status: 'PENDING' }),
  ]);
  res.json({ stats: { patients, tests, pending }, recent: recent.map(view) });
}));

/* ---------- records (10 per page + search) ---------- */
router.get('/', asyncHandler(async (req, res) => {
  const q = { reportStatus: 'ACTIVE' };
  const { receiptId, patientCode, patientName, phone } = req.query;
  if (receiptId) q.receiptId = new RegExp(esc(receiptId.trim()), 'i');
  if (patientCode) q.patientCode = new RegExp(esc(patientCode.trim()), 'i');
  if (patientName) q.patientName = new RegExp(esc(patientName.trim()), 'i');
  if (phone) q.phone = new RegExp(esc(phone.trim()), 'i');
  const perPage = 10; const total = await Patient.countDocuments(q);
  const pages = Math.max(1, Math.ceil(total / perPage)); const page = Math.min(Math.max(1, +req.query.page || 1), pages);
  const rows = await Patient.find(q).sort({ seq: -1 }).skip((page - 1) * perPage).limit(perPage);
  res.json({ rows: rows.map(view), total, page, pages });
}));

router.post('/', asyncHandler(async (req, res) => {
  const d = validatePatient(req.body);
  const p = await Patient.create({ ...d, seq: await nextSeq('patient') });
  await audit(req, 'CREATE PATIENT', `Patient DB ID ${p.seq}, Patient ID ${d.patientCode}, Receipt ID ${d.receiptId}, Category ${d.category}`);
  res.status(201).json(view(p));
}));

router.get('/:id', asyncHandler(async (req, res) => res.json(view(await loadPatient(req.params.id)))));

router.put('/:id', asyncHandler(async (req, res) => {
  const p = await loadPatient(req.params.id);
  Object.assign(p, validatePatient(req.body)); await p.save(); await recalcTotals(p._id);
  await audit(req, 'EDIT PATIENT', `Patient ${p.seq}`);
  res.json(view(await loadPatient(p._id)));
}));

/* ---------- patient tests / billing ---------- */
async function testsPayload(p) {
  const pts = await PatientTest.find({ patient: p._id }).populate('test', 'name price').sort({ createdAt: 1 });
  const items = pts.map((x) => ({ id: x._id, testId: x.test._id, testName: x.test.name, price: billedPrice(p, x.test.price), status: x.status, resultDate: x.resultDate, completedAt: x.completedAt }));
  const spent = items.reduce((s, i) => s + i.price, 0);
  const completed = items.filter((i) => i.status === 'COMPLETED').length;
  return {
    patient: view(p), tests: items, totalAmount: spent,
    completed, pending: items.length - completed,
    remainingBudget: p.testBudget == null ? 0 : Math.max(0, p.testBudget - spent),
    allCompleted: items.length > 0 && completed === items.length,
  };
}
router.get('/:id/tests', asyncHandler(async (req, res) => res.json(await testsPayload(await loadPatient(req.params.id)))));

router.post('/:id/budget', asyncHandler(async (req, res) => {
  const p = await loadPatient(req.params.id);
  const amt = Number(req.body.testBudget);
  if (!(amt > 0 && amt <= 10000000)) throw new HttpError(400, 'Enter a valid total amount greater than ₹0.');
  if (isZeroBill(p)) throw new HttpError(400, 'No amount needs to be set for Blind / Member patients. All tests are billed at ₹0.');
  if (p.submitted || p.reportStatus === 'CANCELLED') throw new HttpError(400, 'The test amount cannot be set after report submission or cancellation.');
  if (p.testBudget != null) throw new HttpError(400, 'The test amount is already locked and cannot be changed.');
  if (await PatientTest.countDocuments({ patient: p._id })) throw new HttpError(400, 'Set the test amount before adding any tests.');
  p.testBudget = amt; await p.save();
  await audit(req, 'LOCK TEST BUDGET', `Patient ${p.seq}, locked amount ₹${amt.toFixed(2)}`);
  res.json(await testsPayload(p));
}));

router.post('/:id/tests', asyncHandler(async (req, res) => {
  const p = await loadPatient(req.params.id);
  if (p.submitted || p.reportStatus === 'CANCELLED') throw new HttpError(400, 'Tests cannot be added after submission or cancellation.');
  const test = await Test.findById(req.body.testId); if (!test || !test.isActive) throw new HttpError(404, 'Test not found.');
  if (await PatientTest.findOne({ patient: p._id, test: test._id })) throw new HttpError(400, 'This test is already added.');
  if (!isZeroBill(p)) {
    if (p.testBudget == null) throw new HttpError(400, 'Set the total test amount before adding tests.');
    const cur = await testsPayload(p);
    if (test.price > cur.remainingBudget + 0.0001) throw new HttpError(400, 'This test exceeds the remaining balance.');
  }
  await PatientTest.create({ patient: p._id, test: test._id });
  await audit(req, 'ADD TEST', `Patient ${p.seq}, Test ${test.name}`);
  res.status(201).json(await testsPayload(p));
}));

router.delete('/tests/:ptId', asyncHandler(async (req, res) => {
  const pt = await PatientTest.findById(req.params.ptId).populate('test', 'name'); if (!pt) throw new HttpError(404, 'Test record not found.');
  const p = await loadPatient(pt.patient);
  if (p.submitted) throw new HttpError(400, 'Finalized patient tests cannot be cancelled.');
  if (pt.status === 'COMPLETED') throw new HttpError(400, 'A completed test cannot be removed.');
  await pt.deleteOne(); await recalcTotals(p._id);
  await audit(req, 'CANCEL PATIENT TEST', `Patient ${p.seq}, Test ${pt.test.name}`);
  res.json(await testsPayload(p));
}));

router.put('/:id/report-date', asyncHandler(async (req, res) => {
  const p = await loadPatient(req.params.id);
  if (!isDate(req.body.reportDate) || req.body.reportDate > todayStr()) throw new HttpError(400, 'Please choose a valid report date (not in the future).');
  p.reportDate = req.body.reportDate; await p.save(); res.json(view(p));
}));

router.put('/:id/referred-by', asyncHandler(async (req, res) => {
  const p = await loadPatient(req.params.id);
  p.referredBy = String(req.body.referredBy ?? '').trim().slice(0, 150) || null; await p.save(); res.json(view(p));
}));

router.post('/:id/submit', asyncHandler(async (req, res) => {
  const p = await loadPatient(req.params.id);
  if (p.submitted) throw new HttpError(400, 'Patient has already been submitted.');
  const pts = await PatientTest.find({ patient: p._id });
  if (!pts.length) throw new HttpError(400, 'Cannot submit patient: at least one test must be added.');
  if (pts.some((t) => t.status !== 'COMPLETED')) throw new HttpError(400, 'Please complete all selected tests before submitting.');
  p.submitted = true; p.reportDate = todayStr(); await p.save(); await recalcTotals(p._id);
  await audit(req, 'SUBMIT PATIENT REPORT', `Patient ${p.seq}`);
  res.json(view(await loadPatient(p._id)));
}));

router.post('/:id/cancel', asyncHandler(async (req, res) => {
  const p = await loadPatient(req.params.id);
  const reason = String(req.body.reason ?? '').trim();
  if (!reason) throw new HttpError(400, 'A cancellation reason is required.');
  if (p.reportStatus === 'CANCELLED') throw new HttpError(400, 'This report is already cancelled.');
  p.reportStatus = 'CANCELLED'; p.cancelledAt = new Date(); p.cancelledBy = req.user.username; p.cancelledByRole = req.user.role; p.cancelReason = reason.slice(0, 255);
  await p.save();
  await audit(req, 'CANCEL REPORT', `Patient ${p.seq}: ${reason}`);
  res.json({ ok: true });
}));

/* ---------- result entry form ---------- */
async function loadOrder(ptId) {
  const pt = await PatientTest.findById(ptId).populate('test'); if (!pt) throw new HttpError(404, 'Test record not found.');
  const patient = await loadPatient(pt.patient);
  const [test] = await hydrateTests(pt.test);
  return { pt, patient, test };
}
function expectedParams(test) {
  const seen = new Set(); const out = [];
  for (const p of test.parameters.filter((x) => x.isActive)) {
    const k = `${(p.group || '').trim()}|${p.description.trim()}`.toLowerCase();
    if (!k || seen.has(k)) continue; seen.add(k); out.push(p);
  }
  return out;
}
const flagsFor = (name) => {
  const n = String(name).trim().toLowerCase();
  const f = { isMx: n === 'mx test', isSputum: n === 'sputum for afb', isUrine: n === 'urine (routine / microscopic)', isCbc: n === 'cbc', isHiv: n === 'hiv', isMalaria: n === 'malaria antigen' };
  f.hideUnit = f.isUrine || f.isHiv || f.isMalaria; f.hideReference = f.isUrine;
  return f;
};

router.get('/tests/:ptId/form', asyncHandler(async (req, res) => {
  const { pt, patient, test } = await loadOrder(req.params.ptId);
  const vals = new Map(pt.results.map((r) => [String(r.parameter), r.value]));
  const bolds = new Map(pt.results.map((r) => [String(r.parameter), !!r.bold]));
  const hist = await ResultHistory.find({ patientTest: pt._id }).sort({ changedAt: 1 });
  const counts = {}; hist.forEach((h) => { counts[h.parameter] = (counts[h.parameter] || 0) + 1; });
  res.json({
    patient: view(patient), flags: flagsFor(test.name),
    order: { id: pt._id, testName: test.name, status: pt.status, resultDate: pt.resultDate, mxInoculationDate: pt.mxInoculationDate, mxReadingDate: pt.mxReadingDate, sputumGrade: pt.sputumGrade, submitted: patient.submitted },
    parameters: expectedParams(test).map((p) => {
      const result = vals.get(String(p._id)) || '';
      const range = referenceRangeForGender(p.referenceRange, patient.gender); // LIVE range
      return { id: p._id, description: p.description, group: p.group, unit: p.unit, referenceRange: range, result, bold: bolds.get(String(p._id)) || false, outOfRange: isResultOutOfReferenceRange(result, range), historyCount: counts[p._id] || (result ? 1 : 0) };
    }),
    history: hist.map((h) => ({ parameter: h.parameter, oldResult: h.oldResult, newResult: h.newResult, reason: h.reason, changedBy: h.changedBy, changedAt: h.changedAt })),
  });
}));

router.put('/tests/:ptId/results', asyncHandler(async (req, res) => {
  const { pt, patient, test } = await loadOrder(req.params.ptId);
  if (patient.reportStatus === 'CANCELLED') throw new HttpError(400, 'This report is cancelled.');
  const b = req.body; const bolds = b.bold || {}; const results = b.results || {}; const reasons = b.reasons || {}; const dates = b.dates || {};
  const flags = flagsFor(test.name);
  let resultDate = isDate(b.resultDate) && b.resultDate <= todayStr() ? b.resultDate : (pt.resultDate || todayStr());
  if (flags.isMx) {
    if (!isDate(b.mxInoculationDate) || !isDate(b.mxReadingDate)) throw new HttpError(400, 'Please enter both Date of inoculation and Date of Reading.');
    if (b.mxReadingDate < b.mxInoculationDate) throw new HttpError(400, 'Date of Reading cannot be before Date of inoculation.');
    resultDate = b.mxReadingDate;
  }
  const current = new Map(pt.results.map((r) => [String(r.parameter), String(r.value).trim()]));
  const curBold = new Map(pt.results.map((r) => [String(r.parameter), !!r.bold]));
  const next = []; let entered = 0;
  for (const p of expectedParams(test)) {
    const id = String(p._id);
    const old = current.get(id) || '';
    let val = String(results[id] ?? '').trim();
    let hc = await ResultHistory.countDocuments({ patientTest: pt._id, parameter: p._id });
    if (hc === 0 && old !== '') hc = 1;
    if (val !== '' && val !== old) {
      const reason = String(reasons[id] ?? '').trim();
      if (hc >= 3) throw new HttpError(400, `Maximum 3 result entries are allowed for ${p.description}.`);
      if (old !== '' && !reason) throw new HttpError(400, `Please enter the reason for changing the existing result for ${p.description}.`);
      const d = isDate(dates[id]) ? dates[id] : todayStr();
      await ResultHistory.create({ patientTest: pt._id, parameter: p._id, oldResult: old || null, newResult: val, reason: old === '' ? 'Initial result' : reason, changedBy: req.user.username, changedAt: new Date(`${d}T${new Date().toTimeString().slice(0, 8)}`) });
    } else if (val === '') val = old;      // blank keeps previous value (same as the PHP app)
    if (val === '') continue;
    next.push({ parameter: p._id, value: val, bold: id in bolds ? !!bolds[id] : (curBold.get(id) || false) }); entered++;
  }
  pt.results = next;
  if (flags.isSputum) pt.sputumGrade = String(b.sputumGrade ?? '').trim() || null;
  if (flags.isMx) { pt.mxInoculationDate = b.mxInoculationDate; pt.mxReadingDate = b.mxReadingDate; }
  if (entered > 0) { pt.status = 'COMPLETED'; pt.resultDate = resultDate; pt.completedAt = new Date(`${resultDate}T00:00:00`); }
  else { pt.status = 'PENDING'; pt.resultDate = null; pt.completedAt = null; }
  await pt.save(); await recalcTotals(patient._id);
  await audit(req, 'SAVE TEST RESULT', `Patient ${patient.seq}, Test ${test.name}, Entered parameters: ${entered}`);
  res.json({ ok: true, entered });
}));

/* ---------- final report (ranges resolved LIVE at this moment) ---------- */
router.get('/:id/report', asyncHandler(async (req, res) => {
  const p = await loadPatient(req.params.id);
  const pts = await PatientTest.find({ patient: p._id }).populate('test').sort({ createdAt: 1 });
  const hydrated = await hydrateTests(pts.map((x) => x.test));
  const map = new Map(hydrated.map((t) => [String(t._id), t]));
  const withResults = []; const pending = [];
  for (const pt of pts) {
    const test = map.get(String(pt.test._id));
    const vals = new Map(pt.results.map((r) => [String(r.parameter), r.value]));
    const boldMap = new Map(pt.results.map((r) => [String(r.parameter), !!r.bold]));
    const seen = new Set(); const params = [];
    for (const prm of test.parameters.filter((x) => x.isActive)) {
      const v = vals.get(String(prm._id)); if (v === undefined || String(v).trim() === '') continue;
      const k = `${(prm.group || '').trim()}|${prm.description.trim()}`.toLowerCase(); if (seen.has(k)) continue; seen.add(k);
      const range = referenceRangeForGender(prm.referenceRange, p.gender);
      params.push({ id: prm._id, description: prm.description, group: prm.group, unit: prm.unit, referenceRange: range, result: v, bold: boldMap.get(String(prm._id)) || false, outOfRange: isResultOutOfReferenceRange(v, range) });
    }
    const flags = flagsFor(test.name);
    if (params.length) {
      withResults.push({ patientTestId: pt._id, testName: test.name, category: getTestCategory(test.name), resultDate: pt.resultDate, mxInoculationDate: pt.mxInoculationDate, mxReadingDate: pt.mxReadingDate, sputumGrade: pt.sputumGrade, ...flags,
        showUnit: !flags.hideUnit && params.some((x) => x.unit && x.unit.trim() !== '' && x.unit.trim() !== '-'), parameters: params });
    } else pending.push({ patientTestId: pt._id, testName: test.name });
  }
  const grouped = {}; withResults.forEach((t) => { (grouped[t.category] = grouped[t.category] || []).push(t); });
  res.json({ patient: view(p), totalTests: pts.length, pending, categories: Object.entries(grouped).map(([name, tests]) => ({ name, tests })) });
}));

module.exports = router;
