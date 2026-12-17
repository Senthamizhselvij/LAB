require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const path = require('path');
const fs = require('fs');
const mongoose = require('mongoose');
const { requireAuth, requireRole } = require('./middleware/auth');
const { runSeed } = require('./seed/seed');

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(morgan('dev'));

const auth = require('./routes/auth');
const reports = require('./routes/reports');
app.use('/api/auth', auth.router);
app.use('/api/users', auth.users);
app.use('/api/tests', requireAuth, require('./routes/tests'));
app.use('/api/patients', requireAuth, require('./routes/patients'));
app.use('/api/reports', requireAuth, reports.router);
app.use('/api/audit', requireAuth, reports.audit);
app.use('/api/inventory', requireAuth, require('./routes/inventory'));
app.use('/api/backup', requireAuth, require('./routes/backup'));

// serve the built React app in production
const dist = path.join(__dirname, '../../frontend/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((err, req, res, next) => {
  if (err.name === 'CastError') err.status = 404, err.message = 'Record not found.';
  if (!err.status) console.error(err);
  res.status(err.status || 500).json({ message: err.status ? err.message : 'Server error: ' + err.message });
});

const PORT = process.env.PORT || 5000;
mongoose.connect(process.env.MONGO_URI).then(async () => {
  console.log('MongoDB connected');
  console.log('Seed:', await runSeed());   // only adds what is missing; never touches edited ranges
  app.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`));
}).catch((e) => { console.error('MongoDB connection failed:', e.message); process.exit(1); });
