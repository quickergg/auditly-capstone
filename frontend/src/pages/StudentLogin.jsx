import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import ForgotPasswordModal from '../components/ForgotPasswordModal';

export default function StudentLogin() {
  const { login, loading } = useAuth();
  const nav = useNavigate();
  const [u, setU] = useState('2021-0001');
  const [p, setP] = useState('auditly123');
  const [err, setErr] = useState('');
  const [showForgot, setShowForgot] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setErr('');
    try {
      const user = await login(u.trim(), p);
      if (user.role !== 'Student') {
        setErr('That account is not a student account.');
        return;
      }
      nav('/student/dashboard');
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
        <div className="tag">Smart Exam Feedback<br/>for Smarter Students</div>
        <Link to="/login/faculty" className="pill-top">Faculty? Sign in here</Link>
      </div>
      <div className="login-right">
        <form className="login-card" onSubmit={submit}>
          <h2>Welcome Back!</h2>
          <div className="lede">Sign in to view your exam results and feedback</div>
          <div className="div" />
          {err && <div className="err">{err}</div>}
          <div className="fld">
            <label>Student Number</label>
            <input value={u} onChange={(e) => setU(e.target.value)} placeholder="e.g. 2021-12345" autoFocus />
          </div>
          <div className="fld">
            <label>Password</label>
            <input type="password" value={p} onChange={(e) => setP(e.target.value)} placeholder="Enter your password" />
          </div>
          <div className="forgot" onClick={() => setShowForgot(true)} style={{ cursor: 'pointer' }}>Forgot password?</div>
          <button className="signin" disabled={loading}>{loading ? 'Signing in…' : 'Sign In'}</button>
          <div className="foot">Having trouble? Contact your faculty administrator</div>
        </form>
      </div>
      {showForgot && <ForgotPasswordModal onClose={() => setShowForgot(false)} />}
    </div>
  );
}
