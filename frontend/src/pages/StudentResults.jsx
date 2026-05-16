import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';

export default function StudentResults() {
  const nav = useNavigate();
  const [results, setResults] = useState([]);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => { api.get('/results/me').then((r) => setResults(r.data.results)); }, []);

  const filtered = results.filter((r) => {
    if (filter === 'passed' && r.pass_fail_status !== 'Passed') return false;
    if (filter === 'failed' && r.pass_fail_status !== 'Failed') return false;
    if (search && !r.title.toLowerCase().includes(search.toLowerCase()) && !r.subject.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const total = results.length;
  const avg = total ? +(results.reduce((s, r) => s + r.final_grade, 0) / total).toFixed(1) : 0;
  const passed = results.filter((r) => r.pass_fail_status === 'Passed').length;
  const failed = total - passed;

  return (
    <>
      <div className="head">
        <div>
          <h1>My Results</h1>
          <div className="sub">A record of all your exam attempts</div>
        </div>
        <input style={{ background: 'var(--paper)', border: '1.5px solid var(--mint)', borderRadius: 999, padding: '10px 16px', minWidth: 240 }}
               placeholder="🔍 Search exams…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <div className="stats">
        <div className="stat"><div className="val">{total}</div><div className="lbl">Total Exams Taken</div><div className="delta">This academic year</div></div>
        <div className="stat tinted-mint"><div className="val">{avg}%</div><div className="lbl">Average Score</div><div className="delta">Across all exams</div></div>
        <div className="stat"><div className="val">{passed}</div><div className="lbl">Passed</div><div className="delta">Out of {total} exams</div></div>
        <div className="stat tinted-cream"><div className="val">{failed}</div><div className="lbl">Failed</div><div className="delta">Needs improvement</div></div>
      </div>

      <div className="card">
        <div className="row-flex">
          <span className="muted">Filter by:</span>
          <button className={'tab' + (filter === 'all' ? ' active' : '')} onClick={() => setFilter('all')}>All Exams</button>
          <button className={'tab' + (filter === 'passed' ? ' active' : '')} onClick={() => setFilter('passed')}>Passed</button>
          <button className={'tab' + (filter === 'failed' ? ' active' : '')} onClick={() => setFilter('failed')}>Failed</button>
        </div>
      </div>

      <div className="card">
        <div className="tbl">
          <div className="tbl-head" style={{ gridTemplateColumns: '2fr 1.5fr 1fr 1fr 1fr 1fr' }}>
            <div>Exam Name</div><div>Subject</div><div>Date</div><div>Score</div><div>Status</div><div>Action</div>
          </div>
          {filtered.length === 0 ? <div className="muted" style={{ padding: 14 }}>No exams found.</div> :
            filtered.map((r) => (
              <div className="tbl-row" key={r.result_id} style={{ gridTemplateColumns: '2fr 1.5fr 1fr 1fr 1fr 1fr' }}>
                <div>
                  <div className="nm">{r.title}</div>
                  <div className="muted" style={{ fontSize: 11 }}>{new Date(r.computed_at).getFullYear()}</div>
                </div>
                <div className="meta">{r.subject}</div>
                <div className="meta">{new Date(r.date_administered).toLocaleDateString()}</div>
                <div>
                  <div className="pc">{r.raw_score}/{r.total_items}</div>
                  <div style={{ width: 70, height: 4, background: 'var(--mint)', borderRadius: 4, marginTop: 4 }}>
                    <div style={{ width: `${r.final_grade}%`, height: 4, background: r.final_grade >= 75 ? 'var(--sage)' : 'var(--warn)', borderRadius: 4 }} />
                  </div>
                </div>
                <div><span className={'pill ' + (r.pass_fail_status === 'Passed' ? 'success' : 'error')}>
                  {r.pass_fail_status === 'Passed' ? '✓ Passed' : '✗ Failed'}
                </span></div>
                <div>
                  <button className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: 12 }}
                          onClick={() => nav(`/student/results/${r.result_id}`)}>View Details</button>
                </div>
              </div>
            ))}
        </div>
      </div>
    </>
  );
}
