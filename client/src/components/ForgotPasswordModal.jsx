import { useState } from 'react';
import api from '../api/client';

export default function ForgotPasswordModal({ onClose }) {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await api.post('/auth/forgot-password', { email: email.trim() });
      setSent(true);
    } catch {
      setErr('Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420 }}>
        <h3>Forgot Password</h3>
        {sent
          ? <>
              <p className="muted" style={{ marginTop: 12, lineHeight: 1.6 }}>
                If that email is registered, a reset link has been sent. Check your inbox (and spam folder).
              </p>
              <div className="row-flex" style={{ marginTop: 24, justifyContent: 'flex-end' }}>
                <button className="btn btn-primary" onClick={onClose}>Done</button>
              </div>
            </>
          : <>
              <p className="muted" style={{ marginTop: 8, lineHeight: 1.6 }}>
                Enter your registered email address and we'll send you a link to reset your password.
              </p>
              {err && <div style={{ background: 'var(--error-tint)', color: 'var(--error)', padding: 12, borderRadius: 10, fontSize: 13, marginTop: 12 }}>{err}</div>}
              <form onSubmit={submit}>
                <div className="fld" style={{ marginTop: 16 }}>
                  <label>Email Address</label>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                         placeholder="your@email.com" autoFocus required />
                </div>
                <div className="row-flex" style={{ marginTop: 24, justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    {busy ? 'Sending…' : 'Send Reset Link'}
                  </button>
                </div>
              </form>
            </>
        }
      </div>
    </div>
  );
}
