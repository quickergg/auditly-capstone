import { forwardRef, useCallback, useEffect, useRef, useState } from "react";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import api from "../../api/client";
import EditableCell, { EDITABLE_COLS } from "../../components/EditableCell";

// Internal field name → API field name
const COL_TO_API = {
  questionText: "question_text",
  correctAnswer: "correct_answer",
  correctAnswerLabel: "correct_answer_label",
  topic: "topic_category",
  difficulty: "difficulty",
};

const ANSWER_OPTIONS = ["A", "B", "C", "D", "E"];
const DIFFICULTY_OPTIONS = ["Easy", "Medium", "Hard"];

// ── Row overflow menu ─────────────────────────────────────────────────────────
function RowMenu({ onDelete }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    function close(e) {
      if (!ref.current?.contains(e.target)) setOpen(false);
    }
    const t = setTimeout(
      () => document.addEventListener("mousedown", close),
      0,
    );
    return () => {
      clearTimeout(t);
      document.removeEventListener("mousedown", close);
    };
  }, [open]);

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button className="overflow-btn" onClick={() => setOpen((o) => !o)}>
        ⋮
      </button>
      {open && (
        <div className="overflow-menu">
          <button
            className="danger"
            onClick={() => {
              onDelete();
              setOpen(false);
            }}
          >
            Delete
          </button>
        </div>
      )}
    </div>
  );
}

// ── Single question row ───────────────────────────────────────────────────────
const QuestionRow = forwardRef(function QuestionRow(
  {
    item,
    rowStyle,
    dragHandleProps,
    isSelected,
    onToggleSelect,
    rowIndex,
    totalRows,
    activeCell,
    setActiveCell,
    cellDraft,
    setCellDraft,
    onCommit,
    onNavigate,
    onDelete,
    onRemoveRow,
  },
  ref,
) {
  const isNew = !item.dbId;
  const cellProps = {
    activeCell,
    setActiveCell,
    cellDraft,
    setCellDraft,
    onCommit,
    onNavigate,
    isNew,
    onRemoveRow,
  };
  const commonCell = (col, i) => ({
    rowId: item.id,
    col,
    colIndex: i,
    totalCols: EDITABLE_COLS.length,
    rowIndex,
    totalRows,
    ...cellProps,
  });

  return (
    <tr
      ref={ref}
      className={`q-row${isSelected ? " q-row--selected" : ""}`}
      style={rowStyle}
    >
      {/* ☐ */}
      <td style={{ width: 36, textAlign: "center", padding: "0 8px" }}>
        <input
          type="checkbox"
          checked={isSelected}
          onChange={() => onToggleSelect(item.id)}
          style={{ cursor: "pointer" }}
        />
      </td>

      {/* # */}
      <td style={{ width: 44, textAlign: "center", padding: "0 8px" }}>
        <span className="q-num">{item.number}</span>
      </td>

      {/* Question */}
      <EditableCell
        {...commonCell("questionText", 0)}
        value={item.questionText}
        placeholder="Click to add question…"
        type="textarea"
      />

      {/* Answer */}
      <EditableCell
        {...commonCell("correctAnswer", 1)}
        value={item.correctAnswer}
        placeholder="—"
        type="select"
        options={ANSWER_OPTIONS}
      />

      {/* Answer Label */}
      <EditableCell
        {...commonCell("correctAnswerLabel", 2)}
        value={item.correctAnswerLabel}
        placeholder="Answer label…"
        type="text"
      />

      {/* Topic */}
      <EditableCell
        {...commonCell("topic", 3)}
        value={item.topic}
        placeholder="Topic…"
        type="text"
      />

      {/* Difficulty */}
      <EditableCell
        {...commonCell("difficulty", 4)}
        value={item.difficulty}
        placeholder="—"
        type="select"
        options={DIFFICULTY_OPTIONS}
      />

      {/* ⋮ */}
      <td style={{ width: 36, padding: "0 4px" }}>
        <RowMenu onDelete={() => onDelete(item.id)} />
      </td>

      {/* ≡ drag handle */}
      <td
        className="drag-handle"
        style={{
          width: 36,
          textAlign: "center",
          padding: "0 4px",
          touchAction: "none",
        }}
        {...dragHandleProps}
      >
        ≡
      </td>
    </tr>
  );
});

// ── Sortable row wrapper ──────────────────────────────────────────────────────
function SortableQuestionRow(props) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: props.item.id });

  return (
    <QuestionRow
      {...props}
      ref={setNodeRef}
      rowStyle={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
        position: isDragging ? "relative" : undefined,
        zIndex: isDragging ? 1 : undefined,
      }}
      dragHandleProps={{ ...attributes, ...listeners }}
    />
  );
}

