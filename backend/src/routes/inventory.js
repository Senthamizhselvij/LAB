const router = require('express').Router();
const { InvItem, InvPurchase, InvUsage, Patient, PatientTest } = require('../models');
const { asyncHandler, HttpError, audit, isDate, todayStr } = require('../utils/helpers');

/* ---- unit handling (ml<->L, g<->kg), quantities rounded to 2 decimals ---- */
const NORM = { ml: 'ml', millilitre: 'ml', milliliter: 'ml', l: 'L', lt: 'L', ltr: 'L', litre: 'L', liter: 'L', dl: 'dl', g: 'g', gm: 'g', gram: 'g', kg: 'kg', mg: 'mg', pc: 'pcs', pcs: 'pcs', piece: 'pcs', pieces: 'pcs', test: 'tests', tests: 'tests' };
const normUnit = (u) => { const s = String(u || '').trim().replace(/\s+/g, ' '); return NORM[s.toLowerCase()] ?? s.toLowerCase(); };
const FAM = { ml: ['vol', 1], dl: ['vol', 100], L: ['vol', 1000], mg: ['mass', 1], g: ['mass', 1000], kg: ['mass', 1e6] };
const fam = (u) => FAM[u] || ['u:' + u, 1];
const baseUnit = (u) => (fam(u)[0] === 'vol' ? 'ml' : fam(u)[0] === 'mass' ? 'g' : u);
const unitType = (u) => (fam(u)[0] === 'vol' ? 'LIQUID' : u === 'tests' ? 'PER_TEST' : 'COUNT');
function convert(v, from, to) { if (from === to) return v; const a = fam(from), b = fam(to); if (a[0] !== b[0]) return null; return v * a[1] / b[1]; }
const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
function parseAmountUnit(v) {
  const m = String(v ?? '').replace(/,/g, '').trim().match(/^(\d{1,10}(?:\.\d{1,2})?)\s*([A-Za-z][A-Za-z0-9 ._-]{0,19})?$/);
  return m ? { value: +m[1], unit: normUnit(m[2] || '') } : null;
}
const containersFor = (qty, size, fallback) => (size > 0 ? (qty <= 0 ? 0 : Math.ceil(qty / size - 1e-6)) : fallback);
const NO_ITEM_TESTS = ['bt ct', 'bp', 'blood pressure'];
const needsNoItems = (name) => { const n = String(name).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); return NO_ITEM_TESTS.includes(n) || /\bsugar\b/.test(n); };

/* ---------------- MANUAL STOCK (purchases) ---------------- */
router.get('/items', asyncHandler(async (req, res) => res.json(await InvItem.find().sort({ itemName: 1 }))));

router.get('/purchases', asyncHandler(async (req, res) => res.json(await InvPurchase.find().sort({ billDate: -1, createdAt: -1 }).limit(200))));

router.post('/purchases', asyncHandler(async (req, res) => {
  const b = req.body; const errors = [];
  const billNumber = String(b.billNumber ?? '').trim(); const supplier = String(b.supplier ?? '').trim();
  const billAmount = Number(b.billAmount); const remark = String(b.remark ?? '').trim();
  if (!billNumber || billNumber.length > 100) errors.push('Bill Number is required (max 100 characters).');
  if (!isDate(b.billDate)) errors.push('Please choose a valid Bill Date.'); else if (b.billDate > todayStr()) errors.push('Bill Date cannot be in the future.');
  if (!(billAmount >= 0)) errors.push('Bill Amount must be a number (0 or more).');
  if (!supplier || supplier.length > 150) errors.push('Supplier is required (max 150 characters).');
  if (remark.length > 500) errors.push('Remark is too long (max 500 characters).');
  const rows = (Array.isArray(b.items) ? b.items : []).filter((r) => String(r.itemName ?? '').trim() || String(r.receivedQty ?? '').trim());
  if (!rows.length) errors.push('Add at least one stock item.');
  const parsed = []; const seen = new Set();
  rows.forEach((r, i) => {
    const label = `Item ${i + 1}`; const name = String(r.itemName ?? '').trim().replace(/\s+/g, ' ');
    const stockType = String(r.stockType ?? '').trim();
    if (!name) errors.push(`${label}: Item Name is required.`);
    if (!stockType) errors.push(`${label}: Stock with Type is required (Box, Bottle, Packet ...).`);
    const rs = Number(r.receivedStock || 0); if (!Number.isInteger(rs) || rs < 0) errors.push(`${label}: Received Stock must be a whole number.`);
    const q = parseAmountUnit(r.receivedQty); if (!q || q.value <= 0) errors.push(`${label}: Items Contained must be a number greater than 0 with its unit, e.g. 20 ml, 3 pcs or 2 L.`);
    if (seen.has(name.toLowerCase())) errors.push(`${label}: this item is entered twice on the same bill.`); seen.add(name.toLowerCase());
    if (name && stockType && q && q.value > 0) parsed.push({ name, stockType, rs, q, size: r.containerSize ? Number(r.containerSize) : null });
  });
  if (errors.length) throw new HttpError(400, errors.join(' '));
  if (await InvPurchase.findOne({ billNumber, supplier })) throw new HttpError(400, `Bill ${billNumber} from ${supplier} has already been entered.`);

  const items = [];
  for (const it of parsed) {
    let item = await InvItem.findOne({ itemName: it.name });
    if (!item) {
      const u = it.q.unit || 'pcs'; const bu = baseUnit(u);
      item = await InvItem.create({ itemName: it.name, unit: bu, unitType: unitType(bu), stockType: it.stockType, stockUnit: '' });
    }
    const raw = it.q.unit || item.unit; const qty = convert(it.q.value, raw, item.unit);
    if (qty === null) throw new HttpError(400, `"${it.name}": unit "${raw}" cannot be added to this item, which is kept in ${item.unit}.`);
    const prevStock = item.stockCount, prevQty = item.availableQty;
    const addQty = r2(qty); const newQty = r2(prevQty + addQty);
    if (it.size) item.containerSize = it.size;
    item.stockCount = it.size || item.containerSize ? containersFor(newQty, item.containerSize, prevStock + it.rs) : prevStock + it.rs;
    item.availableQty = newQty; item.stockType = it.stockType; await item.save();
    items.push({ item: item._id, itemName: item.itemName, stockType: it.stockType, receivedStock: it.rs, receivedQty: addQty, receivedQtyRaw: it.q.value, receivedQtyUnit: raw, prevStock, prevQty, totalStock: item.stockCount, totalQty: newQty });
  }
  const p = await InvPurchase.create({ billNumber, billDate: b.billDate, billAmount, supplier, remark: remark || undefined, createdBy: req.user.username, items });
  await audit(req, 'ADD STOCK', `Bill ${billNumber}, supplier ${supplier}, ${items.length} item(s)`);
  res.status(201).json(p);
}));

