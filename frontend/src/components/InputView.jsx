import {
  detectInputLanguagePreview,
  EXAMPLE_REQUESTS,
  MAX_INPUT_CHARS,
  MIN_INPUT_CHARS,
  OUTPUT_LANGUAGE_OPTIONS,
} from '../utils/briefHelpers'
import { AlertIcon, SparklesIcon } from './Icons'

export function InputView({
  rawInput,
  outputLanguage,
  onOutputLanguageChange,
  onInputChange,
  validationError,
  analysisError,
  isLoading,
  onAnalyze,
  onSelectExample,
  onClear,
  onDismissError,
}) {
  const charCount = rawInput.length
  const isOverLimit = charCount > MAX_INPUT_CHARS
  const isNearLimit = charCount > MAX_INPUT_CHARS * 0.9 && !isOverLimit
  const detectedPreview = detectInputLanguagePreview(rawInput)

  function handleSubmit(event) {
    event.preventDefault()
    onAnalyze()
  }

  return (
    <section className="input-page" aria-labelledby="input-heading">
      <div className="hero-block">
        <div className="hero-eyebrow">
          <SparklesIcon />
          AI-Powered Project Scoping
        </div>
        <h1 id="input-heading" className="hero-title">
          Turn messy client requests into structured project briefs.
        </h1>
        <p className="hero-description">
          Paste raw client emails, call notes, or Slack threads below. BriefReady organizes confirmed scope, flags
          unclear or missing details, cites exact phrase evidence, and prepares follow-up questions.
        </p>
      </div>

      <form className="input-card" onSubmit={handleSubmit} noValidate>
        <div className="examples-bar">
          <div className="examples-group">
            <span className="examples-label">Try an example:</span>
            {EXAMPLE_REQUESTS.map((example) => (
              <button
                key={example.id}
                type="button"
                className="example-chip"
                disabled={isLoading}
                onClick={() => onSelectExample(example.text)}
              >
                {example.label}
              </button>
            ))}
          </div>

          {rawInput.trim().length > 0 && (
            <button type="button" className="btn btn-ghost btn-sm" disabled={isLoading} onClick={onClear}>
              Clear
            </button>
          )}
        </div>

        <div className="textarea-wrapper">
          <label htmlFor="client-requirements-input" className="sr-only">
            Client requirements
          </label>
          <textarea
            id="client-requirements-input"
            className={`requirements-textarea ${validationError ? 'has-error' : ''}`}
            placeholder="Paste client requirements, project goals, emails, or discovery notes here..."
            value={rawInput}
            onChange={(e) => onInputChange(e.target.value)}
            disabled={isLoading}
            aria-invalid={Boolean(validationError)}
            aria-describedby="input-feedback"
          />
        </div>

        <div className="input-meta-row" id="input-feedback">
          <div>
            {validationError ? (
              <span className="validation-error" role="alert">
                <AlertIcon />
                {validationError}
              </span>
            ) : (
              <span className="validation-hint">
                Minimum {MIN_INPUT_CHARS} characters recommended for accurate requirement extraction.
              </span>
            )}
          </div>

          <span
            className={`char-counter ${
              isOverLimit ? 'counter-error' : isNearLimit ? 'counter-warn' : ''
            }`}
          >
            {charCount.toLocaleString()} / {MAX_INPUT_CHARS.toLocaleString()} chars
          </span>
        </div>

        {analysisError && (
          <div className="alert-banner" role="alert">
            <div className="alert-content">
              <AlertIcon />
              <div>
                <strong>Analysis could not complete:</strong> {analysisError}
              </div>
            </div>
            <div className="alert-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={onAnalyze}>
                Retry
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={onDismissError}>
                Dismiss
              </button>
            </div>
          </div>
        )}

        {isLoading && (
          <div className="loading-panel" role="status" aria-live="polite">
            <div className="spinner" aria-hidden="true" />
            <div>
              <div className="loading-title">Analyzing client request...</div>
              <div className="loading-subtitle">
                Extracting confirmed requirements, spotting gaps, and mapping phrase evidence.
              </div>
            </div>
          </div>
        )}

        <div className="language-controls-bar">
          <div className="detected-lang-group">
            <span className="examples-label">Input Language:</span>
            {detectedPreview ? (
              <span className="lang-detected-badge">
                Detected: {detectedPreview.detectedLanguage}
                {detectedPreview.isMixed
                  ? ` (Mixed: ${detectedPreview.languagesDetected.join(' + ')})`
                  : ''}
              </span>
            ) : (
              <span className="lang-hint-badge">
                Auto-detect (English, Kannada, Hindi, Telugu, Tamil)
              </span>
            )}
          </div>

          <label className="output-lang-control" htmlFor="output-language-select">
            <span className="examples-label">Output Language:</span>
            <select
              id="output-language-select"
              className="lang-select"
              value={outputLanguage}
              onChange={(e) => onOutputLanguageChange(e.target.value)}
              disabled={isLoading}
            >
              {OUTPUT_LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="input-footer">
          <span className="footer-note">Analyzed via the BriefReady FastAPI backend.</span>
          <button type="submit" className="btn btn-primary analyze-btn" disabled={isLoading}>
            <SparklesIcon />
            {isLoading ? 'Analyzing...' : 'Analyze Request'}
          </button>
        </div>
      </form>

      <div className="feature-pills" aria-label="What BriefReady extracts">
        <div className="feature-pill">
          <h3>Scope &amp; Gap Detection</h3>
          <p>Separates confirmed deliverables from vague assumptions and missing specs.</p>
        </div>
        <div className="feature-pill">
          <h3>Phrase-Level Evidence</h3>
          <p>Links every extracted requirement back to the client&apos;s exact words.</p>
        </div>
        <div className="feature-pill">
          <h3>Editable &amp; Ready to Share</h3>
          <p>Refine any section inline and copy individual blocks or the full brief.</p>
        </div>
      </div>
    </section>
  )
}
