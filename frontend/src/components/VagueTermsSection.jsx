import { formatVagueTermsText } from '../utils/clipboard'
import { CopyButton } from './CopyButton'

const CATEGORY_LABELS = {
  unclear_functionality: 'Unclear Functionality',
  timeline_risk: 'Timeline Risk',
  scope_expansion: 'Scope Expansion',
  quality_expectations: 'Quality Expectations',
}

const RISK_BADGE_CLASS = {
  high: 'badge-missing',
  medium: 'badge-unclear',
  low: 'badge-confirmed',
}

export function VagueTermsSection({ vagueTerms = [] }) {
  return (
    <section className="card card-unclear" aria-labelledby="vague-terms-heading">
      <div className="card-header">
        <div className="card-title-group">
          <h2 id="vague-terms-heading" className="card-title">
            Vague Terms &amp; Scope Risks
          </h2>
          <span className={`count-badge ${vagueTerms.length > 0 ? 'badge-unclear' : 'badge-confirmed'}`}>
            {vagueTerms.length}
          </span>
        </div>
        <div className="card-actions">
          <CopyButton getText={() => formatVagueTermsText(vagueTerms)} />
        </div>
      </div>

      {vagueTerms.length === 0 ? (
        <p className="empty-state">
          No risky vague expressions or open-ended scope phrases flagged in this request.
        </p>
      ) : (
        <div className="item-list">
          {vagueTerms.map((item, idx) => {
            const categoryLabel =
              CATEGORY_LABELS[item.category] || CATEGORY_LABELS.unclear_functionality
            const riskLevel = (item.riskLevel || 'medium').toLowerCase()
            const riskBadgeClass = RISK_BADGE_CLASS[riskLevel] || 'badge-unclear'
            return (
              <article key={item.id || `vt-${idx}`} className="risk-card">
                <div className="risk-card-top">
                  <h3 className="req-item-title">&ldquo;{item.term}&rdquo;</h3>
                  <div className="risk-badges-group">
                    <span className={`count-badge ${riskBadgeClass}`}>
                      {riskLevel.toUpperCase()} RISK
                    </span>
                    <span className="count-badge">{categoryLabel}</span>
                  </div>
                </div>

                <blockquote className="evidence-quote">
                  <span className="evidence-quote-label">Exact Phrase</span>
                  &ldquo;{item.sourcePhrase}&rdquo;
                </blockquote>

                <p className="req-item-desc" style={{ marginTop: 8 }}>
                  <strong>Why risky:</strong> {item.reason}
                </p>

                {item.impact && (
                  <p className="req-impact">
                    <strong>Possible impact:</strong> {item.impact}
                  </p>
                )}

                {item.clarificationQuestion && (
                  <div className="clarify-callout">
                    <span className="clarify-label">Ask Client:</span> {item.clarificationQuestion}
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
