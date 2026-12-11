import { useState } from 'react'
import { downloadBriefFile } from '../api/briefApi'
import { buildEvidenceList } from '../utils/briefHelpers'
import { formatFullBriefText } from '../utils/clipboard'
import { ClarityScoreCard } from './ClarityScoreCard'
import { CopyButton } from './CopyButton'
import { DeliverablesSection } from './DeliverablesSection'
import { EvidenceSection } from './EvidenceSection'
import { AlertIcon, ArrowLeftIcon, DownloadIcon } from './Icons'
import { OverviewCard } from './OverviewCard'
import { QuestionsSection } from './QuestionsSection'
import { RequirementSection } from './RequirementSection'

export function ResultsDashboard({ brief, onUpdateBrief, onBackToInput }) {
  const [downloadingFormat, setDownloadingFormat] = useState(null)
  const [exportError, setExportError] = useState('')

  function updateField(key, value) {
    onUpdateBrief((prev) => {
      const next = { ...prev, [key]: value }

      if (key === 'confirmedRequirements' || key === 'unclearRequirements') {
        next.evidence = buildEvidenceList(next.confirmedRequirements, next.unclearRequirements)
      }

      return next
    })
  }

  async function handleDownload(format) {
    setExportError('')
    setDownloadingFormat(format)
    try {
      await downloadBriefFile(brief, format)
    } catch (error) {
      setExportError(error.message || `Could not download ${format.toUpperCase()} file.`)
    } finally {
      setDownloadingFormat(null)
    }
  }

  return (
    <div className="dashboard">
      <div className="dashboard-toolbar">
        <div className="toolbar-left">
          <button type="button" className="btn btn-secondary btn-sm" onClick={onBackToInput}>
            <ArrowLeftIcon />
            Edit Original Request
          </button>
          <span className="toolbar-meta">
            Generated at {brief.generatedAt} &middot; Click any item to edit inline
          </span>
        </div>

        <div className="toolbar-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={downloadingFormat !== null}
            onClick={() => handleDownload('docx')}
          >
            <DownloadIcon />
            {downloadingFormat === 'docx' ? 'Preparing Word...' : 'Download as Word (.docx)'}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={downloadingFormat !== null}
            onClick={() => handleDownload('pdf')}
          >
            <DownloadIcon />
            {downloadingFormat === 'pdf' ? 'Preparing PDF...' : 'Download as PDF (.pdf)'}
          </button>
          <CopyButton
            getText={() => formatFullBriefText(brief)}
            label="Copy All"
            copiedLabel="Copied All"
            className="btn btn-primary"
          />
        </div>
      </div>

      {exportError && (
        <div className="alert-banner" role="alert" style={{ marginTop: 0 }}>
          <div className="alert-content">
            <AlertIcon />
            <div>
              <strong>Download failed:</strong> {exportError}
            </div>
          </div>
          <div className="alert-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setExportError('')}>
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div className="top-grid">
        <OverviewCard
          overview={brief.overview}
          onUpdateOverview={(updated) => updateField('overview', updated)}
        />
        <ClarityScoreCard
          clarityScore={brief.clarityScore}
          confirmedCount={brief.confirmedRequirements.length}
          unclearCount={brief.unclearRequirements.length}
          missingCount={brief.missingRequirements.length}
        />
      </div>

      <div className="requirements-grid">
        <RequirementSection
          title="Confirmed Requirements"
          variant="confirmed"
          items={brief.confirmedRequirements}
          supportsEvidence
          onChangeItems={(items) => updateField('confirmedRequirements', items)}
        />
        <RequirementSection
          title="Unclear Requirements"
          variant="unclear"
          items={brief.unclearRequirements}
          supportsEvidence
          supportsImpact
          onChangeItems={(items) => updateField('unclearRequirements', items)}
        />
        <RequirementSection
          title="Missing Requirements"
          variant="missing"
          items={brief.missingRequirements}
          supportsImpact
          onChangeItems={(items) => updateField('missingRequirements', items)}
        />
      </div>

      <EvidenceSection evidence={brief.evidence} sourceText={brief.sourceText} />

      <div className="bottom-grid">
        <DeliverablesSection
          deliverables={brief.deliverables}
          onChangeDeliverables={(items) => updateField('deliverables', items)}
        />
        <QuestionsSection
          questions={brief.questions}
          onChangeQuestions={(items) => updateField('questions', items)}
        />
      </div>
    </div>
  )
}
