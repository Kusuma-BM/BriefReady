import { useEffect, useState } from 'react'
import {
  createProjectRequest,
  fetchMyProjects,
  fetchProjectDetail,
  mapAnalyzeResponse,
  reviewProjectBrief,
  submitQuestionAnswers,
  UnauthorizedError,
} from '../api/briefApi'
import {
  detectInputLanguagePreview,
  formatProjectDate,
  getStatusBadgeClass,
  MAX_INPUT_CHARS,
  MIN_INPUT_CHARS,
  OUTPUT_LANGUAGE_OPTIONS,
  validateClientInput,
} from '../utils/briefHelpers'
import { AlertIcon, ArrowLeftIcon, PlusIcon } from './Icons'
import { ProjectDeliveriesPanel } from './ProjectDeliveriesPanel'
import { ProjectStatusStepper } from './ProjectStatusBadge'
import { ResultsDashboard } from './ResultsDashboard'

export function CustomerWorkspace({ onUnauthorized }) {
  const [projects, setProjects] = useState([])
  const [selectedProject, setSelectedProject] = useState(null)
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [loadingList, setLoadingList] = useState(true)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  // Submission form state
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [preferredLanguage, setPreferredLanguage] = useState('auto')
  const [formError, setFormError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Clarification answers state
  const [answerDrafts, setAnswerDrafts] = useState({})
  const [submittingAnswers, setSubmittingAnswers] = useState(false)

  // Brief review state
  const [reviewComment, setReviewComment] = useState('')
  const [showChangeForm, setShowChangeForm] = useState(false)
  const [submittingReview, setSubmittingReview] = useState(false)

  function handleApiError(error, fallback) {
    if (error instanceof UnauthorizedError) {
      onUnauthorized()
      return
    }
    setErrorMessage(error?.message || fallback)
  }

  async function loadProjects() {
    setLoadingList(true)
    setErrorMessage('')
    try {
      const items = await fetchMyProjects()
      setProjects(items)
    } catch (error) {
      handleApiError(error, 'Could not load your submitted projects.')
    } finally {
      setLoadingList(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    async function init() {
      try {
        const items = await fetchMyProjects()
        if (!cancelled) {
          setProjects(items)
        }
      } catch (error) {
        if (cancelled) return
        if (error instanceof UnauthorizedError) {
          onUnauthorized()
          return
        }
        setErrorMessage(error?.message || 'Could not load your submitted projects.')
      } finally {
        if (!cancelled) {
          setLoadingList(false)
        }
      }
    }
    init()
    return () => {
      cancelled = true
    }
  }, [onUnauthorized])

  function hydrateAnswerDrafts(detail) {
    const next = {}
    for (const q of detail.clarification_questions || []) {
      next[q.id] = q.answer_text || ''
    }
    setAnswerDrafts(next)
  }

  async function handleOpenProject(projectId) {
    setLoadingDetail(true)
    setErrorMessage('')
    setSuccessMessage('')
    setShowChangeForm(false)
    setReviewComment('')
    try {
      const detail = await fetchProjectDetail(projectId)
      setSelectedProject(detail)
      hydrateAnswerDrafts(detail)
    } catch (error) {
      handleApiError(error, 'Could not load project details.')
    } finally {
      setLoadingDetail(false)
    }
  }

  async function handleCreateSubmit(event) {
    event.preventDefault()
    setFormError('')
    setErrorMessage('')
    setSuccessMessage('')

    const cleanTitle = title.trim()
    if (cleanTitle.length < 3) {
      setFormError('Project title must be at least 3 characters long.')
      return
    }

    const descriptionError = validateClientInput(description)
    if (descriptionError) {
      setFormError(descriptionError)
      return
    }

    setIsSubmitting(true)
    try {
      const created = await createProjectRequest({
        title: cleanTitle,
        description: description.trim(),
        preferredLanguage,
      })
      setTitle('')
      setDescription('')
      setPreferredLanguage('auto')
      setShowCreateForm(false)
      setSuccessMessage('Project request submitted and saved.')
      await loadProjects()
      setSelectedProject(created)
      hydrateAnswerDrafts(created)
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        onUnauthorized()
        return
      }
      setFormError(error?.message || 'Could not submit project request.')
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleSubmitAnswers(event) {
    event.preventDefault()
    if (!selectedProject) return
    setErrorMessage('')
    setSuccessMessage('')

    const answersPayload = (selectedProject.clarification_questions || [])
      .map((q) => ({
        question_id: q.id,
        answer_text: (answerDrafts[q.id] || '').trim(),
      }))
      .filter((item) => item.answer_text.length > 0)

    if (answersPayload.length === 0) {
      setErrorMessage('Please enter an answer for at least one question before submitting.')
      return
    }

    setSubmittingAnswers(true)
    try {
      const updated = await submitQuestionAnswers(selectedProject.id, answersPayload)
      setSelectedProject(updated)
      hydrateAnswerDrafts(updated)
      setSuccessMessage('Your clarification answers have been saved.')
      await loadProjects()
    } catch (error) {
      handleApiError(error, 'Could not submit answers.')
    } finally {
      setSubmittingAnswers(false)
    }
  }

  async function handleBriefReview(decision) {
    if (!selectedProject) return
    setErrorMessage('')
    setSuccessMessage('')

    if (decision === 'request_changes' && !reviewComment.trim()) {
      setErrorMessage('Please describe the changes you would like before submitting.')
      return
    }

    setSubmittingReview(true)
    try {
      const updated = await reviewProjectBrief(selectedProject.id, {
        decision,
        comment: reviewComment.trim(),
      })
      setSelectedProject(updated)
      setShowChangeForm(false)
      setReviewComment('')
      setSuccessMessage(
        decision === 'approve'
          ? 'Project brief approved. Your developer can now begin work.'
          : 'Change request sent to your developer.'
      )
      await loadProjects()
    } catch (error) {
      handleApiError(error, 'Could not submit brief review.')
    } finally {
      setSubmittingReview(false)
    }
  }

  const detectedPreview = detectInputLanguagePreview(description)

  if (loadingDetail) {
    return (
      <div className="loading-panel" role="status">
        <div className="spinner" aria-hidden="true" />
        <div>
          <div className="loading-title">Loading project details...</div>
          <div className="loading-subtitle">Fetching latest status, questions, and project brief.</div>
        </div>
      </div>
    )
  }

  if (selectedProject) {
    let mappedBrief = null
    if (selectedProject.brief?.brief_data) {
      try {
        mappedBrief = mapAnalyzeResponse(
          selectedProject.brief.brief_data,
          selectedProject.description
        )
      } catch {
        mappedBrief = null
      }
    }

    const questions = selectedProject.clarification_questions || []
    const canAnswerQuestions = selectedProject.status === 'Clarification' && questions.length > 0
    const canReviewBrief =
      selectedProject.status === 'Clarification' && Boolean(selectedProject.brief?.is_finalized)

    return (
      <div className="workflow-container">
        <div className="workflow-top-bar">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setSelectedProject(null)
              setSuccessMessage('')
              setErrorMessage('')
            }}
          >
            <ArrowLeftIcon />
            Back to My Projects
          </button>
          <span className={getStatusBadgeClass(selectedProject.status)}>{selectedProject.status}</span>
        </div>

        {errorMessage && (
          <div className="alert-banner" role="alert">
            <div className="alert-content">
              <AlertIcon />
              <div>{errorMessage}</div>
            </div>
          </div>
        )}

        {successMessage && (
          <div className="success-banner" role="status">
            {successMessage}
          </div>
        )}

        <section className="card">
          <div className="card-header">
            <div>
              <h1 className="workflow-project-title">{selectedProject.title}</h1>
              <p className="workflow-meta-line">
                Submitted {formatProjectDate(selectedProject.created_at)} &middot; Preferred Language:{' '}
                <strong>
                  {selectedProject.preferred_language === 'auto'
                    ? 'Same as input'
                    : selectedProject.preferred_language}
                </strong>
                {' · '}
                {selectedProject.developer_name
                  ? `Assigned Developer: ${selectedProject.developer_name}`
                  : 'Waiting for a developer to accept'}
              </p>
            </div>
          </div>

          <ProjectStatusStepper status={selectedProject.status} />

          <div className="original-description-box">
            <div className="evidence-quote-label">Submitted Project Description</div>
            <p className="workflow-description-text">{selectedProject.description}</p>
          </div>
        </section>

        <ProjectDeliveriesPanel
          project={selectedProject}
          role="customer"
          onProjectUpdated={(updated) => {
            setSelectedProject(updated)
            hydrateAnswerDrafts(updated)
            loadProjects()
          }}
          onUnauthorized={onUnauthorized}
          onNotify={(msg) => setSuccessMessage(msg)}
        />

        {questions.length > 0 && (
          <section className="card" aria-labelledby="customer-questions-heading">
            <div className="card-header">
              <div className="card-title-group">
                <h2 id="customer-questions-heading" className="card-title">
                  Clarification Questions from Developer
                </h2>
                <span className="count-badge">{questions.length}</span>
              </div>
            </div>

            <form onSubmit={handleSubmitAnswers} className="item-list">
              {questions.map((q, index) => (
                <div key={q.id} className="workflow-question-card">
                  <div className="workflow-question-head">
                    <span className="question-num">{index + 1}</span>
                    <div className="question-body">
                      <p className="question-text">{q.question_text}</p>
                      {q.reason && <p className="question-reason">{q.reason}</p>}
                    </div>
                    <span className={`priority-pill priority-${q.priority || 'medium'}`}>
                      {q.priority || 'medium'}
                    </span>
                  </div>

                  {canAnswerQuestions ? (
                    <label className="field-label" style={{ marginTop: 10 }}>
                      Your Answer
                      <textarea
                        className="text-area-sm"
                        value={answerDrafts[q.id] ?? ''}
                        onChange={(e) =>
                          setAnswerDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        placeholder="Write your clarification answer here..."
                        disabled={submittingAnswers}
                      />
                    </label>
                  ) : (
                    <div className="answer-readonly-box">
                      <strong>Your Answer:</strong>{' '}
                      {q.answer_text ? q.answer_text : 'No answer provided yet.'}
                    </div>
                  )}
                </div>
              ))}

              {canAnswerQuestions && (
                <div className="workflow-actions-right">
                  <button type="submit" className="btn btn-primary" disabled={submittingAnswers}>
                    {submittingAnswers ? 'Saving Answers...' : 'Submit Answers'}
                  </button>
                </div>
              )}
            </form>
          </section>
        )}

        {selectedProject.brief && mappedBrief ? (
          <section className="workflow-brief-review-section">
            <div className="card" style={{ marginBottom: 16 }}>
              <div className="card-header">
                <div className="card-title-group">
                  <h2 className="card-title">Project Brief Review</h2>
                  <span
                    className={`count-badge ${
                      selectedProject.brief.customer_review_status === 'approved'
                        ? 'badge-confirmed'
                        : selectedProject.brief.customer_review_status === 'changes_requested'
                          ? 'badge-unclear'
                          : ''
                    }`}
                  >
                    {selectedProject.brief.customer_review_status === 'approved'
                      ? 'Approved'
                      : selectedProject.brief.customer_review_status === 'changes_requested'
                        ? 'Changes Requested'
                        : 'Pending Your Review'}
                  </span>
                </div>
              </div>

              {selectedProject.brief.customer_feedback && (
                <div className="feedback-note-box">
                  <strong>Latest Review Comment:</strong> {selectedProject.brief.customer_feedback}
                </div>
              )}

              {canReviewBrief && (
                <div className="review-decision-bar">
                  <div className="review-decision-buttons">
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={submittingReview}
                      onClick={() => handleBriefReview('approve')}
                    >
                      {submittingReview ? 'Submitting...' : 'Approve Brief'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={submittingReview}
                      onClick={() => setShowChangeForm((prev) => !prev)}
                    >
                      {showChangeForm ? 'Cancel Change Request' : 'Request Changes'}
                    </button>
                  </div>

                  {showChangeForm && (
                    <div className="edit-form" style={{ marginTop: 12 }}>
                      <label className="field-label">
                        Describe the changes needed
                        <textarea
                          className="text-area-sm"
                          value={reviewComment}
                          onChange={(e) => setReviewComment(e.target.value)}
                          placeholder="Specify which requirements, deliverables, or timeline details need updating..."
                          disabled={submittingReview}
                        />
                      </label>
                      <div className="edit-form-actions">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={submittingReview}
                          onClick={() => handleBriefReview('request_changes')}
                        >
                          {submittingReview ? 'Sending...' : 'Send Change Request'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <ResultsDashboard
              brief={mappedBrief}
              readOnly
              onUnauthorized={onUnauthorized}
              metaNote="Finalized project brief · Read-only customer review"
            />
          </section>
        ) : (
          <section className="card">
            <p className="empty-state">
              {selectedProject.status === 'Open'
                ? 'Your project is open and waiting for a developer to accept it.'
                : 'Your developer is currently reviewing the project and preparing the structured brief.'}
            </p>
          </section>
        )}
      </div>
    )
  }

  return (
    <div className="workflow-container">
      <div className="workflow-header-row">
        <div>
          <h1 className="workflow-heading">Customer Projects</h1>
          <p className="workflow-subheading">
            Submit project requests, answer developer clarification questions, and approve finalized briefs.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setShowCreateForm((prev) => !prev)
            setFormError('')
          }}
        >
          <PlusIcon />
          {showCreateForm ? 'Close Form' : 'New Project Request'}
        </button>
      </div>

      {errorMessage && (
        <div className="alert-banner" role="alert">
          <div className="alert-content">
            <AlertIcon />
            <div>{errorMessage}</div>
          </div>
        </div>
      )}

      {successMessage && (
        <div className="success-banner" role="status">
          {successMessage}
        </div>
      )}

      {showCreateForm && (
        <form className="card workflow-form-card" onSubmit={handleCreateSubmit} noValidate>
          <h2 className="card-title" style={{ marginBottom: 14 }}>
            Submit a New Project Request
          </h2>

          <div className="auth-form">
            <label className="field-label">
              Project Title
              <input
                type="text"
                className="text-input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Bakery Online Ordering Website"
                maxLength={200}
                disabled={isSubmitting}
                required
              />
            </label>

            <label className="field-label">
              Detailed Project Description
              <textarea
                className="requirements-textarea"
                style={{ minHeight: 170 }}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe goals, key features, users, timeline, integrations, and constraints in English, Kannada, Hindi, Telugu, or Tamil..."
                disabled={isSubmitting}
                required
              />
            </label>

            <div className="input-meta-row" style={{ marginTop: 0 }}>
              <span className="validation-hint">
                Minimum {MIN_INPUT_CHARS} characters recommended.
                {detectedPreview ? ` Detected: ${detectedPreview.detectedLanguage}` : ''}
              </span>
              <span className="char-counter">
                {description.length.toLocaleString()} / {MAX_INPUT_CHARS.toLocaleString()} chars
              </span>
            </div>

            <label className="field-label" htmlFor="customer-preferred-lang">
              Preferred Language
              <select
                id="customer-preferred-lang"
                className="lang-select"
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value)}
                disabled={isSubmitting}
              >
                {OUTPUT_LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            {formError && (
              <div className="alert-banner" role="alert" style={{ marginTop: 0 }}>
                <div className="alert-content">
                  <AlertIcon />
                  <div>{formError}</div>
                </div>
              </div>
            )}

            <div className="workflow-actions-right">
              <button
                type="button"
                className="btn btn-ghost"
                disabled={isSubmitting}
                onClick={() => setShowCreateForm(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
                {isSubmitting ? 'Submitting...' : 'Submit Project Request'}
              </button>
            </div>
          </div>
        </form>
      )}

      {loadingList ? (
        <div className="loading-panel" role="status">
          <div className="spinner" aria-hidden="true" />
          <div>
            <div className="loading-title">Loading your projects...</div>
          </div>
        </div>
      ) : projects.length === 0 ? (
        <div className="card">
          <p className="empty-state">
            You have not submitted any project requests yet. Click &ldquo;New Project Request&rdquo; above to get started.
          </p>
        </div>
      ) : (
        <div className="project-grid">
          {projects.map((project) => (
            <article key={project.id} className="card project-card">
              <div className="project-card-top">
                <span className={getStatusBadgeClass(project.status)}>{project.status}</span>
                <span className="project-lang-tag">
                  {project.preferred_language === 'auto' ? 'Auto' : project.preferred_language}
                </span>
              </div>

              <h2 className="project-card-title">{project.title}</h2>
              <p className="project-card-desc">{project.description}</p>

              <div className="project-card-meta">
                <span>Submitted {formatProjectDate(project.created_at)}</span>
                <span>
                  {project.developer_name
                    ? `Developer: ${project.developer_name}`
                    : 'Unassigned'}
                </span>
              </div>

              <div className="project-card-footer">
                <div className="project-card-signals">
                  {project.unanswered_question_count > 0 && (
                    <span className="count-badge badge-unclear">
                      {project.unanswered_question_count} question
                      {project.unanswered_question_count > 1 ? 's' : ''} to answer
                    </span>
                  )}
                  {project.is_brief_finalized && project.status === 'Clarification' && (
                    <span className="count-badge badge-confirmed">Brief Ready for Review</span>
                  )}
                  {project.status === 'Delivered' && (
                    <span className="count-badge badge-confirmed">Delivery Ready for Review</span>
                  )}
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleOpenProject(project.id)}
                >
                  Open Project
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
