import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../../api/client';
import QuestionTable from './QuestionTable';
import ItemAnalysis from './ItemAnalysis';

function toInternal(apiItem) {
  const dbId = String(apiItem.questionnaire_id);
  return {
    id:                 dbId,
    dbId:               dbId,
    number:             apiItem.item_number,
    questionText:       apiItem.question_text,
    correctAnswer:      apiItem.correct_answer,
    correctAnswerLabel: apiItem.correct_answer_label || null,
    topic:              apiItem.topic_category || null,
    difficulty:         apiItem.difficulty || null,
  };
}

function toApiItem(item) {
  return {
    question_text: item.questionText,
    correct_answer: item.correctAnswer,
    correct_answer_label: item.correctAnswerLabel,
    topic_category: item.topic,
    difficulty: item.difficulty,
  };
}

function choicesPreview(choices) {
  return ['A', 'B', 'C', 'D', 'E']
    .filter((k) => choices[k])
    .map((k) => `${k}. ${choices[k]}`)
    .join(' / ');
}

export default function FacultyQuestionnaireDetail() {
  const { id } = useParams();
  const nav = useNavigate();

  const [exam,             setExam]             = useState(null);
  const [items,            setItems]            = useState([]);
  const [results,          setResults]          = useState([]);
  const [analysis,         setAnalysis]         = useState([]);
  const [uploading,        setUploading]        = useState(false);
  const [showItemAnalysis, setShowItemAnalysis] = useState(true);

  const [preview,       setPreview]       = useState(null);
  const [previewItems,  setPreviewItems]  = useState([]);
  const [sectionTopics, setSectionTopics] = useState({});

  const fileInputRef = useRef(null);

  async function load() {
    const [eRes, iRes] = await Promise.all([
      api.get(`/exams/${id}`),
      api.get(`/questionnaires/${id}`),
    ]);
    setExam(eRes.data.exam);
    setItems(iRes.data.items.map(toInternal));

    // Results and item analytics are best-effort — they don't exist until sheets are scored
    try {
      const [rRes, aRes] = await Promise.all([
        api.get(`/results/exam/${id}`),
        api.get(`/exams/${id}/item-analysis`),
      ]);
      setResults(rRes.data.results || []);
      setAnalysis(aRes.data.items || []);
    } catch { /* no results yet */ }
  }
  useEffect(() => { load(); }, [id]);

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
      const flat = data.sections.flatMap((s) =>
        s.items.map((it) => ({ ...it, section_label: s.section_label }))
      );
      setPreview(data);
      setPreviewItems(flat);
      const topicMap = {};
      data.sections.forEach((s) => { topicMap[s.section_label] = s.section_label; });
      setSectionTopics(topicMap);
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to parse document.');
    } finally {
      setUploading(false);
    }
  }

  async function confirmUpload() {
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

  async function saveItems(itemsToSave) {
    await api.put(`/questionnaires/${id}/items`, { items: itemsToSave.map(toApiItem) });
  }

  function handleAddQuestion() {
    setItems((prev) => [
      ...prev,
      {
        id:                 crypto.randomUUID(),
        dbId:               null,
        number:             prev.length + 1,
        questionText:       null,
        correctAnswer:      null,
        correctAnswerLabel: null,
        topic:              null,
        difficulty:         null,
      },
    ]);
  }

  if (!exam) return <div className="empty">Loading…</div>;

  return (
    <>
      {/* Header */}
      <div className="head">
        <div>
          <a className="muted" onClick={() => nav('/faculty/exams')} style={{ cursor: 'pointer' }}>
            Answer Key ›
          </a>
          <h1 style={{ marginTop: 4 }}>{exam.title}</h1>
          <div className="sub">{exam.subject} · {exam.total_items} items · {exam.class_name}</div>
        </div>
        <div className="page-header-actions">
          <button
            className={`btn-outline btn-sm${showItemAnalysis ? ' active' : ''}`}
            onClick={() => setShowItemAnalysis((v) => !v)}
            title={showItemAnalysis ? 'Hide Item Analysis' : 'Show Item Analysis'}
          >
            {showItemAnalysis ? '⊟ Hide Analysis' : '⊞ Show Analysis'}
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => nav(`/faculty/exams/${id}`)}>
            📄 Sheets
          </button>
          <input ref={fileInputRef} type="file" accept=".pdf,.docx" style={{ display: 'none' }}
                 onChange={handleFileChange} />
          <button className="btn btn-secondary btn-sm" onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}>
            {uploading ? 'Extracting…' : '↑ Upload'}
          </button>
          <button className="btn btn-primary btn-sm" onClick={handleAddQuestion}>
            + Add Question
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
          <button className="btn btn-secondary" style={{ marginTop: 16 }}
                  onClick={() => fileInputRef.current?.click()}>
            ↑ Upload Questions
          </button>
          <button className="btn btn-primary" style={{ marginTop: 8 }}
                  onClick={handleAddQuestion}>
            + Add Question
          </button>
        </div>
      ) : items.length > 0 && (
        <div className={`questionnaire-layout${showItemAnalysis ? ' questionnaire-layout--with-sidebar' : ''}`}>
          <div className="questionnaire-main">
            <QuestionTable
              examId={id}
              items={items}
              analysis={analysis}
              onItemsChange={setItems}
              onSave={saveItems}
            />
          </div>
          {showItemAnalysis && (
            <aside className="item-analysis-sidebar">
              <ItemAnalysis
                exam={exam}
                results={results}
                analysis={analysis}
                items={items}
              />
            </aside>
          )}
        </div>
      )}

      {/* Upload preview modal */}
      {preview && (
        <div className="modal-bg" onClick={() => setPreview(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}
               style={{ maxWidth: 860, maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>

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
            <div style={{ flex: 1, overflowY: 'auto', marginTop: 14,
                          border: '1px solid var(--border-soft)', borderRadius: 8 }}>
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
