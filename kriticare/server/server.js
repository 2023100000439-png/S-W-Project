require('dotenv').config();
const express = require('express'), cors = require('cors'), bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken');
const mysql = require('mysql2/promise');
const { score } = require('./clinical');
if (!process.env.JWT_SECRET) throw new Error('Set JWT_SECRET in .env');

const db = mysql.createPool({ host: process.env.DB_HOST, user: process.env.DB_USER,
  password: process.env.DB_PASSWORD, database: process.env.DB_NAME, dateStrings: true });
const q = async (sql, args = []) => (await db.query(sql, args))[0];
const app = express();
app.use(cors({ origin: 'http://localhost:5173' }), express.json());

// Error wrapper, so each route stays short
const run = fn => (req, res) => fn(req, res).catch(e => res.status(e.status || 500).json({ error: e.status ? e.message : 'Server error. Check the input and server log.' }) && console.error(e.message));
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
// Login check plus role check (admin is not automatically a clinician)
const auth = (...roles) => (req, res, next) => {
  try { req.user = jwt.verify((req.headers.authorization || '').slice(7), process.env.JWT_SECRET); }
  catch { return res.status(401).json({ error: 'Please log in' }); }
  if (roles.length && !roles.includes(req.user.role)) return res.status(403).json({ error: 'Not allowed for your role' });
  next();
};
const insert = (table, data) => q(`INSERT INTO ${table} SET ?`, [data]);

app.post('/api/login', run(async (req, res) => {
  const [u] = await q('SELECT * FROM users WHERE email=?', [req.body.email]);
  if (!u || !await bcrypt.compare(req.body.password || '', u.password_hash)) fail('Wrong email or password', 401);
  const user = { id: u.id, name: u.name, role: u.role };
  res.json({ user, token: jwt.sign(user, process.env.JWT_SECRET, { expiresIn: '8h' }) });
}));
app.get('/api/users', auth('admin'), run(async (req, res) => res.json(await q('SELECT id,name,email,role FROM users'))));
app.post('/api/users', auth('admin'), run(async (req, res) => {
  const { name, email, password, role } = req.body;
  if (!password || password.length < 8) fail('Password needs at least 8 characters');
  await insert('users', { name, email, role, password_hash: await bcrypt.hash(password, 10) });
  res.json({ ok: true });
}));

// ---- Generic list/add routes: table, who can read, who can add, allowed fields ----
const all = ['admin', 'doctor', 'nurse', 'lab', 'pharmacist', 'billing'], care = ['doctor', 'nurse'];
const resources = {
  patients: [all, ['admin', 'doctor', 'nurse'], 'name unit age weight_kg gender diagnosis'],
  vitals: [care, ['nurse'], 'patient_id heart_rate systolic diastolic temperature resp_rate spo2 on_oxygen alert_state'],
  fluids: [care, ['nurse'], 'patient_id type amount_ml note'],
  medicines: [[...care, 'pharmacist'], ['doctor'], 'patient_id drug dose_per_kg frequency'],
  drugs: [['pharmacist'], ['pharmacist'], 'barcode name'],
  labs: [[...care, 'lab'], ['lab'], 'patient_id test_name result critical'],
  assets: [[...care, 'admin', 'billing'], ['admin'], 'code name type unit rate'],
  services: [['billing', 'nurse'], ['billing', 'nurse'], 'patient_id description amount'],
  bills: [['billing', 'admin'], [], '']
};
for (const [table, [read, write, fields]] of Object.entries(resources)) {
  app.get(`/api/${table}`, auth(...read), run(async (req, res) => {
    const pid = req.query.patient_id;
    const filter = pid && fields.includes('patient_id') || pid && table === 'bills';
    res.json(await q(`SELECT * FROM ${table} ${filter ? 'WHERE patient_id=?' : ''} ORDER BY id DESC LIMIT 200`, filter ? [pid] : []));
  }));
  if (write.length) app.post(`/api/${table}`, auth(...write), run(async (req, res) => {
    const data = {};
    for (const f of fields.split(' ')) if (req.body[f] !== undefined && req.body[f] !== '') data[f] = req.body[f];
    if (table === 'vitals' || table === 'medicines') {
      const [p] = await q('SELECT unit, weight_kg FROM patients WHERE id=?', [data.patient_id]);
      if (!p) fail('Select a patient');
      if (table === 'vitals') Object.assign(data, score(p.unit, data));
      else { // weight-based dose; the doctor supplies mg/kg
        if (!(data.dose_per_kg > 0)) fail('Enter dose in mg/kg');
        data.dose_mg = (data.dose_per_kg * p.weight_kg).toFixed(3);
      }
    }
    await insert(table, data);
    res.json({ ok: true });
  }));
}

// ---- Medicine safety: pharmacist scans barcode, then nurse gives ----
app.post('/api/medicines/:id/verify', auth('pharmacist'), run(async (req, res) => {
  const r = await q(`UPDATE medicines m JOIN drugs d ON LOWER(d.name)=LOWER(m.drug) SET m.status='verified'
    WHERE m.id=? AND d.barcode=? AND m.status='ordered'`, [req.params.id, req.body.barcode]);
  if (!r.affectedRows) fail('Barcode does not match this order');
  res.json({ ok: true });
}));
app.post('/api/medicines/:id/give', auth('nurse'), run(async (req, res) => {
  const r = await q("UPDATE medicines SET status='given' WHERE id=? AND status='verified'", [req.params.id]);
  if (!r.affectedRows) fail('Pharmacist must verify first');
  res.json({ ok: true });
}));

