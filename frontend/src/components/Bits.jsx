import { useEffect, useState } from 'react';
export function Card({ title, subtitle, actions, children }) {
  return (
    <div className="card">
      {(title || actions) && <div className="card-head"><div><h2>{title}</h2>{subtitle && <p className="muted">{subtitle}</p>}</div><div className="row">{actions}</div></div>}
      {children}
    </div>
  );
}
export const Loading = () => <div className="muted" style={{ padding: 20 }}>Loading…</div>;

export function useLoad(fn, deps = []) {
  const [data, setData] = useState(null); const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  useEffect(() => { let on = true; setError(''); fn().then((d) => on && setData(d)).catch((e) => on && setError(e?.response?.data?.message || e.message)); return () => { on = false; }; }, [...deps, tick]); // eslint-disable-line
  return { data, error, reload: () => setTick((t) => t + 1), setData };
}

/* Result text: whole value bold when flagged/out-of-range; **word** makes just that part bold */
export function ResultText({ value, bold }) {
  const parts = String(value ?? '').split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
  const content = parts.map((p, i) => (p.startsWith('**') && p.endsWith('**') ? <strong key={i}>{p.slice(2, -2)}</strong> : <span key={i}>{p}</span>));
  return bold ? <strong>{content}</strong> : <>{content}</>;
}

export function Pager({ page, pages, onPage }) {
  if (pages <= 1) return null;
  return (
    <div className="pager no-print">
      <button className="btn btn-outline" disabled={page <= 1} onClick={() => onPage(1)}>« First</button>
      <button className="btn btn-outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>‹ Previous</button>
      <span>Page {page} of {pages}</span>
      <button className="btn btn-outline" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next ›</button>
      <button className="btn btn-outline" disabled={page >= pages} onClick={() => onPage(pages)}>Last »</button>
    </div>
  );
}
