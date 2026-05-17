import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../api/client';

export default function StudentResultDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const [data, setData] = useState(null);

  useEffect(() => { api.get(`/results/me/${id}`).then((r) => setData(r.data)); }, [id]);
  if (!data) return <div className="empty">Loading…</div>;

  const r = data.result;
  const ai = data.ai_report;
  const fb = data.feedback;
  const passed = r.pass_fail_status === 'Passed';

  return (
    <>
      <div className="head">
        <div>
          <a className="muted" onClick={() => nav('/student/results')} style={{ cursor: 'pointer' }}>‹ My Results</a>
          <h1 style={{ marginTop: 4 }}>{r.title}</h1>
          <div className="sub">{r.subject} · {new Date(r.computed_at).toLocaleDateString()}</div>
        </div>
      </div>

      <div className="stats">
        <div className="stat"><div className="val">{r.raw_score}/{r.total_items}</div><div className="lbl">Score</div></div>
        <div className="stat tinted-mint"><div className="val">{r.final_grade}%</div><div className="lbl">Final Grade</div><div className="delta">Threshold {r.passing_threshold}%</div></div>
        <div className="stat tinted-cream">
          <div className="val">
            <span className={'pill ' + (passed ? 'success' : 'error')} style={{ fontSize: 18, padding: '8px 16px' }}>
              {passed ? '✓ Passed' : '✗ Failed'}
            </span>
          </div>
          <div className="lbl">Status</div>
        </div>
        <div className="stat"><div className="val">{ai?.topic_evaluation?.length || 0}</div><div className="lbl">Topics Assessed</div></div>
      </div>

      <div className="card">
        <div className="row-flex">
          <div style={{ width: 36, height: 36, borderRadius: 10, background: 'var(--moss)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>AI</div>
          <h4>AI Performance Summary</h4>
        </div>
        {!ai ? <div className="muted" style={{ marginTop: 16 }}>Your AI report is being prepared.</div> :
          <>
            <div style={{ marginTop: 16, padding: 16, background: 'var(--mint)', borderRadius: 10 }}>
              <div className="pill success">Strengths &amp; Weaknesses</div>
              <p style={{ marginTop: 8, color: 'var(--moss)', lineHeight: 1.6 }}>{ai.strength_weakness_summary}</p>
            </div>
            {ai.improvement_suggestions && (
              <div style={{ marginTop: 16, padding: 16, background: 'var(--cream)', borderRadius: 10 }}>
                <div className="pill warn">Personalized Suggestions</div>
                <p style={{ marginTop: 8, color: 'var(--moss)', lineHeight: 1.6 }}>{ai.improvement_suggestions}</p>
              </div>
            )}
          </>}
      </div>

      <div className="card">
        <h4>Topic-Level Performance</h4>
        {!ai?.topic_evaluation?.length ? <div className="muted" style={{ marginTop: 16 }}>No topic data.</div> :
          <div className="perf">
            {ai.topic_evaluation.map((t) => (
              <div className="row" key={t.topic}>
                <div className="lb">{t.topic}</div>
                <div className="tr"><div className={'fl' + (t.score < 0.6 ? ' warn' : '')} style={{ width: `${t.score * 100}%` }} /></div>
                <div className="pc">{Math.round(t.score * 100)}%</div>
              </div>
            ))}
          </div>}
      </div>

      {fb && (
        <div className="card">
          <div className="row-flex">
            <h4>Faculty Feedback</h4>
            <span className="pill success">{fb.faculty_name || 'Faculty'}</span>
          </div>
          <p style={{ marginTop: 12, color: 'var(--moss)', lineHeight: 1.6 }}>{fb.feedback_text}</p>
          <div className="muted" style={{ marginTop: 8, fontSize: 11 }}>Issued {new Date(fb.issued_at).toLocaleString()}</div>
        </div>
      )}
    </>
  );
}
