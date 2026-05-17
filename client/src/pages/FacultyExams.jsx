import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';

export default function FacultyExams() {
  const nav = useNavigate();
  const [exams, setExams] = useState([]);
  const [classes, setClasses] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    title: '', subject: '', total_items: 75, passing_threshold: 75.0,
    date_administered: new Date().toISOString().slice(0, 10), class_id: '',
  });
  const [err, setErr] = useState('');

  const [editingExam, setEditingExam] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [editErr, setEditErr] = useState('');

  const [openMenuId, setOpenMenuId] = useState(null);
  const menuRef = useRef(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    if (openMenuId === null) return;
    function handleClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpenMenuId(null);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [openMenuId]);

  async function load() {
    const [e, c] = await Promise.all([api.get('/exams'), api.get('/classes')]);
    setExams(e.data.exams);
    setClasses(c.data.classes);
    if (!form.class_id && c.data.classes[0]) setForm((f) => ({ ...f, class_id: c.data.classes[0].class_id }));
  }
  useEffect(() => { load(); }, []);

  async function submit(e) {
    e.preventDefault();
    setErr('');
    try {
      const { data } = await api.post('/exams', form);
      setShowCreate(false);
      nav(`/faculty/exams/${data.exam_id}/questionnaire`);
    } catch (ex) {
      setErr(ex.response?.data?.error || 'Failed');
    }
  }

  function startEdit(exam) {
    setOpenMenuId(null);
    setEditErr('');
    setEditingExam(exam);
    setEditForm({
      title: exam.title,
      subject: exam.subject,
      total_items: exam.total_items,
      passing_threshold: exam.passing_threshold ?? 75.0,
      date_administered: exam.date_administered
        ? new Date(exam.date_administered).toISOString().slice(0, 10)
        : '',
    });
  }

  async function saveEdit(e) {
    e.preventDefault();
    setEditErr('');
    try {
      await api.put(`/exams/${editingExam.exam_id}`, editForm);
      setEditingExam(null);
      load();
    } catch (ex) {
      setEditErr(ex.response?.data?.error || 'Update failed');
    }
  }

  async function deleteExam(exam) {
    setOpenMenuId(null);
    if (!confirm(`Delete "${exam.title}"? This cannot be undone.`)) return;
    try {
      await api.delete(`/exams/${exam.exam_id}`);
      load();
    } catch (ex) {
      alert(ex.response?.data?.error || 'Delete failed');
    }
  }

  return (
    <>
      <div className="head">
        <div>
          <h1>Answer Key</h1>
          <div className="sub">Manage correct answers and view item analysis</div>
        </div>
        <button className="btn btn-primary" onClick={() => setShowCreate(true)} disabled={classes.length === 0}>
          + Create Exam
        </button>
      </div>

      {classes.length === 0 && (
        <div className="empty">
          <h3>Create a class first</h3>
          <p>You need at least one class section before creating an examination.</p>
        </div>
      )}

      {exams.length === 0 ? (
        <div className="empty"><h3>No exams yet</h3><p>Create your first examination to start.</p></div>
      ) : (
        <div className="card">
          <h4>All Examinations</h4>
          <div className="tbl" style={{ marginTop: 16 }}>
            <div className="tbl-head" style={{ gridTemplateColumns: '2fr 1.2fr 1fr 1fr 40px' }}>
              <div>Title</div><div>Subject</div><div>Items</div><div>Date</div><div />
            </div>
            {exams.map((exam) => (
              <div
                className="tbl-row clickable"
                key={exam.exam_id}
                style={{ gridTemplateColumns: '2fr 1.2fr 1fr 1fr 40px' }}
                onClick={() => nav(`/faculty/exams/${exam.exam_id}/questionnaire`)}
              >
                <div className="nm">
                  {exam.title}
                  {exam.is_archived ? <span className="pill muted" style={{ marginLeft: 8 }}>Archived</span> : null}
                </div>
                <div className="meta">{exam.subject}</div>
                <div className="meta">{exam.total_items}</div>
                <div className="meta">{new Date(exam.date_administered).toLocaleDateString()}</div>

                {/* ⋮ menu — stopPropagation so row click doesn't fire */}
                <div style={{ position: 'relative' }} onClick={(e) => e.stopPropagation()}>
                  <button
                    className="overflow-btn"
                    title="More actions"
                    onClick={() => setOpenMenuId(openMenuId === exam.exam_id ? null : exam.exam_id)}
                  >
                    ⋮
                  </button>
                  {openMenuId === exam.exam_id && (
                    <div className="overflow-menu" ref={menuRef}>
                      <button onClick={() => startEdit(exam)}>Edit</button>
                      <button className="danger" onClick={() => deleteExam(exam)}>Delete</button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Create exam modal ── */}
      {showCreate && (
        <div className="modal-bg" onClick={() => setShowCreate(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
            <h3>Create Examination</h3>
            <p className="muted">After creating, you'll be taken to the answer key configuration screen.</p>
            {err && <div style={{ background: 'var(--error-tint)', color: 'var(--error)', padding: 12, borderRadius: 10, fontSize: 13, marginTop: 12 }}>{err}</div>}
            <div className="col-flex" style={{ marginTop: 16 }}>
              <div className="fld"><label>Title</label>
                <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Qualifying Exam 2026" required /></div>
              <div className="fld"><label>Subject</label>
                <input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="Auditing Theory" required /></div>
              <div className="row-flex">
                <div className="fld" style={{ flex: 1 }}><label>Total Items</label>
                  <input type="number" min="1" max="75" value={form.total_items}
                         onChange={(e) => setForm({ ...form, total_items: Number(e.target.value) })} required /></div>
                <div className="fld" style={{ flex: 1 }}><label>Passing Threshold (%)</label>
                  <input type="number" min="0" max="100" step="0.1" value={form.passing_threshold}
                         onChange={(e) => setForm({ ...form, passing_threshold: Number(e.target.value) })} required /></div>
              </div>
              <div className="row-flex">
                <div className="fld" style={{ flex: 1 }}><label>Date Administered</label>
                  <input type="date" value={form.date_administered}
                         onChange={(e) => setForm({ ...form, date_administered: e.target.value })} required /></div>
                <div className="fld" style={{ flex: 1 }}><label>Class</label>
                  <select value={form.class_id} onChange={(e) => setForm({ ...form, class_id: Number(e.target.value) })} required>
                    {classes.map((c) => <option key={c.class_id} value={c.class_id}>{c.class_name} — {c.subject}</option>)}
                  </select></div>
              </div>
            </div>
            <div className="row-flex" style={{ marginTop: 24, justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setShowCreate(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Create & Configure Key</button>
            </div>
          </form>
        </div>
      )}

      {/* ── Edit exam modal ── */}
      {editingExam && (
        <div className="modal-bg" onClick={() => setEditingExam(null)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={saveEdit}>
            <h3>Edit Exam</h3>
            <p className="muted">Update metadata for "{editingExam.title}". Answer key items are edited separately.</p>
            {editErr && <div style={{ background: 'var(--error-tint)', color: 'var(--error)', padding: 12, borderRadius: 10, fontSize: 13, marginTop: 12 }}>{editErr}</div>}
            <div className="col-flex" style={{ marginTop: 16 }}>
              <div className="fld"><label>Title</label>
                <input value={editForm.title} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} required /></div>
              <div className="fld"><label>Subject</label>
                <input value={editForm.subject} onChange={(e) => setEditForm({ ...editForm, subject: e.target.value })} required /></div>
              <div className="row-flex">
                <div className="fld" style={{ flex: 1 }}><label>Total Items</label>
                  <input type="number" min="1" max="75" value={editForm.total_items}
                         onChange={(e) => setEditForm({ ...editForm, total_items: Number(e.target.value) })} required /></div>
                <div className="fld" style={{ flex: 1 }}><label>Passing Threshold (%)</label>
                  <input type="number" min="0" max="100" step="0.1" value={editForm.passing_threshold}
                         onChange={(e) => setEditForm({ ...editForm, passing_threshold: Number(e.target.value) })} required /></div>
              </div>
              <div className="fld"><label>Date Administered</label>
                <input type="date" value={editForm.date_administered}
                       onChange={(e) => setEditForm({ ...editForm, date_administered: e.target.value })} required /></div>
            </div>
            <div className="row-flex" style={{ marginTop: 24, justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setEditingExam(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Save Changes</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
