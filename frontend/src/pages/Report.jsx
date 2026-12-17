import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { errMsg, fmtDate } from '../api';
import { useApp } from '../context.jsx';
import { Loading, ResultText, useLoad } from '../components/Bits.jsx';

const defaults = { paper: 'A4', orientation: 'portrait', margins: 'small', font: 'normal' };
const loadLayout = () => { try { return { ...defaults, ...JSON.parse(localStorage.getItem('printLayoutV1') || '{}') }; } catch { return defaults; } };
const URINE_HEAD = (d) => { d = d.toLowerCase().trim();
  if (['quantity', 'color', 'appearance'].includes(d)) return 'GROSS EXAMINATION';
  if (['reaction (ph)', 'proteins', 'glucose'].includes(d)) return 'CHEMICAL EXAMINATION';
  if (['rbc', 'pus cells', 'epithelial cells', 'casts', 'crystals'].includes(d)) return 'MICROSCOPIC EXAMINATION (PER HPF)';
  if (d === 'bile salts') return 'OTHERS'; return null; };

export default function Report() {
  const { id } = useParams(); const nav = useNavigate(); const { notify } = useApp();
  const { data, reload } = useLoad(() => api.get(`/patients/${id}/report`).then((r) => r.data), [id]);
  const [layout, setLayout] = useState(loadLayout); const [showLayout, setShowLayout] = useState(false);
  const [ref, setRef] = useState(null); const [cancelOpen, setCancelOpen] = useState(false); const [reason, setReason] = useState('');
  if (!data) return <Loading />;
  const p = data.patient;
  if (p.reportStatus === 'CANCELLED') { nav('/reports/cancelled'); return null; }
  const saveLayout = (l) => { setLayout(l); localStorage.setItem('printLayoutV1', JSON.stringify(l)); };
  const margin = { small: '8mm 6mm 12mm 6mm', normal: '10mm 10mm 14mm 10mm', large: '12mm 15mm 16mm 15mm' }[layout.margins];
  const font = { small: '7.5pt', normal: '9pt', large: '10.5pt' }[layout.font];
  const saveRef = async (v) => { try { await api.put(`/patients/${id}/referred-by`, { referredBy: v }); setRef(null); reload(); } catch (e) { notify('error', errMsg(e)); } };
  const doCancel = async () => { try { await api.post(`/patients/${id}/cancel`, { reason }); notify('success', 'Report cancelled.'); nav('/reports/cancelled'); } catch (e) { notify('error', errMsg(e)); } };

  return (
    <>
      <style>{`@media print{@page{size:${layout.paper} ${layout.orientation};margin:${margin}}.report{font-size:${font}!important}.report table td,.report table th{font-size:${font}!important}}`}</style>
      <div className="row between no-print" style={{ marginBottom: 14 }}>
        <div className="row"><Link className="btn btn-outline" to={`/patients/${id}/tests`}>← Patient Tests</Link><Link className="btn btn-outline" to="/records">All Records</Link></div>
        <div className="row">
          {p.submitted && <><button className="btn btn-outline" onClick={() => setShowLayout((s) => !s)}>✏️ Edit Print Layout</button><button className="btn btn-primary btn-lg" onClick={() => window.print()}>🖨️ Print Report</button></>}
          <button className="btn btn-danger btn-lg" onClick={() => setCancelOpen(true)}>✖ Cancel Report</button>
        </div>
      </div>
      {!p.submitted && <div className="alert alert-info no-print"><span>This is a preview. Submit the patient from the Patient Tests page to enable printing.</span></div>}
      {showLayout && (
        <div className="card no-print"><h3>Print layout (saved in this browser)</h3><div className="grid4">
          {[['paper', ['A4', 'A5', 'Letter']], ['orientation', ['portrait', 'landscape']], ['margins', ['small', 'normal', 'large']], ['font', ['small', 'normal', 'large']]].map(([k, opts]) => (
            <label key={k} style={{ textTransform: 'capitalize' }}>{k}<select className="form-control" value={layout[k]} onChange={(e) => saveLayout({ ...layout, [k]: e.target.value })}>{opts.map((o) => <option key={o}>{o}</option>)}</select></label>))}
        </div></div>)}
      {cancelOpen && (
        <div className="modal no-print"><div className="card" style={{ width: 520 }}><h3 style={{ color: '#991b1b' }}>Cancel Report</h3>
          <p className="muted">The report will be cancelled and moved to the Cancel Report list. A reason is required.</p>
          <textarea className="form-control" rows="4" maxLength="255" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why is this report being cancelled?" />
          <div className="row" style={{ marginTop: 12, justifyContent: 'flex-end' }}><button className="btn btn-outline" onClick={() => setCancelOpen(false)}>Keep Report</button><button className="btn btn-danger" disabled={!reason.trim()} onClick={doCancel}>Confirm Cancel</button></div></div></div>)}

      <div className="card report">
        <table className="print-layout"><thead><tr><td>
          <div className="letterhead">
            <div className="lh-society">SERVANTS OF THE PEOPLE SOCIETY (DELHI BRANCH)</div>
            <div className="lh-sub">Founded by Punjab Kesari Lala Lajpat Rai in year 1921</div>
            <div className="lh-hindi">लोक सेवक मंडल</div>
            <div className="lh-clinic">Major Gen. B. N. Bhandari Charitable Medical Clinic</div>
            <div className="lh-sub">Lajpat Bhawan, Lajpat Nagar IV, New Delhi 110024</div>
            <div className="lh-sub">Tel No.: +91 11-43678155</div>
            <img src="/images/lalajinew21.png" alt="" className="lh-img" />
          </div>
          <div className="report-title">PATHOLOGY TEST REPORT</div>
        </td></tr></thead>
        <tbody><tr><td>
          <div className="patient-box">
                       <span><b>Name:</b> {p.patientName}</span><span><b>Receipt ID:</b> {p.receiptId}</span><span><b>Age:</b> {Number(p.age).toFixed(1)} Yrs</span>
            <span><b>Gender:</b> {p.gender}</span><span><b>Report Date:</b> {p.reportDate ? fmtDate(p.reportDate) : 'Not set'}</span><span><b>Address:</b> {p.address}</span>
            <span className="span2"><b>Referred By:</b>{' '}
              {ref === null ? <><span>{p.referredBy}</span> <button className="link no-print" onClick={() => setRef(p.referredBy || '')}>edit</button></> :
                <span className="no-print"><input className="form-control" style={{ width: 240, display: 'inline-block' }} value={ref} onChange={(e) => setRef(e.target.value)} /> <button className="btn btn-sm btn-primary" onClick={() => saveRef(ref)}>Save</button> <button className="btn btn-sm btn-danger" onClick={() => saveRef('')}>Remove</button></span>}
            </span>
          </div>
          {!data.totalTests && <div className="muted center" style={{ padding: 30 }}>No laboratory tests have been added.</div>}
          {data.pending.length > 0 && <div style={{ marginTop: 18 }}><div className="cat-title">TESTS ORDERED</div>
            <div className="pending">{data.pending.map((t) => <div key={t.patientTestId}>{t.testName.toUpperCase()}</div>)}</div>
            <small className="muted">Results are pending. Detailed descriptions appear automatically after results are entered.</small></div>}

          {data.categories.map((c) => (
            <div key={c.name} style={{ marginTop: 22 }}><div className="cat-title">{c.name}</div>
              {c.tests.map((t) => {
                let lastGroup = '', lastUrine = '';
                const cols = 2 + (t.showUnit ? 1 : 0) + (t.hideReference ? 0 : 1);
                return (
                  <div className="test-block" key={t.patientTestId}>
                    <div className="test-head"><span>{t.isCbc ? 'COMPLETE BLOOD COUNT (CBC)' : t.testName.toUpperCase()}</span></div>
                    {t.isMx && <div className="mxbox"><div><b>Date of inoculation:</b> {fmtDate(t.mxInoculationDate)}</div><div><b>Date of Reading:</b> {fmtDate(t.mxReadingDate)}</div></div>}
                    <table className="rtbl">
                      <thead><tr><th style={{ width: t.isMx ? '55%' : '38%' }}>TEST DESCRIPTION</th><th>RESULT</th>{t.isSputum && <th>GRADE</th>}{!t.isMx && !t.isSputum && t.showUnit && <th>UNIT</th>}{!t.isMx && !t.isSputum && !t.hideReference && <th>REFERENCE RANGE</th>}</tr></thead>
                      <tbody>{t.parameters.map((x) => {
                        const rows = [];
                        if (x.group && x.group !== lastGroup) { lastGroup = x.group; rows.push(<tr key={'g' + x.id}><td colSpan={cols} className="grp">{x.group}</td></tr>); }
                        if (t.isUrine) { const h = URINE_HEAD(x.description); if (h && h !== lastUrine) rows.push(<tr key={'u' + x.id}><td colSpan="2" className="subhead">{h}</td></tr>); lastUrine = h; }
                        if (t.isCbc && x.description.trim() === 'Neutrophils (Poly)') rows.push(<tr key={'c' + x.id}><td colSpan={cols} className="subhead">DIFFERENTIAL LEUCOCYTE COUNT</td></tr>);
                        const dlc = t.isCbc && ['Neutrophils (Poly)', 'Lymphocytes', 'Eosinophils', 'Monocytes', 'Basophils'].includes(x.description.trim());
                        rows.push(<tr key={x.id}><td>{x.description}</td><td><ResultText value={x.result} bold={x.bold || x.outOfRange} /></td>
                          {t.isSputum && <td><b>{t.sputumGrade}</b></td>}
                          {!t.isMx && !t.isSputum && t.showUnit && <td>{dlc ? '%' : x.unit}</td>}
                          {!t.isMx && !t.isSputum && !t.hideReference && <td>{x.referenceRange}</td>}</tr>);
                        return rows;
                      })}</tbody>
                    </table>
                    {t.isSputum && <div className="note"><b>NOTE:</b> Result is dependent on the quality of specimen submitted.</div>}
                  </div>);
              })}
            </div>))}
        </td></tr></tbody>
        <tfoot><tr><td><div className="footer-spacer" /></td></tr></tfoot></table>
        <div className="signatures">
          <div><img src="/images/amitrawat-digital-signature.png" alt="" /><div>Lab Technician</div></div>
          <div><img src="/images/nutan-gupta-signature.png" alt="" /><div>Pathologist</div></div>
        </div>
      </div>
    </>
  );
}