// ── QuestionTable ─────────────────────────────────────────────────────────────
export default function QuestionTable({
  examId,
  items,
  analysis,
  onItemsChange,
  onSave,
}) {
  const [activeCell, setActiveCell] = useState(null);
  const [cellDraft, setCellDraft] = useState("");
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [saving, setSaving] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  // Merge analysis-derived difficulty when item has none set
  const analysisMap = Object.fromEntries(
    (analysis || []).map((a) => [a.item_number, a]),
  );
  const enriched = items.map((item) => {
    if (item.difficulty) return item;
    const r = analysisMap[item.number]?.error_rate;
    if (r == null) return item;
    return {
      ...item,
      difficulty: r <= 30 ? "Easy" : r <= 60 ? "Medium" : "Hard",
    };
  });

  // ── Auto-focus the first cell of any newly added row ────────────────────────
  // Runs only when the row count changes (add / remove).
  useEffect(() => {
    const newRow = items.find((q) => !q.dbId);
    if (newRow) setActiveCell({ rowId: newRow.id, col: "questionText" });
  }, [items.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Remove a brand-new (never-saved) row ─────────────────────────────────────
  const handleRemoveRow = useCallback(
    (id) => {
      setActiveCell(null);
      onItemsChange((prev) =>
        prev
          .filter((q) => q.id !== id)
          .map((q, i) => ({ ...q, number: i + 1 })),
      );
    },
    [onItemsChange],
  );

  // ── Per-cell commit (auto-save on blur) ─────────────────────────────────────
  const handleCommit = useCallback(
    async (rowId, col, newValue) => {
      const original = items.find((q) => q.id === rowId);
      if (!original) return;

      // Skip if unchanged
      const currentVal = original[col] ?? null;
      if ((newValue ?? null) === currentVal) return;

      // Optimistic update
      const next = items.map((q) =>
        q.id === rowId ? { ...q, [col]: newValue } : q,
      );
      onItemsChange(next);

      try {
        if (!original.dbId) {
          // Brand-new row — POST to create the DB record
          const payload = {
            question_text: original.questionText,
            correct_answer: original.correctAnswer,
            correct_answer_label: original.correctAnswerLabel,
            topic_category: original.topic,
            difficulty: original.difficulty,
            [COL_TO_API[col]]: newValue,
          };
          const { data } = await api.post(
            `/questionnaires/${examId}/items/new`,
            payload,
          );
          onItemsChange((prev) =>
            prev.map((q) =>
              q.id === rowId
                ? { ...q, dbId: String(data.questionnaire_id) }
                : q,
            ),
          );
        } else {
          // Existing row — PATCH single field
          await api.patch(`/questionnaires/${examId}/items/${original.dbId}`, {
            [COL_TO_API[col]]: newValue,
          });
        }
      } catch {
        onItemsChange(items); // rollback
        alert("Auto-save failed. Changes reverted.");
      }
    },
    [examId, items, onItemsChange],
  );

  // ── Keyboard navigation across cells ────────────────────────────────────────
  const handleNavigate = useCallback(
    (rowIdx, colIdx) => {
      const row = items[rowIdx];
      if (row) setActiveCell({ rowId: row.id, col: EDITABLE_COLS[colIdx] });
    },
    [items],
  );

  // ── Drag reorder ─────────────────────────────────────────────────────────────
  const handleDragEnd = useCallback(
    ({ active, over }) => {
      if (!over || active.id === over.id) return;
      const oldIdx = items.findIndex((q) => q.id === active.id);
      const newIdx = items.findIndex((q) => q.id === over.id);
      const next = arrayMove(items, oldIdx, newIdx).map((q, i) => ({
        ...q,
        number: i + 1,
      }));
      onItemsChange(next);

      // Use lightweight reorder endpoint when all rows have a DB record;
      // fall back to full PUT if any new (unsaved) rows are present.
      const hasNewRows = next.some((q) => !q.dbId);
      if (hasNewRows) {
        onSave(next).catch(() => onItemsChange(items));
      } else {
        const orderedIds = next.map((q) => q.dbId);
        api
          .put(`/questionnaires/${examId}/reorder`, { orderedIds })
          .catch(() => onItemsChange(items));
      }
    },
    [examId, items, onItemsChange, onSave],
  );

  // ── Delete row ───────────────────────────────────────────────────────────────
  const handleDeleteRow = useCallback(
    async (id) => {
      if (!confirm("Remove this item?")) return;
      const before = items;
      const next = items
        .filter((q) => q.id !== id)
        .map((q, i) => ({ ...q, number: i + 1 }));
      onItemsChange(next);
      try {
        await onSave(next);
      } catch {
        onItemsChange(before);
        alert("Failed to delete.");
      }
    },
    [items, onItemsChange, onSave],
  );

  // ── Bulk select ──────────────────────────────────────────────────────────────
  const allSelected = selectedIds.size === items.length && items.length > 0;
  const someSelected = selectedIds.size > 0 && !allSelected;

  const toggleAll = useCallback(() => {
    setSelectedIds(allSelected ? new Set() : new Set(items.map((q) => q.id)));
  }, [allSelected, items]);

  const toggleOne = useCallback((id) => {
    setSelectedIds((prev) => {
      const s = new Set(prev);
      s.has(id) ? s.delete(id) : s.add(id);
      return s;
    });
  }, []);

  const handleBulkDelete = useCallback(async () => {
    if (!confirm(`Delete ${selectedIds.size} item(s)?`)) return;
    const before = items;
    const next = items
      .filter((q) => !selectedIds.has(q.id))
      .map((q, i) => ({ ...q, number: i + 1 }));
    onItemsChange(next);
    setSelectedIds(new Set());
    try {
      await onSave(next);
    } catch {
      onItemsChange(before);
      alert("Failed to delete.");
    }
  }, [items, selectedIds, onItemsChange, onSave]);

  // ── Save all (full PUT — for "Save Answer Key" button) ──────────────────────
  const handleSaveAll = async () => {
    setSaving(true);
    try {
      await onSave(items);
    } catch {
      alert("Save failed.");
    } finally {
      setSaving(false);
    }
  };

  if (!items.length) return null;

  return (
    <div className="card" style={{ padding: 0, overflow: "hidden" }}>
      {/* ── Header ── */}
      <div
        style={{
          padding: "16px 20px 12px",
          borderBottom: "1px solid var(--border-soft)",
        }}
      >
        <div className="row-flex" style={{ justifyContent: "space-between" }}>
          <div>
            <h4 style={{ display: "inline" }}>Questionnaire Items</h4>
            <span className="muted" style={{ marginLeft: 10, fontSize: 13 }}>
              {items.length} items ·{" "}
              {items.filter((it) => it.correctAnswer).length} answered
            </span>
          </div>
          <button
            className="btn btn-primary btn-sm"
            onClick={handleSaveAll}
            disabled={saving}
          >
            {saving ? "Saving…" : "Save Answer Key"}
          </button>
        </div>
        {selectedIds.size > 0 && (
          <div className="bulk-bar" style={{ marginTop: 12 }}>
            <span>{selectedIds.size} selected</span>
            <button
              className="btn-danger-outline btn-sm"
              onClick={handleBulkDelete}
            >
              Delete selected
            </button>
            <button
              className="btn-ghost btn-sm"
              style={{ marginLeft: "auto" }}
              onClick={() => setSelectedIds(new Set())}
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {/* ── Table ── */}
      <div style={{ overflowX: "auto" }}>
        <table
          style={{ width: "100%", borderCollapse: "collapse", minWidth: 820 }}
        >
          <thead>
            <tr
              style={{
                background: "var(--paper)",
                fontSize: 11,
                fontWeight: 800,
                color: "var(--fg-3)",
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                borderBottom: "1px solid var(--border-soft)",
              }}
            >
              <th
                style={{ padding: "10px 8px", width: 36, textAlign: "center" }}
              >
                <input
                  type="checkbox"
                  checked={allSelected}
                  ref={(el) => {
                    if (el) el.indeterminate = someSelected;
                  }}
                  onChange={toggleAll}
                  style={{ cursor: "pointer" }}
                />
              </th>
              <th
                style={{ padding: "10px 8px", width: 44, textAlign: "center" }}
              >
                #
              </th>
              <th style={{ padding: "10px 8px", textAlign: "left" }}>
                Question
              </th>
              <th
                style={{ padding: "10px 8px", width: 80, textAlign: "center" }}
              >
                Answer
              </th>
              <th
                style={{ padding: "10px 8px", width: 180, textAlign: "left" }}
              >
                Answer Label
              </th>
              <th
                style={{ padding: "10px 8px", width: 140, textAlign: "left" }}
              >
                Topic
              </th>
              <th
                style={{ padding: "10px 8px", width: 110, textAlign: "left" }}
              >
                Difficulty
              </th>
              <th style={{ width: 36 }} />
              <th
                style={{ padding: "10px 8px", width: 36, textAlign: "center" }}
              >
                ≡
              </th>
            </tr>
          </thead>
          <tbody>
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={enriched.map((q) => q.id)}
                strategy={verticalListSortingStrategy}
              >
                {enriched.map((item, rowIndex) => (
                  <SortableQuestionRow
                    key={item.id}
                    item={item}
                    rowIndex={rowIndex}
                    totalRows={enriched.length}
                    isSelected={selectedIds.has(item.id)}
                    onToggleSelect={toggleOne}
                    activeCell={activeCell}
                    setActiveCell={setActiveCell}
                    cellDraft={cellDraft}
                    setCellDraft={setCellDraft}
                    onCommit={handleCommit}
                    onNavigate={handleNavigate}
                    onDelete={handleDeleteRow}
                    onRemoveRow={handleRemoveRow}
                  />
                ))}
              </SortableContext>
            </DndContext>
          </tbody>
        </table>
      </div>

      {/* ── Footer ── */}
      <div
        style={{
          padding: "14px 20px",
          borderTop: "1px solid var(--border-soft)",
          display: "flex",
          justifyContent: "flex-end",
        }}
      >
        <button
          className="btn btn-primary btn-sm"
          onClick={handleSaveAll}
          disabled={saving}
        >
          {saving ? "Saving…" : "Save Answer Key"}
        </button>
      </div>
    </div>
  );
}
