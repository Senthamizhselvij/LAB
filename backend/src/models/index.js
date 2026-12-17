const mongoose = require('mongoose');
const { Schema } = mongoose;

/* ---------- counters (auto-increment patient sequence) ---------- */
const Counter = mongoose.model('Counter', new Schema({ _id: String, seq: { type: Number, default: 0 } }));
async function nextSeq(name) {
  const c = await Counter.findByIdAndUpdate(name, { $inc: { seq: 1 } }, { new: true, upsert: true });
  return c.seq;
}

/* ---------- users ---------- */
const User = mongoose.model('User', new Schema({
  username: { type: String, required: true, unique: true, trim: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['admin', 'hod', 'staff'], default: 'staff' },
}, { timestamps: true }));

/* ---------- test catalog ----------
 * THE ONLY PLACE a reference range is stored is Test.parameters[].referenceRange.
 * Results never copy it, so editing it changes every old and new report at once.
 * Package parameters point (sourceTest/sourceParam) at the component test's
 * parameter and always read unit/range from there. */
const ParameterSchema = new Schema({
  description: { type: String, required: true },
  group: { type: String, default: '' },
  unit: { type: String, default: '' },
  referenceRange: { type: String, default: '' },
  price: { type: Number, default: null },
  isActive: { type: Boolean, default: true },
  sourceTest: { type: Schema.Types.ObjectId, ref: 'Test', default: null },
  sourceParam: { type: Schema.Types.ObjectId, default: null },
});
const Test = mongoose.model('Test', new Schema({
  name: { type: String, required: true, unique: true },
  price: { type: Number, required: true },
  isPackage: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true },
  parameters: [ParameterSchema],
}, { timestamps: true }));

/* history of every reference range / unit edit */
const RangeChange = mongoose.model('RangeChange', new Schema({
  test: { type: Schema.Types.ObjectId, ref: 'Test', index: true },
  testName: String,
  parameter: Schema.Types.ObjectId,
  description: String,
  field: { type: String, enum: ['referenceRange', 'unit'] },
  oldValue: String,
  newValue: String,
  changedBy: String,
  changedAt: { type: Date, default: Date.now },
}));

/* ---------- patients ---------- */
const Patient = mongoose.model('Patient', new Schema({
  seq: { type: Number, index: true },
  receiptId: { type: String, default: null, index: true },
  patientDate: { type: String, required: true, index: true }, // YYYY-MM-DD
  reportDate: { type: String, default: null },
  patientName: { type: String, required: true },
  patientCode: { type: String, default: null },
  age: { type: Number, required: true },
  gender: { type: String, enum: ['Male', 'Female', 'Other'], default: 'Male' },
  category: { type: String, enum: ['Normal', 'Blind', 'Member'], default: 'Normal' },
  phone: { type: String, required: true },
  address: { type: String, default: '' },
  referredBy: { type: String, default: null },
  testCount: { type: Number, default: 0 },
  totalAmount: { type: Number, default: 0 },
  testBudget: { type: Number, default: null },
  submitted: { type: Boolean, default: false },
  reportStatus: { type: String, enum: ['ACTIVE', 'CANCELLED'], default: 'ACTIVE', index: true },
  cancelledAt: Date,
  cancelledBy: String,
  cancelledByRole: String,
  cancelReason: String,
}, { timestamps: true }));

const PatientTest = mongoose.model('PatientTest', new Schema({
  patient: { type: Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
  test: { type: Schema.Types.ObjectId, ref: 'Test', required: true },
  status: { type: String, enum: ['PENDING', 'COMPLETED'], default: 'PENDING', index: true },
  completedAt: Date,
  resultDate: { type: String, default: null },
  mxInoculationDate: { type: String, default: null },
  mxReadingDate: { type: String, default: null },
  sputumGrade: { type: String, default: null },
  // NOTE: only the entered value is stored. No unit / range copy.
  results: [{ parameter: Schema.Types.ObjectId, value: String, bold: { type: Boolean, default: false }, _id: false }],
}, { timestamps: true }));
PatientTest.schema.index({ patient: 1, test: 1 }, { unique: true });

const ResultHistory = mongoose.model('ResultHistory', new Schema({
  patientTest: { type: Schema.Types.ObjectId, ref: 'PatientTest', index: true },
  parameter: Schema.Types.ObjectId,
  oldResult: String,
  newResult: String,
  reason: String,
  changedBy: String,
  changedAt: { type: Date, default: Date.now },
}));

const AuditLog = mongoose.model('AuditLog', new Schema({
  userId: Schema.Types.ObjectId,
  username: String,
  action: { type: String, index: true },
  details: String,
  createdAt: { type: Date, default: Date.now, index: true },
}));

/* ---------- inventory ---------- */
const InvItem = mongoose.model('InvItem', new Schema({
  itemName: { type: String, required: true, unique: true },
  unitType: { type: String, enum: ['LIQUID', 'PER_TEST', 'COUNT'], default: 'COUNT' },
  unit: { type: String, default: 'pcs' },
  stockCount: { type: Number, default: 0 },
  availableQty: { type: Number, default: 0 },
  containerSize: { type: Number, default: null },
  stockType: { type: String, default: '' },
  stockUnit: { type: String, default: '' },
}, { timestamps: true }));

const InvPurchase = mongoose.model('InvPurchase', new Schema({
  billNumber: { type: String, required: true },
  billDate: { type: String, required: true },
  billAmount: { type: Number, default: 0 },
  supplier: { type: String, required: true },
  remark: String,
  createdBy: String,
  items: [{
    item: { type: Schema.Types.ObjectId, ref: 'InvItem' },
    itemName: String,
    stockType: String,
    receivedStock: Number,
    receivedQty: Number,
    receivedQtyRaw: Number,
    receivedQtyUnit: String,
    prevStock: Number,
    prevQty: Number,
    totalStock: Number,
    totalQty: Number,
    _id: false,
  }],
}, { timestamps: true }));

const InvUsage = mongoose.model('InvUsage', new Schema({
  patient: { type: Schema.Types.ObjectId, ref: 'Patient', index: true },
  patientTest: { type: Schema.Types.ObjectId, ref: 'PatientTest', default: null },
  testName: String,
  item: { type: Schema.Types.ObjectId, ref: 'InvItem', index: true },
  openingQty: Number,
  usedQty: Number,
  returnedQty: { type: Number, default: 0 },
  testsPerformed: { type: Number, default: 1 },
  closingQty: Number,
  usageDate: { type: String, index: true },
  createdBy: String,
  updatedBy: String,
}, { timestamps: true }));

module.exports = { Counter, nextSeq, User, Test, RangeChange, Patient, PatientTest, ResultHistory, AuditLog, InvItem, InvPurchase, InvUsage };
