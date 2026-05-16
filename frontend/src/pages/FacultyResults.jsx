import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bar, Doughnut } from 'react-chartjs-2';
import {
  Chart as ChartJS, CategoryScale, LinearScale, BarElement, ArcElement, Tooltip, Legend, Title,
} from 'chart.js';
import api from '../api/client';

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Tooltip, Legend, Title);

export default function FacultyResults() {
  const nav = useNavigate();
  const [exams, setExams] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [results, setResults] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    api.get('/exams').then((r) => {
      setExams(r.data.exams);
      if (r.data.exams[0]) setSelectedId(r.data.exams[0].exam_id);
    });
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    (async () => {
      const r = await api.get(`/results/exam/${selectedId}`);
      setResults(r.data.results);
      try {
        const a = await api.get(`/results/exam/${selectedId}/analytics`);
        setAnalytics(a.data.analytics);
      } catch { setAnalytics(null); }
    })();
  }, [selectedId]);

  async function regenerate() {
    if (!selectedId) return;
    const a = await api.post(`/results/exam/${selectedId}/regenerate`);
    setAnalytics(a.data.analytics);
  }

  function downloadReport(type, format) {
    const url = `/api/downloads/exam/${selectedId}/${type}.${format}`;
    const token = localStorage.getItem('auditly_token');
    fetch(url, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.ok ? r.blob() : r.json().then((j) => Promise.reject(j)))
      .then((blob) => {
        const u = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = u;
        a.download = `${type}_exam${selectedId}.${format}`;
        a.click();
        URL.revokeObjectURL(u);
      })
      .catch((e) => alert(e.error || 'Download failed'));
  }

  const yearLevels = ['1st Year', '2nd Year', '3rd Year', '4th Year'];
  const filtered = results.filter((r) => {
    if (filter !== 'all' && !r.year_level?.includes(filter.replace('st', 'st').replace('nd', 'nd').replace('rd', 'rd').replace('th', 'th'))) {
      const map = { '1st Year': 'First Year', '2nd Year': 'Second Year', '3rd Year': 'Third Year', '4th Year': 'Fourth Year' };
      if (r.year_level !== map[filter]) return false;
    }
    if (search) {
      const q = search.toLowerCase();
      if (!r.student_name.toLowerCase().includes(q) && !r.student_number.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  // distribution buckets
  const buckets = [
    { label: '90–100', min: 90, max: 101, color: '#99BC85' },
    { label: '80–89',  min: 80, max: 90,  color: '#99BC85' },
    { label: '75–79',  min: 75, max: 80,  color: '#EF8946' },
    { label: '70–74',  min: 70, max: 75,  color: '#EF8946' },
    { label: '< 70',   min: 0,  max: 70,  color: '#E04E4E' },
  ];
  const distribution = buckets.map((b) => ({
    ...b,
    count: results.filter((r) => r.final_grade >= b.min && r.final_grade < b.max).length,
  }));

  const passed = results.filter((r) => r.pass_fail_status === 'Passed').length;
  const failed = results.length - passed;
  const avg = results.length ? +(results.reduce((s, r) => s + r.final_grade, 0) / results.length).toFixed(1) : 0;
  const pct = (n) => results.length ? +((n / results.length) * 100).toFixed(1) : 0;

  return (
    <>
      <div className="head">
        <div>
          <h1>Results &amp; Analytics</h1>
          <div className="sub">Exam performance across all classes</div>
        </div>
        <div className="row-flex">
          <button className="btn btn-secondary" onClick={regenerate}>Regenerate Analytics</button>
          <button className="btn btn-accent" onClick={() => downloadReport('scoresheet', 'xlsx')}>Export Score Sheet</button>
          <button className="btn btn-accent" onClick={() => downloadReport('itemanalysis', 'xlsx')}>Export Item Analysis</button>
        </div>
      </div>

      <div className="card">
        <div className="row-flex" style={{ justifyContent: 'space-between' }}>
          <div className="row-flex">
            <span className="muted">Exam:</span>
            <select value={selectedId} onChange={(e) => setSelectedId(Number(e.target.value))}
                    style={{ background: 'var(--paper)', border: '1.5px solid var(--mint)', borderRadius: 10, padding: 10 }}>
              {exams.map((e) => <option key={e.exam_id} value={e.exam_id}>{e.title} — {e.subject}</option>)}
            </select>
          </div>
          <div className="row-flex">
            <span className="muted">Filter by:</span>
            <button className={'tab' + (filter === 'all' ? ' active' : '')} onClick={() => setFilter('all')}>All Classes</button>
            {yearLevels.map((y) => (
              <button key={y} className={'tab' + (filter === y ? ' active' : '')} onClick={() => setFilter(y)}>{y}</button>
            ))}
            <input style={{ background: 'var(--paper)', border: '1.5px solid var(--mint)', borderRadius: 999, padding: '8px 16px', minWidth: 200 }}
                   placeholder="Search student or exam…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
      </div>

      <div className="stats">
        <div className="stat"><div className="val"><span className="dot info" />{exams.length}</div><div className="lbl">Total Exams</div><div className="delta">This semester</div></div>
        <div className="stat tinted-mint"><div className="val">{avg}%</div><div className="lbl">Avg Class Score</div><div className="delta">Across all classes</div></div>
        <div className="stat tinted-mint"><div className="val">{passed}</div><div className="lbl">Passed</div><div className="delta">Out of {results.length} students</div></div>
        <div className="stat tinted-error"><div className="val">{failed}</div><div className="lbl">Failed</div><div className="delta">Need improvement</div></div>
        <div className="stat tinted-cream"><div className="val">{pct(passed)}%</div><div className="lbl">Pass Rate</div><div className="delta">For this exam</div></div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 16 }}>
        <div className="card">
          <h4>Score Distribution</h4>
          <div className="sub">Number of students per score range</div>
          {results.length === 0 ? <div className="muted" style={{ marginTop: 24 }}>No results yet.</div> :
          <div style={{ height: 280, marginTop: 16 }}>
            <Bar
              data={{
                labels: distribution.map((d) => d.label),
                datasets: [{
                  label: 'Students',
                  data: distribution.map((d) => d.count),
                  backgroundColor: distribution.map((d) => d.color),
                  borderRadius: 8,
                }],
              }}
              options={{
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } },
              }} />
          </div>}
          {analytics?.graph_explanations?.score_distribution && (
            <div className="muted" style={{ marginTop: 12, fontSize: 13, fontStyle: 'italic' }}>
              💬 {analytics.graph_explanations.score_distribution}
            </div>
          )}
        </div>

        <div className="card">
          <h4>Pass / Fail</h4>
          <div className="sub">Distribution for the selected exam</div>
          {results.length === 0 ? <div className="muted" style={{ marginTop: 24 }}>No results yet.</div> :
          <div style={{ height: 280, marginTop: 16 }}>
            <Doughnut data={{
              labels: ['Passed', 'Failed'],
              datasets: [{ data: [passed, failed], backgroundColor: ['#99BC85', '#E04E4E'], borderWidth: 0 }],
            }} options={{ maintainAspectRatio: false, cutout: '70%' }} />
          </div>}
          {analytics?.graph_explanations?.passing_rate && (
            <div className="muted" style={{ marginTop: 12, fontSize: 13, fontStyle: 'italic' }}>
              💬 {analytics.graph_explanations.passing_rate}
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <h4>Student Results</h4>
        <div className="sub">Showing {filtered.length} of {results.length} students</div>
        <div className="tbl" style={{ marginTop: 16 }}>
          <div className="tbl-head" style={{ gridTemplateColumns: '2fr 1.2fr 1fr 1fr 1fr 1fr' }}>
            <div>Student</div><div>Student No.</div><div>Year</div><div>Score</div><div>Status</div><div>Action</div>
          </div>
          {filtered.length === 0 ? <div className="muted" style={{ padding: 14 }}>No results.</div> :
            filtered.map((r) => (
              <div className="tbl-row" key={r.result_id} style={{ gridTemplateColumns: '2fr 1.2fr 1fr 1fr 1fr 1fr' }}>
                <div className="nm">{r.student_name}</div>
                <div className="meta">{r.student_number}</div>
                <div className="meta">{r.year_level}</div>
                <div className="pc">{r.final_grade}%</div>
                <div><span className={'pill ' + (r.pass_fail_status === 'Passed' ? 'success' : 'error')}>{r.pass_fail_status}</span></div>
                <div>
                  <button className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: 12 }}
                          onClick={() => nav(`/faculty/results/${r.result_id}`)}>View</button>
                </div>
              </div>
            ))}
        </div>
      </div>
    </>
  );
}
