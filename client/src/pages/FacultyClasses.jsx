import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';

const PencilIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
  </svg>
);

const DotsIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
    <circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/>
  </svg>
);

export default function FacultyClasses() {
  const nav = useNavigate();
  const [classes, setClasses] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ class_name: '', subject: '', academic_year: '', year_level: 'Third Year' });
  const [err, setErr] = useState('');

  const [editingClass, setEditingClass] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [editErr, setEditErr] = useState('');

  const [showArchived, setShowArchived] = useState(false);
  const [openMenuId, setOpenMenuId] = useState(null);
  const menuRef = useRef(null);

  const [showStudentsModal, setShowStudentsModal] = useState(false);
  const [allStudents, setAllStudents] = useState([]);
  const [loadingStudents, setLoadingStudents] = useState(false);

  async function load() {
    const { data } = await api.get('/classes');
    setClasses(data.classes);
  }
  async function loadYears() {
    try {
      const { data } = await api.get('/admin/academic-years');
      const active = data.academic_years.filter((y) => y.is_active);
      setAcademicYears(data.academic_years);
      if (active[0]) setForm((f) => ({ ...f, academic_year: active[0].year_label }));
    } catch { /* non-fatal */ }
  }
  useEffect(() => { load(); loadYears(); }, []);

  // Close the "..." menu when clicking outside
  useEffect(() => {
    if (openMenuId === null) return;
    function handleOutside(e) {
      if (!menuRef.current?.contains(e.target)) setOpenMenuId(null);
    }
    const t = setTimeout(() => document.addEventListener('mousedown', handleOutside), 0);
    return () => { clearTimeout(t); document.removeEventListener('mousedown', handleOutside); };
  }, [openMenuId]);

  async function submit(e) {
    e.preventDefault();
    setErr('');
    try {
      await api.post('/classes', form);
      setShowModal(false);
      setForm({ class_name: '', subject: '', academic_year: '2025-2026', year_level: 'Third Year' });
      load();
    } catch (ex) {
      setErr(ex.response?.data?.error || 'Failed');
    }
  }

  function startEdit(c, e) {
    e.stopPropagation();
    setEditErr('');
    setEditingClass(c);
    setEditForm({ class_name: c.class_name, subject: c.subject, academic_year: c.academic_year, year_level: c.year_level });
  }

  async function saveEdit(e) {
    e.preventDefault();
    setEditErr('');
    try {
      await api.put(`/classes/${editingClass.class_id}`, editForm);
      setEditingClass(null);
      load();
    } catch (ex) {
      setEditErr(ex.response?.data?.error || 'Update failed');
    }
  }

  async function toggleArchive(c, e) {
    e.stopPropagation();
    setOpenMenuId(null);
    try {
      await api.patch(`/classes/${c.class_id}/archive`);
      load();
    } catch (ex) {
      alert(ex.response?.data?.error || 'Failed');
    }
  }

  async function openStudentsModal() {
    setShowStudentsModal(true);
    setLoadingStudents(true);
    try {
      const results = await Promise.all(
        classes.filter((c) => !c.is_archived).map(async (c) => {
          const { data } = await api.get(`/classes/${c.class_id}/students`);
          return { cls: c, students: data.students };
        })
      );
      setAllStudents(results);
    } finally {
      setLoadingStudents(false);
    }
  }

  function scrollToGrid() {
    document.getElementById('class-grid')?.scrollIntoView({ behavior: 'smooth' });
  }

  const visible = showArchived ? classes : classes.filter((c) => !c.is_archived);
  const archivedCount = classes.filter((c) => c.is_archived).length;

  const totalStudents = classes.reduce((s, c) => s + (c.student_count || 0), 0);
  const totalExams    = classes.reduce((s, c) => s + (c.exam_count || 0), 0);
  const totalPassed   = classes.reduce((s, c) => s + (c.passed_count || 0), 0);
  const totalFailed   = classes.reduce((s, c) => s + (c.failed_count || 0), 0);
  const overallPassRate = totalPassed + totalFailed > 0
    ? Math.round((totalPassed / (totalPassed + totalFailed)) * 100) + '%'
    : '—';

  return (
    <>
      <div className="head">
        <div>
          <h1>My Classes</h1>
          <div className="sub">Manage and view all your assigned classes</div>
        </div>
        <div className="row-flex">
          {archivedCount > 0 && (
            <button className="btn btn-secondary" onClick={() => setShowArchived((v) => !v)}>
              {showArchived ? 'Hide Archived' : `Show Archived (${archivedCount})`}
            </button>
          )}
          <button className="btn btn-primary" onClick={() => setShowModal(true)}>+ Add New Class</button>
        </div>
      </div>

      <div className="stats">
        <div className="stat stat-clickable" onClick={scrollToGrid}>
          <div className="val">{classes.length}</div>
          <div className="lbl">Total Classes</div>
          <div className="stat-arrow">→</div>
        </div>
        <div className="stat tinted-mint stat-clickable" onClick={openStudentsModal}>
          <div className="val">{totalStudents}</div>
          <div className="lbl">Total Students</div>
          <div className="stat-arrow">→</div>
        </div>
        <div className="stat tinted-cream stat-clickable" onClick={() => nav('/faculty/exams')}>
          <div className="val">{totalExams}</div>
          <div className="lbl">Total Exams</div>
          <div className="stat-arrow">→</div>
        </div>
        <div className="stat">
          <div className="val">{overallPassRate}</div>
          <div className="lbl">Avg Pass Rate</div>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="empty"><h3>No classes yet</h3><p>Click "+ Add New Class" to create your first class.</p></div>
      ) : (
        <div className="class-grid" id="class-grid">
          {visible.map((c, i) => (
            <div key={c.class_id}
                 className={'class-card' + (c.is_archived ? ' archived-card' : i === 0 && !showArchived ? ' active-style' : i === 1 && !showArchived ? ' cream-style' : '')}
                 style={{ cursor: 'pointer', opacity: c.is_archived ? 0.65 : 1 }}
                 onClick={() => !openMenuId && nav(`/faculty/classes/${c.class_id}`)}>
              <div className="row-flex" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h4>{c.class_name}</h4>
                  <div className="muted" style={{ marginTop: 4 }}>{c.subject}</div>
                </div>
                <div className="row-flex" style={{ gap: 6, flexShrink: 0 }}>
                  {c.is_archived
                    ? <span className="pill muted">Archived</span>
                    : <span className="pill success">Active</span>}
                  {/* Pencil edit button */}
                  <button
                    className="btn btn-secondary"
                    style={{ padding: '5px 8px', fontSize: 12, lineHeight: 1 }}
                    title="Edit class"
                    onClick={(e) => startEdit(c, e)}>
                    <PencilIcon />
                  </button>
                  {/* Dots menu */}
                  <div style={{ position: 'relative' }}>
                    <button
                      className="btn btn-secondary"
                      style={{ padding: '5px 8px', fontSize: 12, lineHeight: 1 }}
                      title="More options"
                      onClick={(e) => { e.stopPropagation(); setOpenMenuId(openMenuId === c.class_id ? null : c.class_id); }}>
                      <DotsIcon />
                    </button>
                    {openMenuId === c.class_id && (
                      <div ref={menuRef}
                           style={{ position: 'absolute', top: '110%', right: 0, zIndex: 20, background: '#fff',
                                    borderRadius: 10, boxShadow: 'var(--shadow-pop)', padding: '6px 0', minWidth: 160 }}
                           onClick={(e) => e.stopPropagation()}>
                        <button
                          style={{ display: 'block', width: '100%', textAlign: 'left', padding: '10px 16px',
                                   background: 'none', border: 0, cursor: 'pointer', fontSize: 13, fontWeight: 700,
                                   color: c.is_archived ? 'var(--sage)' : 'var(--warn)' }}
                          onClick={(e) => toggleArchive(c, e)}>
                          {c.is_archived ? 'Unarchive Class' : 'Archive Class'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <div className="row-flex" style={{ gap: 24, marginTop: 16 }}>
                <div className="stat-mini"><div className="v">{c.passed_count}</div><div className="l">Passed</div></div>
                <div className="stat-mini"><div className="v">{c.failed_count}</div><div className="l">Failed</div></div>
                <div className="stat-mini"><div className="v">{c.avg_score}%</div><div className="l">Avg Score</div></div>
              </div>
              <div className="link">View Student List →</div>
            </div>
          ))}
        </div>
      )}

      {/* ── Create class modal ── */}
      {showModal && (
        <div className="modal-bg" onClick={() => setShowModal(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
            <h3>Create Class</h3>
            <p className="muted">Add a new class section under your account.</p>
            {err && <div style={{ background: 'var(--error-tint)', color: 'var(--error)', padding: 12, borderRadius: 10, fontSize: 13, marginTop: 12 }}>{err}</div>}
            <div className="col-flex" style={{ marginTop: 16 }}>
              <div className="fld"><label>Class Name</label>
                <input value={form.class_name} onChange={(e) => setForm({ ...form, class_name: e.target.value })} placeholder="e.g. BSA 3-A" required /></div>
              <div className="fld"><label>Subject</label>
                <input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="Auditing Theory" required /></div>
              <div className="fld"><label>Academic Year</label>
                {academicYears.length > 0
                  ? <select value={form.academic_year} onChange={(e) => setForm({ ...form, academic_year: e.target.value })} required>
                      <option value="">-- select --</option>
                      {academicYears.map((y) => (
                        <option key={y.academic_year_id} value={y.year_label}>
                          {y.year_label}{y.is_active ? ' (Active)' : ''}
                        </option>
                      ))}
                    </select>
                  : <input value={form.academic_year} onChange={(e) => setForm({ ...form, academic_year: e.target.value })} placeholder="e.g. 2025-2026" required />
                }
              </div>
              <div className="fld"><label>Year Level</label>
                <select value={form.year_level} onChange={(e) => setForm({ ...form, year_level: e.target.value })}>
                  <option>First Year</option><option>Second Year</option><option>Third Year</option><option>Fourth Year</option>
                </select></div>
            </div>
            <div className="row-flex" style={{ marginTop: 24, justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Create Class</button>
            </div>
          </form>
        </div>
      )}

      {/* ── Edit class modal ── */}
      {editingClass && (
        <div className="modal-bg" onClick={() => setEditingClass(null)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={saveEdit}>
            <h3>Edit Class</h3>
            <p className="muted">Update the details for {editingClass.class_name}.</p>
            {editErr && <div style={{ background: 'var(--error-tint)', color: 'var(--error)', padding: 12, borderRadius: 10, fontSize: 13, marginTop: 12 }}>{editErr}</div>}
            <div className="col-flex" style={{ marginTop: 16 }}>
              <div className="fld"><label>Class Name</label>
                <input value={editForm.class_name} onChange={(e) => setEditForm({ ...editForm, class_name: e.target.value })} required /></div>
              <div className="fld"><label>Subject</label>
                <input value={editForm.subject} onChange={(e) => setEditForm({ ...editForm, subject: e.target.value })} required /></div>
              <div className="fld"><label>Academic Year</label>
                {academicYears.length > 0
                  ? <select value={editForm.academic_year} onChange={(e) => setEditForm({ ...editForm, academic_year: e.target.value })} required>
                      {academicYears.map((y) => (
                        <option key={y.academic_year_id} value={y.year_label}>
                          {y.year_label}{y.is_active ? ' (Active)' : ''}
                        </option>
                      ))}
                    </select>
                  : <input value={editForm.academic_year} onChange={(e) => setEditForm({ ...editForm, academic_year: e.target.value })} required />
                }
              </div>
              <div className="fld"><label>Year Level</label>
                <select value={editForm.year_level} onChange={(e) => setEditForm({ ...editForm, year_level: e.target.value })}>
                  <option>First Year</option><option>Second Year</option><option>Third Year</option><option>Fourth Year</option>
                </select></div>
            </div>
            <div className="row-flex" style={{ marginTop: 24, justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setEditingClass(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Save Changes</button>
            </div>
          </form>
        </div>
      )}

      {/* ── All Students modal ── */}
      {showStudentsModal && (
        <div className="modal-bg" onClick={() => setShowStudentsModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 640 }}>
            <div className="row-flex" style={{ justifyContent: 'space-between', marginBottom: 20 }}>
              <div>
                <h3 style={{ marginBottom: 4 }}>All Students</h3>
                <div className="muted">{totalStudents} students across {classes.filter((c) => !c.is_archived).length} active classes</div>
              </div>
              <button className="btn btn-secondary" style={{ padding: '6px 14px', fontSize: 13 }} onClick={() => setShowStudentsModal(false)}>✕ Close</button>
            </div>
            {loadingStudents ? (
              <div className="muted" style={{ padding: '24px 0', textAlign: 'center' }}>Loading students…</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                {allStudents.map(({ cls, students }) => (
                  <div key={cls.class_id}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8, cursor: 'pointer' }}
                         onClick={() => { setShowStudentsModal(false); nav(`/faculty/classes/${cls.class_id}`); }}>
                      <span style={{ fontWeight: 800, color: 'var(--moss)', fontSize: 14 }}>{cls.class_name}</span>
                      <span className="pill muted">{students.length} students</span>
                      <span style={{ color: 'var(--sage)', marginLeft: 'auto', fontSize: 13 }}>View →</span>
                    </div>
                    {students.length === 0 ? (
                      <div className="muted" style={{ fontSize: 13, padding: '4px 0' }}>No students enrolled.</div>
                    ) : students.map((s) => (
                      <div key={s.student_id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0', borderBottom: '1px solid var(--border-soft)' }}>
                        <div style={{ flex: 1, fontWeight: 700, fontSize: 13, color: 'var(--moss)' }}>{s.name}</div>
                        <div style={{ fontSize: 12, color: 'var(--fg-3)' }}>{s.student_number}</div>
                        <span className={'pill ' + (s.is_active ? 'success' : 'muted')} style={{ fontSize: 10 }}>{s.is_active ? 'Active' : 'Inactive'}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
