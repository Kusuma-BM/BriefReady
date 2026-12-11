import { ArrowLeftIcon, BrandLogoIcon } from './Icons'

export function Header({ hasResult, onResetToInput }) {
  return (
    <header className="site-header">
      <div className="header-inner">
        <button
          type="button"
          className="brand-button"
          onClick={onResetToInput}
          title={hasResult ? 'Return to request input' : 'BriefReady'}
        >
          <span className="brand-mark">
            <BrandLogoIcon />
          </span>
          <span className="brand-text">
            <span className="brand-name">BriefReady</span>
            <span className="brand-tag">Brief Studio</span>
          </span>
        </button>

        <div className="header-actions">
          {hasResult && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onResetToInput}>
              <ArrowLeftIcon />
              New Request
            </button>
          )}
        </div>
      </div>
    </header>
  )
}
