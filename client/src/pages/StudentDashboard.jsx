import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../contexts/AuthContext';

export default function StudentDashboard() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [data, setData] = useState(null);

  useEffect(() => { api.get('/dashboard/student').then((r) => setData(r.data)); }, []);

  if (!data) return <div className="empty">Loading…</div>;

  const r = data.latest_result;
  const ai = data.latest_ai_report;
  const fb = data.latest_feedback;

  if (!r) {
    return (
      <>
        <div className="head">
          <div>
            <div className="muted" style={{ fontSize: 13 }}>Good morning, {user.name?.split(' ')[0]} 👋</div>
            <h1 style={{ marginTop: 4 }}>My Dashboard</h1>
          </div>
        </div>
        <div className="empty">
          <h3>No exam results yet</h3>
          <p>Your results will appear here once your faculty member releases them.</p>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="head">
        <div>
          <div className="muted" style={{ fontSize: 13 }}>Good morning, {user.name?.split(' ')[0]} 👋</div>
          <h1 style={{ marginTop: 4 }}>My Dashboard</h1>
        </div>
        <div className="term-pill">{r.title} ▾</div>
      </div>

      <div className="stats">
        <div className="stat">
          <div className="val">{r.raw_score}/{r.total_items}</div>
          <div className="lbl">Exam Score</div>
          <div className="delta">{r.title}</div>
        </div>
        <div className="stat tinted-mint">
          <div className="val" style={{ color: r.pass_fail_status === 'Passed' ? 'var(--sage)' : 'var(--error)' }}>{r.pass_fail_status.toUpperCase()}</div>
          <div className="lbl">Status</div>
          <div className="delta" style={{ marginTop: 8 }}>
            <span className={'pill ' + (r.pass_fail_status === 'Passed' ? 'success' : 'error')}>
              {r.pass_fail_status === 'Passed' ? '✓ Passed' : '✗ Failed'}
            </span>
          </div>
        </div>
        <div className="stat">
          <div className="val">{r.final_grade}%</div>
          <div className="lbl">Final Grade</div>
          <div className="delta">Threshold {r.passing_threshold}%</div>
        </div>
        <div className="stat tinted-cream">
          <div className="val">{data.summary.total_exams}</div>
          <div className="lbl">Exams Taken</div>
          <div className="delta">Average {data.summary.avg_score || 0}%</div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <div className="card">
          <div className="row-flex">
            <div style={{ width: 36, height: 36, borderRadius: 10, background: 'var(--moss)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>AI</div>
            <h4>AI Performance Summary</h4>
          </div>
          {!ai ? <div className="muted" style={{ marginTop: 16 }}>Your AI report is being prepared.</div> :
            <>
              <div style={{ marginTop: 16, padding: 16, background: 'var(--mint)', borderRadius: 10 }}>
                <div className="pill success">● Summary</div>
                <p style={{ marginTop: 8, color: 'var(--moss)', lineHeight: 1.6 }}>{ai.strength_weakness_summary}</p>
              </div>
              {ai.improvement_suggestions && (
                <div style={{ marginTop: 16, padding: 16, background: 'var(--cream)', borderRadius: 10 }}>
                  <div className="pill warn">● Areas for Improvement</div>
                  <p style={{ marginTop: 8, color: 'var(--moss)', lineHeight: 1.6 }}>{ai.improvement_suggestions}</p>
                </div>
              )}
            </>}
        </div>

        <div className="card">
          <h4>Topic-Level Performance</h4>
          <div className="sub">How you did per topic</div>
          {!ai?.topic_evaluation?.length ? <div className="muted" style={{ marginTop: 16 }}>No topic data yet.</div> :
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
      </div>

      {fb && (
        <div className="card">
          <div className="row-flex">
            <h4>Faculty Recommendations</h4>
            <span className="pill success">{fb.faculty_name || 'Faculty'}</span>
          </div>
          <p style={{ marginTop: 12, color: 'var(--moss)', lineHeight: 1.6 }}>{fb.feedback_text}</p>
          <div className="muted" style={{ marginTop: 8, fontSize: 11 }}>Issued {new Date(fb.issued_at).toLocaleString()}</div>
        </div>
      )}

      <div className="card">
        <button className="btn btn-secondary" onClick={() => nav('/student/results')}>View All My Results →</button>
      </div>
    </>
  );
}
