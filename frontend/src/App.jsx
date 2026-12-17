import { Navigate, Route, Routes } from 'react-router-dom';
import { useApp } from './context.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import PatientForm from './pages/PatientForm.jsx';
import Records from './pages/Records.jsx';
import PatientTests from './pages/PatientTests.jsx';
import TestResult from './pages/TestResult.jsx';
import Report from './pages/Report.jsx';
import Reports from './pages/Reports.jsx';
import CancelReports from './pages/CancelReports.jsx';
import ReferenceRanges from './pages/ReferenceRanges.jsx';
import Users from './pages/Users.jsx';
import AuditLog from './pages/AuditLog.jsx';
import Backup from './pages/Backup.jsx';
import InventoryStock from './pages/InventoryStock.jsx';
import InventoryUsage from './pages/InventoryUsage.jsx';

function Private({ roles, children }) {
  const { user } = useApp();
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}
export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Private><Layout /></Private>}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/patients/new" element={<PatientForm />} />
        <Route path="/patients/:id/edit" element={<PatientForm />} />
        <Route path="/records" element={<Records />} />
        <Route path="/patients/:id/tests" element={<PatientTests />} />
        <Route path="/tests/:ptId/result" element={<TestResult />} />
        <Route path="/patients/:id/report" element={<Report />} />
        <Route path="/reports/cancelled" element={<CancelReports />} />
        <Route path="/reports/:kind" element={<Reports />} />
        <Route path="/reference-ranges" element={<ReferenceRanges />} />
        <Route path="/inventory/stock" element={<InventoryStock />} />
        <Route path="/inventory/test" element={<InventoryUsage />} />
        <Route path="/users" element={<Private roles={['admin', 'hod']}><Users /></Private>} />
        <Route path="/audit" element={<Private roles={['admin', 'hod']}><AuditLog /></Private>} />
        <Route path="/backup" element={<Private roles={['admin']}><Backup /></Private>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
