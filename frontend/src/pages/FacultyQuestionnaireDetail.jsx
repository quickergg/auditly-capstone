import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../api/client';

// ── Icons ────────────────────────────────────────────────────────────────────
const DragIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" style={{ color: 'var(--fg-4)', cursor: 'grab' }}>
    <circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/>
    <circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/>
    <circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/>
  </svg>
);
const DotsIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
    <circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/>
  </svg>
);

// ── Helpers ───────────────────────────────────────────────────────────────────
function choiceText(item, letter) {
  const map = { A: item.choice_a, B: item.choice_b, C: item.choice_c, D: item.choice_d, E: item.choice_e };
  return map[letter] || '';
}

function choicesPreview(choices) {
  return ['A', 'B', 'C', 'D', 'E']
    .filter((k) => choices[k])
    .map((k) => `${k}. ${choices[k]}`)
    .join(' / ');
}

// ── Main component ────────────────────────────────────────────────────────────
export default function FacultyQuestionnaireDetail() {
  const { id } = useParams(); // exam_id
  const nav = useNavigate();

  const [exam,    setExam]    = useState(null);
  const [items,   setItems]   = useState([]);   // DB rows
  const [saving,  setSaving]  = useState(false);
  const [uploading, setUploading] = useState(false);

  // Preview modal state
  const [preview,       setPreview]       = useState(null);   // raw parser result
  const [previewItems,  setPreviewItems]  = useState([]);     // flat, editable
  const [sectionTopics, setSectionTopics] = useState({});     // label→topic

  // Drag-and-drop
  const dragIdx     = useRef(null);
  const [dragOverIdx, setDragOverIdx] = useState(null);

  // Row menus & edit modal
  const [openMenuIdx,    setOpenMenuIdx]    = useState(null);
  const [editingItem,    setEditingItem]    = useState(null);  // { idx, item }
  const [editText,       setEditText]       = useState('');
  const menuRef = useRef(null);

  // Checkbox selection
  const [selected, setSelected] = useState(new Set());

  const fileInputRef = useRef(null);

  // ── Load ────────────────────────────────────────────────────────────────────
  async function load() {
    const [eRes, iRes] = await Promise.all([
      api.get(`/exams/${id}`),
      api.get(`/questionnaires/${id}`),
    ]);
    setExam(eRes.data.exam);
    setItems(iRes.data.items);
    setSelected(new Set());
  }
  useEffect(() => { load(); }, [id]);

  // Close row menu when clicking outside
  useEffect(() => {
    if (openMenuIdx === null) return;
    function close(e) { if (!menuRef.current?.contains(e.target)) setOpenMenuIdx(null); }
    const t = setTimeout(() => document.addEventListener('mousedown', close), 0);
    return () => { clearTimeout(t); document.removeEventListener('mousedown', close); };
  }, [openMenuIdx]);

  // ── Upload & parse ──────────────────────────────────────────────────────────
  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const { data } = await api.post(`/questionnaires/${id}/upload-questions`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      // Flatten sections → previewItems
      const flat = data.sections.flatMap((s) =>
        s.items.map((it) => ({ ...it, section_label: s.section_label }))
      );
      setPreview(data);
      setPreviewItems(flat);
      // Pre-fill section topics with the section label itself
      const topicMap = {};
      data.sections.forEach((s) => { topicMap[s.section_label] = s.section_label; });
      setSectionTopics(topicMap);
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to parse document.');
    } finally {
      setUploading(false);
    }
  }

  // ── Confirm import ──────────────────────────────────────────────────────────
  async function confirmUpload() {
    // Reconstruct sections from previewItems with the user-edited question_text
    const sections = preview.sections.map((s) => ({
      section_label: s.section_label,
      items: previewItems
        .filter((it) => it.section_label === s.section_label)
        .map((it) => ({
          item_number:   it.item_number,
          question_text: it.question_text,
          choices:       it.choices,
        })),
    }));
    try {
      const { data } = await api.post(`/questionnaires/${id}/confirm-upload`, {
        sections,
        section_to_topic: sectionTopics,
      });
      alert(`Imported ${data.imported} questions.`);
      setPreview(null);
      load();
    } catch (err) {
      alert(err.response?.data?.error || 'Import failed.');
    }
  }

  // ── Inline item updates ─────────────────────────────────────────────────────
  function updateItem(idx, patch) {
    setItems((arr) => arr.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }

  function deleteItem(idx) {
    if (!confirm('Remove this item?')) return;
    setItems((arr) => arr.filter((_, i) => i !== idx).map((it, i) => ({ ...it, item_number: i + 1 })));
    setOpenMenuIdx(null);
  }

  // ── Drag-and-drop reorder ───────────────────────────────────────────────────
  function onDragStart(e, idx) {
    dragIdx.current = idx;
    e.dataTransfer.effectAllowed = 'move';
  }
  function onDragOver(e, idx) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverIdx(idx);
  }
  function onDrop(e, idx) {
    e.preventDefault();
    setDragOverIdx(null);
    const from = dragIdx.current;
    if (from === null || from === idx) return;
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(idx, 0, moved);
    setItems(next.map((it, i) => ({ ...it, item_number: i + 1 })));
    dragIdx.current = null;
  }
  function onDragEnd() { setDragOverIdx(null); dragIdx.current = null; }

  // ── Save answer key ─────────────────────────────────────────────────────────
  async function saveAnswerKey() {
    setSaving(true);
    try {
      const { data } = await api.put(`/questionnaires/${id}/items`, { items });
      alert(`Saved ${data.saved} items.`);
      load();
    } catch (err) {
      alert(err.response?.data?.error || 'Save failed.');
    } finally {
      setSaving(false);
    }
  }

  // ── Checkboxes ──────────────────────────────────────────────────────────────
  const allSelected = items.length > 0 && selected.size === items.length;
  function toggleAll() { setSelected(allSelected ? new Set() : new Set(items.map((_, i) => i))); }
  function toggleOne(idx) {
    const next = new Set(selected);
    next.has(idx) ? next.delete(idx) : next.add(idx);
    setSelected(next);
  }

  if (!exam) return <div className="empty">Loading…</div>;

  // ── Column widths (CSS grid) ─────────────────────────────────────────────────
  const COL = '36px 40px 2.2fr 110px 1.6fr 1fr 44px 36px';

  return (
    <>
      {/* Header */}
      <div className="head">
        <div>
          <a className="muted" onClick={() => nav('/faculty/exams')} style={{ cursor: 'pointer' }}>Answer Key ›</a>
          <span className="muted"> Questionnaire</span>
          <h1 style={{ marginTop: 4 }}>{exam.title}</h1>
          <div className="sub">{exam.subject} · {exam.total_items} items · {exam.class_name}</div>
        </div>
        <div className="row-flex">
          <button className="btn btn-secondary" onClick={() => nav(`/faculty/exams/${id}/key`)}>
            Answer Key →
          </button>
          <input ref={fileInputRef} type="file" accept=".pdf,.docx" style={{ display: 'none' }}
                 onChange={handleFileChange} />
          <button className="btn btn-primary" onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}>
            {uploading ? 'Extracting…' : '+ Upload & Extract Questions'}
          </button>
        </div>
      </div>

      {/* Uploading overlay */}
      {uploading && (
        <div className="modal-bg">
          <div className="modal" style={{ maxWidth: 360, textAlign: 'center', padding: 40 }}>
            <div style={{ fontSize: 28, marginBottom: 12 }}>📄</div>
            <h3>Extracting questions from document…</h3>
            <p className="muted" style={{ marginTop: 8 }}>This may take a few seconds.</p>
          </div>
        </div>
      )}

      {/* Empty state */}
      {items.length === 0 && !uploading ? (
        <div className="empty">
          <h3>No questions yet</h3>
          <p>Upload a PDF or DOCX questionnaire to extract and configure items.</p>
          <button className="btn btn-primary" style={{ marginTop: 16 }}
                  onClick={() => fileInputRef.current?.click()}>
            + Upload & Extract Questions
          </button>
        </div>
      ) : items.length > 0 && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          {/* Table header */}
          <div style={{ padding: '16px 20px 12px', borderBottom: '1px solid var(--border-soft)' }}>
            <div className="row-flex" style={{ justifyContent: 'space-between' }}>
              <div>
                <h4 style={{ display: 'inline' }}>Questionnaire Items</h4>
                <span className="muted" style={{ marginLeft: 10, fontSize: 13 }}>
                  {items.length} items · {items.filter((it) => it.correct_answer).length} answered
                </span>
              </div>
              <button className="btn btn-primary" onClick={saveAnswerKey} disabled={saving}>
                {saving ? 'Saving…' : 'Save Answer Key'}
              </button>
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            {/* Column headers */}
            <div style={{ display: 'grid', gridTemplateColumns: COL, gap: 8,
                          padding: '10px 16px', background: 'var(--paper)',
                          fontSize: 11, fontWeight: 800, color: 'var(--fg-3)',
                          letterSpacing: '0.06em', textTransform: 'uppercase',
                          borderBottom: '1px solid var(--border-soft)', minWidth: 900 }}>
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <input type="checkbox" checked={allSelected} onChange={toggleAll}
                       style={{ cursor: 'pointer' }} />
              </div>
              <div>#</div>
              <div>Question Text</div>
              <div>Correct Answer</div>
              <div>Answer Text</div>
              <div>Topic</div>
              <div></div>
              <div style={{ textAlign: 'center' }}>≡</div>
            </div>

            {/* Rows */}
            {items.map((item, idx) => (
              <div key={item.questionnaire_id ?? idx}
                   draggable
                   onDragStart={(e) => onDragStart(e, idx)}
                   onDragOver={(e)  => onDragOver(e, idx)}
                   onDrop={(e)      => onDrop(e, idx)}
                   onDragEnd={onDragEnd}
                   style={{
                     display: 'grid', gridTemplateColumns: COL, gap: 8,
                     padding: '10px 16px', alignItems: 'center', minWidth: 900,
                     borderBottom: '1px solid var(--border-soft)',
                     background: dragOverIdx === idx ? 'var(--mint)' : (idx % 2 === 0 ? '#fff' : 'var(--paper)'),
                     transition: 'background 100ms ease',
                   }}>

                {/* Checkbox */}
                <div>
                  <input type="checkbox" checked={selected.has(idx)} onChange={() => toggleOne(idx)}
                         style={{ cursor: 'pointer' }} />
                </div>

                {/* # */}
                <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--moss)' }}>
                  {item.item_number}
                </div>

                {/* Question text — truncated, full on hover */}
                <div title={item.question_text}
                     style={{ fontSize: 13, color: 'var(--fg-1)', overflow: 'hidden',
                               textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' }}>
                  {item.question_text}
                </div>

                {/* Correct Answer dropdown */}
                <div>
                  <select
                    value={item.correct_answer || ''}
                    onChange={(e) => updateItem(idx, { correct_answer: e.target.value || null })}
                    style={{ width: '100%', background: item.correct_answer ? 'var(--mint)' : '#fff',
                             border: '1.5px solid var(--mint)', borderRadius: 8,
                             padding: '6px 8px', fontSize: 13, fontWeight: 700,
                             color: item.correct_answer ? 'var(--moss)' : 'var(--fg-3)',
                             cursor: 'pointer' }}>
                    <option value="">—</option>
                    <option value="A">A</option>
                    <option value="B">B</option>
                    <option value="C">C</option>
                    <option value="D">D</option>
                    <option value="E">E</option>
                  </select>
                </div>

                {/* Answer Text — auto-populated, no API call */}
                <div style={{ fontSize: 12, color: 'var(--fg-2)', overflow: 'hidden',
                              textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                     title={choiceText(item, item.correct_answer)}>
                  {choiceText(item, item.correct_answer) || <span style={{ color: 'var(--fg-4)' }}>—</span>}
                </div>

                {/* Topic — inline editable */}
                <div>
                  <input
                    value={item.topic_category || ''}
                    onChange={(e) => updateItem(idx, { topic_category: e.target.value })}
                    style={{ width: '100%', background: 'transparent', border: 'none',
                             borderBottom: '1.5px solid var(--border-soft)', padding: '4px 2px',
                             fontSize: 12, color: 'var(--fg-2)', outline: 'none' }}
                    onFocus={(e) => (e.target.style.borderBottomColor = 'var(--sage)')}
                    onBlur={(e)  => (e.target.style.borderBottomColor = 'var(--border-soft)')}
                  />
                </div>

                {/* ⋯ row menu */}
                <div style={{ position: 'relative' }}>
                  <button
                    style={{ background: 'none', border: 0, cursor: 'pointer', padding: '4px 6px',
                             borderRadius: 6, color: 'var(--fg-3)', display: 'flex', alignItems: 'center' }}
                    onClick={() => setOpenMenuIdx(openMenuIdx === idx ? null : idx)}>
                    <DotsIcon />
                  </button>
                  {openMenuIdx === idx && (
                    <div ref={menuRef}
                         style={{ position: 'absolute', right: 0, top: '110%', zIndex: 30,
                                  background: '#fff', borderRadius: 10,
                                  boxShadow: 'var(--shadow-pop)', padding: '6px 0', minWidth: 140 }}>
                      <button
                        style={{ display: 'block', width: '100%', textAlign: 'left',
                                 padding: '10px 16px', background: 'none', border: 0,
                                 cursor: 'pointer', fontSize: 13, fontWeight: 700, color: 'var(--moss)' }}
                        onClick={() => { setEditingItem({ idx, item }); setEditText(item.question_text); setOpenMenuIdx(null); }}>
                        Edit Question Text
                      </button>
                      <button
                        style={{ display: 'block', width: '100%', textAlign: 'left',
                                 padding: '10px 16px', background: 'none', border: 0,
                                 cursor: 'pointer', fontSize: 13, fontWeight: 700, color: 'var(--error)' }}
                        onClick={() => deleteItem(idx)}>
                        Delete Item
                      </button>
                    </div>
                  )}
                </div>

                {/* ≡ drag handle */}
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                  <DragIcon />
                </div>
              </div>
            ))}
          </div>

          {/* Footer save button */}
          <div style={{ padding: '16px 20px', borderTop: '1px solid var(--border-soft)',
                        display: 'flex', justifyContent: 'flex-end' }}>
            <button className="btn btn-primary" onClick={saveAnswerKey} disabled={saving}>
              {saving ? 'Saving…' : 'Save Answer Key'}
            </button>
          </div>
        </div>
      )}

      {/* ── Edit question text modal ───────────────────────────────────────── */}
      {editingItem && (
        <div className="modal-bg" onClick={() => setEditingItem(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
            <h3>Edit Item {editingItem.item.item_number}</h3>
            <div className="fld" style={{ marginTop: 16 }}>
              <label>Question Text</label>
              <textarea rows={5} value={editText} onChange={(e) => setEditText(e.target.value)}
                        style={{ resize: 'vertical' }} />
            </div>
            <div className="row-flex" style={{ marginTop: 20, justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={() => setEditingItem(null)}>Cancel</button>
              <button className="btn btn-primary" onClick={() => {
                updateItem(editingItem.idx, { question_text: editText });
                setEditingItem(null);
              }}>Save</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Upload preview modal ──────────────────────────────────────────── */}
      {preview && (
        <div className="modal-bg" onClick={() => setPreview(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}
               style={{ maxWidth: 860, maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>

            {/* Modal header */}
            <div style={{ flexShrink: 0 }}>
              <h3>Review Extracted Questions</h3>
              <p className="muted" style={{ marginTop: 4 }}>
                Extracted {previewItems.length} question{previewItems.length !== 1 ? 's' : ''} from{' '}
                {preview.sections.length} section{preview.sections.length !== 1 ? 's' : ''}:{' '}
                {preview.sections.map((s) => `${s.section_label} (${s.items.length} items)`).join(', ')}.
              </p>
            </div>

            {/* Topic mapping */}
            <div style={{ flexShrink: 0, marginTop: 16, padding: '14px 16px',
                          background: 'var(--paper)', borderRadius: 10 }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--fg-3)',
                            textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>
                Map Sections to Topics
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {preview.sections.map((s) => (
                  <div key={s.section_label} className="row-flex" style={{ gap: 12 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--moss)', width: 220, flexShrink: 0 }}>
                      {s.section_label}
                      <span className="muted" style={{ marginLeft: 6, fontWeight: 600 }}>({s.items.length})</span>
                    </div>
                    <input
                      value={sectionTopics[s.section_label] || ''}
                      onChange={(e) => setSectionTopics({ ...sectionTopics, [s.section_label]: e.target.value })}
                      placeholder="Topic category name…"
                      style={{ flex: 1, background: '#fff', border: '1.5px solid var(--mint)',
                               borderRadius: 8, padding: '8px 12px', fontSize: 13 }}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Items table */}
            <div style={{ flex: 1, overflowY: 'auto', marginTop: 14, border: '1px solid var(--border-soft)', borderRadius: 8 }}>
              {/* Table header */}
              <div style={{ display: 'grid', gridTemplateColumns: '48px 1fr 180px 120px',
                            gap: 10, padding: '8px 12px', background: 'var(--paper)',
                            position: 'sticky', top: 0, zIndex: 1,
                            fontSize: 11, fontWeight: 800, color: 'var(--fg-3)',
                            letterSpacing: '0.06em', textTransform: 'uppercase',
                            borderBottom: '1px solid var(--border-soft)' }}>
                <div>#</div><div>Question Text</div><div>Choices</div><div>Topic</div>
              </div>
              {previewItems.map((it, idx) => (
                <div key={idx}
                     style={{ display: 'grid', gridTemplateColumns: '48px 1fr 180px 120px',
                              gap: 10, padding: '8px 12px',
                              borderBottom: '1px solid var(--border-soft)',
                              background: idx % 2 === 0 ? '#fff' : 'var(--paper)' }}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--moss)', paddingTop: 6 }}>
                    {it.item_number}
                  </div>
                  <textarea
                    rows={2}
                    value={it.question_text}
                    onChange={(e) => {
                      const next = [...previewItems];
                      next[idx] = { ...next[idx], question_text: e.target.value };
                      setPreviewItems(next);
                    }}
                    style={{ width: '100%', background: '#fff', border: '1.5px solid var(--mint)',
                             borderRadius: 6, padding: '6px 8px', fontSize: 12,
                             resize: 'vertical', fontFamily: 'inherit' }}
                  />
                  <div style={{ fontSize: 11, color: 'var(--fg-3)', paddingTop: 4, lineHeight: 1.5 }}>
                    {choicesPreview(it.choices) || <span style={{ color: 'var(--fg-4)' }}>No choices detected</span>}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--fg-2)', paddingTop: 6 }}>
                    {sectionTopics[it.section_label] || it.section_label}
                  </div>
                </div>
              ))}
            </div>

            {/* Modal footer */}
            <div className="row-flex" style={{ flexShrink: 0, marginTop: 16, justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={() => setPreview(null)}>Cancel</button>
              <button className="btn btn-primary" onClick={confirmUpload}>
                Confirm Import ({previewItems.length} items)
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
