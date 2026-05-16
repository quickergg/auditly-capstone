import { useEffect, useState } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import api from '../api/client';

const FACULTY_NAV = [
  { to: '/faculty/dashboard',     label: 'Dashboard',           icon: 'grid' },
  { to: '/faculty/results',       label: 'Results & Analytics', icon: 'chart' },
  { to: '/faculty/classes',       label: 'Classes',             icon: 'people' },
  { to: '/faculty/exams',         label: 'Answer Key',          icon: 'key' },
  { to: '/faculty/notifications', label: 'Notifications',       icon: 'bell' },
  { to: '/faculty/settings',      label: 'Settings',            icon: 'gear' },
];

const STUDENT_NAV = [
  { to: '/student/dashboard',     label: 'Dashboard',    icon: 'grid' },
  { to: '/student/results',       label: 'My Results',   icon: 'chart' },
  { to: '/student/profile',       label: 'Profile',      icon: 'user' },
  { to: '/student/notifications', label: 'Notifications', icon: 'bell' },
  { to: '/student/settings',      label: 'Settings',     icon: 'gear' },
];

const ICONS = {
  grid:   <><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></>,
  chart:  <><path d="M3 3v18h18"/><path d="M7 14l4-4 3 3 5-5"/></>,
  people: <><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><path d="M20 8v6M23 11h-6"/></>,
  key:    <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M9 13l2 2 4-4"/></>,
  user:   <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
  gear:   <><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></>,
  bell:   <><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></>,
};

export default function Sidebar() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem('auditly_sidebar_collapsed') === 'true'
  );
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    document.body.classList.toggle('sidebar-collapsed', collapsed);
  }, [collapsed]);

  useEffect(() => {
    if (!user) return;
    api.get('/notifications?unread=true')
      .then((r) => setUnreadCount(r.data.notifications.length))
      .catch(() => {});
  }, [user, location.pathname]);

  function toggle() {
    setCollapsed((c) => {
      const next = !c;
      localStorage.setItem('auditly_sidebar_collapsed', String(next));
      return next;
    });
  }

  if (!user) return null;
  const items = user.role === 'Faculty' ? FACULTY_NAV : STUDENT_NAV;
  const initials = (user.name || '').split(' ').map((s) => s[0]).slice(0, 2).join('').toUpperCase();

  return (
    <aside className="sidebar">
      <div>
        <div className="sb-brand">
          <span className="a-brand-mark">A</span>
          {!collapsed && <span className="name">Auditly</span>}
          <button className="sb-toggle" onClick={toggle} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            <svg viewBox="0 0 24 24">
              {collapsed
                ? <polyline points="9 18 15 12 9 6"/>
                : <polyline points="15 18 9 12 15 6"/>}
            </svg>
          </button>
        </div>
        <nav className="sb-nav">
          {items.map((it) => (
            <NavLink key={it.to} to={it.to} className={({ isActive }) => 'sb-item' + (isActive ? ' active' : '')}>
              <span style={{ position: 'relative', display: 'inline-flex', flexShrink: 0 }}>
                <svg viewBox="0 0 24 24">{ICONS[it.icon]}</svg>
                {it.icon === 'bell' && unreadCount > 0 && <span className="notif-dot" />}
              </span>
              {!collapsed && it.label}
            </NavLink>
          ))}
        </nav>
      </div>
      <div>
        <button className="sb-user-btn" onClick={() => nav(user.role === 'Faculty' ? '/faculty/profile' : '/student/profile')}>
          <div className="sb-user">
            <div className="av">{initials || 'U'}</div>
            {!collapsed && (
              <div>
                <div className="nm">{user.name}</div>
                <div className="rl">{user.role}</div>
              </div>
            )}
          </div>
        </button>
        {!collapsed && (
          <button className="sb-logout" onClick={() => { logout(); nav('/login/' + (user.role === 'Faculty' ? 'faculty' : 'student')); }}>
            Sign out
          </button>
        )}
      </div>
    </aside>
  );
}
