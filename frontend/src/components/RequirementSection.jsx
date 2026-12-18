import { useState } from 'react'
import { createItemId } from '../utils/briefHelpers'
import { formatRequirementsText } from '../utils/clipboard'
import { CopyButton } from './CopyButton'
import { EditIcon, PlusIcon, TrashIcon } from './Icons'

const EMPTY_DRAFT = { title: '', description: '', evidence: '', impact: '' }

export function RequirementSection({
  title,
  variant,
  items,
  supportsEvidence = false,
  supportsImpact = false,
  readOnly = false,
  onChangeItems,
}) {
  const [editingId, setEditingId] = useState(null)
  const [draft, setDraft] = useState(EMPTY_DRAFT)
  const [isAdding, setIsAdding] = useState(false)

  function beginEdit(item) {
    setIsAdding(false)
    setEditingId(item.id)
    setDraft({
      title: item.title || '',
      description: item.description || '',
      evidence: item.evidence || '',
      impact: item.impact || '',
    })
  }

  function beginAdd() {
    setEditingId(null)
    setDraft(EMPTY_DRAFT)
    setIsAdding(true)
  }

  function handleSaveEdit(event) {
    event.preventDefault()
    if (!draft.title.trim()) return

    onChangeItems(
      items.map((item) =>
        item.id === editingId
          ? {
              ...item,
              title: draft.title.trim(),
              description: draft.description.trim(),
              ...(supportsEvidence ? { evidence: draft.evidence.trim() } : {}),
              ...(supportsImpact ? { impact: draft.impact.trim() } : {}),
            }
          : item
      )
    )
    setEditingId(null)
  }

  function handleSaveNew(event) {
    event.preventDefault()
    if (!draft.title.trim()) return

    const newItem = {
      id: createItemId(variant),
      title: draft.title.trim(),
      description: draft.description.trim() || 'Added manually during brief review.',
      ...(supportsEvidence && draft.evidence.trim() ? { evidence: draft.evidence.trim() } : {}),
      ...(supportsImpact && draft.impact.trim() ? { impact: draft.impact.trim() } : {}),
    }
    onChangeItems([...items, newItem])
    setIsAdding(false)
    setDraft(EMPTY_DRAFT)
  }

  function handleDelete(id) {
    onChangeItems(items.filter((item) => item.id !== id))
    if (editingId === id) setEditingId(null)
  }

  function renderForm(onSubmit, onCancel, submitLabel) {
    return (
      <form className="edit-form req-item" onSubmit={onSubmit}>
        <label className="field-label">
          Title
          <input
            type="text"
            className="text-input"
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            placeholder="Requirement title"
            required
          />
        </label>
        <label className="field-label">
          Description
          <textarea
            className="text-area-sm"
            value={draft.description}
            onChange={(e) => setDraft({ ...draft, description: e.target.value })}
            placeholder="Details or scope clarification"
          />
        </label>
        {supportsEvidence && (
          <label className="field-label">
            Original Phrase Evidence
            <input
              type="text"
              className="text-input"
              value={draft.evidence}
              onChange={(e) => setDraft({ ...draft, evidence: e.target.value })}
              placeholder="Quoted snippet from client request"
            />
          </label>
        )}
        {supportsImpact && (
          <label className="field-label">
            Why It Matters
            <input
              type="text"
              className="text-input"
              value={draft.impact}
              onChange={(e) => setDraft({ ...draft, impact: e.target.value })}
              placeholder="Impact on timeline, budget, or architecture"
            />
          </label>
        )}
        <div className="edit-form-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary btn-sm">
            {submitLabel}
          </button>
        </div>
      </form>
    )
  }

  return (
    <section className={`card card-${variant}`} aria-labelledby={`heading-${variant}`}>
      <div className="card-header">
        <div className="card-title-group">
          <h2 id={`heading-${variant}`} className="card-title">
            {title}
          </h2>
          <span className={`count-badge badge-${variant}`}>{items.length}</span>
        </div>
        <div className="card-actions">
          <CopyButton getText={() => formatRequirementsText(title, items)} />
        </div>
      </div>

      <div className="item-list">
        {items.length === 0 && !isAdding && <p className="empty-state">No items listed yet.</p>}

        {items.map((item) =>
          editingId === item.id ? (
            <div key={item.id}>
              {renderForm(handleSaveEdit, () => setEditingId(null), 'Save')}
            </div>
          ) : (
            <article key={item.id} className="req-item">
              <div className="req-item-header">
                <h3 className="req-item-title">{item.title}</h3>
                {!readOnly && (
                  <div className="item-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => beginEdit(item)}
                      aria-label={`Edit ${item.title}`}
                      title="Edit"
                    >
                      <EditIcon />
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn-danger"
                      onClick={() => handleDelete(item.id)}
                      aria-label={`Remove ${item.title}`}
                      title="Remove"
                    >
                      <TrashIcon />
                    </button>
                  </div>
                )}
              </div>
              <p className="req-item-desc">{item.description}</p>
              {item.impact && (
                <p className="req-impact">
                  <strong>Impact:</strong> {item.impact}
                </p>
              )}
              {item.evidence && (
                <blockquote className="evidence-quote">
                  <div>
                    <span className="evidence-quote-label">Evidence</span>
                    &ldquo;{item.evidence}&rdquo;
                  </div>
                  {item.evidenceTranslation && (
                    <div className="evidence-translation">
                      <span className="evidence-translation-label">Translation:</span>{' '}
                      {item.evidenceTranslation}
                    </div>
                  )}
                </blockquote>
              )}
            </article>
          )
        )}

        {isAdding && renderForm(handleSaveNew, () => setIsAdding(false), 'Add Item')}
      </div>

      {!readOnly && !isAdding && (
        <button type="button" className="add-row-trigger" onClick={beginAdd}>
          <PlusIcon />
          Add {title.replace(' Requirements', '')} Item
        </button>
      )}
    </section>
  )
}
