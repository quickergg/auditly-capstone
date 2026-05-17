export default function ItemAnalysis({ exam, results, analysis, items }) {
  const scores = results.map((r) => Number(r.final_grade)).filter((s) => !isNaN(s));
  const avgScore    = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
  const highestScore = scores.length ? Math.round(Math.max(...scores)) : null;
  const lowestScore  = scores.length ? Math.round(Math.min(...scores)) : null;

  const itemMap = Object.fromEntries(items.map((i) => [i.number, i]));
  const hardest = [...analysis]
    .filter((a) => a.error_rate !== null)
    .sort((a, b) => b.error_rate - a.error_rate)
    .slice(0, 5)
    .map((a) => ({
      ...a,
      question: itemMap[a.item_number]?.questionText || '',
    }));

  const noData = scores.length === 0;

  return (
    <div className="card" style={{ position: 'sticky', top: 20 }}>
      <h4>Item Analysis</h4>

      <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <StatRow label="Total Questions" value={exam.total_items} />
        <StatRow label="Avg Score"       value={noData ? '—' : `${avgScore}%`} />
        <StatRow label="Highest Score"   value={noData ? '—' : `${highestScore}%`} />
        <StatRow label="Lowest Score"    value={noData ? '—' : `${lowestScore}%`} />
      </div>

      {hardest.length > 0 ? (
        <div style={{ marginTop: 20 }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--fg-3)',
                        textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>
            Hardest Items
          </div>
          {hardest.map((item) => (
            <div key={item.item_number} style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between',
                            alignItems: 'baseline', gap: 8, marginBottom: 4 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--fg-1)',
                               overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                               flex: 1 }}
                      title={item.question}>
                  Q{item.item_number} – {item.question.slice(0, 32)}{item.question.length > 32 ? '…' : ''}
                </span>
                <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--error)', flexShrink: 0 }}>
                  {item.error_rate}%
                </span>
              </div>
              <div style={{ height: 5, background: 'var(--paper)', borderRadius: 999, overflow: 'hidden' }}>
                <div style={{ height: '100%', background: 'var(--error)',
                              borderRadius: 999, width: `${item.error_rate}%`,
                              transition: 'width 400ms ease' }} />
              </div>
            </div>
          ))}
        </div>
      ) : noData ? (
        <p className="muted" style={{ marginTop: 16, fontSize: 12 }}>
          No scored sheets yet. Upload answer sheets to see item analytics.
        </p>
      ) : null}
    </div>
  );
}

function StatRow({ label, value }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '8px 0', borderBottom: '1px solid var(--border-soft)' }}>
      <span style={{ fontSize: 13, color: 'var(--fg-2)' }}>{label}</span>
      <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--moss)' }}>{value}</span>
    </div>
  );
}
