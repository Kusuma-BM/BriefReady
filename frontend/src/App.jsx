import { useEffect, useRef, useState } from 'react'
import {
  analyzeRequestWithApi,
  clearStoredAuthToken,
  fetchCurrentUser,
  fetchRoleWorkspace,
  getStoredAuthToken,
  UnauthorizedError,
} from './api/briefApi'
import { LoginPage, RegisterPage } from './components/AuthPages'
import { CustomerWorkspace } from './components/CustomerWorkspace'
import { DeveloperWorkspace } from './components/DeveloperWorkspace'
import { Header } from './components/Header'
import { AlertIcon } from './components/Icons'
import { InputView } from './components/InputView'
import { ResultsDashboard } from './components/ResultsDashboard'
import { validateClientInput } from './utils/briefHelpers'
import './App.css'

function getWorkspacePathForRole(role) {
  return role === 'developer' ? '/developer' : '/customer'
}

function normalizePath(pathname) {
  if (!pathname || pathname === '/') return '/'
  return pathname.replace(/\/+$/, '') || '/'
}

function App() {
  const [currentPath, setCurrentPath] = useState(() => normalizePath(window.location.pathname))
  const [user, setUser] = useState(null)
  const [authChecking, setAuthChecking] = useState(() => Boolean(getStoredAuthToken()))
  const [workspaceNotice, setWorkspaceNotice] = useState('')

  const [rawInput, setRawInput] = useState('')
  const [outputLanguage, setOutputLanguage] = useState('auto')
  const [validationError, setValidationError] = useState('')
  const [analysisError, setAnalysisError] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [brief, setBrief] = useState(null)
  const inFlightRef = useRef(false)
  const abortControllerRef = useRef(null)

  function navigate(targetPath, replace = false) {
    const normalized = normalizePath(targetPath)
    if (normalizePath(window.location.pathname) !== normalized) {
      if (replace) {
        window.history.replaceState({}, '', normalized)
      } else {
        window.history.pushState({}, '', normalized)
      }
    }
    setCurrentPath(normalized)
  }

  // Sync browser back/forward navigation
  useEffect(() => {
    function handlePopState() {
      setCurrentPath(normalizePath(window.location.pathname))
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  // Restore persisted JWT session via GET /api/auth/me on initial mount
  useEffect(() => {
    let cancelled = false

    async function restoreSession() {
      if (!getStoredAuthToken()) {
        setAuthChecking(false)
        return
      }
      try {
        const profile = await fetchCurrentUser()
        if (!cancelled) {
          setUser(profile)
        }
      } catch {
        if (!cancelled) {
          clearStoredAuthToken()
          setUser(null)
        }
      } finally {
        if (!cancelled) {
          setAuthChecking(false)
        }
      }
    }

    restoreSession()
    return () => {
      cancelled = true
    }
  }, [])

  const effectivePath = (() => {
    if (authChecking) return currentPath
    if (!user) {
      return currentPath === '/register' ? '/register' : '/login'
    }
    if (currentPath === '/' || currentPath === '/login' || currentPath === '/register') {
      return getWorkspacePathForRole(user.role)
    }
    return currentPath
  })()

  // Sync browser URL bar with derived route guards without cascading setState
  useEffect(() => {
    if (authChecking) return
    if (normalizePath(window.location.pathname) !== effectivePath) {
      window.history.replaceState({}, '', effectivePath)
    }
  }, [authChecking, effectivePath])

  // Fetch backend role workspace verification when on the user's own workspace route
  useEffect(() => {
    if (authChecking || !user) return
    const expectedPath = getWorkspacePathForRole(user.role)
    if (effectivePath !== expectedPath) return

    let cancelled = false
    fetchRoleWorkspace(user.role)
      .then((res) => {
        if (!cancelled) {
          setWorkspaceNotice(res.message || '')
        }
      })
      .catch((err) => {
        if (cancelled) return
        if (err instanceof UnauthorizedError) {
          setUser(null)
          setBrief(null)
          navigate('/login', true)
        }
      })
    return () => {
      cancelled = true
    }
  }, [authChecking, effectivePath, user])

  function handleAuthSuccess(authenticatedUser) {
    setUser(authenticatedUser)
    setAnalysisError('')
    setValidationError('')
    setBrief(null)
    navigate(getWorkspacePathForRole(authenticatedUser.role), true)
  }

  function handleLogout() {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
      abortControllerRef.current = null
      inFlightRef.current = false
      setIsLoading(false)
    }
    clearStoredAuthToken()
    setUser(null)
    setBrief(null)
    setWorkspaceNotice('')
    setAnalysisError('')
    setValidationError('')
    navigate('/login', true)
  }

  function handleInputChange(nextValue) {
    setRawInput(nextValue)
    if (validationError) {
      setValidationError(validateClientInput(nextValue))
    }
    if (analysisError) {
      setAnalysisError('')
    }
  }

  function handleSelectExample(exampleText) {
    setRawInput(exampleText)
    setValidationError('')
    setAnalysisError('')
  }

  function handleClear() {
    setRawInput('')
    setValidationError('')
    setAnalysisError('')
  }

  async function handleAnalyze() {
    if (inFlightRef.current) {
      return
    }

    const errorMessage = validateClientInput(rawInput)
    if (errorMessage) {
      setValidationError(errorMessage)
      return
    }

    inFlightRef.current = true
    const controller = new AbortController()
    abortControllerRef.current = controller
    setValidationError('')
    setAnalysisError('')
    setIsLoading(true)

    try {
      const result = await analyzeRequestWithApi(rawInput.trim(), outputLanguage, controller.signal)
      setBrief(result)
    } catch (error) {
      if (error && error.name === 'AbortError') {
        return
      }
      if (error instanceof UnauthorizedError) {
        setUser(null)
        setBrief(null)
        navigate('/login', true)
        return
      }
      setAnalysisError(error.message || 'Unexpected error while analyzing client request.')
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null
      }
      inFlightRef.current = false
      setIsLoading(false)
    }
  }

  function handleBackToInput() {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
      abortControllerRef.current = null
      inFlightRef.current = false
      setIsLoading(false)
    }
    setBrief(null)
  }

  function renderMainContent() {
    if (authChecking) {
      return (
        <div className="auth-page">
          <div className="loading-panel" role="status">
            <div className="spinner" aria-hidden="true" />
            <div>
              <div className="loading-title">Verifying your session...</div>
              <div className="loading-subtitle">Checking saved credentials with BriefReady.</div>
            </div>
          </div>
        </div>
      )
    }

    if (!user) {
      if (effectivePath === '/register') {
        return (
          <RegisterPage
            onAuthSuccess={handleAuthSuccess}
            onNavigateLogin={() => navigate('/login')}
          />
        )
      }
      return (
        <LoginPage
          onAuthSuccess={handleAuthSuccess}
          onNavigateRegister={() => navigate('/register')}
        />
      )
    }

    const expectedPath = getWorkspacePathForRole(user.role)
    if (effectivePath !== expectedPath) {
      const targetLabel = user.role === 'developer' ? 'Developer Workspace' : 'Customer Workspace'
      return (
        <section className="auth-page" aria-labelledby="role-restricted-heading">
          <div className="auth-card">
            <div className="alert-banner" role="alert" style={{ marginTop: 0, marginBottom: 16 }}>
              <div className="alert-content">
                <AlertIcon />
                <div>
                  <strong id="role-restricted-heading">Access Restricted:</strong> Your account is signed
                  in as <strong>{user.role}</strong> and cannot access <code>{effectivePath}</code>.
                </div>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-primary auth-submit-btn"
              onClick={() => navigate(expectedPath, true)}
            >
              Go to {targetLabel}
            </button>
          </div>
        </section>
      )
    }

    const roleBanner = workspaceNotice ? (
      <div className="workspace-role-banner">
        <span className="count-badge badge-confirmed" style={{ textTransform: 'capitalize' }}>
          {user.role}
        </span>
        <span>{workspaceNotice}</span>
      </div>
    ) : null

    if (user.role === 'customer') {
      return (
        <>
          {roleBanner}
          <CustomerWorkspace onUnauthorized={handleLogout} />
        </>
      )
    }

    const quickAnalyzerSlot = brief ? (
      <ResultsDashboard
        brief={brief}
        onUpdateBrief={setBrief}
        onBackToInput={handleBackToInput}
        onUnauthorized={handleLogout}
      />
    ) : (
      <InputView
        rawInput={rawInput}
        outputLanguage={outputLanguage}
        onOutputLanguageChange={setOutputLanguage}
        onInputChange={handleInputChange}
        validationError={validationError}
        analysisError={analysisError}
        isLoading={isLoading}
        onAnalyze={handleAnalyze}
        onSelectExample={handleSelectExample}
        onClear={handleClear}
        onDismissError={() => setAnalysisError('')}
      />
    )

    return (
      <>
        {roleBanner}
        <DeveloperWorkspace
          onUnauthorized={handleLogout}
          quickAnalyzerSlot={quickAnalyzerSlot}
        />
      </>
    )
  }

  return (
    <div className="app-shell">
      <Header
        user={user}
        hasResult={Boolean(brief)}
        onResetToInput={handleBackToInput}
        onNavigate={(path) => navigate(path)}
        onLogout={handleLogout}
        currentPath={effectivePath}
      />

      <main className="main-content">{renderMainContent()}</main>
    </div>
  )
}

export default App
