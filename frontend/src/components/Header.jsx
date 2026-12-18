import { ArrowLeftIcon, BrandLogoIcon } from './Icons'

export function Header({
  user,
  hasResult,
  onResetToInput,
  onNavigate,
  onLogout,
  currentPath,
}) {
  const roleLabel = user?.role === 'developer' ? 'Developer' : 'Customer'
  const homePath = user ? (user.role === 'developer' ? '/developer' : '/customer') : '/login'

  return (
    <header className="site-header">
      <div className="header-inner">
        <button
          type="button"
          className="brand-button"
          onClick={() => {
            if (user) {
              onResetToInput()
              onNavigate(homePath)
            } else {
              onNavigate('/login')
            }
          }}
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
          {user ? (
            <>
              <div className="user-pill" title={user.email}>
                <span className="user-pill-name">{user.name}</span>
                <span className="count-badge badge-confirmed" style={{ textTransform: 'capitalize' }}>
                  {roleLabel}
                </span>
              </div>
              {hasResult && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={onResetToInput}>
                  <ArrowLeftIcon />
                  New Request
                </button>
              )}
              <button type="button" className="btn btn-ghost btn-sm" onClick={onLogout}>
                Log Out
              </button>
            </>
          ) : (
            <>
              {currentPath !== '/login' && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onNavigate('/login')}
                >
                  Sign In
                </button>
              )}
              {currentPath !== '/register' && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onNavigate('/register')}
                >
                  Create Account
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </header>
  )
}
