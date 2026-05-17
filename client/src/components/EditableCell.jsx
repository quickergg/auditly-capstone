import { useEffect, useRef } from 'react';

const EDITABLE_COLS = ['questionText', 'correctAnswer', 'correctAnswerLabel', 'topic', 'difficulty'];

export { EDITABLE_COLS };

export default function EditableCell({
  rowId, col, value, placeholder,
  activeCell, setActiveCell, cellDraft, setCellDraft,
  onCommit,
  type = 'text',
  options,
  colIndex, totalCols, rowIndex, totalRows, onNavigate,
  isNew = false, onRemoveRow,
}) {
  const isActive = activeCell?.rowId === rowId && activeCell?.col === col;
  const inputRef = useRef(null);
  const escapedRef = useRef(false);

  // When cell becomes active: seed draft + focus + select-all
  useEffect(() => {
    if (isActive) {
      escapedRef.current = false;
      setCellDraft(value ?? '');
      // Use rAF so the element is in the DOM before we try to focus
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        if (inputRef.current?.select) inputRef.current.select();
      });
    }
  }, [isActive]); // eslint-disable-line react-hooks/exhaustive-deps

  const commit = () => {
    if (escapedRef.current) { escapedRef.current = false; return; }
    onCommit(rowId, col, cellDraft.trim() || null);
    setActiveCell(null);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      escapedRef.current = true;
      if (isNew && !value) {
        onRemoveRow?.(rowId);  // handleRemoveRow clears activeCell
      } else {
        setCellDraft(value ?? '');
        setActiveCell(null);
      }
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      commit();
      const next = e.shiftKey ? colIndex - 1 : colIndex + 1;
      if (next >= 0 && next < totalCols) onNavigate(rowIndex, next);
      return;
    }
    if ((e.key === 'Enter' || e.key === 'ArrowDown') && type !== 'textarea') {
      e.preventDefault();
      commit();
      if (rowIndex + 1 < totalRows) onNavigate(rowIndex + 1, colIndex);
      return;
    }
    if (e.key === 'ArrowUp' && type !== 'textarea') {
      e.preventDefault();
      commit();
      if (rowIndex - 1 >= 0) onNavigate(rowIndex - 1, colIndex);
    }
  };

  // ── Active ──
  if (isActive) {
    if (type === 'select') {
      return (
        <td className="ec-cell ec-cell--active">
          <select
            ref={inputRef}
            className="ec-select"
            value={cellDraft}
            onChange={(e) => setCellDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={handleKeyDown}
          >
            <option value="">—</option>
            {options.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        </td>
      );
    }
    if (type === 'textarea') {
      return (
        <td className="ec-cell ec-cell--active ec-cell--textarea">
          <textarea
            ref={inputRef}
            className="ec-input"
            rows={3}
            value={cellDraft}
            placeholder={placeholder}
            onChange={(e) => setCellDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={handleKeyDown}
          />
        </td>
      );
    }
    return (
      <td className="ec-cell ec-cell--active">
        <input
          ref={inputRef}
          type="text"
          className="ec-input"
          value={cellDraft}
          placeholder={placeholder}
          onChange={(e) => setCellDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={handleKeyDown}
        />
      </td>
    );
  }

  // ── View ──
  return (
    <td
      className="ec-cell ec-cell--view"
      onClick={() => setActiveCell({ rowId, col })}
      tabIndex={0}
      onFocus={() => setActiveCell({ rowId, col })}
    >
      {col === 'correctAnswer' && value
        ? <span className="answer-pill" data-set="true">{value}</span>
        : col === 'difficulty' && value
        ? <span className={`diff-badge diff-badge--${value.toLowerCase()}`}>{value}</span>
        : value
        ? <span>{value}</span>
        : <span className="ec-placeholder">{placeholder}</span>
      }
    </td>
  );
}
