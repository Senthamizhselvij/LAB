import { useEffect, useMemo, useState } from 'react';
import api, { errMsg } from '../api';
import { useApp } from '../context.jsx';
import { Card, Loading, useLoad } from '../components/Bits.jsx';

export default function ReferenceRanges() {
  const { user, notify } = useApp();
  const canEdit = ['admin', 'hod'].includes(user.role);
  const { data: tests } = useLoad(() => api.get('/tests').then((r) => r.data), []);
  const [sel, setSel] = useState(''); const [q, setQ] = useState('');
  const { data: test, reload, setData } = useLoad(() => (sel ? api.get('/tests/' + sel).then((r) => r.data) : Promise.resolve(null)), [sel]);
  const { data: hist, reload: reloadHist } = useLoad(() => (sel ? api.get(`/tests/${sel}/range-history`).then((r) => r.data) : Promise.resolve([])), [sel]);
  const [edit, setEdit] = useState({}); const [busy, setBusy] = useState(false);
  useEffect(() => { setEdit({}); }, [sel, test?.id]);

  const list = useMemo(() => (tests || []).filter((t) => t.name.toLowerCase().includes(q.toLowerCase())), [tests, q]);
  if (!tests) return <Loading />;
  const dirty = Object.keys(edit).length > 0;
  const setField = (p, field, v) => setEdit((e) => {
    const cur = { ...(e[p._id] || {}), [field]: v };
    const same = (cur.referenceRange ?? p.referenceRange) === p.referenceRange && (cur.unit ?? p.unit) === p.unit;
    const n = { ...e }; if (same) delete n[p._id]; else n[p._id] = cur; return n;
  });
  const save = async () => {
    setBusy(true);
    try {
      const changes = Object.entries(edit).map(([parameterId, v]) => ({ parameterId, ...v }));
      const { data } = await api.put(`/tests/${sel}/ranges`, { changes });
      notify('success', `${data.changed} value(s) saved. The new ranges now appear on ALL reports (old and new).`);
      setEdit({}); reload(); reloadHist();
    } catch (e) { notify('error', errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <div className="grid-side">
      <Card title="Tests">
        <input className="form-control" placeholder="Search test…" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="picklist">{list.map((t) => (
          <button key={t.id} className={'pick ' + (sel === t.id ? 'on' : '')} onClick={() => { if (dirty && !confirm('Discard unsaved changes?')) return; setSel(t.id); }}>
            {t.name}{t.isPackage && <small> (package)</small>}</button>))}</div>
      </Card>
      <div>
        <Card title="Reference Ranges" subtitle="A change made here is saved once and is shown on every report – new and already printed/saved ones.">
          {!sel && <p className="muted">Choose a test on the left.</p>}
          {sel && !test && <Loading />}
          {test && <>
            <h3 style={{ margin: '0 0 10px' }}>{test.name}</h3>
            {test.isPackage && <div className="alert alert-info"><span>Package ranges are inherited from the individual tests. To change one, open the component test (for example CBC) – the package updates automatically.</span></div>}
            {!canEdit && <div className="alert alert-info"><span>Only Admin / HOD can edit reference ranges.</span></div>}
            <div className="table-wrap"><table className="tbl">
              <thead><tr><th>Parameter</th><th style={{ width: 130 }}>Unit</th><th style={{ width: '42%' }}>Reference Range</th></tr></thead>
              <tbody>{test.parameters.map((p) => {
                const e = edit[p._id] || {}; const ro = !canEdit || test.isPackage; const changed = !!edit[p._id];
                return (<tr key={p._id} className={changed ? 'changed' : ''}>
                  <td>{p.group && <small className="muted">{p.group} › </small>}{p.description}</td>
                  <td><input className="form-control" disabled={ro} value={e.unit ?? p.unit ?? ''} onChange={(ev) => setField(p, 'unit', ev.target.value)} /></td>
                  <td><input className="form-control" disabled={ro} value={e.referenceRange ?? p.referenceRange ?? ''} onChange={(ev) => setField(p, 'referenceRange', ev.target.value)} placeholder="e.g. 13 - 17   or   Male 13 - 17; Female 11.6 - 14.5" /></td>
                </tr>);
              })}</tbody>
            </table></div>
            {canEdit && !test.isPackage && <div className="row" style={{ marginTop: 14 }}>
              <button className="btn btn-primary btn-lg" disabled={!dirty || busy} onClick={save}>{busy ? 'Saving…' : `Save Changes${dirty ? ` (${Object.keys(edit).length})` : ''}`}</button>
              <button className="btn btn-outline" disabled={!dirty} onClick={() => setEdit({})}>Reset</button>
              <span className="muted">Tip: use <code>Male …; Female …</code> to give different ranges by gender.</span></div>}
          </>}
        </Card>
        {test && hist && hist.length > 0 && (
          <Card title="Change history">
            <div className="table-wrap"><table className="tbl"><thead><tr><th>When</th><th>Parameter</th><th>Field</th><th>Old</th><th>New</th><th>By</th></tr></thead>
              <tbody>{hist.map((h) => <tr key={h._id}><td>{new Date(h.changedAt).toLocaleString()}</td><td>{h.description}</td><td>{h.field === 'referenceRange' ? 'Range' : 'Unit'}</td><td>{h.oldValue}</td><td><b>{h.newValue}</b></td><td>{h.changedBy}</td></tr>)}</tbody></table></div>
          </Card>)}
      </div>
    </div>
  );
}
