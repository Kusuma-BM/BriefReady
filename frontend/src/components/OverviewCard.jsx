import { useState } from 'react'
import { formatOverviewText } from '../utils/clipboard'
import { CopyButton } from './CopyButton'
import { EditIcon } from './Icons'

export function OverviewCard({ overview, onUpdateOverview, readOnly = false }) {
  const [isEditing, setIsEditing] = useState(false)
  const [draft, setDraft] = useState(overview)

  function handleStartEdit() {
    setDraft(overview)
    setIsEditing(true)
  }

  function handleSave(event) {
    event.preventDefault()
    if (!draft.projectTitle.trim() || !draft.summary.trim()) return
    onUpdateOverview({
      projectTitle: draft.projectTitle.trim(),
      clientContext: draft.clientContext.trim() || 'Not specified',
      timeline: draft.timeline.trim() || 'Not specified',
      summary: draft.summary.trim(),
    })
    setIsEditing(false)
  }

  return (
    <section className="card" aria-labelledby="overview-heading">
      <div className="card-header">
        <div className="card-title-group">
          <h2 id="overview-heading" className="card-title">
            Project Overview
          </h2>
        </div>
        <div className="card-actions">
          {!readOnly && !isEditing && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleStartEdit}>
              <EditIcon />
              Edit
            </button>
          )}
          <CopyButton getText={() => formatOverviewText(overview)} />
        </div>
      </div>

      {isEditing ? (
        <form className="edit-form" onSubmit={handleSave}>
          <label className="field-label">
            Project Title
            <input
              type="text"
              className="text-input"
              value={draft.projectTitle}
              onChange={(e) => setDraft({ ...draft, projectTitle: e.target.value })}
              required
            />
          </label>
          <label className="field-label">
            Summary
            <textarea
              className="text-area-sm"
              value={draft.summary}
              onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
              required
            />
          </label>
          <div className="overview-meta-grid">
            <label className="field-label">
              Client / Context
              <input
                type="text"
                className="text-input"
                value={draft.clientContext}
                onChange={(e) => setDraft({ ...draft, clientContext: e.target.value })}
              />
            </label>
            <label className="field-label">
              Target Timeline
              <input
                type="text"
                className="text-input"
                value={draft.timeline}
                onChange={(e) => setDraft({ ...draft, timeline: e.target.value })}
              />
            </label>
          </div>
          <div className="edit-form-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setIsEditing(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary btn-sm">
              Save Overview
            </button>
          </div>
        </form>
      ) : (
        <>
          <h3 className="overview-project-title">{overview.projectTitle}</h3>
          <p className="overview-summary">{overview.summary}</p>
          <div className="overview-meta-grid">
            <div className="meta-box">
              <span className="meta-label">Client / Context</span>
              <span className="meta-value">{overview.clientContext}</span>
            </div>
            <div className="meta-box">
              <span className="meta-label">Target Timeline</span>
              <span className="meta-value">{overview.timeline}</span>
            </div>
          </div>
        </>
      )}
    </section>
  )
}
