import { useEffect, useState } from 'react';
import api from '../api/client';

export default function AdminFacultyPage() {
  const [faculty, setFaculty] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ name: '', username: '', email: '', department: 'BS Accountancy', temp_password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const { data } = await api.get('/admin/faculty');
    setFaculty(data.faculty);
  }
  useEffect(() => { load(); }, []);

  async function createFaculty(e) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await api.post('/admin/faculty', form);
      setShowModal(false);
      setForm({ name: '', username: '', email: '', department: 'BS Accountancy', temp_password: '' });
      load();
    } catch (ex) {
      setErr(ex.response?.data?.error || 'Failed to create faculty account');
    } finally {
      setBusy(false);
    }
  }

  async function deactivate(facultyId, name) {
    if (!confirm(`Deactivate ${name}? They will not be able to log in.`)) return;
    await api.patch(`/admin/faculty/${facultyId}/deactivate`);
    load();
  }

  return (
    <>
      <div className="head">
        <div>
          <h1>Faculty Management</h1>
          <div className="sub">{faculty.length} faculty account{faculty.length !== 1 ? 's' : ''}</div>
        </div>
        <button className="btn btn-primary" onClick={() => setShowModal(true)}>+ Create Faculty</button>
      </div>

      <div className="card">
        <div className="tbl">
          <div className="tbl-head" style={{ gridTemplateColumns: '2fr 1.5fr 1.5fr 1fr 1fr 1fr 1fr' }}>
            <div>Name</div><div>Username</div><div>Department</div>
            <div>Classes</div><div>Exams</div><div>Status</div><div>Action</div>
          </div>
          {faculty.length === 0
            ? <div className="muted" style={{ padding: 14 }}>No faculty accounts yet.</div>
            : faculty.map((f) => (
              <div className="tbl-row" key={f.faculty_id} style={{ gridTemplateColumns: '2fr 1.5fr 1.5fr 1fr 1fr 1fr 1fr' }}>
                <div className="nm">{f.name}</div>
                <div className="meta">{f.username}</div>
                <div className="meta">{f.department}</div>
                <div className="meta">{f.class_count}</div>
                <div className="meta">{f.exam_count}</div>
                <div>
                  <span className={'pill ' + (f.is_active ? 'success' : 'error')}>
                    {f.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <div>
                  {f.is_active && (
                    <button className="btn btn-danger" style={{ padding: '6px 12px', fontSize: 12 }}
                            onClick={() => deactivate(f.faculty_id, f.name)}>
                      Deactivate
                    </button>
                  )}
                </div>
              </div>
            ))
          }
        </div>
      </div>

      {showModal && (
        <div className="modal-bg" onClick={() => setShowModal(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={createFaculty}>
            <h3>Create Faculty Account</h3>
            <p className="muted">A login account will be created. Share the temporary password with the faculty member.</p>
            {err && <div style={{ background: 'var(--error-tint)', color: 'var(--error)', padding: 12, borderRadius: 10, fontSize: 13, marginTop: 12 }}>{err}</div>}
            <div className="col-flex" style={{ marginTop: 16 }}>
              <div className="fld">
                <label>Full Name</label>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Prof. Juan dela Cruz" required />
              </div>
              <div className="fld">
                <label>Username</label>
                <input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} placeholder="e.g. juan.delacruz" required />
              </div>
              <div className="fld">
                <label>Email (optional)</label>
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div className="fld">
                <label>Department</label>
                <input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} required />
              </div>
              <div className="fld">
                <label>Temporary Password</label>
                <input value={form.temp_password} onChange={(e) => setForm({ ...form, temp_password: e.target.value })} placeholder="They should change this on first login" required />
              </div>
            </div>
            <div className="row-flex" style={{ marginTop: 24, justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Creating…' : 'Create Account'}</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
