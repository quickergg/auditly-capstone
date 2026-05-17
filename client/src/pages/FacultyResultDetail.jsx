import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../api/client';

export default function FacultyResultDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const [data, setData] = useState(null);
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    const r = await api.get(`/results/student/${id}`);
    setData(r.data);
    if (r.data.feedback?.feedback_text) setFeedback(r.data.feedback.feedback_text);
    else if (r.data.ai_report?.improvement_suggestions) setFeedback(r.data.ai_report.improvement_suggestions);
  }
  useEffect(() => { load(); }, [id]);

  async function issue() {
    if (!feedback.trim()) return alert('Write some feedback first.');
    setSaving(true);
    try {
      await api.post(`/results/${id}/feedback`, { feedback_text: feedback });
      alert('Feedback issued to student.');
      load();
    } catch (e) {
      alert(e.response?.data?.error || 'Failed');
    } finally { setSaving(false); }
  }

  if (!data) return <div className="empty">Loading…</div>;

  const r = data.result;
  const ai = data.ai_report;

  return (
    <>
      <div className="head">
        <div>
          <a className="muted" onClick={() => nav(-1)} style={{ cursor: 'pointer' }}>‹ Back</a>
          <h1 style={{ marginTop: 4 }}>{r.student_name}</h1>
          <div className="sub">{r.exam_title} · {r.subject} · Student #{r.student_number}</div>
        </div>
      </div>

      <div className="stats">
        <div className="stat"><div className="val">{r.final_grade}%</div><div className="lbl">Final Grade</div></div>
        <div className="stat tinted-mint"><div className="val">{r.raw_score}/{r.total_items}</div><div className="lbl">Raw Score</div></div>
        <div className="stat tinted-cream">
          <div className="val">
            <span className={'pill ' + (r.pass_fail_status === 'Passed' ? 'success' : 'error')}
                  style={{ fontSize: 18, padding: '8px 16px' }}>{r.pass_fail_status}</span>
          </div>
          <div className="lbl">Status</div>
        </div>
        <div className="stat"><div className="val">{new Date(r.computed_at).toLocaleDateString()}</div><div className="lbl">Date Scored</div></div>
      </div>

      <div className="card">
        <h4>AI-Generated Performance Summary</h4>
        <div className="sub">Reviewed by faculty before issuing to student</div>
        {!ai ? <div className="muted" style={{ marginTop: 16 }}>AI report not generated yet.</div> :
          <>
            <div style={{ marginTop: 16, padding: 16, background: 'var(--mint)', borderRadius: 10 }}>
              <div className="pill success">Strength &amp; Weakness Summary</div>
              <p style={{ marginTop: 12, color: 'var(--moss)', lineHeight: 1.6 }}>{ai.strength_weakness_summary}</p>
            </div>

            <h5 style={{ marginTop: 24 }}>Topic-Level Performance</h5>
            <div className="perf">
              {(ai.topic_evaluation || []).map((t) => (
                <div className="row" key={t.topic}>
                  <div className="lb">{t.topic}</div>
                  <div className="tr"><div className={'fl' + (t.score < 0.6 ? ' warn' : '')} style={{ width: `${t.score * 100}%` }} /></div>
                  <div className="pc">{Math.round(t.score * 100)}%</div>
                </div>
              ))}
            </div>

            <div style={{ marginTop: 16, padding: 16, background: 'var(--cream)', borderRadius: 10 }}>
              <div className="pill warn">AI Suggestions</div>
              <p style={{ marginTop: 12, color: 'var(--moss)', lineHeight: 1.6 }}>{ai.improvement_suggestions}</p>
            </div>
          </>}
      </div>

      <div className="card">
        <h4>Faculty Feedback {data.feedback ? <span className="pill success" style={{ marginLeft: 8 }}>Issued</span> : <span className="pill warn" style={{ marginLeft: 8 }}>Not yet sent</span>}</h4>
        <div className="sub">This text will be visible to the student in their portal.</div>
        <textarea
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder="Write your feedback to the student. You can edit the AI suggestion above before issuing."
          style={{ width: '100%', marginTop: 16, minHeight: 140, padding: 14, background: 'var(--paper)', border: '1.5px solid var(--mint)', borderRadius: 10, resize: 'vertical', fontFamily: 'inherit', fontSize: 14, color: 'var(--moss)' }} />
        <div className="row-flex" style={{ marginTop: 12, justifyContent: 'flex-end' }}>
          <button className="btn btn-primary" onClick={issue} disabled={saving}>{saving ? 'Sending…' : 'Issue Feedback'}</button>
        </div>
      </div>
    </>
  );
}
