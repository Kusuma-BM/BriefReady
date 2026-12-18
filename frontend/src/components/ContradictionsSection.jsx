import { formatContradictionsText } from '../utils/clipboard'
import { CopyButton } from './CopyButton'
import { AlertIcon, CheckIcon } from './Icons'

export function ContradictionsSection({ contradictions = [] }) {
  const hasContradictions = contradictions.length > 0

  return (
    <section
      className={`card ${hasContradictions ? 'card-missing' : 'card-confirmed'}`}
      aria-labelledby="contradictions-heading"
    >
      <div className="card-header">
        <div className="card-title-group">
          <h2 id="contradictions-heading" className="card-title">
            Conflicting Requirements
          </h2>
          <span className={`count-badge ${hasContradictions ? 'badge-missing' : 'badge-confirmed'}`}>
            {hasContradictions ? `${contradictions.length} conflict${contradictions.length === 1 ? '' : 's'}` : 'None found'}
          </span>
        </div>
        <div className="card-actions">
          <CopyButton getText={() => formatContradictionsText(contradictions)} />
        </div>
      </div>

      {!hasContradictions ? (
        <div className="status-empty-banner" role="status">
          <CheckIcon />
          <span>No conflicting requirements detected in this client request.</span>
        </div>
      ) : (
        <div className="item-list">
          {contradictions.map((item, idx) => (
            <article key={item.id || `con-${idx}`} className="risk-card risk-card-conflict">
              <div className="risk-card-header">
                <span className="risk-badge badge-missing">
                  <AlertIcon />
                  Conflict {idx + 1}
                </span>
                <h3 className="req-item-title">{item.summary}</h3>
              </div>

              <p className="req-item-desc">{item.details}</p>

              <div className="conflict-phrases">
                {(item.sourcePhrases || []).map((phrase, pIdx) => (
                  <blockquote key={`${idx}-${pIdx}`} className="evidence-quote">
                    <span className="evidence-quote-label">Statement {pIdx + 1}</span>
                    &ldquo;{phrase}&rdquo;
                  </blockquote>
                ))}
              </div>

              {item.clarificationQuestion && (
                <div className="clarify-callout">
                  <span className="clarify-label">Ask Client:</span> {item.clarificationQuestion}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
