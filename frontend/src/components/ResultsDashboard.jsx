import { useState } from 'react'
import { downloadBriefFile, UnauthorizedError } from '../api/briefApi'
import { buildEvidenceList } from '../utils/briefHelpers'
import { formatFullBriefText } from '../utils/clipboard'
import { ClarityScoreCard } from './ClarityScoreCard'
import { ContradictionsSection } from './ContradictionsSection'
import { CopyButton } from './CopyButton'
import { DeliverablesSection } from './DeliverablesSection'
import { EvidenceSection } from './EvidenceSection'
import { AlertIcon, ArrowLeftIcon, DownloadIcon } from './Icons'
import { OverviewCard } from './OverviewCard'
import { QuestionsSection } from './QuestionsSection'
import { RequirementSection } from './RequirementSection'
import { VagueTermsSection } from './VagueTermsSection'

export function ResultsDashboard({
  brief,
  onUpdateBrief,
  onBackToInput,
  onUnauthorized,
  readOnly = false,
  backLabel = 'Edit Original Request',
  metaNote,
}) {
  const [downloadingFormat, setDownloadingFormat] = useState(null)
  const [exportError, setExportError] = useState('')

  function updateField(key, value) {
    if (readOnly || !onUpdateBrief) return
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
      if (error instanceof UnauthorizedError && onUnauthorized) {
        onUnauthorized()
        return
      }
      setExportError(error.message || `Could not download ${format.toUpperCase()} file.`)
    } finally {
      setDownloadingFormat(null)
    }
  }

  return (
    <div className="dashboard">
      <div className="dashboard-toolbar">
        <div className="toolbar-left">
          {onBackToInput && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onBackToInput}>
              <ArrowLeftIcon />
              {backLabel}
            </button>
          )}
          <span className="toolbar-meta">
            {metaNote ||
              (readOnly
                ? `Generated at ${brief.generatedAt} · Read-only review`
                : `Generated at ${brief.generatedAt} · Click any item to edit inline`)}
          </span>
          {brief.languageInfo && (
            <span className="lang-detected-badge">
              Input: {brief.languageInfo.detectedLanguage}
              {brief.languageInfo.isMixed ? ' (Mixed)' : ''} &rarr; Output:{' '}
              {brief.languageInfo.outputLanguage}
            </span>
          )}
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
          readOnly={readOnly}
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
          readOnly={readOnly}
          onChangeItems={(items) => updateField('confirmedRequirements', items)}
        />
        <RequirementSection
          title="Unclear Requirements"
          variant="unclear"
          items={brief.unclearRequirements}
          supportsEvidence
          supportsImpact
          readOnly={readOnly}
          onChangeItems={(items) => updateField('unclearRequirements', items)}
        />
        <RequirementSection
          title="Missing Requirements"
          variant="missing"
          items={brief.missingRequirements}
          supportsImpact
          readOnly={readOnly}
          onChangeItems={(items) => updateField('missingRequirements', items)}
        />
      </div>

      <div className="bottom-grid">
        <ContradictionsSection contradictions={brief.contradictions || []} />
        <VagueTermsSection vagueTerms={brief.vagueTerms || []} />
      </div>

      <EvidenceSection evidence={brief.evidence} sourceText={brief.sourceText} />

      <div className="bottom-grid">
        <DeliverablesSection
          deliverables={brief.deliverables}
          readOnly={readOnly}
          onChangeDeliverables={(items) => updateField('deliverables', items)}
        />
        <QuestionsSection
          questions={brief.questions}
          readOnly={readOnly}
          onChangeQuestions={(items) => updateField('questions', items)}
        />
      </div>
    </div>
  )
}
