import { useAuth } from '../contexts/AuthContext';

export default function FacultySettings() {
  const { user } = useAuth();
  return (
    <>
      <div className="head"><div><h1>Settings</h1></div></div>
      <div className="card">
        <h4>Account</h4>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16, marginTop: 16 }}>
          <div className="fld"><label>Name</label><input value={user.name} readOnly /></div>
          <div className="fld"><label>Username</label><input value={user.username} readOnly /></div>
          <div className="fld"><label>Role</label><input value={user.role} readOnly /></div>
        </div>
      </div>
      <div className="card">
        <h4>Notification Preferences</h4>
        <div className="sub">Stub — wire up to /api/users/me when ready.</div>
      </div>
      <div className="card">
        <h4>Help &amp; Support</h4>
        <p style={{ marginTop: 8 }}>For technical issues, please contact the AUDITLY development team.</p>
      </div>
    </>
  );
}
