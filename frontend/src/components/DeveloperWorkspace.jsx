import { useEffect, useState } from 'react'
import {
  acceptProjectRequest,
  fetchAvailableProjects,
  fetchMyProjects,
  fetchProjectDetail,
  mapAnalyzeResponse,
  runProjectAnalysis,
  saveProjectBrief,
  sendClarificationQuestions,
  UnauthorizedError,
  updateProjectStatus,
} from '../api/briefApi'
import {
  formatProjectDate,
  getStatusBadgeClass,
  OUTPUT_LANGUAGE_OPTIONS,
} from '../utils/briefHelpers'
import { AlertIcon, ArrowLeftIcon, PlusIcon, SparklesIcon } from './Icons'
import { ProjectDeliveriesPanel } from './ProjectDeliveriesPanel'
import { ProjectStatusStepper } from './ProjectStatusBadge'
import { ResultsDashboard } from './ResultsDashboard'

export function DeveloperWorkspace({ onUnauthorized, quickAnalyzerSlot }) {
  const [activeTab, setActiveTab] = useState('available')
  const [availableProjects, setAvailableProjects] = useState([])
  const [assignedProjects, setAssignedProjects] = useState([])
  const [selectedProject, setSelectedProject] = useState(null)
  const [mappedBrief, setMappedBrief] = useState(null)

  const [loadingLists, setLoadingLists] = useState(true)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [acceptingId, setAcceptingId] = useState(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [analysisLanguage, setAnalysisLanguage] = useState('auto')
  const [sendingQuestions, setSendingQuestions] = useState(false)
  const [savingBrief, setSavingBrief] = useState(false)
  const [updatingStatus, setUpdatingStatus] = useState(false)

  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  // Editable candidate questions prepared from AI analysis + custom additions
  const [questionDrafts, setQuestionDrafts] = useState([])

  function handleApiError(error, fallback) {
    if (error instanceof UnauthorizedError) {
      onUnauthorized()
      return
    }
    setErrorMessage(error?.message || fallback)
  }

  async function loadProjectLists() {
    setLoadingLists(true)
    setErrorMessage('')
    try {
      const [available, mine] = await Promise.all([
        fetchAvailableProjects(),
        fetchMyProjects(),
      ])
      setAvailableProjects(available)
      setAssignedProjects(mine)
    } catch (error) {
      handleApiError(error, 'Could not load project queues.')
    } finally {
      setLoadingLists(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    async function init() {
      try {
        const [available, mine] = await Promise.all([
          fetchAvailableProjects(),
          fetchMyProjects(),
        ])
        if (!cancelled) {
          setAvailableProjects(available)
          setAssignedProjects(mine)
        }
      } catch (error) {
        if (cancelled) return
        if (error instanceof UnauthorizedError) {
          onUnauthorized()
          return
        }
        setErrorMessage(error?.message || 'Could not load project queues.')
      } finally {
        if (!cancelled) {
          setLoadingLists(false)
        }
      }
    }
    init()
    return () => {
      cancelled = true
    }
  }, [onUnauthorized])

  function hydrateProjectState(detail) {
    setSelectedProject(detail)
    setAnalysisLanguage(detail.preferred_language || 'auto')
    if (detail.brief?.brief_data) {
      const mapped = mapAnalyzeResponse(detail.brief.brief_data, detail.description)
      setMappedBrief(mapped)
      setQuestionDrafts(
        (mapped.questions || []).map((q) => ({
          id: q.id,
          selected: true,
          question_text: q.question,
          reason: q.reason || '',
          priority: q.priority || 'medium',
        }))
      )
    } else {
      setMappedBrief(null)
      setQuestionDrafts([])
    }
  }

  async function handleAcceptProject(projectId) {
    setAcceptingId(projectId)
    setErrorMessage('')
    setSuccessMessage('')
    try {
      const accepted = await acceptProjectRequest(projectId)
      await loadProjectLists()
      setActiveTab('assigned')
      hydrateProjectState(accepted)
      setSuccessMessage('Project accepted and assigned to you.')
    } catch (error) {
      handleApiError(error, 'Could not accept project.')
      await loadProjectLists()
    } finally {
      setAcceptingId(null)
    }
  }

  async function handleOpenAssignedProject(projectId) {
    setLoadingDetail(true)
    setErrorMessage('')
    setSuccessMessage('')
    try {
      const detail = await fetchProjectDetail(projectId)
      hydrateProjectState(detail)
    } catch (error) {
      handleApiError(error, 'Could not open project.')
    } finally {
      setLoadingDetail(false)
    }
  }

  async function handleRunAnalysis() {
    if (!selectedProject) return
    setAnalyzing(true)
    setErrorMessage('')
    setSuccessMessage('')
    try {
      const updated = await runProjectAnalysis(selectedProject.id, analysisLanguage)
      hydrateProjectState(updated)
      setSuccessMessage('AI analysis completed and saved to PostgreSQL.')
      await loadProjectLists()
    } catch (error) {
      handleApiError(error, 'AI analysis failed.')
    } finally {
      setAnalyzing(false)
    }
  }

  async function handleSendQuestions() {
    if (!selectedProject) return
    const selected = questionDrafts
      .filter((q) => q.selected && q.question_text.trim().length >= 3)
      .map((q) => ({
        question_text: q.question_text.trim(),
        reason: q.reason.trim(),
        priority: q.priority || 'medium',
      }))

    if (selected.length === 0) {
      setErrorMessage('Select or write at least one question to send to the customer.')
      return
    }

    setSendingQuestions(true)
    setErrorMessage('')
    setSuccessMessage('')
    try {
      const updated = await sendClarificationQuestions(selectedProject.id, selected)
      hydrateProjectState(updated)
      setSuccessMessage(`Sent ${selected.length} clarification question(s) to the customer.`)
      await loadProjectLists()
    } catch (error) {
      handleApiError(error, 'Could not send clarification questions.')
    } finally {
      setSendingQuestions(false)
    }
  }

  async function handleSaveBrief(finalize) {
    if (!selectedProject || !mappedBrief) return
    setSavingBrief(true)
    setErrorMessage('')
    setSuccessMessage('')
    try {
      const updated = await saveProjectBrief(selectedProject.id, mappedBrief, finalize)
      hydrateProjectState(updated)
      setSuccessMessage(
        finalize
          ? 'Final project brief saved and sent to the customer for approval.'
          : 'Brief draft saved to PostgreSQL.'
      )
      await loadProjectLists()
    } catch (error) {
      handleApiError(error, 'Could not save project brief.')
    } finally {
      setSavingBrief(false)
    }
  }

  async function handleAdvanceStatus(nextStatus) {
    if (!selectedProject) return
    setUpdatingStatus(true)
    setErrorMessage('')
    setSuccessMessage('')
    try {
      const updated = await updateProjectStatus(selectedProject.id, nextStatus)
      hydrateProjectState(updated)
      setSuccessMessage(`Project status updated to "${updated.status}".`)
      await loadProjectLists()
    } catch (error) {
      handleApiError(error, 'Could not update project status.')
    } finally {
      setUpdatingStatus(false)
    }
  }

  function addCustomQuestionDraft() {
    setQuestionDrafts((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}`,
        selected: true,
        question_text: '',
        reason: '',
        priority: 'medium',
      },
    ])
  }

  if (loadingDetail) {
    return (
      <div className="loading-panel" role="status">
        <div className="spinner" aria-hidden="true" />
        <div>
          <div className="loading-title">Loading project workspace...</div>
        </div>
      </div>
    )
  }

  if (selectedProject) {
    const canEditBriefAndAnalyze =
      selectedProject.status === 'Assigned' || selectedProject.status === 'Clarification'
    const sentQuestions = selectedProject.clarification_questions || []

    return (
      <div className="workflow-container">
        <div className="workflow-top-bar">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setSelectedProject(null)
              setMappedBrief(null)
              setErrorMessage('')
              setSuccessMessage('')
            }}
          >
            <ArrowLeftIcon />
            Back to Developer Projects
          </button>

          <div className="workflow-top-actions">
            <span className={getStatusBadgeClass(selectedProject.status)}>{selectedProject.status}</span>
            {selectedProject.status === 'Brief Approved' && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={updatingStatus}
                onClick={() => handleAdvanceStatus('In Progress')}
              >
                {updatingStatus ? 'Updating...' : 'Start Work (In Progress)'}
              </button>
            )}
          </div>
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

        {selectedProject.brief?.customer_review_status === 'changes_requested' &&
          selectedProject.brief?.customer_feedback && (
            <div className="alert-banner" role="alert">
              <div className="alert-content">
                <AlertIcon />
                <div>
                  <strong>Customer Requested Changes:</strong>{' '}
                  {selectedProject.brief.customer_feedback}
                </div>
              </div>
            </div>
          )}

        <section className="card">
          <div className="card-header">
            <div>
              <h1 className="workflow-project-title">{selectedProject.title}</h1>
              <p className="workflow-meta-line">
                Customer: <strong>{selectedProject.customer_name}</strong> &middot; Submitted{' '}
                {formatProjectDate(selectedProject.created_at)} &middot; Preferred Language:{' '}
                <strong>
                  {selectedProject.preferred_language === 'auto'
                    ? 'Same as input'
                    : selectedProject.preferred_language}
                </strong>
              </p>
            </div>
          </div>

          <ProjectStatusStepper status={selectedProject.status} />

          <div className="original-description-box">
            <div className="evidence-quote-label">Customer&apos;s Original Request</div>
            <p className="workflow-description-text">{selectedProject.description}</p>
          </div>

          {canEditBriefAndAnalyze && (
            <div className="analyze-project-bar">
              <label className="output-lang-control" htmlFor="dev-analysis-lang">
                <span className="examples-label">Analysis Output Language:</span>
                <select
                  id="dev-analysis-lang"
                  className="lang-select"
                  value={analysisLanguage}
                  onChange={(e) => setAnalysisLanguage(e.target.value)}
                  disabled={analyzing}
                >
                  {OUTPUT_LANGUAGE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                className="btn btn-primary"
                disabled={analyzing}
                onClick={handleRunAnalysis}
              >
                <SparklesIcon />
                {analyzing
                  ? 'Running BriefReady AI...'
                  : mappedBrief
                    ? 'Re-run AI Analysis'
                    : 'Run BriefReady AI Analysis'}
              </button>
            </div>
          )}

          {analyzing && (
            <div className="loading-panel" role="status" style={{ marginTop: 14 }}>
              <div className="spinner" aria-hidden="true" />
              <div>
                <div className="loading-title">Running BriefReady AI analysis...</div>
                <div className="loading-subtitle">
                  Extracting confirmed requirements, unclear terms, contradictions, and questions.
                </div>
              </div>
            </div>
          )}
        </section>

        <ProjectDeliveriesPanel
          project={selectedProject}
          role="developer"
          onProjectUpdated={(updated) => {
            hydrateProjectState(updated)
            loadProjectLists()
          }}
          onUnauthorized={onUnauthorized}
          onNotify={(msg) => setSuccessMessage(msg)}
        />

        {(sentQuestions.length > 0 || (canEditBriefAndAnalyze && questionDrafts.length > 0)) && (
          <section className="card" aria-labelledby="dev-questions-heading">
            <div className="card-header">
              <div className="card-title-group">
                <h2 id="dev-questions-heading" className="card-title">
                  Clarification Questions Workflow
                </h2>
                <span className="count-badge">{sentQuestions.length} sent</span>
              </div>
            </div>

            {sentQuestions.length > 0 && (
              <div className="sent-questions-block">
                <h3 className="subsection-label">Sent to Customer &amp; Responses</h3>
                <div className="item-list">
                  {sentQuestions.map((q, index) => (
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
                      <div className="answer-readonly-box">
                        <strong>Customer Answer:</strong>{' '}
                        {q.answer_text ? (
                          <span>{q.answer_text}</span>
                        ) : (
                          <span className="muted-italic">Awaiting customer response</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {canEditBriefAndAnalyze && (
              <div className="prepare-questions-block">
                <div className="card-header" style={{ marginBottom: 10 }}>
                  <h3 className="subsection-label" style={{ margin: 0 }}>
                    Select &amp; Edit Questions to Send
                  </h3>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={addCustomQuestionDraft}
                  >
                    <PlusIcon />
                    Add Custom Question
                  </button>
                </div>

                {questionDrafts.length === 0 ? (
                  <p className="empty-state">
                    Run AI analysis above or click &ldquo;Add Custom Question&rdquo; to send clarification questions.
                  </p>
                ) : (
                  <div className="item-list">
                    {questionDrafts.map((draft, idx) => (
                      <div key={draft.id} className="draft-question-row">
                        <label className="draft-question-check">
                          <input
                            type="checkbox"
                            checked={draft.selected}
                            onChange={(e) =>
                              setQuestionDrafts((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, selected: e.target.checked } : item
                                )
                              )
                            }
                          />
                          <span>Include</span>
                        </label>
                        <div className="draft-question-fields">
                          <input
                            type="text"
                            className="text-input"
                            value={draft.question_text}
                            placeholder="Clarification question for customer"
                            onChange={(e) =>
                              setQuestionDrafts((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, question_text: e.target.value } : item
                                )
                              )
                            }
                          />
                          <div className="draft-question-meta">
                            <input
                              type="text"
                              className="text-input"
                              value={draft.reason}
                              placeholder="Reason / impact (optional)"
                              onChange={(e) =>
                                setQuestionDrafts((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, reason: e.target.value } : item
                                  )
                                )
                              }
                            />
                            <select
                              className="lang-select"
                              value={draft.priority}
                              onChange={(e) =>
                                setQuestionDrafts((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, priority: e.target.value } : item
                                  )
                                )
                              }
                            >
                              <option value="high">High</option>
                              <option value="medium">Medium</option>
                              <option value="low">Low</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {questionDrafts.length > 0 && (
                  <div className="workflow-actions-right" style={{ marginTop: 12 }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={sendingQuestions}
                      onClick={handleSendQuestions}
                    >
                      {sendingQuestions ? 'Sending...' : 'Send Selected Questions to Customer'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {mappedBrief && (
          <div className="workflow-brief-editor">
            <div className="card brief-save-bar">
              <div>
                <strong>Project Brief Editor</strong>
                <div className="toolbar-meta">
                  {canEditBriefAndAnalyze
                    ? 'Incorporate customer answers inline below, then save or finalize for customer approval.'
                    : `Brief locked (${selectedProject.status}).`}
                </div>
              </div>
              {canEditBriefAndAnalyze && (
                <div className="workflow-top-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={savingBrief}
                    onClick={() => handleSaveBrief(false)}
                  >
                    {savingBrief ? 'Saving...' : 'Save Draft'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={savingBrief}
                    onClick={() => handleSaveBrief(true)}
                  >
                    {savingBrief ? 'Finalizing...' : 'Finalize & Send to Customer'}
                  </button>
                </div>
              )}
            </div>

            <ResultsDashboard
              brief={mappedBrief}
              onUpdateBrief={setMappedBrief}
              readOnly={!canEditBriefAndAnalyze}
              onUnauthorized={onUnauthorized}
              metaNote={
                canEditBriefAndAnalyze
                  ? 'Click any requirement, deliverable, or overview item below to edit before finalizing'
                  : `Brief status: ${selectedProject.status}`
              }
            />
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="workflow-container">
      <div className="workflow-header-row">
        <div>
          <h1 className="workflow-heading">Developer Scoping Workspace</h1>
          <p className="workflow-subheading">
            Accept open client requests, run BriefReady AI analysis, clarify requirements, and finalize briefs.
          </p>
        </div>

        <div className="workspace-tabs" role="tablist" aria-label="Developer sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'available'}
            className={`tab-btn ${activeTab === 'available' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('available')}
          >
            Available Projects ({availableProjects.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'assigned'}
            className={`tab-btn ${activeTab === 'assigned' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('assigned')}
          >
            My Assigned ({assignedProjects.length})
          </button>
          {quickAnalyzerSlot && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'sandbox'}
              className={`tab-btn ${activeTab === 'sandbox' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('sandbox')}
            >
              Quick Analyzer
            </button>
          )}
        </div>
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

      {activeTab === 'sandbox' && quickAnalyzerSlot ? (
        quickAnalyzerSlot
      ) : loadingLists ? (
        <div className="loading-panel" role="status">
          <div className="spinner" aria-hidden="true" />
          <div>
            <div className="loading-title">Loading projects...</div>
          </div>
        </div>
      ) : activeTab === 'available' ? (
        availableProjects.length === 0 ? (
          <div className="card">
            <p className="empty-state">No unassigned Open projects right now.</p>
          </div>
        ) : (
          <div className="project-grid">
            {availableProjects.map((project) => (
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
                  <span>Customer: {project.customer_name}</span>
                  <span>Submitted {formatProjectDate(project.created_at)}</span>
                </div>

                <div className="project-card-footer">
                  <span className="validation-hint">Unassigned</span>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={acceptingId === project.id}
                    onClick={() => handleAcceptProject(project.id)}
                  >
                    {acceptingId === project.id ? 'Accepting...' : 'Accept Project'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )
      ) : assignedProjects.length === 0 ? (
        <div className="card">
          <p className="empty-state">
            You have not accepted any projects yet. Check &ldquo;Available Projects&rdquo; to accept one.
          </p>
        </div>
      ) : (
        <div className="project-grid">
          {assignedProjects.map((project) => (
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
                <span>Customer: {project.customer_name}</span>
                <span>Submitted {formatProjectDate(project.created_at)}</span>
              </div>

              <div className="project-card-footer">
                <div className="project-card-signals">
                  {project.latest_delivery_status === 'revisions_requested' &&
                    project.status === 'In Progress' && (
                      <span className="count-badge badge-unclear">Revisions Requested</span>
                    )}
                  {project.status === 'Delivered' && (
                    <span className="count-badge badge-confirmed">Awaiting Customer Acceptance</span>
                  )}
                  {project.customer_review_status === 'changes_requested' && (
                    <span className="count-badge badge-unclear">Brief Changes Requested</span>
                  )}
                  {project.has_brief && (
                    <span className="count-badge badge-confirmed">AI Brief Saved</span>
                  )}
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleOpenAssignedProject(project.id)}
                >
                  Open Workspace
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
