import { useRef, useState } from 'react'
import {
  fetchDeliveryFileDownloadUrl,
  reviewProjectDelivery,
  submitProjectDelivery,
  UnauthorizedError,
} from '../api/briefApi'
import {
  DELIVERY_FILE_ACCEPT,
  formatFileSize,
  formatProjectDate,
  MAX_DELIVERY_FILE_BYTES,
  MAX_DELIVERY_FILES,
  MAX_DELIVERY_TOTAL_BYTES,
} from '../utils/briefHelpers'
import { AlertIcon, DownloadIcon, TrashIcon } from './Icons'

function getReviewBadge(reviewStatus) {
  if (reviewStatus === 'accepted') {
    return { label: 'Accepted', className: 'count-badge badge-confirmed' }
  }
  if (reviewStatus === 'revisions_requested') {
    return { label: 'Revisions Requested', className: 'count-badge badge-unclear' }
  }
  return { label: 'Pending Review', className: 'count-badge' }
}

export function ProjectDeliveriesPanel({
  project,
  role,
  onProjectUpdated,
  onUnauthorized,
  onNotify,
}) {
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [githubUrl, setGithubUrl] = useState('')
  const [liveUrl, setLiveUrl] = useState('')
  const [selectedFiles, setSelectedFiles] = useState([])
  const [submitting, setSubmitting] = useState(false)
  const [localError, setLocalError] = useState('')
  const fileInputRef = useRef(null)

  const [downloadingFileId, setDownloadingFileId] = useState(null)
  const [reviewingDeliveryId, setReviewingDeliveryId] = useState(null)
  const [showRevisionFormId, setShowRevisionFormId] = useState(null)
  const [revisionComment, setRevisionComment] = useState('')

  const deliveries = project.deliveries || []
  const latestDelivery = deliveries[0] || null
  const isDeveloper = role === 'developer'
  const isCustomer = role === 'customer'
  const canSubmitDelivery = isDeveloper && project.status === 'In Progress'

  const totalSelectedBytes = selectedFiles.reduce((acc, f) => acc + (f.size || 0), 0)

  function handleFileSelection(event) {
    setLocalError('')
    const incoming = Array.from(event.target.files || [])
    if (incoming.length === 0) return

    const merged = [...selectedFiles, ...incoming]
    if (merged.length > MAX_DELIVERY_FILES) {
      setLocalError(`You can upload up to ${MAX_DELIVERY_FILES} files per delivery.`)
      return
    }

    for (const file of incoming) {
      if (file.size === 0) {
        setLocalError(`File "${file.name}" is empty (0 bytes).`)
        return
      }
      if (file.size > MAX_DELIVERY_FILE_BYTES) {
        setLocalError(
          `File "${file.name}" exceeds the ${formatFileSize(MAX_DELIVERY_FILE_BYTES)} per-file limit.`
        )
        return
      }
    }

    const totalSize = merged.reduce((sum, f) => sum + (f.size || 0), 0)
    if (totalSize > MAX_DELIVERY_TOTAL_BYTES) {
      setLocalError(
        `Combined files exceed the ${formatFileSize(MAX_DELIVERY_TOTAL_BYTES)} total upload limit.`
      )
      return
    }

    setSelectedFiles(merged)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  function removeSelectedFile(indexToRemove) {
    setLocalError('')
    setSelectedFiles((prev) => prev.filter((_, idx) => idx !== indexToRemove))
  }

  async function handleSubmitWork(event) {
    event.preventDefault()
    setLocalError('')

    const cleanTitle = title.trim()
    const cleanMessage = message.trim()
    if (cleanTitle.length < 3) {
      setLocalError('Delivery title must be at least 3 characters long.')
      return
    }
    if (cleanMessage.length < 10) {
      setLocalError('Delivery message must describe the completed work (at least 10 characters).')
      return
    }
    if (selectedFiles.length === 0) {
      setLocalError('Please attach at least one deliverable file.')
      return
    }

    setSubmitting(true)
    try {
      const updated = await submitProjectDelivery(project.id, {
        title: cleanTitle,
        message: cleanMessage,
        githubUrl,
        liveUrl,
        files: selectedFiles,
      })
      setTitle('')
      setMessage('')
      setGithubUrl('')
      setLiveUrl('')
      setSelectedFiles([])
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
      onProjectUpdated(updated)
      onNotify?.('Work delivered and submitted for customer review.')
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        onUnauthorized()
        return
      }
      setLocalError(error?.message || 'Could not submit work delivery.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDownloadFile(deliveryId, fileRecord) {
    setLocalError('')
    setDownloadingFileId(fileRecord.id)
    try {
      const { download_url, original_filename } = await fetchDeliveryFileDownloadUrl(
        project.id,
        deliveryId,
        fileRecord.id
      )
      const anchor = document.createElement('a')
      anchor.href = download_url
      anchor.target = '_blank'
      anchor.rel = 'noopener noreferrer'
      anchor.download = original_filename || fileRecord.original_filename
      document.body.appendChild(anchor)
      anchor.click()
      document.body.removeChild(anchor)
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        onUnauthorized()
        return
      }
      setLocalError(error?.message || 'Could not generate secure download link.')
    } finally {
      setDownloadingFileId(null)
    }
  }

  async function handleDeliveryReview(deliveryId, decision) {
    setLocalError('')
    if (decision === 'request_revisions' && !revisionComment.trim()) {
      setLocalError('Please enter a comment explaining what revisions are required.')
      return
    }

    setReviewingDeliveryId(deliveryId)
    try {
      const updated = await reviewProjectDelivery(project.id, deliveryId, {
        decision,
        comment: revisionComment.trim(),
      })
      setShowRevisionFormId(null)
      setRevisionComment('')
      onProjectUpdated(updated)
      onNotify?.(
        decision === 'accept'
          ? 'Delivery accepted! This project is now marked Completed.'
          : 'Revision request sent to the developer. Project returned to In Progress.'
      )
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        onUnauthorized()
        return
      }
      setLocalError(error?.message || 'Could not submit delivery review.')
    } finally {
      setReviewingDeliveryId(null)
    }
  }

  const shouldRenderSection =
    canSubmitDelivery ||
    deliveries.length > 0 ||
    project.status === 'Delivered' ||
    project.status === 'Completed'

  if (!shouldRenderSection) {
    return null
  }

  return (
    <section className="card" aria-labelledby="deliveries-panel-heading">
      <div className="card-header">
        <div className="card-title-group">
          <h2 id="deliveries-panel-heading" className="card-title">
            Work Deliveries &amp; Review
          </h2>
          <span className="count-badge">{deliveries.length} submitted</span>
        </div>
      </div>

      {localError && (
        <div className="alert-banner" role="alert" style={{ marginTop: 0, marginBottom: 14 }}>
          <div className="alert-content">
            <AlertIcon />
            <div>{localError}</div>
          </div>
        </div>
      )}

      {isDeveloper &&
        project.status === 'In Progress' &&
        latestDelivery?.review_status === 'revisions_requested' &&
        latestDelivery?.revision_comment && (
          <div className="alert-banner" role="alert" style={{ marginTop: 0, marginBottom: 16 }}>
            <div className="alert-content">
              <AlertIcon />
              <div>
                <strong>Customer Requested Revisions (Delivery #{latestDelivery.version_number}):</strong>{' '}
                {latestDelivery.revision_comment}
              </div>
            </div>
          </div>
        )}

      {isDeveloper && project.status === 'Delivered' && (
        <div className="feedback-note-box" style={{ marginBottom: 16 }}>
          <strong>Awaiting Customer Acceptance:</strong> Your latest delivery has been uploaded. The project
          will transition to <strong>Completed</strong> once the customer accepts it (or return to{' '}
          <strong>In Progress</strong> if revisions are requested).
        </div>
      )}

      {canSubmitDelivery && (
        <form className="delivery-submit-form" onSubmit={handleSubmitWork} noValidate>
          <h3 className="subsection-label">
            {deliveries.length > 0 ? 'Submit Revised Work' : 'Submit Work'}
          </h3>

          <div className="auth-form">
            <label className="field-label">
              Delivery Title
              <input
                type="text"
                className="text-input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. v1.0 Production Build, Source Code & Setup Guide"
                maxLength={200}
                disabled={submitting}
                required
              />
            </label>

            <label className="field-label">
              Delivery Message
              <textarea
                className="text-area-sm"
                style={{ minHeight: 100 }}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Summarize the completed features, testing notes, and how to run or review the deliverables..."
                disabled={submitting}
                required
              />
            </label>

            <div className="overview-meta-grid">
              <label className="field-label">
                GitHub Repository URL (optional)
                <input
                  type="url"
                  className="text-input"
                  value={githubUrl}
                  onChange={(e) => setGithubUrl(e.target.value)}
                  placeholder="https://github.com/username/project"
                  disabled={submitting}
                />
              </label>

              <label className="field-label">
                Live Deployment URL (optional)
                <input
                  type="url"
                  className="text-input"
                  value={liveUrl}
                  onChange={(e) => setLiveUrl(e.target.value)}
                  placeholder="https://your-app.vercel.app"
                  disabled={submitting}
                />
              </label>
            </div>

            <div className="field-label">
              <span>
                Upload Deliverable Files ({selectedFiles.length}/{MAX_DELIVERY_FILES} files &middot;{' '}
                {formatFileSize(totalSelectedBytes)} / {formatFileSize(MAX_DELIVERY_TOTAL_BYTES)})
              </span>
              <input
                ref={fileInputRef}
                type="file"
                className="text-input"
                multiple
                accept={DELIVERY_FILE_ACCEPT}
                onChange={handleFileSelection}
                disabled={submitting}
              />
              <span className="validation-hint">
                Supported: ZIP, PDF, DOCX, TXT, PNG, JPG/JPEG, and source code files (.py, .js, .jsx, .ts, .tsx, .css, .html, .json, .md, .sql). Max 10 MB per file, 25 MB total.
              </span>
            </div>

            {selectedFiles.length > 0 && (
              <div className="selected-files-list" aria-label="Selected files preview">
                {selectedFiles.map((file, index) => (
                  <div key={`${file.name}-${file.size}-${index}`} className="delivery-file-row">
                    <div className="delivery-file-meta">
                      <span className="delivery-file-name">{file.name}</span>
                      <span className="delivery-file-size">{formatFileSize(file.size)}</span>
                    </div>
                    <button
                      type="button"
                      className="icon-btn icon-btn-danger"
                      disabled={submitting}
                      onClick={() => removeSelectedFile(index)}
                      aria-label={`Remove ${file.name}`}
                      title="Remove file"
                    >
                      <TrashIcon />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="workflow-actions-right">
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? 'Uploading & Submitting...' : 'Submit Work'}
              </button>
            </div>
          </div>
        </form>
      )}

      {deliveries.length > 0 && (
        <div className={`item-list ${canSubmitDelivery ? 'delivery-history-divider' : ''}`}>
          {deliveries.map((delivery) => {
            const badge = getReviewBadge(delivery.review_status)
            const canCustomerReview =
              isCustomer &&
              project.status === 'Delivered' &&
              delivery.review_status === 'pending'

            return (
              <article key={delivery.id} className="delivery-record-card">
                <div className="delivery-record-header">
                  <div>
                    <div className="delivery-version-row">
                      <span className="project-lang-tag">Delivery #{delivery.version_number}</span>
                      <span className={badge.className}>{badge.label}</span>
                      <span className="validation-hint">
                        Submitted {formatProjectDate(delivery.submitted_at)}
                      </span>
                    </div>
                    <h3 className="delivery-record-title">{delivery.title}</h3>
                  </div>
                </div>

                <p className="workflow-description-text">{delivery.message}</p>

                {(delivery.github_url || delivery.live_url) && (
                  <div className="delivery-links-row">
                    {delivery.github_url && (
                      <a
                        href={delivery.github_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-secondary btn-sm"
                      >
                        GitHub Repository
                      </a>
                    )}
                    {delivery.live_url && (
                      <a
                        href={delivery.live_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-secondary btn-sm"
                      >
                        Live Deployment
                      </a>
                    )}
                  </div>
                )}

                <div className="delivery-files-box">
                  <div className="evidence-quote-label">
                    Attached Files ({(delivery.files || []).length})
                  </div>
                  <div className="selected-files-list">
                    {(delivery.files || []).map((file) => (
                      <div key={file.id} className="delivery-file-row">
                        <div className="delivery-file-meta">
                          <span className="delivery-file-name">{file.original_filename}</span>
                          <span className="delivery-file-size">{formatFileSize(file.file_size)}</span>
                        </div>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={downloadingFileId === file.id}
                          onClick={() => handleDownloadFile(delivery.id, file)}
                        >
                          <DownloadIcon />
                          {downloadingFileId === file.id ? 'Preparing link...' : 'Download'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {delivery.revision_comment && (
                  <div className="feedback-note-box" style={{ marginTop: 10, marginBottom: 0 }}>
                    <strong>
                      {delivery.review_status === 'accepted' ? 'Customer Note:' : 'Revision Comment:'}
                    </strong>{' '}
                    {delivery.revision_comment}
                  </div>
                )}

                {canCustomerReview && (
                  <div className="delivery-review-actions">
                    <div className="review-decision-buttons">
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={reviewingDeliveryId === delivery.id}
                        onClick={() => handleDeliveryReview(delivery.id, 'accept')}
                      >
                        {reviewingDeliveryId === delivery.id ? 'Submitting...' : 'Accept Delivery'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={reviewingDeliveryId === delivery.id}
                        onClick={() =>
                          setShowRevisionFormId((prev) =>
                            prev === delivery.id ? null : delivery.id
                          )
                        }
                      >
                        {showRevisionFormId === delivery.id ? 'Cancel Revision Request' : 'Request Revisions'}
                      </button>
                    </div>

                    {showRevisionFormId === delivery.id && (
                      <div className="edit-form" style={{ marginTop: 12 }}>
                        <label className="field-label">
                          Explain what revisions are required
                          <textarea
                            className="text-area-sm"
                            value={revisionComment}
                            onChange={(e) => setRevisionComment(e.target.value)}
                            placeholder="Describe specific fixes or missing deliverables needed before completion..."
                            disabled={reviewingDeliveryId === delivery.id}
                          />
                        </label>
                        <div className="edit-form-actions">
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={reviewingDeliveryId === delivery.id}
                            onClick={() => handleDeliveryReview(delivery.id, 'request_revisions')}
                          >
                            {reviewingDeliveryId === delivery.id
                              ? 'Sending...'
                              : 'Submit Revision Request'}
                          </button>
                        </div>
                      </div>
                    )}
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
