import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../api/client';

const XIcon = () => (
  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
  </svg>
);

export default function FacultyAnswerKey() {
  const { id } = useParams();
  const nav = useNavigate();
  const [exam, setExam] = useState(null);
  const [items, setItems] = useState([]);
  const [saving, setSaving] = useState(false);
  const [topics, setTopics] = useState(['Auditing Standards', 'Internal Controls', 'Audit Evidence', 'Audit Reporting']);
  const [newTopic, setNewTopic] = useState('');

  // Snapshot of what was last persisted — used to compute the save diff
  const [savedSnapshot, setSavedSnapshot] = useState({});
  const [showDiff, setShowDiff] = useState(false);
  const [diffData, setDiffData] = useState({ added: [], changed: [], removed: [] });

  useEffect(() => {
    (async () => {
      const e = (await api.get(`/exams/${id}`)).data.exam;
      setExam(e);
      const k = (await api.get(`/exams/${id}/answer-key`)).data.answer_key;
      const arr = [];
      const snapshot = {};
      for (let n = 1; n <= e.total_items; n++) {
        const existing = k.find((x) => x.item_number === n);
        arr.push({
          item_number: n,
          correct_answer: existing?.correct_answer || '',
          topic_category: existing?.topic_category || '',
        });
        if (existing) {
          snapshot[n] = { correct_answer: existing.correct_answer, topic_category: existing.topic_category };
        }
      }
      setItems(arr);
      setSavedSnapshot(snapshot);
      const seenTopics = [...new Set(k.map((x) => x.topic_category))].filter(Boolean);
      if (seenTopics.length) setTopics((t) => [...new Set([...t, ...seenTopics])]);
    })();
  }, [id]);

  function setItem(n, patch) {
    setItems((arr) => arr.map((x) => (x.item_number === n ? { ...x, ...patch } : x)));
  }

  function clearItem(n) {
    setItem(n, { correct_answer: '', topic_category: '' });
  }

  function addTopic() {
    const t = newTopic.trim();
    if (t && !topics.includes(t)) setTopics([...topics, t]);
    setNewTopic('');
  }

  function computeDiff() {
    const valid = items.filter((it) => it.correct_answer && it.topic_category);
    const currentMap = Object.fromEntries(valid.map((it) => [it.item_number, it]));

    const added = [];
    const changed = [];
    const removed = [];

    valid.forEach((it) => {
      const prev = savedSnapshot[it.item_number];
      if (!prev) {
        added.push(it);
      } else if (prev.correct_answer !== it.correct_answer || prev.topic_category !== it.topic_category) {
        changed.push({ ...it, prev_answer: prev.correct_answer, prev_topic: prev.topic_category });
      }
    });

    Object.entries(savedSnapshot).forEach(([n, prev]) => {
      if (!currentMap[Number(n)]) {
        removed.push({ item_number: Number(n), ...prev });
      }
    });

    return { added, changed, removed };
  }

  function requestSave() {
    const valid = items.filter((it) => it.correct_answer && it.topic_category);
    if (valid.length === 0) { alert('Nothing to save — configure at least one item.'); return; }
    const diff = computeDiff();
    setDiffData(diff);
    setShowDiff(true);
  }

  async function confirmSave() {
    const incomplete = items.filter((it) => !it.correct_answer || !it.topic_category);
    const valid = items.filter((it) => it.correct_answer && it.topic_category);
    if (incomplete.length > 0 && !confirm(`${incomplete.length} item(s) are incomplete and will be skipped. Save the rest?`)) return;
    setSaving(true);
    setShowDiff(false);
    try {
      await api.put(`/exams/${id}/answer-key`, { items: valid });
      const newSnapshot = Object.fromEntries(
        valid.map((it) => [it.item_number, { correct_answer: it.correct_answer, topic_category: it.topic_category }])
      );
      setSavedSnapshot(newSnapshot);
      alert(`Saved ${valid.length} answers.`);
    } catch (e) {
      alert(e.response?.data?.error || 'Save failed');
    } finally { setSaving(false); }
  }

  if (!exam) return <div className="empty">Loading…</div>;

  const totalConfigured = items.filter((it) => it.correct_answer && it.topic_category).length;
  const hasDiff = diffData.added.length + diffData.changed.length + diffData.removed.length > 0;

  return (
    <>
      <div className="head">
        <div>
          <a className="muted" onClick={() => nav('/faculty/exams')} style={{ cursor: 'pointer' }}>Answer Key ›</a>
          <h1 style={{ marginTop: 4 }}>{exam.title}</h1>
          <div className="sub">{exam.subject} · {exam.total_items} items · {exam.class_name}</div>
        </div>
        <div className="row-flex">
          <button className="btn btn-secondary" onClick={() => nav(`/faculty/exams/${id}/questionnaire`)}>Questionnaire →</button>
          <button className="btn btn-secondary" onClick={() => nav(`/faculty/exams/${id}`)}>Upload Sheets →</button>
          <button className="btn btn-primary" onClick={requestSave} disabled={saving}>{saving ? 'Saving…' : 'Save Answer Key'}</button>
        </div>
      </div>

      <div className="card">
        <h4>Topic Categories</h4>
        <div className="sub">Used by AI for topic-level analytics. Add as many as needed.</div>
        <div className="row-flex" style={{ marginTop: 12 }}>
          {topics.map((t) => <span key={t} className="pill success">{t}</span>)}
        </div>
        <div className="row-flex" style={{ marginTop: 12 }}>
          <input style={{ background: 'var(--paper)', border: '1.5px solid var(--mint)', borderRadius: 10, padding: 10, flex: 1 }}
                 placeholder="New topic, e.g. Risk Assessment"
                 value={newTopic} onChange={(e) => setNewTopic(e.target.value)}
                 onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addTopic())} />
          <button className="btn btn-secondary" onClick={addTopic}>+ Add Topic</button>
        </div>
      </div>

      <div className="card">
        <div className="row-flex" style={{ justifyContent: 'space-between' }}>
          <div>
            <h4>Items 1–{exam.total_items}</h4>
            <div className="sub">Set the correct letter and topic for each item.</div>
          </div>
          <div className="muted" style={{ fontSize: 12 }}>{totalConfigured} / {exam.total_items} configured</div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12, marginTop: 16 }}>
          {items.map((it) => {
            const isConfigured = it.correct_answer && it.topic_category;
            return (
              <div key={it.item_number}
                   style={{ background: isConfigured ? 'var(--paper)' : '#fff', borderRadius: 10, padding: 12,
                             border: isConfigured ? '1.5px solid var(--mint)' : '1.5px solid var(--border-soft)' }}>
                <div className="row-flex" style={{ justifyContent: 'space-between' }}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--moss)' }}>Item {it.item_number}</div>
                  <div className="row-flex" style={{ gap: 4 }}>
                    {['A', 'B', 'C', 'D', 'E'].map((L) => (
                      <button key={L} type="button"
                              onClick={() => setItem(it.item_number, { correct_answer: L })}
                              style={{
                                width: 30, height: 30, borderRadius: 999, border: 0, cursor: 'pointer', fontWeight: 800, fontSize: 12,
                                background: it.correct_answer === L ? 'var(--moss)' : '#fff',
                                color:      it.correct_answer === L ? '#fff' : 'var(--fg-2)',
                              }}>{L}</button>
                    ))}
                    {/* X button to clear this item */}
                    {isConfigured && (
                      <button type="button"
                              onClick={() => clearItem(it.item_number)}
                              title="Clear this item"
                              style={{
                                width: 24, height: 24, borderRadius: 999, border: 0, cursor: 'pointer',
                                background: 'var(--error-tint)', color: 'var(--error)',
                                display: 'flex', alignItems: 'center', justifyContent: 'center', marginLeft: 4,
                              }}>
                        <XIcon />
                      </button>
                    )}
                  </div>
                </div>
                <select style={{ width: '100%', marginTop: 8, background: '#fff', border: '1.5px solid var(--mint)', borderRadius: 8, padding: 8, fontSize: 12 }}
                        value={it.topic_category}
                        onChange={(e) => setItem(it.item_number, { topic_category: e.target.value })}>
                  <option value="">-- topic --</option>
                  {topics.map((t) => <option key={t}>{t}</option>)}
                </select>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Save diff modal ── */}
      {showDiff && (
        <div className="modal-bg" onClick={() => setShowDiff(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
            <h3 style={{ marginBottom: 6 }}>Review Changes</h3>
            <p className="muted" style={{ marginBottom: 20 }}>
              {hasDiff ? 'The following changes will be saved to the answer key.' : 'No changes since the last save.'}
            </p>

            {diffData.added.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--sage)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  Added ({diffData.added.length})
                </div>
                {diffData.added.map((it) => (
                  <div key={it.item_number} style={{ display: 'flex', gap: 10, padding: '6px 0', borderBottom: '1px solid var(--border-soft)', fontSize: 13 }}>
                    <span style={{ fontWeight: 800, color: 'var(--moss)', width: 60 }}>Item {it.item_number}</span>
                    <span className="pill success" style={{ fontSize: 11 }}>{it.correct_answer}</span>
                    <span style={{ color: 'var(--fg-2)' }}>{it.topic_category}</span>
                  </div>
                ))}
              </div>
            )}

            {diffData.changed.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--warn)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  Changed ({diffData.changed.length})
                </div>
                {diffData.changed.map((it) => (
                  <div key={it.item_number} style={{ padding: '6px 0', borderBottom: '1px solid var(--border-soft)', fontSize: 13 }}>
                    <div className="row-flex" style={{ gap: 8 }}>
                      <span style={{ fontWeight: 800, color: 'var(--moss)', width: 60 }}>Item {it.item_number}</span>
                      {it.prev_answer !== it.correct_answer && (
                        <span style={{ color: 'var(--fg-3)' }}>
                          Answer: <s style={{ color: 'var(--error)' }}>{it.prev_answer}</s> → <strong style={{ color: 'var(--sage)' }}>{it.correct_answer}</strong>
                        </span>
                      )}
                      {it.prev_topic !== it.topic_category && (
                        <span style={{ color: 'var(--fg-3)', fontSize: 12 }}>
                          Topic: <s style={{ color: 'var(--error)' }}>{it.prev_topic}</s> → <strong style={{ color: 'var(--sage)' }}>{it.topic_category}</strong>
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {diffData.removed.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--error)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  Removed ({diffData.removed.length})
                </div>
                {diffData.removed.map((it) => (
                  <div key={it.item_number} style={{ display: 'flex', gap: 10, padding: '6px 0', borderBottom: '1px solid var(--border-soft)', fontSize: 13 }}>
                    <span style={{ fontWeight: 800, color: 'var(--moss)', width: 60 }}>Item {it.item_number}</span>
                    <span className="pill error" style={{ fontSize: 11 }}>{it.correct_answer}</span>
                    <span style={{ color: 'var(--fg-3)' }}>{it.topic_category}</span>
                  </div>
                ))}
              </div>
            )}

            {!hasDiff && (
              <div style={{ background: 'var(--paper)', borderRadius: 10, padding: 16, textAlign: 'center', color: 'var(--fg-3)', fontSize: 13 }}>
                Everything is up to date.
              </div>
            )}

            <div className="row-flex" style={{ marginTop: 24, justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={() => setShowDiff(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={confirmSave} disabled={!hasDiff}>
                {hasDiff ? 'Confirm & Save' : 'Nothing to Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
