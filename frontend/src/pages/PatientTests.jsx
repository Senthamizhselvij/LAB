import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { errMsg, fmtDate, money, today } from '../api';
import { useApp } from '../context.jsx';
import { Card, Loading, useLoad } from '../components/Bits.jsx';

export default function PatientTests() {
  const { id } = useParams(); const nav = useNavigate(); const { notify } = useApp();
  const { data, reload } = useLoad(() => api.get(`/patients/${id}/tests`).then((r) => r.data), [id]);
  const { data: catalog } = useLoad(() => api.get('/tests').then((r) => r.data), []);
  const [budget, setBudget] = useState(''); const [search, setSearch] = useState(''); const [rd, setRd] = useState(today());
  if (!data || !catalog) return <Loading />;
  const p = data.patient; const zero = p.category !== 'Normal'; const locked = p.testBudget != null; const editable = !p.submitted;
  const run = async (fn, ok) => { try { await fn(); if (ok) notify('success', ok); reload(); } catch (e) { notify('error', errMsg(e)); } };
  const assigned = new Set(data.tests.map((t) => t.testId));
  const avail = catalog.filter((t) => !assigned.has(t.id) && t.name.toLowerCase().includes(search.toLowerCase()) && (zero || (locked && t.price <= data.remainingBudget + 0.0001)));

  return (
    <>
      <Card title={`Patient Tests – ${p.patientName}`} subtitle={`Receipt ${p.receiptId || '-'} • ${p.age} yrs • ${p.gender} • ${p.category} • ${fmtDate(p.patientDate)}`}
        actions={<><Link className="btn btn-outline" to="/records">All Records</Link>{p.submitted && <Link className="btn btn-primary" to={`/patients/${id}/report`}>View Report</Link>}</>}>
        <div className="stats">
          <div className="stat"><small>Tests added</small><b>{data.tests.length}</b></div>
          <div className="stat"><small>Completed</small><b>{data.completed}</b></div>
          <div className="stat"><small>Pending</small><b>{data.pending}</b></div>
          {!zero && locked && <><div className="stat"><small>Locked amount</small><b>{money(p.testBudget)}</b></div><div className="stat"><small>Remaining</small><b>{money(data.remainingBudget)}</b></div></>}
        </div>
        <div className="table-wrap"><table className="tbl">
          <thead><tr><th>#</th><th>Test</th><th>Status</th><th>Result Date</th><th>Action</th></tr></thead>
          <tbody>{data.tests.map((t, i) => (
            <tr key={t.id}><td>{i + 1}</td><td><b>{t.testName}</b></td>
              <td><span className={'badge ' + (t.status === 'COMPLETED' ? 'ok' : 'warn')}>{t.status}</span></td><td>{fmtDate(t.resultDate)}</td>
              <td className="row"><Link className="btn btn-sm btn-primary" to={`/tests/${t.id}/result`}>{t.status === 'COMPLETED' ? 'Edit Result' : 'Saved – Enter Result'}</Link>
                {editable && t.status !== 'COMPLETED' && <button className="btn btn-sm btn-danger" onClick={() => confirm('Remove this test?') && run(() => api.delete('/patients/tests/' + t.id))}>Remove</button>}</td></tr>))}
            {!data.tests.length && <tr><td colSpan="5" className="muted center">No tests added yet.</td></tr>}</tbody>
        </table></div>
        {editable && (
          <div className="row" style={{ marginTop: 16 }}>
            <label>Report Date<input type="date" className="form-control" max={today()} value={rd} onChange={(e) => setRd(e.target.value)} /></label>
            <button className="btn btn-outline" onClick={() => run(() => api.put(`/patients/${id}/report-date`, { reportDate: rd }), 'Report date saved.')}>Save Report Date</button>
            <button className="btn btn-success btn-lg" disabled={!data.allCompleted}
              onClick={() => confirm('Submit and finalize this patient?') && run(async () => { await api.post(`/patients/${id}/submit`); nav(`/patients/${id}/report`); }, 'Patient submitted. Final report is ready for printing.')}>✔ Submit &amp; Generate Report</button>
          </div>)}
      </Card>

      {editable && (
        <Card title="Add Test">
          {!zero && !locked && (
            <form className="row lockbox" onSubmit={(e) => { e.preventDefault(); run(() => api.post(`/patients/${id}/budget`, { testBudget: budget }), 'Total amount locked.'); }}>
              <b>Set total test amount (₹)</b><input className="form-control" style={{ width: 160 }} type="number" min="0.01" step="0.01" required value={budget} onChange={(e) => setBudget(e.target.value)} />
              <button className="btn btn-primary">Lock Amount</button>
              <p className="muted" style={{ flexBasis: '100%', margin: 0 }}>This can be set only once, before adding tests. Only tests within the remaining balance will be offered.</p>
            </form>)}
          {zero && <p className="muted">Blind / Member patient – every test is billed at ₹0.</p>}
          {(zero || locked) && <>
            <input className="form-control" placeholder="Search tests…" value={search} onChange={(e) => setSearch(e.target.value)} style={{ maxWidth: 320, marginBottom: 12 }} />
            <div className="testgrid">{avail.map((t) => (
              <button key={t.id} className="testbtn" onClick={() => run(() => api.post(`/patients/${id}/tests`, { testId: t.id }), `${t.name} added.`)}>
                <span>{t.name}</span><small>{zero ? '₹0.00' : money(t.price)}</small></button>))}
              {!avail.length && <p className="muted">No tests available{!zero ? ' within the remaining balance' : ''}.</p>}</div></>}
        </Card>)}
    </>
  );
}
