export function ClarityScoreCard({ clarityScore, confirmedCount, unclearCount, missingCount }) {
  const radius = 38
  const circumference = 2 * Math.PI * radius
  const clamped = Math.max(0, Math.min(100, clarityScore.score))
  const dashOffset = circumference - (clamped / 100) * circumference

  return (
    <section className="card" aria-labelledby="clarity-heading">
      <div className="card-header">
        <div className="card-title-group">
          <h2 id="clarity-heading" className="card-title">
            Clarity Score
          </h2>
          <span className="count-badge">AI Score</span>
        </div>
      </div>

      <div className="clarity-card-body">
        <div className="score-ring-wrap" aria-label={`Clarity score ${clamped} out of 100`}>
          <svg className="score-ring-svg" viewBox="0 0 96 96">
            <circle className="score-ring-bg" cx="48" cy="48" r={radius} />
            <circle
              className="score-ring-fill"
              cx="48"
              cy="48"
              r={radius}
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
            />
          </svg>
          <div className="score-ring-center">
            <span className="score-number">{clamped}</span>
            <span className="score-denom">/ 100</span>
          </div>
        </div>

        <div>
          <div className="clarity-status">{clarityScore.label}</div>
          <p className="clarity-note">{clarityScore.note}</p>
        </div>
      </div>

      <div className="clarity-breakdown">
        <div className="breakdown-stat badge-confirmed">
          <strong>{confirmedCount}</strong>
          <span>Confirmed</span>
        </div>
        <div className="breakdown-stat badge-unclear">
          <strong>{unclearCount}</strong>
          <span>Unclear</span>
        </div>
        <div className="breakdown-stat badge-missing">
          <strong>{missingCount}</strong>
          <span>Missing</span>
        </div>
      </div>
    </section>
  )
}