/* ---------------- TEST INVENTORY (usage per patient/test) ---------------- */
router.get('/usage/patients', asyncHandler(async (req, res) => {
  const q = { reportStatus: 'ACTIVE' };
  if (req.query.receiptId) q.receiptId = new RegExp(String(req.query.receiptId).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const rows = await Patient.find(q).sort({ seq: -1 }).limit(50);
  res.json(rows.map((p) => ({ id: p._id, receiptId: p.receiptId, patientDate: p.patientDate, patientName: p.patientName, patientCode: p.patientCode })));
}));

router.get('/usage/patient/:id', asyncHandler(async (req, res) => {
  const patient = await Patient.findById(req.params.id); if (!patient) throw new HttpError(404, 'Patient not found.');
  const pts = await PatientTest.find({ patient: patient._id }).populate('test', 'name');
  const tests = pts.map((x) => ({ id: x._id, name: x.test.name, noItems: needsNoItems(x.test.name) }));
  const usage = await InvUsage.find({ patient: patient._id }).populate('item', 'itemName unit').sort({ createdAt: 1 });
  const items = await InvItem.find().sort({ itemName: 1 });
  res.json({ patient: { id: patient._id, receiptId: patient.receiptId, patientName: patient.patientName, patientDate: patient.patientDate }, tests, items, usage });
}));

/* Each saved row opens at the item's latest closing balance and lowers it:
 * closing = opening - (used - returned) * testsPerformed. Never below zero. */
router.post('/usage/patient/:id', asyncHandler(async (req, res) => {
  const patient = await Patient.findById(req.params.id); if (!patient) throw new HttpError(404, 'Patient not found.');
  const rows = Array.isArray(req.body.rows) ? req.body.rows : [];
  if (!rows.length) throw new HttpError(400, 'Add at least one inventory row.');
  const date = isDate(req.body.date) ? req.body.date : todayStr();
  const balance = new Map(); const created = [];
  for (const r of rows) {
    const item = await InvItem.findById(r.itemId); if (!item) throw new HttpError(400, 'Choose a stock item for every row.');
    const used = Number(r.used), returned = Number(r.returned || 0), tests = Math.max(1, parseInt(r.testsPerformed || 1, 10));
    if (!(used >= 0) || !(returned >= 0) || returned > used) throw new HttpError(400, `${item.itemName}: used quantity must be ≥ 0 and returned cannot exceed used.`);
    const key = String(item._id);
    const opening = balance.has(key) ? balance.get(key) : item.availableQty;
    const closing = r2(opening - (used - returned) * tests);
    if (closing < 0) throw new HttpError(400, `${item.itemName}: not enough stock (available ${opening} ${item.unit}).`);
    balance.set(key, closing);
    const pt = r.patientTestId ? await PatientTest.findById(r.patientTestId).populate('test', 'name') : null;
    created.push({ patient: patient._id, patientTest: pt?._id || null, testName: pt?.test.name || r.testName || '', item: item._id, openingQty: r2(opening), usedQty: r2(used), returnedQty: r2(returned), testsPerformed: tests, closingQty: closing, usageDate: date, createdBy: req.user.username, updatedBy: req.user.username });
  }
  await InvUsage.insertMany(created);
  for (const [id, bal] of balance) { const it = await InvItem.findById(id); it.availableQty = bal; it.stockCount = containersFor(bal, it.containerSize, it.stockCount); await it.save(); }
  await audit(req, 'SAVE TEST INVENTORY', `Patient ${patient.seq}, ${created.length} row(s)`);
  res.status(201).json({ saved: created.length });
}));

router.get('/usage/daily', asyncHandler(async (req, res) => {
  const date = isDate(req.query.date) ? req.query.date : todayStr();
  const rows = await InvUsage.find({ usageDate: date }).populate('item', 'itemName unit').sort({ createdAt: 1 });
  const m = new Map();
  rows.forEach((u) => {
    const k = String(u.item._id); const s = m.get(k) || { itemName: u.item.itemName, unit: u.item.unit, timesUsed: 0, totalUsed: 0, closing: 0 };
    s.timesUsed++; s.totalUsed = r2(s.totalUsed + (u.usedQty - u.returnedQty) * u.testsPerformed); s.closing = u.closingQty; m.set(k, s);
  });
  res.json({ date, summary: [...m.values()] });
}));

module.exports = router;
