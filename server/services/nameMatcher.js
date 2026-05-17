/**
 * services/nameMatcher.js
 * Fuzzy-match an OCR-extracted name against the registered students
 * in the same class as the exam. Uses a simple Levenshtein-based
 * similarity score; no external library required.
 *
 * Returns the matching student_id when similarity >= MATCH_THRESHOLD,
 * otherwise null (which causes the answer sheet to be flagged for
 * faculty manual review).
 */
const pool = require('../db/pool');

const MATCH_THRESHOLD = 0.78; // tweak if you see false positives/negatives

function normalize(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '') // strip diacritics
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

function similarity(a, b) {
  const A = normalize(a), B = normalize(b);
  if (!A || !B) return 0;
  const d = levenshtein(A, B);
  const max = Math.max(A.length, B.length);
  return 1 - d / max;
}

/**
 * @param {string} extractedName
 * @param {number} examId
 * @returns {Promise<number|null>} student_id or null
 */
async function matchNameToStudent(extractedName, examId) {
  // Restrict candidates to students in the same class as the exam.
  const [rows] = await pool.query(
    `SELECT s.student_id, u.name
     FROM students s
     JOIN users u ON u.user_id = s.user_id
     JOIN examinations e ON e.class_id = s.class_id
     WHERE e.exam_id = ?`,
    [examId]
  );
  let best = { id: null, score: 0 };
  for (const r of rows) {
    const s = similarity(r.name, extractedName);
    if (s > best.score) best = { id: r.student_id, score: s };
  }
  return best.score >= MATCH_THRESHOLD ? best.id : null;
}

module.exports = { matchNameToStudent, similarity };
