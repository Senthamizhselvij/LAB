import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { errMsg, fmtDate, today } from '../api';
import { useApp } from '../context.jsx';
import { Card, Loading, useLoad } from '../components/Bits.jsx';

export default function TestResult() {
  const { ptId } = useParams(); const nav = useNavigate(); const { notify } = useApp();
  const { data } = useLoad(() => api.get(`/patients/tests/${ptId}/form`).then((r) => r.data), [ptId]);
  const [vals, setVals] = useState({}); const [bold, setBold] = useState({}); const [reasons, setReasons] = useState({}); const [dates, setDates] = useState({});
  const [extra, setExtra] = useState({ resultDate: today(), mxInoculationDate: '', mxReadingDate: '', sputumGrade: '' });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!data) return;
    setVals(Object.fromEntries(data.parameters.map((p) => [p.id, p.result])));
    setBold(Object.fromEntries(data.parameters.map((p) => [p.id, p.bold])));
    setExtra({ resultDate: data.order.resultDate || today(), mxInoculationDate: data.order.mxInoculationDate || '', mxReadingDate: data.order.mxReadingDate || '', sputumGrade: data.order.sputumGrade || '' });
  }, [data]);
  if (!data) return <Loading />;
  const { patient, order, flags, parameters } = data;

  const save = async (goReport) => {
    setBusy(true);
    try {
      await api.put(`/patients/tests/${ptId}/results`, { results: vals, bold, reasons, dates, ...extra });
      notify('success', 'Result saved successfully. You can edit it again later.');
      nav(goReport ? `/patients/${patient.id}/report` : `/patients/${patient.id}/tests`);
    } catch (e) { notify('error', errMsg(e)); } finally { setBusy(false); }
  };
  /* wrap the selected part of a result in **…** so only that word is bold */
  const boldSelection = (id, el) => {
    const s = el.selectionStart, e = el.selectionEnd, v = vals[id] || '';
    if (s === e) return setBold({ ...bold, [id]: !bold[id] });
    setVals({ ...vals, [id]: v.slice(0, s) + '**' + v.slice(s, e) + '**' + v.slice(e) });
  };
  let lastGroup = '';
  return (
    <Card title={`Enter Result – ${order.testName}`} subtitle={`${patient.patientName} • ${patient.age} yrs • ${patient.gender} • Receipt ${patient.receiptId || '-'}`}
      actions={<Link className="btn btn-outline" to={`/patients/${patient.id}/tests`}>← Back</Link>}>
      <div className="alert alert-info"><span>Reference ranges and units come from the master Reference Ranges list, so they are always the latest values. Use the <b>B</b> button to make a result bold (select part of the text first to bold only that part).</span></div>
      {flags.isMx ? (
        <div className="row" style={{ marginBottom: 12 }}>
          <label>Date of inoculation<input type="date" className="form-control" max={today()} value={extra.mxInoculationDate} onChange={(e) => setExtra({ ...extra, mxInoculationDate: e.target.value })} /></label>
          <label>Date of Reading<input type="date" className="form-control" max={today()} value={extra.mxReadingDate} onChange={(e) => setExtra({ ...extra, mxReadingDate: e.target.value })} /></label>
        </div>) : (
        <label style={{ marginBottom: 12, display: 'block' }}>Result Date<input type="date" className="form-control" style={{ maxWidth: 200 }} max={today()} value={extra.resultDate} onChange={(e) => setExtra({ ...extra, resultDate: e.target.value })} /></label>)}
      {flags.isSputum && <label style={{ display: 'block', marginBottom: 12 }}>Grade<input className="form-control" style={{ maxWidth: 300 }} value={extra.sputumGrade} onChange={(e) => setExtra({ ...extra, sputumGrade: e.target.value })} /></label>}

      <div className="table-wrap"><table className="tbl">
        <thead><tr><th>Test Description</th><th style={{ width: 300 }}>Result</th>{!flags.hideUnit && <th>Unit</th>}{!flags.hideReference && <th>Reference Range</th>}</tr></thead>
        <tbody>{parameters.map((p) => {
          const changed = p.result !== '' && (vals[p.id] ?? '') !== p.result && (vals[p.id] ?? '').trim() !== '';
          const head = p.group && p.group !== lastGroup ? (lastGroup = p.group, <tr key={'g' + p.id}><td colSpan="4" className="grp">{p.group}</td></tr>) : null;
          return [head, (
            <tr key={p.id}>
              <td>{p.description}{p.historyCount > 0 && <small className="muted"> ({p.historyCount}/3 entries)</small>}</td>
              <td>
                <div className="row" style={{ flexWrap: 'nowrap' }}>
                  <input id={'r' + p.id} className="form-control" style={{ fontWeight: bold[p.id] || p.outOfRange ? 800 : 400 }} value={vals[p.id] ?? ''} onChange={(e) => setVals({ ...vals, [p.id]: e.target.value })} />
                  <button type="button" title="Bold (select part of the text to bold only that part)" className={'btn btn-sm ' + (bold[p.id] ? 'btn-primary' : 'btn-outline')} style={{ fontWeight: 900 }}
                    onMouseDown={(e) => e.preventDefault()} onClick={() => boldSelection(p.id, document.getElementById('r' + p.id))}>B</button>
                </div>
                {changed && <div className="row" style={{ marginTop: 6 }}>
                  <input className="form-control" placeholder="Reason for change *" value={reasons[p.id] || ''} onChange={(e) => setReasons({ ...reasons, [p.id]: e.target.value })} />
                  <input type="date" className="form-control" max={today()} style={{ maxWidth: 150 }} value={dates[p.id] || today()} onChange={(e) => setDates({ ...dates, [p.id]: e.target.value })} /></div>}
              </td>
              {!flags.hideUnit && <td>{p.unit}</td>}{!flags.hideReference && <td>{p.referenceRange}</td>}
            </tr>)];
        })}</tbody>
      </table></div>
      {data.history.length > 0 && <details style={{ marginTop: 12 }}><summary>Result change history ({data.history.length})</summary>
        <table className="tbl"><thead><tr><th>Parameter</th><th>Old</th><th>New</th><th>Reason</th><th>By</th><th>When</th></tr></thead>
          <tbody>{data.history.map((h, i) => <tr key={i}><td>{parameters.find((p) => p.id === h.parameter)?.description}</td><td>{h.oldResult}</td><td>{h.newResult}</td><td>{h.reason}</td><td>{h.changedBy}</td><td>{fmtDate(String(h.changedAt).slice(0, 10))}</td></tr>)}</tbody></table></details>}
      <div className="row" style={{ marginTop: 16 }}>
        <button className="btn btn-primary btn-lg" disabled={busy} onClick={() => save(false)}>Save Result</button>
        <button className="btn btn-outline btn-lg" disabled={busy} onClick={() => save(true)}>Save &amp; View Report</button>
      </div>
    </Card>
  );
}