// ---- Beds and equipment ----
app.post('/api/assets/:id/assign', auth('admin', 'nurse'), run(async (req, res) => {
  const pid = req.body.patient_id;
  if (!pid) fail('Select a patient first');
  // The WHERE clause stops two users taking the same item
  const r = await q("UPDATE assets SET status='in_use', patient_id=? WHERE id=? AND status='available'", [pid, req.params.id]);
  if (!r.affectedRows) fail('Item is not available');
  await insert('asset_usage', { asset_id: req.params.id, patient_id: pid });
  res.json({ ok: true });
}));
// status: 'available' (release) or 'maintenance'
app.post('/api/assets/:id/status', auth('admin', 'nurse'), run(async (req, res) => {
  const status = req.body.status === 'maintenance' ? 'maintenance' : 'available';
  await q('UPDATE asset_usage SET ended_at=NOW() WHERE asset_id=? AND ended_at IS NULL', [req.params.id]);
  await q('UPDATE assets SET status=?, patient_id=NULL WHERE id=?', [status, req.params.id]);
  res.json({ ok: true });
}));

// ---- Billing: started days for beds, started hours for equipment, plus services ----
app.post('/api/bills/generate', auth('billing'), run(async (req, res) => {
  const pid = req.body.patient_id;
  const usage = await q(`SELECT a.name, a.type, a.rate, TIMESTAMPDIFF(MINUTE, u.started_at, COALESCE(u.ended_at, NOW())) mins
    FROM asset_usage u JOIN assets a ON a.id=u.asset_id WHERE u.patient_id=?`, [pid]);
  const items = usage.map(u => {
    const qty = Math.max(1, Math.ceil(u.mins / (u.type === 'bed' ? 1440 : 60)));
    return { item: `${u.name} x ${qty} ${u.type === 'bed' ? 'day' : 'hour'}`, amount: qty * u.rate };
  });
  (await q('SELECT description, amount FROM services WHERE patient_id=?', [pid]))
    .forEach(s => items.push({ item: s.description, amount: +s.amount }));
  if (!items.length) fail('No charges for this patient');
  const total = items.reduce((a, i) => a + i.amount, 0);
  await insert('bills', { patient_id: pid, total, details: JSON.stringify(items) });
  res.json({ ok: true });
}));

// ---- Shift handover (last 12 hours) ----
app.get('/api/handover/:pid', auth(...care), run(async (req, res) => {
  const id = [req.params.pid], recent = 'patient_id=? AND created_at > NOW() - INTERVAL 12 HOUR';
  const [patient] = await q('SELECT * FROM patients WHERE id=?', id);
  const [vitals] = await q('SELECT * FROM vitals WHERE patient_id=? ORDER BY id DESC LIMIT 1', id);
  const fluids = await q(`SELECT type, SUM(amount_ml) total_ml FROM fluids WHERE ${recent} GROUP BY type`, id);
  const medicines = await q("SELECT drug, dose_mg, frequency, status FROM medicines WHERE patient_id=?", id);
  const labs = await q(`SELECT test_name, result, critical FROM labs WHERE ${recent}`, id);
  res.json({ patient, latest_vitals: vitals, fluids_12h: fluids, medicines, labs_12h: labs });
}));

// ---- Dashboard: counts for everyone, clinical alerts for care staff only ----
app.get('/api/dashboard', auth(), run(async (req, res) => {
  const [counts] = await q(`SELECT (SELECT COUNT(*) FROM patients WHERE status='admitted') patients,
    (SELECT COUNT(*) FROM assets WHERE type='bed' AND status='available') free_beds,
    (SELECT COUNT(*) FROM assets WHERE type='bed' AND status='in_use') occupied_beds,
    (SELECT COALESCE(SUM(total),0) FROM bills) billed_total`);
  let alerts = [];
  if (care.includes(req.user.role)) alerts = await q(`
    SELECT p.name, CONCAT(v.risk,' risk, score ',v.score) message FROM vitals v JOIN patients p ON p.id=v.patient_id
      WHERE v.id IN (SELECT MAX(id) FROM vitals GROUP BY patient_id) AND v.risk<>'Low'
    UNION ALL SELECT p.name, CONCAT('Critical lab: ',l.test_name,' ',l.result) FROM labs l JOIN patients p ON p.id=l.patient_id
      WHERE l.critical='yes' AND l.created_at > NOW() - INTERVAL 24 HOUR`);
  res.json({ counts, alerts });
}));

// Create the first admin, then start
(async () => {
  const [{ n }] = await q('SELECT COUNT(*) n FROM users');
  if (!n) {
    if (!process.env.ADMIN_PASSWORD) throw new Error('Set ADMIN_PASSWORD in .env');
    await insert('users', { name: 'Admin', email: process.env.ADMIN_EMAIL, role: 'admin', password_hash: await bcrypt.hash(process.env.ADMIN_PASSWORD, 10) });
  }
  app.listen(5000, () => console.log('API on http://localhost:5000'));
})();
