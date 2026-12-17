import { useState } from 'react';
import api, { errMsg } from '../api';
import { useApp } from '../context.jsx';
import { Card } from '../components/Bits.jsx';

export default function Backup() {
  const { notify } = useApp(); const [file, setFile] = useState(null); const [confirmText, setConfirmText] = useState('');
  const download = async () => {
    try {
      const { data } = await api.get('/backup/export');
      const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
      const a = document.createElement('a'); a.href = url; a.download = `pathology-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); URL.revokeObjectURL(url);
      notify('success', 'Backup downloaded. Keep it somewhere safe (cloud drive / pen drive).');
    } catch (e) { notify('error', errMsg(e)); }
  };
  const restore = async () => {
    try { const body = JSON.parse(await file.text()); await api.post('/backup/restore', { ...body, confirm: confirmText }); notify('success', 'Database restored. Please log in again.'); setTimeout(() => { localStorage.clear(); location.href = '/login'; }, 1200); }
    catch (e) { notify('error', errMsg(e)); }
  };
  return (
    <>
      <Card title="Backup Database" subtitle="Downloads every patient, test, range, user, inventory and log record as one file.">
        <button className="btn btn-primary btn-lg" onClick={download}>💾 Download Backup</button>
        <p className="muted">Tip: take a backup at the end of every day. You can also run <code>mongodump</code> on the server.</p>
      </Card>
      <Card title="Restore Database" subtitle="Replaces ALL current data with the backup file.">
        <input type="file" accept=".json" onChange={(e) => setFile(e.target.files[0])} />
        <div className="row" style={{ marginTop: 12 }}>
          <input className="form-control" style={{ maxWidth: 240 }} placeholder="Type RESTORE to confirm" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
          <button className="btn btn-danger" disabled={!file || confirmText !== 'RESTORE'} onClick={restore}>Restore</button></div>
      </Card>
    </>
  );
}
