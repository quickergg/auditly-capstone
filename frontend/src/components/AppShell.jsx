import { Outlet, Navigate, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import { useAuth } from '../contexts/AuthContext';

export default function AppShell({ requiredRole }) {
  const { user } = useAuth();
  const loc = useLocation();
  if (!user) {
    const loginMap = { Student: '/login/student', Admin: '/login/admin' };
    return <Navigate to={loginMap[requiredRole] || '/login/faculty'} replace state={{ from: loc }} />;
  }
  if (requiredRole && user.role !== requiredRole) {
    const homeMap = { Faculty: '/faculty/dashboard', Student: '/student/dashboard', Admin: '/admin/faculty' };
    return <Navigate to={homeMap[user.role] || '/login/faculty'} replace />;
  }
  return (
    <div className="app">
      <Sidebar />
      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}
