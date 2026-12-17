import { useState } from 'react';
import api, { fmtDate, money } from '../api';
import { Card, Loading, useLoad } from '../components/Bits.jsx';

export default function CancelReports() {
  const [f, setF] = useState({ from: '', to: '' }); const [q, setQ] = useState({});
  const { data } = useLoad(() => api.get('/reports/cancelled', { params: q }).then((r) => r.data), [JSON.stringify(q)]);
  return (
    <Card title="Cancel Report" subtitle="Cancelled final reports with who cancelled them and why.">
      <form className="row" style={{ marginBottom: 14, alignItems: 'flex-end' }} onSubmit={(e) => { e.preventDefault(); setQ(f); }}>
        <label>From<input type="date" className="form-control" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></label>
        <label>To<input type="date" className="form-control" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></label>
        <button className="btn btn-primary">Filter</button>
      </form>
      {!data ? <Loading /> : <div className="table-wrap"><table className="tbl">
        <thead><tr><th>Cancelled On</th><th>Receipt ID</th><th>Patient</th><th>Age/Sex</th><th>Tests</th><th style={{ textAlign: 'right' }}>Amount</th><th>Cancelled By</th><th>Reason</th></tr></thead>
        <tbody>{data.map((r) => <tr key={r.id}><td>{r.cancelledAt ? new Date(r.cancelledAt).toLocaleString() : ''}</td><td>{r.receiptId}</td><td>{r.patientName}</td><td>{r.age}/{r.gender[0]}</td><td>{r.testCount}</td><td style={{ textAlign: 'right' }}>{money(r.totalAmount)}</td><td>{r.cancelledBy} ({r.cancelledByRole})</td><td>{r.cancelReason}</td></tr>)}
          {!data.length && <tr><td colSpan="8" className="muted center">No cancelled reports.</td></tr>}</tbody></table></div>}
    </Card>
  );
}
