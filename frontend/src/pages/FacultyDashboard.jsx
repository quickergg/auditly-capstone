import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../contexts/AuthContext';

export default function FacultyDashboard() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    api.get('/dashboard/faculty')
      .then((r) => setData(r.data))
      .catch((e) => setErr(e.response?.data?.error || 'Failed to load'));
  }, []);

  if (err) return <div className="empty"><h3>Couldn't load dashboard</h3><div>{err}</div></div>;
  if (!data) return <div className="empty">Loading…</div>;

  const c = data.counts;
  const term = `AY ${new Date().getFullYear()}–${new Date().getFullYear() + 1} · Semester 2`;

  return (
    <>
      <div className="head">
        <div>
          <h1>Faculty Dashboard</h1>
          <div className="sub">Welcome back, {user.name}</div>
        </div>
        <div className="term-pill">{term}</div>
      </div>

      <div className="stats">
        <div className="stat stat-clickable" onClick={() => nav('/faculty/classes')}>
          <div className="val"><span className="dot" />{c.total_students || 0}</div>
          <div className="lbl">Total Students</div>
          <div className="delta">Across all classes</div>
          <div className="stat-arrow">→</div>
        </div>
        <div className="stat tinted-cream stat-clickable" onClick={() => nav('/faculty/classes')}>
          <div className="val"><span className="dot warn" />{c.active_classes || 0}</div>
          <div className="lbl">Active Classes</div>
          <div className="delta">{data.year_level_performance.length} year levels</div>
          <div className="stat-arrow">→</div>
        </div>
        <div className="stat tinted-mint">
          <div className="val"><span className="dot" />{c.overall_pass_rate || 0}%</div>
          <div className="lbl">Overall Pass Rate</div>
          <div className="delta">Across all exams</div>
        </div>
        <div className="stat tinted-error stat-clickable" onClick={() => nav('/faculty/exams')}>
          <div className="val"><span className="dot error" />{c.pending_reviews || 0}</div>
          <div className="lbl">Pending Reviews</div>
          <div className="delta">Awaiting check</div>
          <div className="stat-arrow">→</div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2.7fr 1fr', gap: 16 }} className="cards-row-r1">
        <div className="card">
          <h4>Performance by Year Level</h4>
          <div className="sub">Average exam scores across year groups</div>
          <div className="perf">
            {data.year_level_performance.length === 0 ? (
              <div className="muted" style={{ marginTop: 16 }}>No exam data yet.</div>
            ) : data.year_level_performance.map((y) => (
              <div className="row" key={y.year_level}>
                <div className="lb">{y.year_level}</div>
                <div className="tr"><div className={'fl' + (y.avg_grade < 75 ? ' warn' : '')} style={{ width: `${y.avg_grade}%` }} /></div>
                <div className="pc">{y.avg_grade}%</div>
              </div>
            ))}
          </div>
        </div>
        <div className="card">
          <h4>Top Students</h4>
          <div className="sub">Highest overall scores</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16 }}>
            {data.top_students.length === 0 ? <div className="muted">No data.</div> :
              data.top_students.map((s, i) => (
                <div key={s.name} className="row-flex" style={{ padding: '8px 10px', borderRadius: 10 }}>
                  <div style={{ width: 24, height: 24, borderRadius: 999,
                    background: i === 0 ? 'var(--cream)' : 'var(--paper)',
                    color: i === 0 ? 'var(--warn)' : 'var(--fg-2)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800 }}>{i + 1}</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--moss)' }}>{s.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--fg-3)' }}>{s.year_level}</div>
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--sage)' }}>{s.avg_grade}%</div>
                </div>
              ))}
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2.7fr', gap: 16 }}>
        <div className="card">
          <h4>Topic Difficulty Index</h4>
          <div className="sub">Based on average error rate per topic</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 14 }}>
            {data.topic_difficulty.length === 0 ? <div className="muted">No data yet.</div> :
              data.topic_difficulty.map((t) => {
                const er = t.error_rate || 0;
                const level = er > 60 ? 'hard' : er > 35 ? 'med' : 'easy';
                const label = er > 60 ? 'Hard' : er > 35 ? 'Medium' : 'Easy';
                return (
                  <div key={t.topic} style={{ padding: 12, borderRadius: 8, background: 'var(--paper)' }}>
                    <div className="row-flex" style={{ justifyContent: 'space-between' }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--moss)' }}>{t.topic}</div>
                      <span className={'pill ' + (level === 'hard' ? 'error' : level === 'med' ? 'warn' : 'success')}>{label}</span>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--fg-3)', marginTop: 4 }}>{er}% error rate</div>
                  </div>
                );
              })}
          </div>
        </div>
        <div className="card">
          <h4>Recent Exam Activity</h4>
          <div className="sub">Latest exams across all classes</div>
          <div className="tbl">
            <div className="tbl-head" style={{ gridTemplateColumns: '2fr 1.2fr 1fr 1fr 1fr' }}>
              <div>Exam</div><div>Class</div><div>Date</div><div>Avg Score</div><div>Status</div>
            </div>
            {data.recent_exams.length === 0 ? <div className="muted" style={{ padding: 14 }}>No exams yet.</div> :
              data.recent_exams.map((e) => {
                const status = e.submitted >= e.class_size ? 'done' : e.submitted > 0 ? 'live' : 'pend';
                return (
                  <div className="tbl-row" key={e.exam_id}
                       style={{ gridTemplateColumns: '2fr 1.2fr 1fr 1fr 1fr', cursor: 'pointer' }}
                       onClick={() => nav(`/faculty/exams/${e.exam_id}`)}>
                    <div className="nm">{e.title}</div>
                    <div className="meta">{e.year_level}</div>
                    <div className="meta">{new Date(e.date_administered).toLocaleDateString()}</div>
                    <div className="pc">{e.avg_score != null ? `${e.avg_score}%` : '—'}</div>
                    <div>
                      <span className={'pill ' + (status === 'done' ? 'success' : status === 'live' ? 'info' : 'warn')}>
                        {status === 'done' ? 'Reviewed' : status === 'live' ? 'Ongoing' : 'Pending'}
                      </span>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      </div>
    </>
  );
}
