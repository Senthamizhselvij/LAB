require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { User, Test } = require('../models');
const catalog = require('./catalog.json');

/* Insert-only: never overwrites a reference range that was edited in the app. */
async function seedCatalog() {
  let added = 0;
  for (const t of catalog.tests) {
    if (await Test.findOne({ name: t.name })) continue;
    await Test.create({ name: t.name, price: t.price, parameters: t.parameters.map((p) => ({ description: p.description, unit: p.unit, referenceRange: p.referenceRange, price: p.price })) });
    added++;
  }
  for (const pk of catalog.packages) {
    if (await Test.findOne({ name: pk.name })) continue;
    const params = [];
    for (const comp of pk.components) {
      const src = await Test.findOne({ name: comp }); if (!src) continue;
      for (const sp of src.parameters) {
        let d = sp.description;
        if (comp === 'Blood Sugar Fasting') d = 'Fasting - ' + d;
        if (comp === 'Blood Sugar PP') d = 'PP - ' + d;
        params.push({ description: d, group: comp, sourceTest: src._id, sourceParam: sp._id, unit: sp.unit, referenceRange: sp.referenceRange });
      }
    }
    await Test.create({ name: pk.name, price: pk.price, isPackage: true, parameters: params }); added++;
  }
  return added;
}
async function seedUsers() {
  if (await User.countDocuments()) return 0;
  const passwordHash = await bcrypt.hash('admin123', 10);
  await User.create([{ username: 'admin', passwordHash, role: 'admin' }, { username: '5001', passwordHash, role: 'admin' }]);
  return 2;
}
async function runSeed() { const t = await seedCatalog(); const u = await seedUsers(); return { tests: t, users: u }; }

module.exports = { runSeed };
if (require.main === module) {
  mongoose.connect(process.env.MONGO_URI).then(runSeed).then((r) => { console.log('Seed complete:', r); return mongoose.disconnect(); }).catch((e) => { console.error(e); process.exit(1); });
}
