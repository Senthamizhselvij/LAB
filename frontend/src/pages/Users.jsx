import { useState } from 'react';
import api, { errMsg } from '../api';
import { useApp } from '../context.jsx';
import { Card, Loading, useLoad } from '../components/Bits.jsx';

const gen = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'[b % 54]).join('');
export default function Users() {
  const { user, notify } = useApp();
  const { data, reload } = useLoad(() => api.get('/users').then((r) => r.data));
  const [f, setF] = useState({ username: '', password: '', role: 'staff' }); const [editId, setEditId] = useState(null);
  const run = async (fn, ok) => { try { await fn(); notify('success', ok); setF({ username: '', password: '', role: 'staff' }); setEditId(null); reload(); } catch (e) { notify('error', errMsg(e)); } };
  if (!data) return <Loading />;
  return (
    <>
      <Card title={editId ? 'Edit User' : 'Create User'}>
        <form className="row" style={{ alignItems: 'flex-end' }} onSubmit={(e) => { e.preventDefault(); run(() => editId ? api.put('/users/' + editId, f) : api.post('/users', f), editId ? 'User updated.' : 'User created.'); }}>
          <label>Username<input className="form-control" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} required /></label>
          <label>{editId ? 'New password (optional)' : 'Password'}<input className="form-control" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required={!editId} /></label>
          <button type="button" className="btn btn-outline" onClick={() => setF({ ...f, password: gen() })}>Generate</button>
          <label>Role<select className="form-control" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="staff">STAFF</option><option value="hod">HOD</option><option value="admin">ADMIN</option></select></label>
          <button className="btn btn-primary">{editId ? 'Update' : 'Create'}</button>{editId && <button type="button" className="btn btn-outline" onClick={() => { setEditId(null); setF({ username: '', password: '', role: 'staff' }); }}>Cancel</button>}
        </form>
        <p className="muted">Save/copy a generated password before leaving – it is shown only here.</p>
      </Card>
      <Card title="Users"><table className="tbl"><thead><tr><th>Username</th><th>Role</th><th>Created</th><th></th></tr></thead>
        <tbody>{data.map((u) => <tr key={u._id}><td>{u.username}</td><td>{u.role.toUpperCase()}</td><td>{new Date(u.createdAt).toLocaleDateString()}</td>
          <td className="row"><button className="btn btn-sm btn-outline" onClick={() => { setEditId(u._id); setF({ username: u.username, password: '', role: u.role }); }}>Edit</button>
            {u._id !== user.id && <button className="btn btn-sm btn-danger" onClick={() => confirm('Delete ' + u.username + '?') && run(() => api.delete('/users/' + u._id), 'User deleted.')}>Delete</button>}</td></tr>)}</tbody></table></Card>
    </>
  );
}
