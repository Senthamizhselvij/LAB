import { Link } from 'react-router-dom';
import api, { fmtDate } from '../api';
import { Card, Loading, useLoad } from '../components/Bits.jsx';

export default function Dashboard() {
  const { data } = useLoad(() => api.get('/patients/dashboard').then((r) => r.data));
  if (!data) return <Loading />;
  return (
    <>
      <div className="stats">
        <div className="stat"><small>Total Patients</small><b>{data.stats.patients}</b></div>
        <div className="stat"><small>Completed Tests</small><b>{data.stats.tests}</b></div>
        <div className="stat"><small>Pending Tests</small><b>{data.stats.pending}</b></div>
      </div>
      <Card title="Recent Patients" subtitle="Latest 25 registrations" actions={<Link className="btn btn-primary" to="/patients/new">+ Add New Patient</Link>}>
        <div className="table-wrap"><table className="tbl">
          <thead><tr><th>Receipt ID</th><th>Date</th><th>Patient Name</th><th>Patient ID</th><th>Age</th><th>Gender</th><th>Phone</th><th></th></tr></thead>
          <tbody>{data.recent.map((p) => (
            <tr key={p.id}><td>{p.receiptId}</td><td>{fmtDate(p.patientDate)}</td><td>{p.patientName}</td><td>{p.patientCode}</td><td>{p.age}</td><td>{p.gender}</td><td>{p.phone}</td>
              <td><Link className="btn btn-sm btn-outline" to={`/patients/${p.id}/tests`}>Tests</Link></td></tr>))}
            {!data.recent.length && <tr><td colSpan="8" className="muted center">No patients yet.</td></tr>}</tbody>
        </table></div>
      </Card>
    </>
  );
}
