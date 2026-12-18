import { useState } from 'react'
import { createItemId } from '../utils/briefHelpers'
import { formatDeliverablesText } from '../utils/clipboard'
import { CopyButton } from './CopyButton'
import { EditIcon, PlusIcon, TrashIcon } from './Icons'

export function DeliverablesSection({ deliverables, onChangeDeliverables, readOnly = false }) {
  const [editingId, setEditingId] = useState(null)
  const [draftTitle, setDraftTitle] = useState('')
  const [draftOwner, setDraftOwner] = useState('')
  const [isAdding, setIsAdding] = useState(false)

  const completedCount = deliverables.filter((item) => item.completed).length
  const totalCount = deliverables.length
  const progressPercent = totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100)

  function toggleDeliverable(id) {
    onChangeDeliverables(
      deliverables.map((item) => (item.id === id ? { ...item, completed: !item.completed } : item))
    )
  }

  function startEdit(item) {
    setIsAdding(false)
    setEditingId(item.id)
    setDraftTitle(item.title)
    setDraftOwner(item.owner || '')
  }

  function startAdd() {
    setEditingId(null)
    setDraftTitle('')
    setDraftOwner('')
    setIsAdding(true)
  }

  function saveEdit(event) {
    event.preventDefault()
    if (!draftTitle.trim()) return
    onChangeDeliverables(
      deliverables.map((item) =>
        item.id === editingId
          ? { ...item, title: draftTitle.trim(), owner: draftOwner.trim() || 'Team' }
          : item
      )
    )
    setEditingId(null)
  }

  function saveNew(event) {
    event.preventDefault()
    if (!draftTitle.trim()) return
    onChangeDeliverables([
      ...deliverables,
      {
        id: createItemId('del'),
        title: draftTitle.trim(),
        owner: draftOwner.trim() || 'Team',
        completed: false,
      },
    ])
    setIsAdding(false)
    setDraftTitle('')
    setDraftOwner('')
  }

  function removeDeliverable(id) {
    onChangeDeliverables(deliverables.filter((item) => item.id !== id))
    if (editingId === id) setEditingId(null)
  }

  function renderForm(onSubmit, onCancel, submitLabel) {
    return (
      <form className="edit-form checklist-item" onSubmit={onSubmit} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
        <label className="field-label">
          Deliverable
          <input
            type="text"
            className="text-input"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            placeholder="Deliverable name"
            required
          />
        </label>
        <label className="field-label">
          Owner / Role
          <input
            type="text"
            className="text-input"
            value={draftOwner}
            onChange={(e) => setDraftOwner(e.target.value)}
            placeholder="e.g. Design, Backend, PM"
          />
        </label>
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
    <section className="card" aria-labelledby="deliverables-heading">
      <div className="card-header">
        <div className="card-title-group">
          <h2 id="deliverables-heading" className="card-title">
            Deliverables Checklist
          </h2>
          <span className="count-badge badge-confirmed">
            {completedCount} / {totalCount} done
          </span>
        </div>
        <div className="card-actions">
          <CopyButton getText={() => formatDeliverablesText(deliverables)} />
        </div>
      </div>

      <div className="progress-track" role="progressbar" aria-valuenow={progressPercent} aria-valuemin={0} aria-valuemax={100}>
        <div className="progress-fill" style={{ width: `${progressPercent}%` }} />
      </div>

      <div className="item-list">
        {deliverables.length === 0 && !isAdding && (
          <p className="empty-state">No deliverables defined yet.</p>
        )}

        {deliverables.map((item) =>
          editingId === item.id ? (
            <div key={item.id}>{renderForm(saveEdit, () => setEditingId(null), 'Save')}</div>
          ) : (
            <div key={item.id} className="checklist-item">
              <label className="checklist-label">
                <input
                  type="checkbox"
                  className="checklist-checkbox"
                  checked={item.completed}
                  disabled={readOnly}
                  onChange={() => !readOnly && toggleDeliverable(item.id)}
                />
                <span className={`checklist-text ${item.completed ? 'is-checked' : ''}`}>
                  {item.title}
                  {item.owner && <span className="checklist-owner">{item.owner}</span>}
                </span>
              </label>

              {!readOnly && (
                <div className="item-actions">
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => startEdit(item)}
                    aria-label={`Edit ${item.title}`}
                    title="Edit"
                  >
                    <EditIcon />
                  </button>
                  <button
                    type="button"
                    className="icon-btn icon-btn-danger"
                    onClick={() => removeDeliverable(item.id)}
                    aria-label={`Remove ${item.title}`}
                    title="Remove"
                  >
                    <TrashIcon />
                  </button>
                </div>
              )}
            </div>
          )
        )}

        {isAdding && renderForm(saveNew, () => setIsAdding(false), 'Add Deliverable')}
      </div>

      {!readOnly && !isAdding && (
        <button type="button" className="add-row-trigger" onClick={startAdd}>
          <PlusIcon />
          Add Deliverable
        </button>
      )}
    </section>
  )
}
