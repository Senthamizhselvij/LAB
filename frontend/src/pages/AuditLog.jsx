import { useState } from 'react';
import api from '../api';
import { Card, Loading, Pager, useLoad } from '../components/Bits.jsx';

export default function AuditLog() {
  const [f, setF] = useState({ username: '', action: '' }); const [q, setQ] = useState(f); const [page, setPage] = useState(1);
  const { data } = useLoad(() => api.get('/audit', { params: { ...q, page } }).then((r) => r.data), [q, page]);
  return (
    <Card title="Activity Log" subtitle="Append-only record of who did what. Entries cannot be deleted.">
      <form className="row" style={{ marginBottom: 14, alignItems: 'flex-end' }} onSubmit={(e) => { e.preventDefault(); setPage(1); setQ(f); }}>
        <label>User<input className="form-control" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} /></label>
        <label>Action<select className="form-control" value={f.action} onChange={(e) => setF({ ...f, action: e.target.value })}><option value="">All</option>{data?.actions.map((a) => <option key={a}>{a}</option>)}</select></label>
        <button className="btn btn-primary">Filter</button>
      </form>
      {!data ? <Loading /> : <><div className="table-wrap"><table className="tbl"><thead><tr><th>Time</th><th>User</th><th>Action</th><th>Details</th></tr></thead>
        <tbody>{data.rows.map((r) => <tr key={r._id}><td>{new Date(r.createdAt).toLocaleString()}</td><td>{r.username}</td><td><span className="badge">{r.action}</span></td><td>{r.details}</td></tr>)}</tbody></table></div>
        <Pager page={data.page} pages={data.pages} onPage={setPage} /></>}
    </Card>
  );
}
