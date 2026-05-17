import { useEffect, useState } from 'react';
import api from '../api/client';

export default function AdminAcademicYears() {
  const [years, setYears] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ year_label: '', start_date: '', end_date: '', is_active: false });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const { data } = await api.get('/admin/academic-years');
    setYears(data.academic_years);
  }
  useEffect(() => { load(); }, []);

  async function createYear(e) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await api.post('/admin/academic-years', form);
      setShowModal(false);
      setForm({ year_label: '', start_date: '', end_date: '', is_active: false });
      load();
    } catch (ex) {
      setErr(ex.response?.data?.error || 'Failed to create academic year');
    } finally {
      setBusy(false);
    }
  }

  async function activate(id, label) {
    if (!confirm(`Set "${label}" as the active academic year?`)) return;
    await api.patch(`/admin/academic-years/${id}/activate`);
    load();
  }

  return (
    <>
      <div className="head">
        <div>
          <h1>Academic Years</h1>
          <div className="sub">Manage school year periods and set the active term</div>
        </div>
        <button className="btn btn-primary" onClick={() => setShowModal(true)}>+ Add Year</button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {years.length === 0
          ? <div className="empty"><h3>No academic years yet</h3><p>Create a year to allow class creation.</p></div>
          : years.map((y) => (
            <div key={y.academic_year_id} className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontWeight: 800, fontSize: 18, color: 'var(--moss)' }}>{y.year_label}</span>
                  {y.is_active
                    ? <span className="pill success">Active</span>
                    : <span className="pill muted">Inactive</span>}
                </div>
                <div className="muted" style={{ marginTop: 4, fontSize: 13 }}>
                  {new Date(y.start_date).toLocaleDateString()} — {new Date(y.end_date).toLocaleDateString()}
                </div>
              </div>
              {!y.is_active && (
                <button className="btn btn-secondary" onClick={() => activate(y.academic_year_id, y.year_label)}>
                  Set Active
                </button>
              )}
            </div>
          ))
        }
      </div>

      {showModal && (
        <div className="modal-bg" onClick={() => setShowModal(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={createYear}>
            <h3>Add Academic Year</h3>
            <p className="muted">Define a new school year period.</p>
            {err && <div style={{ background: 'var(--error-tint)', color: 'var(--error)', padding: 12, borderRadius: 10, fontSize: 13, marginTop: 12 }}>{err}</div>}
            <div className="col-flex" style={{ marginTop: 16 }}>
              <div className="fld">
                <label>Year Label</label>
                <input value={form.year_label} onChange={(e) => setForm({ ...form, year_label: e.target.value })}
                       placeholder="e.g. 2026-2027" required />
              </div>
              <div className="fld">
                <label>Start Date</label>
                <input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} required />
              </div>
              <div className="fld">
                <label>End Date</label>
                <input type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} required />
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontWeight: 700, fontSize: 14 }}>
                <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
                Set as active year immediately
              </label>
            </div>
            <div className="row-flex" style={{ marginTop: 24, justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save Year'}</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
