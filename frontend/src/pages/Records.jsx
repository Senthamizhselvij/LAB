import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api, { fmtDate } from '../api';
import { Card, Loading, Pager, useLoad } from '../components/Bits.jsx';

export default function Records() {
  const [sp] = useSearchParams();
  const [f, setF] = useState({ receiptId: sp.get('receiptId') || '', patientCode: '', patientName: '', phone: '' });
  const [applied, setApplied] = useState(f); const [page, setPage] = useState(1);
  const { data } = useLoad(() => api.get('/patients', { params: { ...applied, page } }).then((r) => r.data), [applied, page, sp.get('receiptId')]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <Card title="Patient Records" subtitle="Receipt ID, date, patient details and test access." actions={<Link className="btn btn-primary" to="/patients/new">+ Add New Patient</Link>}>
      <form className="grid4" onSubmit={(e) => { e.preventDefault(); setPage(1); setApplied(f); }}>
        <label>Receipt ID<input className="form-control" value={f.receiptId} onChange={set('receiptId')} /></label>
        <label>Patient ID<input className="form-control" value={f.patientCode} onChange={set('patientCode')} /></label>
        <label>Patient Name<input className="form-control" value={f.patientName} onChange={set('patientName')} /></label>
        <label>Phone<input className="form-control" value={f.phone} onChange={set('phone')} /></label>
        <div className="row"><button className="btn btn-primary">Search</button><button type="button" className="btn btn-outline" onClick={() => { const b = { receiptId: '', patientCode: '', patientName: '', phone: '' }; setF(b); setApplied(b); setPage(1); }}>Reset</button></div>
      </form>
      {!data ? <Loading /> : <>
        <div className="table-wrap"><table className="tbl">
          <thead><tr><th>Receipt ID</th><th>Date</th><th>Patient Name</th><th>Patient ID</th><th>Age</th><th>Gender</th><th>Phone</th><th>Address</th><th>Action</th></tr></thead>
          <tbody>{data.rows.map((p) => (
            <tr key={p.id}><td>{p.receiptId}</td><td>{fmtDate(p.patientDate)}</td><td>{p.patientName}</td><td>{p.patientCode}</td><td>{p.age}</td><td>{p.gender}</td><td>{p.phone}</td><td>{p.address}</td>
              <td className="row">
                <Link className="btn btn-sm btn-outline" to={`/patients/${p.id}/tests`}>Tests</Link>
                {p.submitted && <Link className="btn btn-sm btn-primary" to={`/patients/${p.id}/report`}>Report</Link>}
                {!p.submitted && <Link className="btn btn-sm btn-outline" to={`/patients/${p.id}/edit`}>Edit</Link>}
              </td></tr>))}
            {!data.rows.length && <tr><td colSpan="9" className="muted center">No records found.</td></tr>}</tbody>
        </table></div>
        <Pager page={data.page} pages={data.pages} onPage={setPage} />
      </>}
    </Card>
  );
}
