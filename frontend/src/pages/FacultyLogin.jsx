import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import ForgotPasswordModal from '../components/ForgotPasswordModal';

export default function FacultyLogin() {
  const { login, loading } = useAuth();
  const nav = useNavigate();
  const [u, setU] = useState('ana.reyes');
  const [p, setP] = useState('auditly123');
  const [err, setErr] = useState('');
  const [showForgot, setShowForgot] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setErr('');
    try {
      const user = await login(u.trim(), p);
      if (user.role !== 'Faculty') {
        setErr('That account is not a faculty account.');
        return;
      }
      nav('/faculty/dashboard');
    } catch (ex) {
      setErr(ex.response?.data?.error || 'Sign-in failed');
    }
  }

  return (
    <div className="login">
      <div className="login-left">
        <div className="mark">A</div>
        <h1>Auditly</h1>
        <div className="div" />
        <div className="tag">Faculty Assessment Portal<br/>Powered by AI Analytics</div>
        <Link to="/login/student" className="pill-top">Student? Sign in here</Link>
      </div>
      <div className="login-right">
        <form className="login-card" onSubmit={submit}>
          <h2>Faculty Sign In</h2>
          <div className="lede">Access your class results and exam analytics</div>
          <div className="div" />
          {err && <div className="err">{err}</div>}
          <div className="fld">
            <label>Username</label>
            <input value={u} onChange={(e) => setU(e.target.value)} placeholder="e.g. ana.reyes" autoFocus />
          </div>
          <div className="fld">
            <label>Password</label>
            <input type="password" value={p} onChange={(e) => setP(e.target.value)} placeholder="Enter your password" />
          </div>
          <div className="forgot" onClick={() => setShowForgot(true)} style={{ cursor: 'pointer' }}>Forgot password?</div>
          <button className="signin" disabled={loading}>{loading ? 'Signing in…' : 'Sign In'}</button>
          <div className="foot">Contact IT administrator if you have access issues</div>
        </form>
      </div>
      {showForgot && <ForgotPasswordModal onClose={() => setShowForgot(false)} />}
    </div>
  );
}
