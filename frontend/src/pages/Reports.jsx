import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { fmtDate, money, today } from '../api';
import { Card, Loading, useLoad } from '../components/Bits.jsx';

const TITLES = { daily: 'Daily Report', weekly: 'Weekly Report', summary: 'Summary Report' };
export default function Reports() {
  const { kind } = useParams();
  const [f, setF] = useState({ date: today(), from: '', to: '' });
  const [q, setQ] = useState({});
  const { data } = useLoad(() => api.get('/reports/' + kind, { params: q }).then((r) => r.data), [kind, JSON.stringify(q)]);
  const apply = (e) => { e.preventDefault(); setQ(kind === 'daily' ? { date: f.date } : { from: f.from, to: f.to }); };
  return (
    <Card title={TITLES[kind] || 'Report'} actions={<button className="btn btn-primary no-print" onClick={() => window.print()}>🖨️ Print</button>}>
      <div className="print-only report-print-title">{TITLES[kind]}{data && (data.date ? ` – ${fmtDate(data.date)}` : data.from ? ` – ${fmtDate(data.from)} to ${fmtDate(data.to)}` : '')}</div>
      <form className="row no-print" onSubmit={apply} style={{ marginBottom: 16, alignItems: 'flex-end' }}>
        {kind === 'daily'
          ? <label>Date<input type="date" className="form-control" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
          : <><label>From<input type="date" className="form-control" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></label>
              <label>To<input type="date" className="form-control" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></label></>}
        <button className="btn btn-primary">Show</button>
        {kind !== 'daily' && <button type="button" className="btn btn-outline" onClick={() => { setF({ ...f, from: '', to: '' }); setQ({}); }}>{kind === 'summary' ? 'All dates' : 'This week'}</button>}
      </form>
      {!data ? <Loading /> : <>
        <div className="stats">
          <div className="stat"><small>Patients</small><b>{data.totals.patients}</b></div>
          <div className="stat"><small>New</small><b>{data.totals.newPatients}</b></div>
          <div className="stat"><small>Old</small><b>{data.totals.oldPatients}</b></div>
          <div className="stat"><small>Tests</small><b>{data.totals.tests}</b></div>
          <div className="stat"><small>Total Amount</small><b>{money(data.totals.amount)}</b></div>
        </div>
        <div className="table-wrap"><table className="tbl">
          <thead><tr><th>Date</th><th>Receipt ID</th><th>Patient Name</th><th>Age/Sex</th><th>Type</th><th>Tests</th><th>Status</th><th style={{ textAlign: 'right' }}>Amount</th><th className="no-print"></th></tr></thead>
          <tbody>{data.rows.map((r) => (
            <tr key={r.id}><td>{fmtDate(r.patientDate)}</td><td>{r.receiptId}</td><td>{r.patientName}</td><td>{r.age}/{r.gender[0]}</td>
              <td><span className={'badge ' + (r.patientType === 'OLD' ? 'warn' : 'ok')}>{r.patientType}</span></td>
              <td>{r.tests.map((t) => kind === 'daily' ? `${t.name} - ${money(t.price)}` : t.name).join(kind === 'daily' ? ' | ' : ', ')}</td>
              <td>{r.completedTests}/{r.testCount} done</td><td style={{ textAlign: 'right' }}>{money(r.totalAmount)}</td>
              <td className="no-print"><Link className="btn btn-sm btn-outline" to={r.submitted ? `/patients/${r.id}/report` : `/patients/${r.id}/tests`}>{r.submitted ? 'Report' : 'Continue'}</Link></td></tr>))}
            {!data.rows.length && <tr><td colSpan="9" className="muted center">No records for this period.</td></tr>}</tbody>
        </table></div></>}
    </Card>
  );
}
