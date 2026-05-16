import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

const NAV = [
  { to: '/admin/faculty',        label: 'Faculty',          icon: 'people' },
  { to: '/admin/academic-years', label: 'Academic Years',   icon: 'calendar' },
  { to: '/admin/overview',       label: 'System Overview',  icon: 'grid' },
];

const ICONS = {
  people:   <><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></>,
  calendar: <><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></>,
  grid:     <><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></>,
};

export default function AdminSidebar() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  if (!user) return null;
  const initials = (user.name || '').split(' ').map((s) => s[0]).slice(0, 2).join('').toUpperCase();

  return (
    <aside className="sidebar">
      <div>
        <div className="sb-brand">
          <span className="a-brand-mark">A</span>
          <span className="name">Admin</span>
        </div>
        <nav className="sb-nav">
          {NAV.map((it) => (
            <NavLink key={it.to} to={it.to} className={({ isActive }) => 'sb-item' + (isActive ? ' active' : '')}>
              <svg viewBox="0 0 24 24">{ICONS[it.icon]}</svg>
              {it.label}
            </NavLink>
          ))}
        </nav>
      </div>
      <div>
        <div className="sb-user" style={{ display: 'flex', alignItems: 'center', gap: 10, borderRadius: 12, padding: '10px 12px' }}>
          <div className="av">{initials || 'A'}</div>
          <div>
            <div className="nm">{user.name}</div>
            <div className="rl">Super Admin</div>
          </div>
        </div>
        <button className="sb-logout" onClick={() => { logout(); nav('/login/admin'); }}>Sign out</button>
      </div>
    </aside>
  );
}
