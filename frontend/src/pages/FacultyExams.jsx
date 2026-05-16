import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';

const PencilIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
  </svg>
);

const TrashIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6"/>
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
    <path d="M10 11v6"/><path d="M14 11v6"/>
    <path d="M9 6V4h6v2"/>
  </svg>
);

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
      nav(`/faculty/exams/${data.exam_id}/key`);
    } catch (ex) {
      setErr(ex.response?.data?.error || 'Failed');
    }
  }

  function startEdit(exam, e) {
    e.stopPropagation();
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

  async function deleteExam(exam, e) {
    e.stopPropagation();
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
            <div className="tbl-head" style={{ gridTemplateColumns: '2fr 1.2fr 1fr 1fr 1fr' }}>
              <div>Title</div><div>Subject</div><div>Items</div><div>Date</div><div>Action</div>
            </div>
            {exams.map((e) => (
              <div className="tbl-row" key={e.exam_id} style={{ gridTemplateColumns: '2fr 1.2fr 1fr 1fr 1fr' }}>
                <div className="nm">
                  {e.title}
                  {e.is_archived ? <span className="pill muted" style={{ marginLeft: 8 }}>Archived</span> : null}
                </div>
                <div className="meta">{e.subject}</div>
                <div className="meta">{e.total_items}</div>
                <div className="meta">{new Date(e.date_administered).toLocaleDateString()}</div>
                <div className="row-flex" style={{ gap: 6 }}>
                  <button className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: 12 }}
                          onClick={() => nav(`/faculty/exams/${e.exam_id}/questionnaire`)}>Questions</button>
                  <button className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: 12 }}
                          onClick={() => nav(`/faculty/exams/${e.exam_id}/key`)}>Key</button>
                  <button className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: 12 }}
                          onClick={() => nav(`/faculty/exams/${e.exam_id}`)}>Sheets</button>
                  <button className="btn btn-secondary" style={{ padding: '6px 8px', fontSize: 12 }}
                          title="Edit exam" onClick={(ev) => startEdit(e, ev)}>
                    <PencilIcon />
                  </button>
                  <button className="btn btn-danger" style={{ padding: '6px 8px', fontSize: 12 }}
                          title="Delete exam" onClick={(ev) => deleteExam(e, ev)}>
                    <TrashIcon />
                  </button>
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
