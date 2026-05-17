import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export default function AdminLogin() {
  const { login, loading } = useAuth();
  const nav = useNavigate();
  const [u, setU] = useState('');
  const [p, setP] = useState('');
  const [err, setErr] = useState('');

  async function submit(e) {
    e.preventDefault();
    setErr('');
    try {
      const user = await login(u.trim(), p);
      if (user.role !== 'Admin') {
        setErr('That account does not have admin access.');
        return;
      }
      nav('/admin/faculty');
    } catch (ex) {
      setErr(ex.response?.data?.error || 'Sign-in failed');
    }
  }

  return (
    <div className="login">
      <div className="login-left" style={{ background: 'var(--fg-1)' }}>
        <div className="mark" style={{ background: 'var(--sage)' }}>A</div>
        <h1>Auditly</h1>
        <div className="div" />
        <div className="tag">Super Admin Portal</div>
        <Link to="/login/faculty" className="pill-top">Faculty? Sign in here</Link>
      </div>
      <div className="login-right">
        <form className="login-card" onSubmit={submit}>
          <h2>Admin Sign In</h2>
          <div className="lede">System administration and faculty management</div>
          <div className="div" />
          {err && <div className="err">{err}</div>}
          <div className="fld">
            <label>Username</label>
            <input value={u} onChange={(e) => setU(e.target.value)} placeholder="admin" autoFocus required />
          </div>
          <div className="fld">
            <label>Password</label>
            <input type="password" value={p} onChange={(e) => setP(e.target.value)} placeholder="Enter your password" required />
          </div>
          <button className="signin" disabled={loading}>{loading ? 'Signing in…' : 'Sign In'}</button>
        </form>
      </div>
    </div>
  );
}
