/**
 * services/aiReports.js
 * Calls Google Gemini to produce:
 *   - per-student strength/weakness summary, topic evaluation, suggestions
 *   - per-exam faculty analytics narrative + chart explanations
 *
 * Falls back to a deterministic, offline summary if GEMINI_API_KEY
 * is not configured. This means the prototype always works even
 * without internet access during the defense.
 */
const pool = require('../db/pool');

let gemini = null;
function getGemini() {
  if (gemini !== null) return gemini;
  const key = process.env.GEMINI_API_KEY;
  if (!key) { gemini = false; return false; }
  try {
    const { GoogleGenerativeAI } = require('@google/generative-ai');
    gemini = new GoogleGenerativeAI(key);
    return gemini;
  } catch (e) {
    console.warn('Gemini SDK unavailable:', e.message);
    gemini = false;
    return false;
  }
}

async function callGeminiJSON(prompt) {
  const g = getGemini();
  if (!g) return null;
  const model = g.getGenerativeModel({
    model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    generationConfig: { responseMimeType: 'application/json' },
  });
  const out = await model.generateContent(prompt);
  const txt = out.response.text();
  try { return JSON.parse(txt); }
  catch { return null; }
}

// ============================================================
// PER-STUDENT REPORT
// ============================================================

async function generateStudentReport(resultId) {
  const [rows] = await pool.query(
    `SELECT r.*, e.title AS exam_title, e.subject, e.total_items, e.passing_threshold,
            u.name AS student_name
     FROM exam_results r
     JOIN examinations e ON e.exam_id = r.exam_id
     JOIN students s ON s.student_id = r.student_id
     JOIN users u ON u.user_id = s.user_id
     WHERE r.result_id = ?`,
    [resultId]
  );
  const result = rows[0];
  if (!result) return;

  // Build per-topic stats
  const [keys] = await pool.query(
    'SELECT item_number, correct_answer, topic_category FROM answer_keys WHERE exam_id = ?',
    [result.exam_id]
  );
  const answers = result.extracted_answers || [];
  const ansMap = new Map(answers.map((a) => [a.item, a.answer]));

  const byTopic = {};
  for (const k of keys) {
    const t = k.topic_category;
    byTopic[t] ||= { correct: 0, total: 0 };
    byTopic[t].total += 1;
    if (ansMap.get(k.item_number) === k.correct_answer) byTopic[t].correct += 1;
  }
  const topicEval = Object.entries(byTopic).map(([topic, v]) => {
    const score = +(v.correct / v.total).toFixed(2);
    let level = 'Strong';
    if (score < 0.6) level = 'Needs Improvement';
    else if (score < 0.8) level = 'Average';
    return { topic, score, level, correct: v.correct, total: v.total };
  });

  // ---- Try Gemini ----
  let summary = null, suggestions = null;
  const ai = await callGeminiJSON(
`You are an academic adviser for BS Accountancy students at PUP Lopez Campus.
Write encouraging, specific, actionable feedback. DO NOT mention specific exam item numbers
or reveal exam content. Reply in valid JSON only.

Student: ${result.student_name}
Exam: ${result.exam_title} (${result.subject})
Score: ${result.raw_score}/${result.total_items}  (${result.final_grade}%)
Status: ${result.pass_fail_status}
Topic results: ${JSON.stringify(topicEval)}

Return JSON with EXACTLY these keys:
{
  "summary":     "2-3 sentences summarizing strengths and weaknesses",
  "suggestions": "2-4 specific study tips, friendly tone, max 90 words"
}`
  );
  if (ai && ai.summary) { summary = ai.summary; suggestions = ai.suggestions; }

  // ---- Offline fallback ----
  if (!summary) {
    const strong = topicEval.filter((t) => t.level === 'Strong').map((t) => t.topic);
    const weak   = topicEval.filter((t) => t.level === 'Needs Improvement').map((t) => t.topic);
    summary =
      `Overall grade: ${result.final_grade}% (${result.pass_fail_status}). ` +
      (strong.length ? `Strongest areas: ${strong.join(', ')}. ` : '') +
      (weak.length   ? `Areas needing work: ${weak.join(', ')}.`   : 'Performance is balanced across topics.');
    suggestions = weak.length
      ? `Spend extra study sessions on ${weak.join(' and ')}. Practice past board questions on these topics and review your notes for recurring concepts.`
      : `Keep up the consistent study habits. Try mock exams under timed conditions to build endurance.`;
  }

  await pool.query(
    `INSERT INTO ai_student_reports
       (student_id, exam_id, result_id, strength_weakness_summary, topic_evaluation, improvement_suggestions)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [result.student_id, result.exam_id, resultId, summary, JSON.stringify(topicEval), suggestions]
  );
}

// ============================================================
// PER-EXAM FACULTY ANALYTICS
// ============================================================

async function generateFacultyReport(examId) {
  const [results] = await pool.query(
    'SELECT * FROM exam_results WHERE exam_id = ?',
    [examId]
  );
  if (results.length === 0) return null;

  const [keys] = await pool.query(
    'SELECT item_number, correct_answer, topic_category FROM answer_keys WHERE exam_id = ?',
    [examId]
  );

  const passed = results.filter((r) => r.pass_fail_status === 'Passed').length;
  const passingRate = +((passed / results.length) * 100).toFixed(2);
  const grades = results.map((r) => r.final_grade);
  const highest = Math.max(...grades);
  const lowest  = Math.min(...grades);

  // item difficulty + error frequency
  const itemStats = {};
  for (const k of keys) itemStats[k.item_number] = { correct: 0, total: 0, topic: k.topic_category, key: k.correct_answer };
  for (const r of results) {
    const ans = r.extracted_answers || [];
    const m = new Map(ans.map((a) => [a.item, a.answer]));
    for (const k of keys) {
      const stat = itemStats[k.item_number];
      stat.total += 1;
      if (m.get(k.item_number) === k.correct_answer) stat.correct += 1;
    }
  }
  const itemDifficulty = Object.entries(itemStats).map(([n, s]) => ({
    item: Number(n),
    difficulty: +(s.correct / s.total).toFixed(2),
  }));
  const errorFreq = Object.entries(itemStats).map(([n, s]) => ({
    item: Number(n),
    error_rate: +((s.total - s.correct) / s.total).toFixed(2),
  }));

  // topic error patterns
  const topicAgg = {};
  for (const [, s] of Object.entries(itemStats)) {
    topicAgg[s.topic] ||= { correct: 0, total: 0 };
    topicAgg[s.topic].correct += s.correct;
    topicAgg[s.topic].total += s.total;
  }
  const topicErrors = Object.entries(topicAgg).map(([topic, v]) => ({
    topic, error_rate: +((v.total - v.correct) / v.total).toFixed(2),
  }));
  const subjectDifficultyRanking = [...topicErrors]
    .sort((a, b) => b.error_rate - a.error_rate)
    .map((t, i) => ({ rank: i + 1, topic: t.topic, error_rate: t.error_rate }));

  // graph explanations via Gemini (or fallback)
  let graphExplanations = null;
  const ai = await callGeminiJSON(
`You are writing a brief, factual analytics narrative for a faculty member.
Reply in valid JSON only with these keys:
{
  "passing_rate":      "1-2 sentences interpreting the passing rate ${passingRate}%",
  "score_distribution":"1-2 sentences interpreting score range (low ${lowest}, high ${highest}, n=${results.length})",
  "topic_difficulty":  "1-2 sentences interpreting the hardest topics: ${JSON.stringify(subjectDifficultyRanking.slice(0,3))}"
}`
  );
  if (ai) graphExplanations = ai;
  if (!graphExplanations) {
    graphExplanations = {
      passing_rate: `${passingRate}% of students passed this examination.`,
      score_distribution: `Scores ranged from ${lowest}% to ${highest}% across ${results.length} students.`,
      topic_difficulty:
        subjectDifficultyRanking.length
          ? `Highest error rates were in ${subjectDifficultyRanking.slice(0, 2).map((t) => t.topic).join(' and ')}.`
          : 'Topic-level breakdown unavailable.',
    };
  }

  await pool.query(
    `INSERT INTO ai_faculty_reports
       (exam_id, passing_rate, highest_score, lowest_score,
        subject_difficulty_ranking, item_difficulty_index, error_frequency,
        topic_error_patterns, graph_explanations)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       passing_rate = VALUES(passing_rate),
       highest_score = VALUES(highest_score),
       lowest_score  = VALUES(lowest_score),
       subject_difficulty_ranking = VALUES(subject_difficulty_ranking),
       item_difficulty_index      = VALUES(item_difficulty_index),
       error_frequency            = VALUES(error_frequency),
       topic_error_patterns       = VALUES(topic_error_patterns),
       graph_explanations         = VALUES(graph_explanations),
       generated_at               = NOW()`,
    [
      examId, passingRate, highest, lowest,
      JSON.stringify(subjectDifficultyRanking),
      JSON.stringify(itemDifficulty),
      JSON.stringify(errorFreq),
      JSON.stringify(topicErrors),
      JSON.stringify(graphExplanations),
    ]
  );
  return { passingRate, highest, lowest, subjectDifficultyRanking };
}

module.exports = { generateStudentReport, generateFacultyReport };
