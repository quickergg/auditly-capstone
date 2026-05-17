import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../api/client';

export default function FacultyExamDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const [exam, setExam] = useState(null);
  const [sheets, setSheets] = useState([]);
  const [flags, setFlags] = useState([]);
  const [students, setStudents] = useState([]);
  const [busy, setBusy] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [showCamera, setShowCamera] = useState(false);

  async function load() {
    const e = (await api.get(`/exams/${id}`)).data.exam;
    console.log('[FacultyExamDetail] exam object:', e);
    setExam(e);
    const s = await api.get(`/answer-sheets/exam/${id}`);
    setSheets(s.data.sheets);
    setFlags(s.data.unresolved_flags);
    if (!e.class_id) {
      console.error('[FacultyExamDetail] exam.class_id is missing — students cannot be fetched', e);
      return;
    }
    const st = await api.get(`/classes/${e.class_id}/students`);
    console.log('[FacultyExamDetail] students for class', e.class_id, ':', st.data.students);
    setStudents(st.data.students);
  }
  useEffect(() => { load(); }, [id]);

  async function uploadFiles(files) {
    if (!files || files.length === 0) return;
    setBusy(true);
    try {
      for (const file of files) {
        const fd = new FormData();
        fd.append('image', file);
        const up = await api.post(`/answer-sheets/${id}/upload`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
        try {
          await api.post(`/answer-sheets/${up.data.sheet_id}/process`);
        } catch (e) {
          console.warn('Process failed:', e.response?.data?.error || e.message);
        }
      }
      await load();
    } finally { setBusy(false); }
  }

  async function resolveFlag(flagId, studentId) {
    await api.post(`/answer-sheets/flags/${flagId}/resolve`, { student_id: studentId });
    load();
  }

  if (!exam) return <div className="empty">Loading…</div>;

  return (
    <>
      <div className="head">
        <div>
          <a className="muted" onClick={() => nav('/faculty/exams')} style={{ cursor: 'pointer' }}>Exams ›</a>
          <h1 style={{ marginTop: 4 }}>{exam.title}</h1>
          <div className="sub">{exam.subject} · {exam.total_items} items · {sheets.length} sheets uploaded</div>
        </div>
        <div className="row-flex">
          <button className="btn btn-secondary" onClick={() => nav(`/faculty/exams/${id}/questionnaire`)}>Edit Key</button>
          <button className="btn btn-secondary" onClick={() => nav(`/faculty/exams/${id}/results`)}>View Results →</button>
        </div>
      </div>

      <div className="stats">
        <div className="stat"><div className="val">{sheets.length}</div><div className="lbl">Sheets Uploaded</div></div>
        <div className="stat tinted-mint">
          <div className="val">{sheets.filter((s) => s.is_processed && s.name_match_status === 'matched').length}</div>
          <div className="lbl">Successfully Scored</div>
        </div>
        <div className="stat tinted-error"><div className="val">{flags.length}</div><div className="lbl">Need Manual Review</div></div>
        <div className="stat tinted-cream"><div className="val">{students.length - sheets.length}</div><div className="lbl">Pending Submission</div></div>
      </div>

      <div className="card">
        <h4>Upload Answer Sheets</h4>
        <div className="sub">Upload one or many shaded answer sheet images. The system runs OMR + name OCR automatically.</div>
        <div className="row-flex" style={{ marginTop: 16 }}>
          <UploadButton onFiles={uploadFiles} disabled={busy} />
          <button className="btn btn-secondary" onClick={() => setShowCamera(true)} disabled={busy}>📷 Capture via Camera</button>
          <button className="btn btn-secondary" onClick={() => setShowManual(true)} disabled={busy}>✎ Enter Answers Manually</button>
        </div>
        {busy && <div className="muted" style={{ marginTop: 8 }}>Processing…</div>}
      </div>

      {flags.length > 0 && (
        <div className="card">
          <h4>Unmatched Names — Manual Review</h4>
          <div className="sub">The OCR couldn't match these names. Pick the correct student.</div>
          {flags.map((f) => (
            <div key={f.flag_id} className="row-flex" style={{ marginTop: 12, padding: 12, background: 'var(--paper)', borderRadius: 10 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--moss)' }}>OCR read: "{f.extracted_name || '(blank)'}"</div>
                <div className="muted">Sheet #{f.sheet_id}</div>
              </div>
              <select onChange={(e) => e.target.value && resolveFlag(f.flag_id, Number(e.target.value))}
                      style={{ background: '#fff', border: '1.5px solid var(--mint)', borderRadius: 8, padding: 8 }}>
                <option value="">Assign to student…</option>
                {students.map((s) => <option key={s.student_id} value={s.student_id}>{s.name} ({s.student_number})</option>)}
              </select>
            </div>
          ))}
        </div>
      )}

      <div className="card">
        <h4>Uploaded Sheets</h4>
        <div className="tbl" style={{ marginTop: 16 }}>
          <div className="tbl-head" style={{ gridTemplateColumns: '60px 2fr 2fr 1fr 1fr' }}>
            <div>#</div><div>Student</div><div>OCR Name</div><div>Status</div><div>Uploaded</div>
          </div>
          {sheets.length === 0 ? <div className="muted" style={{ padding: 14 }}>No sheets yet.</div> :
            sheets.map((s, i) => (
              <div className="tbl-row" key={s.sheet_id} style={{ gridTemplateColumns: '60px 2fr 2fr 1fr 1fr' }}>
                <div className="meta">{i + 1}</div>
                <div className="nm">{s.student_name || '(unmatched)'}</div>
                <div className="meta">{s.ocr_extracted_name || '—'}</div>
                <div>
                  <span className={'pill ' + (s.name_match_status === 'matched' ? 'success' :
                                              s.name_match_status === 'unmatched' ? 'error' : 'warn')}>
                    {s.name_match_status}
                  </span>
                </div>
                <div className="meta">{new Date(s.uploaded_at).toLocaleString()}</div>
              </div>
            ))}
        </div>
      </div>

      {showManual && (
        <ManualEntryModal exam={exam} students={students}
                          onClose={() => setShowManual(false)} onSaved={load} />
      )}
      {showCamera && (
        <CameraModal onClose={() => setShowCamera(false)} onCapture={(file) => { setShowCamera(false); uploadFiles([file]); }} />
      )}
    </>
  );
}

// -------- inline components --------
function UploadButton({ onFiles, disabled }) {
  const ref = useRef();
  return (
    <>
      <button className="btn btn-primary" onClick={() => ref.current?.click()} disabled={disabled}>📤 Upload Images</button>
      <input ref={ref} type="file" accept="image/*" multiple style={{ display: 'none' }}
             onChange={(e) => { onFiles(Array.from(e.target.files || [])); e.target.value = ''; }} />
    </>
  );
}

function ManualEntryModal({ exam, students, onClose, onSaved }) {
  const [studentId, setStudentId] = useState('');
  const [answers, setAnswers] = useState(() => Array.from({ length: exam.total_items }, (_, i) => ({ item: i + 1, answer: '' })));
  const [saving, setSaving] = useState(false);

  function setAns(item, letter) {
    setAnswers((a) => a.map((x) => (x.item === item ? { ...x, answer: letter } : x)));
  }
  async function save() {
    if (!studentId) return alert('Choose a student.');
    setSaving(true);
    try {
      const filled = answers.filter((a) => a.answer);
      await api.post(`/answer-sheets/${exam.exam_id}/manual`, { student_id: Number(studentId), answers: filled });
      onSaved(); onClose();
    } catch (e) {
      alert(e.response?.data?.error || 'Failed');
    } finally { setSaving(false); }
  }

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 720 }}>
        <h3>Enter Answers Manually</h3>
        <p className="muted">Use this while OMR is being built, or to record sheets that the OMR couldn't read.</p>
        <div className="fld" style={{ marginTop: 16 }}>
          <label>Student</label>
          <select value={studentId} onChange={(e) => setStudentId(e.target.value)}>
            <option value="">-- select --</option>
            {students.map((s) => <option key={s.student_id} value={s.student_id}>{s.name} ({s.student_number})</option>)}
          </select>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 8, marginTop: 16, maxHeight: 400, overflowY: 'auto' }}>
          {answers.map((a) => (
            <div key={a.item} style={{ background: 'var(--paper)', padding: 8, borderRadius: 8 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--moss)' }}>Item {a.item}</div>
              <div className="row-flex" style={{ gap: 2, marginTop: 4 }}>
                {['A','B','C','D','E'].map((L) => (
                  <button key={L} type="button" onClick={() => setAns(a.item, L)}
                    style={{
                      width: 22, height: 22, borderRadius: 999, border: 0, fontSize: 10, fontWeight: 800, cursor: 'pointer',
                      background: a.answer === L ? 'var(--moss)' : '#fff',
                      color:      a.answer === L ? '#fff' : 'var(--fg-2)',
                    }}>{L}</button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="row-flex" style={{ marginTop: 24, justifyContent: 'flex-end' }}>
          <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save & Score'}</button>
        </div>
      </div>
    </div>
  );
}

function CameraModal({ onClose, onCapture }) {
  const videoRef = useRef();
  const canvasRef = useRef();
  const [streamRef] = useState({ current: null });
  const [err, setErr] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
      } catch (e) {
        setErr('Camera access denied or unavailable: ' + e.message);
      }
    })();
    return () => { streamRef.current?.getTracks().forEach((t) => t.stop()); };
  }, []);

  function snap() {
    const v = videoRef.current; const c = canvasRef.current;
    if (!v || !c) return;
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    c.toBlob((blob) => {
      const file = new File([blob], `capture_${Date.now()}.jpg`, { type: 'image/jpeg' });
      onCapture(file);
    }, 'image/jpeg', 0.92);
  }

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 800 }}>
        <h3>Capture Answer Sheet</h3>
        <p className="muted">Point your device camera at the answer sheet, frame it clearly, and tap "Capture".</p>
        {err ? <div style={{ background: 'var(--error-tint)', color: 'var(--error)', padding: 12, borderRadius: 10, fontSize: 13, marginTop: 12 }}>{err}</div> :
          <video ref={videoRef} autoPlay playsInline style={{ width: '100%', borderRadius: 10, marginTop: 16, background: '#000' }} />}
        <canvas ref={canvasRef} style={{ display: 'none' }} />
        <div className="row-flex" style={{ marginTop: 16, justifyContent: 'flex-end' }}>
          <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={snap} disabled={!!err}>📸 Capture</button>
        </div>
      </div>
    </div>
  );
}
