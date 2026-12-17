import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api, { errMsg, today } from '../api';
import { useApp } from '../context.jsx';
import { Card } from '../components/Bits.jsx';

const blank = { receiptId: '', patientDate: today(), patientName: '', patientCode: '', age: '', gender: 'Male', category: 'Normal', phone: '', address: '' };
export default function PatientForm() {
  const { id } = useParams(); const nav = useNavigate(); const { notify } = useApp();
  const [f, setF] = useState(blank);
  useEffect(() => { if (id) api.get('/patients/' + id).then((r) => setF({ ...blank, ...r.data, receiptId: r.data.receiptId || '', patientCode: r.data.patientCode || '' })); }, [id]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    try {
      const body = { ...f, age: Number(f.age) };
      const { data } = id ? await api.put('/patients/' + id, body) : await api.post('/patients', body);
      notify('success', id ? 'Patient updated.' : 'Patient saved. Add the required tests now; results can be entered later.');
      nav(`/patients/${data.id}/tests`);
    } catch (x) { notify('error', errMsg(x)); }
  };
  return (
    <Card title={id ? 'Edit Patient' : 'New Patient'}>
      <form onSubmit={submit} className="grid2">
        <label>Receipt ID<input className="form-control" value={f.receiptId} onChange={set('receiptId')} placeholder="Letters / numbers" /></label>
        <label>Registration Date<input type="date" max={today()} className="form-control" value={f.patientDate} onChange={set('patientDate')} /></label>
        <label>Patient Name *<input className="form-control" value={f.patientName} onChange={set('patientName')} required /></label>
        <label>Patient ID<input className="form-control" value={f.patientCode} onChange={set('patientCode')} /></label>
        <label>Age (years) *<input className="form-control" type="number" step="0.1" min="1" max="120" value={f.age} onChange={set('age')} required /></label>
        <label>Gender<select className="form-control" value={f.gender} onChange={set('gender')}><option>Male</option><option>Female</option><option>Other</option></select></label>
        <label>Patient Category<select className="form-control" value={f.category} onChange={set('category')}><option>Normal</option><option>Blind</option><option>Member</option></select></label>
        <label>Phone *<input className="form-control" value={f.phone} onChange={set('phone')} required /></label>
        <label style={{ gridColumn: '1/-1' }}>Address<textarea className="form-control" rows="2" value={f.address} onChange={set('address')} /></label>
        <div><button className="btn btn-primary btn-lg">{id ? 'Update Patient' : 'Save & Add Tests'}</button></div>
      </form>
    </Card>
  );
}
