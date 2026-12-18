import { useState } from 'react'
import { formatEvidenceText } from '../utils/clipboard'
import { CopyButton } from './CopyButton'

export function EvidenceSection({ evidence, sourceText }) {
  const [showRawSource, setShowRawSource] = useState(false)

  return (
    <section className="card" aria-labelledby="evidence-heading">
      <div className="card-header">
        <div className="card-title-group">
          <h2 id="evidence-heading" className="card-title">
            Original Phrase Evidence
          </h2>
          <span className="count-badge">{evidence.length}</span>
        </div>
        <div className="card-actions">
          <CopyButton getText={() => formatEvidenceText(evidence)} />
        </div>
      </div>

      {evidence.length === 0 ? (
        <p className="empty-state">
          No phrase quotes linked yet. Add an evidence snippet to any Confirmed or Unclear requirement to surface it here.
        </p>
      ) : (
        <div className="evidence-grid">
          {evidence.map((entry) => (
            <div key={entry.id} className="evidence-card">
              <div className="evidence-phrase">
                <div>&ldquo;{entry.phrase}&rdquo;</div>
                {entry.translation && (
                  <div className="evidence-translation">
                    <span className="evidence-translation-label">Translation:</span>{' '}
                    {entry.translation}
                  </div>
                )}
              </div>
              <div className="evidence-footer">
                <span>Mapped to: <strong>{entry.interpretation}</strong></span>
                <span
                  className={`count-badge ${
                    entry.category === 'Confirmed' ? 'badge-confirmed' : 'badge-unclear'
                  }`}
                >
                  {entry.category}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {sourceText && (
        <div className="source-toggle">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setShowRawSource((prev) => !prev)}
            aria-expanded={showRawSource}
          >
            {showRawSource ? 'Hide Original Client Request' : 'View Original Client Request'}
          </button>

          {showRawSource && <div className="source-raw-box">{sourceText}</div>}
        </div>
      )}
    </section>
  )
}
