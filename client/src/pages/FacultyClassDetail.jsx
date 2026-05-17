import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../api/client';

const PencilIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
  </svg>
);

export default function FacultyClassDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const [klass, setKlass] = useState(null);
  const [students, setStudents] = useState([]);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: '', student_number: '', email: '' });
  const [search, setSearch] = useState('');
  const [passFilter, setPassFilter] = useState(null);
  const [err, setErr] = useState('');

  const [editingStudent, setEditingStudent] = useState(null);
  const [editStudentForm, setEditStudentForm] = useState({ name: '', email: '' });
  const [editStudentErr, setEditStudentErr] = useState('');

  async function load() {
    const [k, s] = await Promise.all([
      api.get(`/classes/${id}`),
      api.get(`/classes/${id}/students`),
    ]);
    setKlass(k.data.class);
    setStudents(s.data.students);
  }
  useEffect(() => { load(); }, [id]);

  async function addStudent(e) {
    e.preventDefault();
    setErr('');
    if (!/^\d{4}-\d{5}-LQ-0$/.test(form.student_number)) {
      setErr('Invalid student number format. Use YYYY-XXXXX-LQ-0');
      return;
    }
    try {
      const { data } = await api.post(`/classes/${id}/students`, form);
      alert(`Student created. Default password: ${data.default_password}\n(Tell them to change it on first login.)`);
      setShowAdd(false);
      setForm({ name: '', student_number: '', email: '' });
      load();
    } catch (ex) {
      setErr(ex.response?.data?.error || 'Failed');
    }
  }

  async function removeStudent(sid) {
    if (!confirm('Permanently remove this student from the class? This cannot be undone.')) return;
    await api.delete(`/classes/${id}/students/${sid}`);
    load();
  }

  function openEditStudent(s) {
    setEditStudentErr('');
    setEditingStudent(s);
    setEditStudentForm({ name: s.name, email: s.email || '' });
  }

  async function saveEditStudent(e) {
    e.preventDefault();
    setEditStudentErr('');
    try {
      await api.put(`/classes/${id}/students/${editingStudent.student_id}`, editStudentForm);
      setEditingStudent(null);
      load();
    } catch (ex) {
      setEditStudentErr(ex.response?.data?.error || 'Update failed');
    }
  }

  function scrollToTable() {
    document.getElementById('student-table')?.scrollIntoView({ behavior: 'smooth' });
  }

  function filterAndScroll(filter) {
    setPassFilter(filter);
    setTimeout(scrollToTable, 50);
  }

  if (!klass) return <div className="empty">Loading…</div>;

  const filtered = students.filter((s) => {
    const matchesSearch = !search
      || s.name.toLowerCase().includes(search.toLowerCase())
      || s.student_number.toLowerCase().includes(search.toLowerCase());
    const matchesFilter = !passFilter || s.pass_fail_status === passFilter;
    return matchesSearch && matchesFilter;
  });

  const avgTooltip = `Average final_grade across all graded submissions in this class. `
    + `${klass.passed_count} passed, ${klass.failed_count} failed `
    + `(${klass.passed_count + klass.failed_count} total graded submissions).`;

  return (
    <>
      <div className="head">
        <div>
          <a className="muted" onClick={() => nav('/faculty/classes')} style={{ cursor: 'pointer' }}>My Classes ›</a>
          <h1 style={{ marginTop: 4 }}>{klass.class_name}</h1>
          <div className="sub">{klass.subject} · {klass.year_level} · {students.length} Students · AY {klass.academic_year}</div>
        </div>
        <div className="row-flex">
          <button className="btn btn-secondary">Export CSV</button>
          <button className="btn btn-primary" onClick={() => setShowAdd(true)}>+ Add Student</button>
        </div>
      </div>

      <div className="stats">
        <div className="stat stat-clickable" onClick={scrollToTable}>
          <div className="val">{klass.student_count}</div>
          <div className="lbl">Total Students</div>
          <div className="stat-arrow">→</div>
        </div>
        <div className="stat tinted-mint stat-clickable" onClick={() => filterAndScroll('Passed')}>
          <div className="val">{klass.passed_count}</div>
          <div className="lbl">Passed</div>
          <div className="stat-arrow">→</div>
        </div>
        <div className="stat tinted-error stat-clickable" onClick={() => filterAndScroll('Failed')}>
          <div className="val">{klass.failed_count}</div>
          <div className="lbl">Failed</div>
          <div className="stat-arrow">→</div>
        </div>
        <div className="stat tinted-cream" title={avgTooltip} style={{ cursor: 'help' }}>
          <div className="val">{klass.avg_score}%</div>
          <div className="lbl">Avg Score</div>
          <div className="delta" style={{ fontSize: 10 }}>Hover for details</div>
        </div>
      </div>

      <div className="card" id="student-table">
        <div className="row-flex">
          <input style={{ background: 'var(--paper)', border: '1.5px solid var(--mint)', borderRadius: 10, padding: 12, flex: 1, minWidth: 200 }}
                 placeholder="Search student name or number…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {passFilter && (
          <div className="row-flex" style={{ marginTop: 12 }}>
            <span className={'pill ' + (passFilter === 'Passed' ? 'success' : 'error')}>
              {passFilter === 'Passed' ? '✓' : '✗'} Showing: {passFilter}
            </span>
            <button className="btn btn-secondary" style={{ padding: '4px 12px', fontSize: 12 }}
                    onClick={() => setPassFilter(null)}>Clear filter</button>
          </div>
        )}
        <div className="tbl" style={{ marginTop: 16 }}>
          <div className="tbl-head" style={{ gridTemplateColumns: '40px 2fr 1.2fr 1.5fr 1fr 1fr' }}>
            <div>#</div><div>Student Name</div><div>Student No.</div><div>Email</div><div>Status</div><div>Action</div>
          </div>
          {filtered.length === 0 ? (
            <div className="muted" style={{ padding: 14 }}>
              {passFilter ? `No students match the "${passFilter}" filter.` : 'No students yet.'}
            </div>
          ) : (
            filtered.map((s, i) => (
              <div className="tbl-row" key={s.student_id} style={{ gridTemplateColumns: '40px 2fr 1.2fr 1.5fr 1fr 1fr' }}>
                <div className="meta">{i + 1}</div>
                <div className="nm">{s.name}</div>
                <div className="meta">{s.student_number}</div>
                <div className="meta">{s.email || '—'}</div>
                <div><span className={'pill ' + (s.is_active ? 'success' : 'muted')}>{s.is_active ? 'Active' : 'Inactive'}</span></div>
                <div className="row-flex" style={{ gap: 6 }}>
                  <button className="btn btn-secondary" style={{ padding: '6px 8px', fontSize: 12 }}
                          title="Edit student" onClick={() => openEditStudent(s)}>
                    <PencilIcon />
                  </button>
                  <button className="btn btn-danger" style={{ padding: '6px 12px', fontSize: 12 }}
                          onClick={() => removeStudent(s.student_id)}>Remove</button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* ── Add student modal ── */}
      {showAdd && (
        <div className="modal-bg" onClick={() => setShowAdd(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={addStudent}>
            <h3>Add Student</h3>
            <p className="muted">A user account will be created automatically. Default password = student number.</p>
            {err && <div style={{ background: 'var(--error-tint)', color: 'var(--error)', padding: 12, borderRadius: 10, fontSize: 13, marginTop: 12 }}>{err}</div>}
            <div className="col-flex" style={{ marginTop: 16 }}>
              <div className="fld"><label>Full Name</label>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
              <div className="fld"><label>Student Number</label>
                <input value={form.student_number} onChange={(e) => setForm({ ...form, student_number: e.target.value })} placeholder="e.g. 2023-00034-LQ-0" required /></div>
              <div className="fld"><label>Email (optional)</label>
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            </div>
            <div className="row-flex" style={{ marginTop: 24, justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setShowAdd(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Add Student</button>
            </div>
          </form>
        </div>
      )}

      {/* ── Edit student modal ── */}
      {editingStudent && (
        <div className="modal-bg" onClick={() => setEditingStudent(null)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={saveEditStudent} style={{ maxWidth: 440 }}>
            <h3>Edit Student</h3>
            <p className="muted">Student number cannot be changed — it is the login username.</p>
            {editStudentErr && <div style={{ background: 'var(--error-tint)', color: 'var(--error)', padding: 12, borderRadius: 10, fontSize: 13, marginTop: 12 }}>{editStudentErr}</div>}
            <div className="col-flex" style={{ marginTop: 16 }}>
              <div className="fld"><label>Full Name</label>
                <input value={editStudentForm.name} onChange={(e) => setEditStudentForm({ ...editStudentForm, name: e.target.value })} required /></div>
              <div className="fld"><label>Email (optional)</label>
                <input type="email" value={editStudentForm.email} onChange={(e) => setEditStudentForm({ ...editStudentForm, email: e.target.value })} /></div>
              <div className="fld">
                <label>Student Number</label>
                <input value={editingStudent.student_number} disabled style={{ opacity: 0.55, cursor: 'not-allowed' }} />
              </div>
            </div>
            <div className="row-flex" style={{ marginTop: 24, justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setEditingStudent(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Save Changes</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
