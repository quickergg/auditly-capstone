import { Outlet, Navigate, useLocation } from 'react-router-dom';
import AdminSidebar from './AdminSidebar';
import { useAuth } from '../contexts/AuthContext';

export default function AdminShell() {
  const { user } = useAuth();
  const loc = useLocation();
  if (!user) return <Navigate to="/login/admin" replace state={{ from: loc }} />;
  if (user.role !== 'Admin') {
    const dest = user.role === 'Faculty' ? '/faculty/dashboard' : '/student/dashboard';
    return <Navigate to={dest} replace />;
  }
  return (
    <div className="app">
      <AdminSidebar />
      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}
