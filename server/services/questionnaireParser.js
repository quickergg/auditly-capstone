'use strict';

const fs = require('fs');

/**
 * Parse raw text extracted from a questionnaire PDF or DOCX.
 *
 * Returns:
 * {
 *   sections: [
 *     {
 *       section_label: "PART I -- Theories",
 *       items: [
 *         { item_number: 1, question_text: "...", choices: { A: "...", B: "...", C: "...", D: "...", E: "..." } }
 *       ]
 *     }
 *   ]
 * }
 *
 * Handles:
 *   - Two-column choice layout (A+C on same line, B+D on next): sorted A-E after parsing
 *   - Five-choice questions (A-E)
 *   - Multi-line question text
 *   - PART / SECTION headers
 */
function parseQuestionnaire(text) {
  // ── Step 1: Clean ──────────────────────────────────────────────────────────
  let lines = text.split('\n').map((l) => l.trimEnd());

  // Remove campus/page footers, name lines, instruction lines
  lines = lines.filter((l) => !/campus\s+page\s+\d+/i.test(l));
  lines = lines.filter((l) => !/^name:/i.test(l.trim()));
  lines = lines.filter((l) => !/^instructions:/i.test(l.trim()));
  lines = lines.filter((l) => !/^program[,\s]/i.test(l.trim()));

  // Remove the first block of header lines (university/college names) —
  // up to the first 6 non-content lines that precede any section header or question.
  let headerCount = 0;
  lines = lines.filter((l) => {
    if (headerCount >= 6) return true;
    const t = l.trim();
    if (!t) { headerCount++; return false; }                      // blank header line
    if (/^\s*\d+[.)]\s+/.test(l)) { headerCount = 6; return true; } // question → stop
    if (/^(PART|SECTION)\s+/i.test(t)) { headerCount = 6; return true; } // section → stop
    headerCount++;
    return false; // strip header text
  });

  // ── Step 2–4: State machine over cleaned lines ─────────────────────────────
  const sections = [];
  let currentSection = null;
  let currentItem   = null;
  let state         = 'idle'; // 'idle' | 'question' | 'choices'

  function ensureSection() {
    if (!currentSection) {
      currentSection = { section_label: 'General', items: [] };
      sections.push(currentSection);
    }
  }

  function finalizeItem() {
    if (currentItem) {
      currentItem.question_text = currentItem.question_text.trim().replace(/\s+/g, ' ');
      // Sort choices A → B → C → D → E (corrects two-column column-order issues)
      const sorted = {};
      for (const k of ['A', 'B', 'C', 'D', 'E']) {
        if (Object.prototype.hasOwnProperty.call(currentItem.choices, k)) {
          sorted[k] = currentItem.choices[k];
        }
      }
      currentItem.choices = sorted;
      if (currentItem.question_text) currentSection.items.push(currentItem);
      currentItem = null;
    }
    state = 'idle';
  }

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Step 2 — Section header
    if (/^PART\s+[IVX]+/i.test(trimmed) || /^SECTION\s+[IVX\d]+/i.test(trimmed)) {
      finalizeItem();
      currentSection = { section_label: trimmed, items: [] };
      sections.push(currentSection);
      continue;
    }

    // Step 3 — Question start: "1." or "1)"
    const qMatch = trimmed.match(/^(\d+)[.)]\s+(.+)/);
    if (qMatch) {
      finalizeItem();
      ensureSection();
      currentItem = {
        item_number:   parseInt(qMatch[1], 10),
        question_text: qMatch[2].trim(),
        choices:       {},
      };
      state = 'question';
      continue;
    }

    if (!currentItem) continue;

    // Step 4 — Choice line detection
    const isChoiceLine = /^[A-E][.)]\s+/.test(trimmed);

    if (isChoiceLine && state === 'question') state = 'choices';

    if (state === 'question') {
      // Multi-line question text continuation
      currentItem.question_text += ' ' + trimmed;
      continue;
    }

    if (state === 'choices') {
      // Count distinct choice markers (e.g. "A." or "C)") on this line
      const markerCount = (trimmed.match(/[A-E][.)]/g) || []).length;

      if (markerCount >= 2) {
        // Format 1 — multiple choices on one line (two-column layout)
        // Regex captures everything up to the next 2+ space separator or end-of-line
        const re = /([A-E])[.)]\s+(.+?)(?=\s{2,}[A-E][.)]|$)/g;
        let m;
        while ((m = re.exec(trimmed)) !== null) {
          currentItem.choices[m[1]] = m[2].trim();
        }
      } else if (isChoiceLine) {
        // Format 2 — one choice per line
        const m = trimmed.match(/^([A-E])[.)]\s+(.+)/);
        if (m) currentItem.choices[m[1]] = m[2].trim();
      }
      // Lines in 'choices' state that are neither format are ignored
    }
  }

  // Finalize the last item
  finalizeItem();

  return { sections };
}

// ── File-level parsers ──────────────────────────────────────────────────────

async function parsePdf(filePath) {
  const pdfParse = require('pdf-parse');
  const buffer = fs.readFileSync(filePath);
  const data = await pdfParse(buffer);
  return parseQuestionnaire(data.text);
}

async function parseDocx(filePath) {
  const mammoth = require('mammoth');
  const result = await mammoth.extractRawText({ path: filePath });
  return parseQuestionnaire(result.value);
}

module.exports = { parseQuestionnaire, parsePdf, parseDocx };
