import { useState } from 'react'
import { createItemId } from '../utils/briefHelpers'
import { formatQuestionsText } from '../utils/clipboard'
import { CopyButton } from './CopyButton'
import { EditIcon, PlusIcon, TrashIcon } from './Icons'

export function QuestionsSection({ questions, onChangeQuestions, readOnly = false }) {
  const [editingId, setEditingId] = useState(null)
  const [draftQuestion, setDraftQuestion] = useState('')
  const [draftReason, setDraftReason] = useState('')
  const [isAdding, setIsAdding] = useState(false)

  function startEdit(item) {
    setIsAdding(false)
    setEditingId(item.id)
    setDraftQuestion(item.question)
    setDraftReason(item.reason || '')
  }

  function startAdd() {
    setEditingId(null)
    setDraftQuestion('')
    setDraftReason('')
    setIsAdding(true)
  }

  function saveEdit(event) {
    event.preventDefault()
    if (!draftQuestion.trim()) return
    onChangeQuestions(
      questions.map((q) =>
        q.id === editingId
          ? { ...q, question: draftQuestion.trim(), reason: draftReason.trim() }
          : q
      )
    )
    setEditingId(null)
  }

  function saveNew(event) {
    event.preventDefault()
    if (!draftQuestion.trim()) return
    onChangeQuestions([
      ...questions,
      {
        id: createItemId('q'),
        question: draftQuestion.trim(),
        reason: draftReason.trim(),
        priority: 'medium',
      },
    ])
    setIsAdding(false)
    setDraftQuestion('')
    setDraftReason('')
  }

  function removeQuestion(id) {
    onChangeQuestions(questions.filter((q) => q.id !== id))
    if (editingId === id) setEditingId(null)
  }

  function renderForm(onSubmit, onCancel, submitLabel) {
    return (
      <form className="edit-form question-item" onSubmit={onSubmit} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
        <label className="field-label">
          Client Question
          <textarea
            className="text-area-sm"
            value={draftQuestion}
            onChange={(e) => setDraftQuestion(e.target.value)}
            placeholder="Write a clear question to send to the client"
            required
          />
        </label>
        <label className="field-label">
          Why Ask This (optional)
          <input
            type="text"
            className="text-input"
            value={draftReason}
            onChange={(e) => setDraftReason(e.target.value)}
            placeholder="e.g. Unblocks payment integration"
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
    <section className="card" aria-labelledby="questions-heading">
      <div className="card-header">
        <div className="card-title-group">
          <h2 id="questions-heading" className="card-title">
            Questions for the Client
          </h2>
          <span className="count-badge">{questions.length}</span>
        </div>
        <div className="card-actions">
          <CopyButton getText={() => formatQuestionsText(questions)} />
        </div>
      </div>

      <div className="item-list">
        {questions.length === 0 && !isAdding && (
          <p className="empty-state">No client questions added yet.</p>
        )}

        {questions.map((item, index) =>
          editingId === item.id ? (
            <div key={item.id}>{renderForm(saveEdit, () => setEditingId(null), 'Save')}</div>
          ) : (
            <div key={item.id} className="question-item">
              <span className="question-num">{index + 1}</span>
              <div className="question-body">
                <p className="question-text">{item.question}</p>
                {item.reason && <p className="question-reason">{item.reason}</p>}
              </div>
              {!readOnly && (
                <div className="item-actions">
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => startEdit(item)}
                    aria-label={`Edit question ${index + 1}`}
                    title="Edit"
                  >
                    <EditIcon />
                  </button>
                  <button
                    type="button"
                    className="icon-btn icon-btn-danger"
                    onClick={() => removeQuestion(item.id)}
                    aria-label={`Remove question ${index + 1}`}
                    title="Remove"
                  >
                    <TrashIcon />
                  </button>
                </div>
              )}
            </div>
          )
        )}

        {isAdding && renderForm(saveNew, () => setIsAdding(false), 'Add Question')}
      </div>

      {!readOnly && !isAdding && (
        <button type="button" className="add-row-trigger" onClick={startAdd}>
          <PlusIcon />
          Add Client Question
        </button>
      )}
    </section>
  )
}
