import { useState } from 'react';
import api, { errMsg, fmtDate, money, today } from '../api';
import { useApp } from '../context.jsx';
import { Card, Loading, useLoad } from '../components/Bits.jsx';

const blankRow = { itemName: '', stockType: 'Bottle', receivedStock: '', receivedQty: '', containerSize: '' };
export default function InventoryStock() {
  const { notify } = useApp();
  const items = useLoad(() => api.get('/inventory/items').then((r) => r.data));
  const purchases = useLoad(() => api.get('/inventory/purchases').then((r) => r.data));
  const [f, setF] = useState({ billNumber: '', billDate: today(), billAmount: '', supplier: '', remark: '' });
  const [rows, setRows] = useState([{ ...blankRow }]);
  const setRow = (i, k, v) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/inventory/purchases', { ...f, items: rows });
      notify('success', 'Stock added to the lab balance.');
      setF({ billNumber: '', billDate: today(), billAmount: '', supplier: '', remark: '' }); setRows([{ ...blankRow }]); items.reload(); purchases.reload();
    } catch (x) { notify('error', errMsg(x)); }
  };
  return (
    <>
      <Card title="Manual Stock" subtitle="Add stock from a purchase bill. New purchases are ADDED to the existing balance; purchase history is never changed.">
        <form onSubmit={submit}>
          <div className="grid4">
            <label>Bill Number *<input className="form-control" value={f.billNumber} onChange={(e) => setF({ ...f, billNumber: e.target.value })} required /></label>
            <label>Bill Date *<input type="date" max={today()} className="form-control" value={f.billDate} onChange={(e) => setF({ ...f, billDate: e.target.value })} required /></label>
            <label>Bill Amount (₹) *<input type="number" step="0.01" min="0" className="form-control" value={f.billAmount} onChange={(e) => setF({ ...f, billAmount: e.target.value })} required /></label>
            <label>Supplier *<input className="form-control" value={f.supplier} onChange={(e) => setF({ ...f, supplier: e.target.value })} required /></label>
          </div>
          <label style={{ display: 'block', margin: '10px 0' }}>Remark<input className="form-control" value={f.remark} onChange={(e) => setF({ ...f, remark: e.target.value })} /></label>
          <h3>Stock Items on this Bill</h3>
          <div className="table-wrap"><table className="tbl"><thead><tr><th>Item Name</th><th>Stock with Type</th><th>Received Stock</th><th>Items Contained (e.g. 100 ml / 50 pcs)</th><th>Container size</th><th></th></tr></thead>
            <tbody>{rows.map((r, i) => <tr key={i}>
              <td><input className="form-control" list="invitems" value={r.itemName} onChange={(e) => setRow(i, 'itemName', e.target.value)} /></td>
              <td><input className="form-control" value={r.stockType} onChange={(e) => setRow(i, 'stockType', e.target.value)} placeholder="Box / Bottle / Kit" /></td>
              <td><input className="form-control" type="number" min="0" value={r.receivedStock} onChange={(e) => setRow(i, 'receivedStock', e.target.value)} /></td>
              <td><input className="form-control" value={r.receivedQty} onChange={(e) => setRow(i, 'receivedQty', e.target.value)} placeholder="100 ml" /></td>
              <td><input className="form-control" type="number" min="0" step="0.01" value={r.containerSize} onChange={(e) => setRow(i, 'containerSize', e.target.value)} placeholder="optional" /></td>
              <td>{rows.length > 1 && <button type="button" className="btn btn-sm btn-danger" onClick={() => setRows(rows.filter((_, j) => j !== i))}>×</button>}</td></tr>)}</tbody></table></div>
          <datalist id="invitems">{items.data?.map((i) => <option key={i._id} value={i.itemName} />)}</datalist>
          <div className="row" style={{ marginTop: 10 }}><button type="button" className="btn btn-outline" onClick={() => setRows([...rows, { ...blankRow }])}>+ Add Item</button><button className="btn btn-primary btn-lg">Save Purchase</button></div>
        </form>
      </Card>
      <Card title="Current Lab Stock">
        {!items.data ? <Loading /> : <div className="table-wrap"><table className="tbl"><thead><tr><th>Item</th><th>Stock with Type</th><th>Stock</th><th>Available Quantity</th></tr></thead>
          <tbody>{items.data.map((i) => <tr key={i._id}><td><b>{i.itemName}</b></td><td>{i.stockType}</td><td>{i.stockCount}</td><td>{i.availableQty} {i.unit}</td></tr>)}
            {!items.data.length && <tr><td colSpan="4" className="muted center">No stock yet.</td></tr>}</tbody></table></div>}
      </Card>
      <Card title="Purchase History">
        {!purchases.data ? <Loading /> : <div className="table-wrap"><table className="tbl"><thead><tr><th>Bill Date</th><th>Bill No.</th><th>Amount</th><th>Supplier</th><th>Items</th><th>Remark</th><th>By</th></tr></thead>
          <tbody>{purchases.data.map((p) => <tr key={p._id}><td>{fmtDate(p.billDate)}</td><td>{p.billNumber}</td><td>{money(p.billAmount)}</td><td>{p.supplier}</td>
            <td>{p.items.map((i) => `${i.itemName}: +${i.receivedQtyRaw} ${i.receivedQtyUnit} (prev ${i.prevQty} → ${i.totalQty})`).join('; ')}</td><td>{p.remark}</td><td>{p.createdBy}</td></tr>)}</tbody></table></div>}
      </Card>
    </>
  );
}
