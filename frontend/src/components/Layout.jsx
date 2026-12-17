import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useApp } from '../context.jsx';

export default function Layout() {
  const { user, logout, flash, setFlash } = useApp();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const canManage = ['admin', 'hod'].includes(user.role);
  return (
    <>
      <header className="navbar no-print">
        <Link to="/" className="brand">💙 Clinic Portal</Link>
        <div className="nav-right">
          <span>User: <b>{user.username}</b> ({user.role})</span>
          {canManage && <Link className="btn btn-outline" to="/users">👥 Users</Link>}
          {canManage && <Link className="btn btn-outline" to="/audit">🧾 Activity Log</Link>}
          <button className="btn btn-danger" onClick={() => { if (confirm('Log out?')) { logout(); nav('/login'); } }}>🔒 Logout</button>
        </div>
      </header>
      <div className="layout">
        <aside className="sidebar no-print">
          <div className="hub-title">PATIENT HUB</div>
          <div className="hub-btns"><Link className="btn btn-primary" to="/patients/new">+ Add New</Link><Link className="btn btn-outline" to="/records">📋 View All</Link></div>
          <form className="hub-search" onSubmit={(e) => { e.preventDefault(); nav('/records?receiptId=' + encodeURIComponent(q)); }}>
            <input placeholder="Find by Receipt ID..." value={q} onChange={(e) => setQ(e.target.value)} /><button className="btn btn-primary">Go</button>
          </form>
          <nav className="side-links">
            <NavLink to="/" end>🏠 Dashboard</NavLink>
            <div className="side-sec">Reports</div>
            <NavLink to="/reports/daily">Daily Report</NavLink>
            <NavLink to="/reports/weekly">Weekly Report</NavLink>
            <NavLink to="/reports/summary">Summary Report</NavLink>
            <NavLink to="/reports/cancelled">Cancel Report</NavLink>
            <div className="side-sec">Laboratory</div>
            <NavLink to="/reference-ranges">🧪 Reference Ranges</NavLink>
            <NavLink to="/inventory/test">Test Inventory</NavLink>
            <NavLink to="/inventory/stock">Manual Stock</NavLink>
            {user.role === 'admin' && <><div className="side-sec">System</div><NavLink to="/backup">💾 Backup / Restore</NavLink></>}
          </nav>
        </aside>
        <main className="content">
          {flash && <div className={'alert alert-' + flash.type}><span>{flash.message}</span><button onClick={() => setFlash(null)}>×</button></div>}
          <Outlet />
        </main>
      </div>
    </>
  );
}
