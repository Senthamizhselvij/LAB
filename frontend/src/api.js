import axios from 'axios';
const api = axios.create({ baseURL: '/api' });
api.interceptors.request.use((c) => { const t = localStorage.getItem('token'); if (t) c.headers.Authorization = 'Bearer ' + t; return c; });
api.interceptors.response.use((r) => r, (e) => {
  if (e.response?.status === 401 && !location.pathname.startsWith('/login')) { localStorage.clear(); location.href = '/login'; }
  return Promise.reject(e);
});
export const errMsg = (e) => e?.response?.data?.message || e.message || 'Something went wrong';
export const fmtDate = (d) => (d ? d.split('-').reverse().join('-') : '-');
export const money = (n) => '₹' + Number(n || 0).toFixed(2);
export const today = () => new Date().toISOString().slice(0, 10);
export default api;
