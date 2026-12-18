import { useState } from 'react'
import { loginUser, registerUser } from '../api/briefApi'
import { AlertIcon, SparklesIcon } from './Icons'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const DEMO_ACCOUNTS = {
  customer: {
    email: 'demo.customer@briefready.app',
    password: 'BriefReady@Demo2026',
  },
  developer: {
    email: 'demo.developer@briefready.app',
    password: 'BriefReady@Demo2026',
  },
}

export function LoginPage({ onAuthSuccess, onNavigateRegister }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  function handleFillDemo(role) {
    const account = DEMO_ACCOUNTS[role]
    if (!account) return
    setEmail(account.email)
    setPassword(account.password)
    if (error) setError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const trimmedEmail = email.trim().toLowerCase()
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError('Please enter a valid email address.')
      return
    }
    if (!password) {
      setError('Please enter your password.')
      return
    }

    setError('')
    setIsSubmitting(true)
    try {
      const authData = await loginUser({ email: trimmedEmail, password })
      onAuthSuccess(authData.user)
    } catch (err) {
      setError(err.message || 'Unable to log in. Please check your credentials.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="auth-page" aria-labelledby="login-heading">
      <div className="auth-card">
        <div className="hero-eyebrow" style={{ marginBottom: 10 }}>
          <SparklesIcon />
          Welcome Back
        </div>
        <h1 id="login-heading" className="auth-title">
          Sign in to BriefReady
        </h1>
        <p className="auth-subtitle">
          Access your Customer or Developer workspace to scope, review, and export project briefs.
        </p>

        <div
          style={{
            marginBottom: 18,
            padding: '12px 14px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-subtle)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div
            style={{
              fontSize: 12.5,
              fontWeight: 700,
              color: 'var(--text-secondary)',
              marginBottom: 8,
            }}
          >
            Try BriefReady Demo
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={isSubmitting}
              onClick={() => handleFillDemo('customer')}
            >
              Try Customer Demo
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={isSubmitting}
              onClick={() => handleFillDemo('developer')}
            >
              Try Developer Demo
            </button>
          </div>
        </div>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <label className="field-label" htmlFor="login-email">
            Email Address
            <input
              id="login-email"
              type="email"
              className="text-input"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                if (error) setError('')
              }}
              autoComplete="email"
              disabled={isSubmitting}
              required
            />
          </label>

          <label className="field-label" htmlFor="login-password">
            Password
            <input
              id="login-password"
              type="password"
              className="text-input"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                if (error) setError('')
              }}
              autoComplete="current-password"
              disabled={isSubmitting}
              required
            />
          </label>

          {error && (
            <div className="alert-banner" role="alert" style={{ marginTop: 4 }}>
              <div className="alert-content">
                <AlertIcon />
                <span>{error}</span>
              </div>
            </div>
          )}

          <button type="submit" className="btn btn-primary auth-submit-btn" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="auth-switch-row">
          <span>Don&apos;t have an account?</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onNavigateRegister}
            disabled={isSubmitting}
          >
            Create an account
          </button>
        </div>
      </div>
    </section>
  )
}

export function RegisterPage({ onAuthSuccess, onNavigateLogin }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('customer')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    const trimmedName = name.trim()
    const trimmedEmail = email.trim().toLowerCase()

    if (trimmedName.length < 2) {
      setError('Name must be at least 2 characters long.')
      return
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError('Please enter a valid email address.')
      return
    }
    if (!password || password.length < 8) {
      setError('Password must be at least 8 characters long.')
      return
    }

    setError('')
    setIsSubmitting(true)
    try {
      const authData = await registerUser({
        name: trimmedName,
        email: trimmedEmail,
        password,
        role,
      })
      onAuthSuccess(authData.user)
    } catch (err) {
      setError(err.message || 'Registration failed. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="auth-page" aria-labelledby="register-heading">
      <div className="auth-card">
        <div className="hero-eyebrow" style={{ marginBottom: 10 }}>
          <SparklesIcon />
          Create Account
        </div>
        <h1 id="register-heading" className="auth-title">
          Join BriefReady
        </h1>
        <p className="auth-subtitle">
          Choose your role to get started with structured project brief generation.
        </p>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="field-label">
            Account Role
            <div className="role-selector" role="radiogroup" aria-label="Account Role">
              <button
                type="button"
                role="radio"
                aria-checked={role === 'customer'}
                className={`role-option ${role === 'customer' ? 'is-selected' : ''}`}
                onClick={() => setRole('customer')}
                disabled={isSubmitting}
              >
                <strong>Customer</strong>
                <span>Describe projects &amp; clarify requirements</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={role === 'developer'}
                className={`role-option ${role === 'developer' ? 'is-selected' : ''}`}
                onClick={() => setRole('developer')}
                disabled={isSubmitting}
              >
                <strong>Developer</strong>
                <span>Scope requests, spot risks &amp; export briefs</span>
              </button>
            </div>
          </div>

          <label className="field-label" htmlFor="register-name">
            Full Name
            <input
              id="register-name"
              type="text"
              className="text-input"
              placeholder="Alex Rivera"
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                if (error) setError('')
              }}
              autoComplete="name"
              disabled={isSubmitting}
              required
            />
          </label>

          <label className="field-label" htmlFor="register-email">
            Email Address
            <input
              id="register-email"
              type="email"
              className="text-input"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                if (error) setError('')
              }}
              autoComplete="email"
              disabled={isSubmitting}
              required
            />
          </label>

          <label className="field-label" htmlFor="register-password">
            Password (minimum 8 characters)
            <input
              id="register-password"
              type="password"
              className="text-input"
              placeholder="Create a strong password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                if (error) setError('')
              }}
              autoComplete="new-password"
              disabled={isSubmitting}
              required
            />
          </label>

          {error && (
            <div className="alert-banner" role="alert" style={{ marginTop: 4 }}>
              <div className="alert-content">
                <AlertIcon />
                <span>{error}</span>
              </div>
            </div>
          )}

          <button type="submit" className="btn btn-primary auth-submit-btn" disabled={isSubmitting}>
            {isSubmitting ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <div className="auth-switch-row">
          <span>Already have an account?</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onNavigateLogin}
            disabled={isSubmitting}
          >
            Sign in
          </button>
        </div>
      </div>
    </section>
  )
}
