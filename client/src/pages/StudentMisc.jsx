import { useAuth } from '../contexts/AuthContext';

export function StudentProfile() {
  const { user } = useAuth();
  return (
    <>
      <div className="head"><div><h1>Profile</h1><div className="sub">Your AUDITLY account information</div></div></div>
      <div className="card">
        <h4>Account</h4>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16, marginTop: 16 }}>
          <div className="fld"><label>Full Name</label><input value={user.name} readOnly /></div>
          <div className="fld"><label>Student Number</label><input value={user.username} readOnly /></div>
          <div className="fld"><label>Role</label><input value={user.role} readOnly /></div>
        </div>
      </div>
    </>
  );
}

export function StudentSettings() {
  return (
    <>
      <div className="head"><div><h1>Settings</h1></div></div>
      <div className="card">
        <h4>Notifications</h4>
        <div className="sub">Stub — wire up to /api/users/me when ready.</div>
      </div>
      <div className="card">
        <h4>Help &amp; Support</h4>
        <p style={{ marginTop: 8 }}>Contact your faculty administrator if you have access issues.</p>
      </div>
    </>
  );
}
