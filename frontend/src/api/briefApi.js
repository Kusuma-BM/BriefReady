import { buildEvidenceList } from '../utils/briefHelpers.js'

const DEFAULT_API_BASE_URL = 'http://127.0.0.1:8000'

export function getApiBaseUrl() {
  const configured =
    typeof import.meta !== 'undefined' && import.meta.env
      ? import.meta.env.VITE_API_BASE_URL
      : ''
  return (configured || DEFAULT_API_BASE_URL).trim().replace(/\/+$/, '')
}

function extractApiErrorMessage(payload, status) {
  if (payload && typeof payload === 'object') {
    if (Array.isArray(payload.details) && payload.details.length > 0) {
      const detailMessages = payload.details
        .map((d) => d?.message)
        .filter(Boolean)
        .join(' ')
      if (detailMessages) {
        return payload.error ? `${payload.error}: ${detailMessages}` : detailMessages
      }
    }
    if (typeof payload.error === 'string' && payload.error.trim()) {
      return payload.error
    }
    if (typeof payload.detail === 'string' && payload.detail.trim()) {
      return payload.detail
    }
  }
  return `Analysis request failed (HTTP ${status}).`
}

export function mapAnalyzeResponse(data, sourceText) {
  if (!data || typeof data !== 'object' || !data.project_overview) {
    throw new Error('Backend returned an unexpected response format.')
  }

  const confirmedRequirements = (data.confirmed_requirements || []).map((item) => ({
    id: item.id,
    title: item.title,
    description: item.description,
    evidence: item.evidence ?? '',
  }))

  const unclearRequirements = (data.unclear_requirements || []).map((item) => ({
    id: item.id,
    title: item.title,
    description: item.description,
    impact: item.impact ?? '',
    evidence: item.evidence ?? '',
  }))

  const missingRequirements = (data.missing_requirements || []).map((item) => ({
    id: item.id,
    title: item.title,
    description: item.description,
    impact: item.impact ?? '',
    status: item.status ?? 'not_specified',
    evidence: item.evidence ?? null,
  }))

  const deliverables = (data.deliverables_checklist || []).map((item) => ({
    id: item.id,
    title: item.title,
    owner: item.owner ?? '',
    completed: Boolean(item.completed),
  }))

  const questions = (data.client_questions || []).map((item) => ({
    id: item.id,
    question: item.question,
    reason: item.reason ?? '',
    priority: item.priority ?? 'medium',
  }))

  const vagueTerms = (data.vague_terms || []).map((item) => ({
    term: item.term,
    sourcePhrase: item.source_phrase,
    reason: item.reason,
  }))

  const contradictions = (data.contradictions || []).map((item) => ({
    summary: item.summary,
    details: item.details,
    sourcePhrases: item.source_phrases || [],
  }))

  return {
    overview: {
      projectTitle: data.project_overview.project_title,
      clientContext: data.project_overview.client_context,
      timeline: data.project_overview.target_timeline,
      summary: data.project_overview.summary,
    },
    clarityScore: {
      score: data.clarity_score?.score ?? 0,
      label: data.clarity_score?.label ?? 'Score unavailable',
      note: data.clarity_score?.note ?? '',
    },
    confirmedRequirements,
    unclearRequirements,
    missingRequirements,
    deliverables,
    questions,
    vagueTerms,
    contradictions,
    evidence: buildEvidenceList(confirmedRequirements, unclearRequirements),
    sourceText: sourceText.trim(),
    generatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  }
}

/**
 * Send client_request to FastAPI POST /api/analyze and map the structured response.
 * Throws descriptive errors on network or HTTP failures without any mock fallback.
 */
export async function analyzeRequestWithApi(clientRequest) {
  const baseUrl = getApiBaseUrl()
  const endpoint = `${baseUrl}/api/analyze`

  let response
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ client_request: clientRequest }),
    })
  } catch {
    throw new Error(
      `Unable to reach the BriefReady backend at ${baseUrl}. Make sure the FastAPI server is running.`
    )
  }

  let payload = null
  try {
    payload = await response.json()
  } catch {
    payload = null
  }

  if (!response.ok) {
    throw new Error(extractApiErrorMessage(payload, response.status))
  }

  return mapAnalyzeResponse(payload, clientRequest)
}

function extractFilenameFromHeader(contentDisposition, fallbackTitle, extension) {
  if (contentDisposition) {
    const match = contentDisposition.match(/filename\*?=(?:UTF-8''|")?([^";]+)/i)
    if (match && match[1]) {
      return decodeURIComponent(match[1].replace(/"/g, '').trim())
    }
  }
  const slug = (fallbackTitle || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return `${slug || 'project'}-brief.${extension}`
}

export function mapBriefToExportPayload(brief) {
  return {
    project_overview: {
      project_title: brief.overview?.projectTitle || 'Project Brief',
      client_context: brief.overview?.clientContext || 'Not specified',
      target_timeline: brief.overview?.timeline || 'Not specified',
      summary: brief.overview?.summary || '',
    },
    confirmed_requirements: (brief.confirmedRequirements || []).map((item) => ({
      id: item.id || '',
      title: item.title || '',
      description: item.description || '',
      evidence: item.evidence ?? '',
    })),
    unclear_requirements: (brief.unclearRequirements || []).map((item) => ({
      id: item.id || '',
      title: item.title || '',
      description: item.description || '',
      impact: item.impact || '',
      evidence: item.evidence ?? '',
    })),
    missing_requirements: (brief.missingRequirements || []).map((item) => ({
      id: item.id || '',
      title: item.title || '',
      description: item.description || '',
      impact: item.impact || '',
      status: item.status || 'not_specified',
      evidence: null,
    })),
    deliverables_checklist: (brief.deliverables || []).map((item) => ({
      id: item.id || '',
      title: item.title || '',
      owner: item.owner || 'Freelancer',
      completed: Boolean(item.completed),
    })),
    client_questions: (brief.questions || []).map((item) => ({
      id: item.id || '',
      question: item.question || '',
      reason: item.reason || '',
      priority: item.priority || 'medium',
    })),
    clarity_score: {
      score: Math.max(0, Math.min(100, Number(brief.clarityScore?.score ?? 0))),
      label: brief.clarityScore?.label || 'Not rated',
      note: brief.clarityScore?.note || '',
    },
  }
}

/**
 * Request a downloadable .docx or .pdf generated from the current edited brief state.
 */
export async function downloadBriefFile(brief, format) {
  if (format !== 'docx' && format !== 'pdf') {
    throw new Error(`Unsupported export format: ${format}`)
  }

  const baseUrl = getApiBaseUrl()
  const endpoint = `${baseUrl}/api/export/${format}`
  const exportPayload = mapBriefToExportPayload(brief)

  let response
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(exportPayload),
    })
  } catch {
    throw new Error(
      `Unable to reach the BriefReady backend at ${baseUrl}. Make sure the FastAPI server is running.`
    )
  }

  if (!response.ok) {
    let errorBody = null
    try {
      errorBody = await response.json()
    } catch {
      errorBody = null
    }
    throw new Error(extractApiErrorMessage(errorBody, response.status))
  }

  const blob = await response.blob()
  if (!blob || blob.size === 0) {
    throw new Error(`Received an empty ${format.toUpperCase()} file from the server.`)
  }

  const filename = extractFilenameFromHeader(
    response.headers.get('Content-Disposition'),
    brief.overview?.projectTitle,
    format
  )

  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)

  return filename
}
