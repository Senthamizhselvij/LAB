import { useState } from 'react';
import api, { errMsg, fmtDate, today } from '../api';
import { useApp } from '../context.jsx';
import { Card, Loading, useLoad } from '../components/Bits.jsx';

export default function InventoryUsage() {
  const { notify } = useApp();
  const [q, setQ] = useState(''); const [applied, setApplied] = useState(''); const [pid, setPid] = useState(null);
  const [date, setDate] = useState(today());
  const list = useLoad(() => api.get('/inventory/usage/patients', { params: { receiptId: applied } }).then((r) => r.data), [applied]);
  const detail = useLoad(() => (pid ? api.get('/inventory/usage/patient/' + pid).then((r) => r.data) : Promise.resolve(null)), [pid]);
  const daily = useLoad(() => api.get('/inventory/usage/daily', { params: { date } }).then((r) => r.data), [date]);
  const [rows, setRows] = useState([{ itemId: '', patientTestId: '', used: '', returned: '', testsPerformed: 1 }]);
  const setRow = (i, k, v) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const save = async () => {
    try { await api.post('/inventory/usage/patient/' + pid, { rows, date }); notify('success', 'Inventory usage saved.'); setRows([{ itemId: '', patientTestId: '', used: '', returned: '', testsPerformed: 1 }]); detail.reload(); daily.reload(); }
    catch (e) { notify('error', errMsg(e)); }
  };
  return (
    <>
      <Card title="Test Inventory" subtitle="Record the stock items used for a patient's tests. Each row lowers the item's balance.">
        {!pid ? <>
          <form className="row" style={{ marginBottom: 12 }} onSubmit={(e) => { e.preventDefault(); setApplied(q); }}><input className="form-control" style={{ maxWidth: 260 }} placeholder="Search Receipt ID" value={q} onChange={(e) => setQ(e.target.value)} /><button className="btn btn-primary">Search</button></form>
          {!list.data ? <Loading /> : <table className="tbl"><thead><tr><th>Receipt ID</th><th>Date</th><th>Patient</th><th>Patient ID</th><th></th></tr></thead>
            <tbody>{list.data.map((p) => <tr key={p.id}><td>{p.receiptId}</td><td>{fmtDate(p.patientDate)}</td><td>{p.patientName}</td><td>{p.patientCode}</td><td><button className="btn btn-sm btn-primary" onClick={() => setPid(p.id)}>Open</button></td></tr>)}</tbody></table>}
        </> : !detail.data ? <Loading /> : <>
          <div className="row between"><b>{detail.data.patient.patientName} • Receipt {detail.data.patient.receiptId}</b><button className="btn btn-outline" onClick={() => setPid(null)}>← Change patient</button></div>
          <label style={{ display: 'block', margin: '10px 0' }}>Usage date<input type="date" className="form-control" style={{ maxWidth: 180 }} max={today()} value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <div className="table-wrap"><table className="tbl"><thead><tr><th>Test</th><th>Stock Item</th><th>Used Qty</th><th>Returned</th><th>Tests Performed</th></tr></thead>
            <tbody>{rows.map((r, i) => <tr key={i}>
              <td><select className="form-control" value={r.patientTestId} onChange={(e) => setRow(i, 'patientTestId', e.target.value)}><option value="">— select test —</option>{detail.data.tests.map((t) => <option key={t.id} value={t.id}>{t.name}{t.noItems ? ' (no items needed)' : ''}</option>)}</select></td>
              <td><select className="form-control" value={r.itemId} onChange={(e) => setRow(i, 'itemId', e.target.value)}><option value="">— select item —</option>{detail.data.items.map((it) => <option key={it._id} value={it._id}>{it.itemName} (avail {it.availableQty} {it.unit})</option>)}</select></td>
              <td><input className="form-control" type="number" min="0" step="0.01" value={r.used} onChange={(e) => setRow(i, 'used', e.target.value)} /></td>
              <td><input className="form-control" type="number" min="0" step="0.01" value={r.returned} onChange={(e) => setRow(i, 'returned', e.target.value)} /></td>
              <td><input className="form-control" type="number" min="1" value={r.testsPerformed} onChange={(e) => setRow(i, 'testsPerformed', e.target.value)} /></td></tr>)}</tbody></table></div>
          <div className="row" style={{ marginTop: 10 }}><button className="btn btn-outline" onClick={() => setRows([...rows, { itemId: '', patientTestId: '', used: '', returned: '', testsPerformed: 1 }])}>+ Add row</button><button className="btn btn-primary" onClick={save}>Save Inventory</button></div>
          <p className="muted">Opening quantity is the item's latest closing balance. Closing = Opening − (Used − Returned) × Tests Performed.</p>
          <h3>Saved usage</h3>
          <table className="tbl"><thead><tr><th>Date</th><th>Test</th><th>Item</th><th>Opening</th><th>Used</th><th>Returned</th><th>Tests</th><th>Closing</th></tr></thead>
            <tbody>{detail.data.usage.map((u) => <tr key={u._id}><td>{fmtDate(u.usageDate)}</td><td>{u.testName}</td><td>{u.item?.itemName}</td><td>{u.openingQty}</td><td>{u.usedQty}</td><td>{u.returnedQty}</td><td>{u.testsPerformed}</td><td><b>{u.closingQty}</b> {u.item?.unit}</td></tr>)}</tbody></table></>}
      </Card>
      <Card title="Daily Item-wise Usage Summary" actions={<input type="date" className="form-control" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />}>
        {!daily.data ? <Loading /> : <table className="tbl"><thead><tr><th>Item</th><th>Times Used</th><th>Total Quantity Used</th><th>Closing Balance</th></tr></thead>
          <tbody>{daily.data.summary.map((s) => <tr key={s.itemName}><td><b>{s.itemName}</b></td><td>{s.timesUsed} times</td><td>{s.totalUsed} {s.unit}</td><td>{s.closing} {s.unit}</td></tr>)}
            {!daily.data.summary.length && <tr><td colSpan="4" className="muted center">No usage on this date.</td></tr>}</tbody></table>}
      </Card>
    </>
  );
}
