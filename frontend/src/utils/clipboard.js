/**
 * Copy text to clipboard with a textarea fallback for non-HTTPS or restricted contexts.
 * @param {string} text
 * @returns {Promise<boolean>}
 */
export async function copyTextToClipboard(text) {
  if (!text) return false

  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fall through to legacy copy fallback
    }
  }

  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.left = '-9999px'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}

export function formatOverviewText(overview) {
  return [
    `PROJECT OVERVIEW: ${overview.projectTitle}`,
    `Client / Context: ${overview.clientContext}`,
    `Target Timeline: ${overview.timeline}`,
    `Summary: ${overview.summary}`,
  ].join('\n')
}

export function formatRequirementsText(title, items) {
  if (!items.length) return `${title.toUpperCase()}\n- None listed`
  const lines = items.map((item, idx) => {
    const parts = [`${idx + 1}. ${item.title}: ${item.description}`]
    if (item.status === 'not_specified') {
      parts.push('   Status: Not specified')
    }
    if (item.evidence) {
      parts.push(`   Evidence: "${item.evidence}"`)
      if (item.evidenceTranslation) {
        parts.push(`   Translation: ${item.evidenceTranslation}`)
      }
    }
    if (item.impact) {
      parts.push(`   Why it matters: ${item.impact}`)
    }
    return parts.join('\n')
  })
  return `${title.toUpperCase()}\n${lines.join('\n')}`
}

export function formatEvidenceText(evidenceList) {
  if (!evidenceList.length) return 'ORIGINAL PHRASE EVIDENCE\n- None extracted'
  const lines = evidenceList.map((entry, idx) => {
    const transPart = entry.translation ? ` (${entry.translation})` : ''
    return `${idx + 1}. "${entry.phrase}"${transPart} -> [${entry.category}] ${entry.interpretation}`
  })
  return `ORIGINAL PHRASE EVIDENCE\n${lines.join('\n')}`
}

export function formatDeliverablesText(deliverables) {
  if (!deliverables.length) return 'DELIVERABLES CHECKLIST\n- None listed'
  const lines = deliverables.map(
    (item) => `- [${item.completed ? 'x' : ' '}] ${item.title}${item.owner ? ` (${item.owner})` : ''}`
  )
  return `DELIVERABLES CHECKLIST\n${lines.join('\n')}`
}

export function formatQuestionsText(questions) {
  if (!questions.length) return 'QUESTIONS FOR THE CLIENT\n- None listed'
  const lines = questions.map((q, idx) => {
    const priorityTag = q.priority ? `[${q.priority.toUpperCase()}] ` : ''
    return `${idx + 1}. ${priorityTag}${q.question}${q.reason ? ` — (${q.reason})` : ''}`
  })
  return `QUESTIONS FOR THE CLIENT\n${lines.join('\n')}`
}

export function formatContradictionsText(contradictions) {
  if (!contradictions || !contradictions.length) {
    return 'CONFLICTING REQUIREMENTS\n- No conflicting requirements detected.'
  }
  const lines = contradictions.map((item, idx) => {
    const parts = [`${idx + 1}. ${item.summary}: ${item.details}`]
    ;(item.sourcePhrases || []).forEach((phrase, pIdx) => {
      parts.push(`   Statement ${pIdx + 1}: "${phrase}"`)
    })
    if (item.clarificationQuestion) {
      parts.push(`   Ask client: ${item.clarificationQuestion}`)
    }
    return parts.join('\n')
  })
  return `CONFLICTING REQUIREMENTS\n${lines.join('\n')}`
}

export function formatVagueTermsText(vagueTerms) {
  if (!vagueTerms || !vagueTerms.length) {
    return 'VAGUE TERMS & SCOPE RISKS\n- No risky vague expressions flagged.'
  }
  const lines = vagueTerms.map((item, idx) => {
    const catLabel = (item.category || 'unclear_functionality').replace(/_/g, ' ').toUpperCase()
    const riskLabel = `${(item.riskLevel || 'medium').toUpperCase()} RISK`
    const parts = [`${idx + 1}. "${item.term}" [${riskLabel} | ${catLabel}] — Source: "${item.sourcePhrase}"`]
    if (item.reason) {
      parts.push(`   Why risky: ${item.reason}`)
    }
    if (item.impact) {
      parts.push(`   Impact: ${item.impact}`)
    }
    if (item.clarificationQuestion) {
      parts.push(`   Ask client: ${item.clarificationQuestion}`)
    }
    return parts.join('\n')
  })
  return `VAGUE TERMS & SCOPE RISKS\n${lines.join('\n')}`
}

export function formatFullBriefText(brief) {
  const langLine = brief.languageInfo
    ? `Languages: Input ${brief.languageInfo.detectedLanguage}${brief.languageInfo.isMixed ? ' (Mixed)' : ''} -> Output ${brief.languageInfo.outputLanguage}`
    : null

  return [
    `=== ${brief.overview.projectTitle} — Project Brief ===`,
    `Clarity Score: ${brief.clarityScore.score}/100 (${brief.clarityScore.label})`,
    ...(langLine ? [langLine] : []),
    '',
    formatOverviewText(brief.overview),
    '',
    formatRequirementsText('Confirmed Requirements', brief.confirmedRequirements),
    '',
    formatRequirementsText('Unclear Requirements', brief.unclearRequirements),
    '',
    formatRequirementsText('Missing Requirements', brief.missingRequirements),
    '',
    formatContradictionsText(brief.contradictions),
    '',
    formatVagueTermsText(brief.vagueTerms),
    '',
    formatEvidenceText(brief.evidence),
    '',
    formatDeliverablesText(brief.deliverables),
    '',
    formatQuestionsText(brief.questions),
  ].join('\n')
}
