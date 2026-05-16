import { useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import api from '../api/client';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const token = params.get('token') || '';

  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [err, setErr] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setErr('');
    if (pw !== confirm) return setErr('Passwords do not match.');
    if (pw.length < 6) return setErr('Password must be at least 6 characters.');
    setBusy(true);
    try {
      const { data } = await api.post('/auth/reset-password', { token, new_password: pw });
      setSuccess(data.message);
      setTimeout(() => nav('/login/faculty'), 3000);
    } catch (ex) {
      setErr(ex.response?.data?.error || 'Reset failed. The link may have expired.');
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <div className="login">
        <div className="login-right" style={{ flex: 1 }}>
          <div className="login-card">
            <h2>Invalid Link</h2>
            <p className="lede">This password reset link is missing a token. Please request a new one.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="login">
      <div className="login-left">
        <div className="mark">A</div>
        <h1>Auditly</h1>
        <div className="div" />
        <div className="tag">Reset your password</div>
      </div>
      <div className="login-right">
        <form className="login-card" onSubmit={submit}>
          <h2>Set New Password</h2>
          <div className="lede">Choose a strong password you haven't used before.</div>
          <div className="div" />
          {err && <div className="err">{err}</div>}
          {success
            ? <div style={{ background: 'var(--success-tint)', color: 'var(--sage)', padding: 14, borderRadius: 10, fontWeight: 700 }}>
                {success} Redirecting to login…
              </div>
            : <>
                <div className="fld">
                  <label>New Password</label>
                  <input type="password" value={pw} onChange={(e) => setPw(e.target.value)}
                         placeholder="At least 6 characters" autoFocus required />
                </div>
                <div className="fld">
                  <label>Confirm Password</label>
                  <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)}
                         placeholder="Repeat your new password" required />
                </div>
                <button className="signin" disabled={busy}>{busy ? 'Saving…' : 'Reset Password'}</button>
              </>
          }
        </form>
      </div>
    </div>
  );
}
