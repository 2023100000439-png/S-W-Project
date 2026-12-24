import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import { pages } from './config';
import './styles.css';

// One helper for every API call
async function api(path, body) {
  const res = await fetch('http://localhost:5000/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + sessionStorage.token },
    body: body && JSON.stringify(body)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}
const label = s => (s[0].toUpperCase() + s.slice(1)).replaceAll('_', ' ');

// Form built from the field list in config.js
function Form({ fields, button, onSave }) {
  const blank = Object.fromEntries(fields.map(f => { const [n, t] = f.split(':'); return [n, t?.includes('|') ? t.split('|')[0] : '']; }));
  const [v, setV] = useState(blank);
  return (
    <form onSubmit={async e => { e.preventDefault(); if (await onSave(v)) setV(blank); }}>
      {fields.map(f => {
        const [name, type = 'text'] = f.split(':');
        const props = { value: v[name], onChange: e => setV({ ...v, [name]: e.target.value }) };
        return <label key={name}>{label(name)}
          {type.includes('|') ? <select {...props}>{type.split('|').map(o => <option key={o}>{o}</option>)}</select>
            : <input type={type} step="any" required={['name', 'email', 'password', 'weight_kg', 'code', 'rate'].includes(name)} {...props} />}
        </label>;
      })}
      <button>{button}</button>
    </form>
  );
}

function Table({ rows, actions }) {
  if (!rows.length) return <p>No records yet.</p>;
  const cols = Object.keys(rows[0]);
  return <div className="scroll"><table>
    <thead><tr>{cols.map(c => <th key={c}>{label(c)}</th>)}{actions && <th>Actions</th>}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={r.id ?? i} className={r.risk === 'High' || r.critical === 'yes' ? 'danger' : ''}>
      {cols.map(c => <td key={c}>{c === 'details' ? JSON.parse(r[c]).map((x, j) => <div key={j}>{x.item}: ৳{x.amount}</div>) : r[c]}</td>)}
      {actions && <td>{actions(r)}</td>}
    </tr>)}</tbody>
  </table></div>;
}

function Page({ id, role, patient }) {
  const page = pages[id];
  const [data, setData] = useState(null), [error, setError] = useState('');
  const needsPatient = page.patient && !patient;
  const load = () => {
    if (needsPatient) return;
    const path = id === 'handover' ? `handover/${patient}` : page.patient ? `${id}?patient_id=${patient}` : id;
    api(path).then(setData).catch(e => setError(e.message));
  };
  useEffect(() => {
    load();
    if (id !== 'dashboard') return;
    const timer = setInterval(load, 15000); // refresh alerts
    return () => clearInterval(timer);
  }, []);
  const send = async (path, body) => {
    try { await api(path, body); setError(''); load(); return true; }
    catch (e) { setError(e.message); return false; }
  };
  const btn = (text, fn) => <button onClick={fn}>{text}</button>;
  const actions = {
    medicines: r => role === 'pharmacist' && r.status === 'ordered'
      ? btn('Scan barcode', () => { const barcode = prompt('Scan or type barcode'); barcode && send(`medicines/${r.id}/verify`, { barcode }); })
      : role === 'nurse' && r.status === 'verified' && btn('Mark given', () => send(`medicines/${r.id}/give`, {})),
    assets: ['admin', 'nurse'].includes(role) && (r => r.status === 'available'
      ? <>{btn('Assign to patient', () => send(`assets/${r.id}/assign`, { patient_id: patient }))}{btn('Maintenance', () => send(`assets/${r.id}/status`, { status: 'maintenance' }))}</>
      : btn(r.status === 'in_use' ? 'Release' : 'Back in service', () => send(`assets/${r.id}/status`, {})))
  }[id];

  let body;
  if (needsPatient) body = <p>Select a patient at the top to continue.</p>;
  else if (!data) body = <p>Loading…</p>;
  else if (id === 'dashboard') body = <>
    <div className="stats">{Object.entries(data.counts).map(([k, n]) => <div key={k}><b>{n}</b>{label(k)}</div>)}</div>
    {['doctor', 'nurse'].includes(role) && <><h3>Alerts</h3><Table rows={data.alerts} /></>}
  </>;
  else if (id === 'handover') body = Object.entries(data).map(([k, v]) =>
    <section key={k}><h3>{label(k)}</h3><Table rows={[v].flat().filter(Boolean)} /></section>);
  else body = <Table rows={data} actions={actions} />;

  return <main>
    <h2>{page.title}</h2>
    {error && <p role="alert" className="error">{error}</p>}
    {['vitals', 'medicines'].includes(id) && <p>Demo calculations. A qualified clinician must check every score and dose.</p>}
    {page.add?.includes(role) && !needsPatient && <Form fields={page.fields} button="Save"
      onSave={v => send(id, page.patient ? { ...v, patient_id: patient } : v)} />}
    {id === 'bills' && role === 'billing' && patient && btn('Generate bill', () => send('bills/generate', { patient_id: patient }))}
    {['bills', 'handover', 'dashboard'].includes(id) && btn('Print report', () => window.print())}
    {body}
  </main>;
}

function App() {
  const [user, setUser] = useState(JSON.parse(sessionStorage.user || 'null'));
  const [tab, setTab] = useState('dashboard'), [patients, setPatients] = useState([]), [patient, setPatient] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { if (user) api('patients').then(setPatients).catch(() => { sessionStorage.clear(); setUser(null); }); }, [user, tab]);

  if (!user) return <main className="login">
    <h1>KritiCare</h1><p>Smart ICU and NICU care system</p>
    {error && <p role="alert" className="error">{error}</p>}
    <Form fields={['email:email', 'password:password']} button="Log in" onSave={async v => {
      try { const d = await api('login', v); sessionStorage.token = d.token; sessionStorage.user = JSON.stringify(d.user); setUser(d.user); }
      catch (e) { setError(e.message); }
    }} />
  </main>;

  return <div className="app">
    <nav>
      <h1>KritiCare</h1>
      {Object.entries(pages).filter(([, p]) => p.roles.includes(user.role)).map(([id, p]) =>
        <button key={id} className={id === tab ? 'active' : ''} onClick={() => setTab(id)}>{p.title}</button>)}
      <button onClick={() => { sessionStorage.clear(); setUser(null); setTab('dashboard'); setPatient(''); }}>Log out ({user.name})</button>
    </nav>
    <div className="content">
      <label>Patient
        <select value={patient} onChange={e => setPatient(e.target.value)}>
          <option value="">Select patient</option>
          {patients.map(p => <option key={p.id} value={p.id}>{p.id}. {p.name} ({p.unit})</option>)}
        </select>
      </label>
      {/* key reloads the page when tab or patient changes */}
      <Page key={tab + patient} id={tab} role={user.role} patient={patient} />
    </div>
  </div>;
}
createRoot(document.getElementById('root')).render(<App />);
