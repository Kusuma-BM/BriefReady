import { buildEvidenceList } from '../utils/briefHelpers.js'

const DEFAULT_API_BASE_URL = 'http://127.0.0.1:8000'
const AUTH_TOKEN_STORAGE_KEY = 'briefready_access_token'

export function getStoredAuthToken() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return ''
    return window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY) || ''
  } catch {
    return ''
  }
}

export function setStoredAuthToken(token) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    if (token) {
      window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token)
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY)
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStoredAuthToken() {
  setStoredAuthToken('')
}

export function getApiBaseUrl() {
  const configured =
    typeof import.meta !== 'undefined' && import.meta.env
      ? import.meta.env.VITE_API_BASE_URL
      : ''
  return (configured || DEFAULT_API_BASE_URL).trim().replace(/\/+$/, '')
}

function buildAuthHeaders(extraHeaders = {}) {
  const token = getStoredAuthToken()
  return {
    ...extraHeaders,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }
}

export class UnauthorizedError extends Error {
  constructor(message = 'Your session has expired. Please sign in again.') {
    super(message)
    this.name = 'UnauthorizedError'
  }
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
  return `Request failed (HTTP ${status}).`
}

export async function registerUser({ name, email, password, role }) {
  const baseUrl = getApiBaseUrl()
  let response
  try {
    response = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password, role }),
    })
  } catch {
    throw new Error(`Unable to reach the BriefReady backend at ${baseUrl}.`)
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

  if (payload?.access_token) {
    setStoredAuthToken(payload.access_token)
  }
  return payload
}

export async function loginUser({ email, password }) {
  const baseUrl = getApiBaseUrl()
  let response
  try {
    response = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
  } catch {
    throw new Error(`Unable to reach the BriefReady backend at ${baseUrl}.`)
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

  if (payload?.access_token) {
    setStoredAuthToken(payload.access_token)
  }
  return payload
}

export async function fetchCurrentUser() {
  const token = getStoredAuthToken()
  if (!token) {
    throw new UnauthorizedError('No active session.')
  }

  const baseUrl = getApiBaseUrl()
  let response
  try {
    response = await fetch(`${baseUrl}/api/auth/me`, {
      method: 'GET',
      headers: buildAuthHeaders(),
    })
  } catch {
    throw new Error(`Unable to reach the BriefReady backend at ${baseUrl}.`)
  }

  let payload = null
  try {
    payload = await response.json()
  } catch {
    payload = null
  }

  if (response.status === 401) {
    clearStoredAuthToken()
    throw new UnauthorizedError(extractApiErrorMessage(payload, response.status))
  }
  if (!response.ok) {
    throw new Error(extractApiErrorMessage(payload, response.status))
  }
  return payload
}

export async function fetchRoleWorkspace(role) {
  const baseUrl = getApiBaseUrl()
  const segment = role === 'developer' ? 'developer' : 'customer'
  let response
  try {
    response = await fetch(`${baseUrl}/api/${segment}/workspace`, {
      method: 'GET',
      headers: buildAuthHeaders(),
    })
  } catch {
    throw new Error(`Unable to reach the BriefReady backend at ${baseUrl}.`)
  }

  let payload = null
  try {
    payload = await response.json()
  } catch {
    payload = null
  }

  if (response.status === 401) {
    clearStoredAuthToken()
    throw new UnauthorizedError(extractApiErrorMessage(payload, response.status))
  }
  if (!response.ok) {
    throw new Error(extractApiErrorMessage(payload, response.status))
  }
  return payload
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
    evidenceTranslation: item.evidence_translation ?? '',
  }))

  const unclearRequirements = (data.unclear_requirements || []).map((item) => ({
    id: item.id,
    title: item.title,
    description: item.description,
    impact: item.impact ?? '',
    evidence: item.evidence ?? '',
    evidenceTranslation: item.evidence_translation ?? '',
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

  const vagueTerms = (data.vague_terms || []).map((item, index) => ({
    id: `vague-${index + 1}`,
    term: item.term,
    sourcePhrase: item.source_phrase,
    category: item.category ?? 'unclear_functionality',
    riskLevel: item.risk_level ?? 'medium',
    reason: item.reason,
    impact: item.impact ?? '',
    clarificationQuestion: item.clarification_question ?? '',
  }))

  const contradictions = (data.contradictions || []).map((item, index) => ({
    id: `con-${index + 1}`,
    summary: item.summary,
    details: item.details,
    sourcePhrases: item.source_phrases || [],
    clarificationQuestion: item.clarification_question ?? '',
  }))

  return {
    languageInfo: {
      detectedLanguage: data.language_info?.detected_language || 'English',
      outputLanguage: data.language_info?.output_language || 'English',
      isMixed: Boolean(data.language_info?.is_mixed),
      languagesDetected: data.language_info?.languages_detected || ['English'],
    },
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
export async function analyzeRequestWithApi(clientRequest, outputLanguage = 'auto', signal) {
  const baseUrl = getApiBaseUrl()
  const endpoint = `${baseUrl}/api/analyze`

  let response
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: buildAuthHeaders({
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify({
        client_request: clientRequest,
        output_language: outputLanguage || 'auto',
      }),
      signal,
    })
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw err
    }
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

  if (response.status === 401) {
    clearStoredAuthToken()
    throw new UnauthorizedError(extractApiErrorMessage(payload, response.status))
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
    language_info: brief.languageInfo
      ? {
          detected_language: brief.languageInfo.detectedLanguage || 'English',
          output_language: brief.languageInfo.outputLanguage || 'English',
          is_mixed: Boolean(brief.languageInfo.isMixed),
          languages_detected: brief.languageInfo.languagesDetected || ['English'],
        }
      : null,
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
      evidence_translation: item.evidenceTranslation || '',
    })),
    unclear_requirements: (brief.unclearRequirements || []).map((item) => ({
      id: item.id || '',
      title: item.title || '',
      description: item.description || '',
      impact: item.impact || '',
      evidence: item.evidence ?? '',
      evidence_translation: item.evidenceTranslation || '',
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
    vague_terms: (brief.vagueTerms || []).map((item) => ({
      term: item.term || '',
      source_phrase: item.sourcePhrase || '',
      category: item.category || 'unclear_functionality',
      risk_level: item.riskLevel || 'medium',
      reason: item.reason || '',
      impact: item.impact || '',
      clarification_question: item.clarificationQuestion || '',
    })),
    contradictions: (brief.contradictions || []).map((item) => ({
      summary: item.summary || '',
      details: item.details || '',
      source_phrases: item.sourcePhrases || [],
      clarification_question: item.clarificationQuestion || '',
    })),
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
      headers: buildAuthHeaders({
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify(exportPayload),
    })
  } catch {
    throw new Error(
      `Unable to reach the BriefReady backend at ${baseUrl}. Make sure the FastAPI server is running.`
    )
  }

  if (response.status === 401) {
    clearStoredAuthToken()
    throw new UnauthorizedError('Your session has expired. Please sign in again.')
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

async function requestJson(path, options = {}) {
  const baseUrl = getApiBaseUrl()
  const { method = 'GET', body, headers = {}, signal } = options

  let response
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: buildAuthHeaders({
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      }),
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      signal,
    })
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw err
    }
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

  if (response.status === 401) {
    clearStoredAuthToken()
    throw new UnauthorizedError(extractApiErrorMessage(payload, response.status))
  }

  if (!response.ok) {
    throw new Error(extractApiErrorMessage(payload, response.status))
  }

  return payload
}

export async function fetchMyProjects() {
  return requestJson('/api/projects')
}

export async function fetchAvailableProjects() {
  return requestJson('/api/projects/available')
}

export async function createProjectRequest({ title, description, preferredLanguage = 'auto' }) {
  return requestJson('/api/projects', {
    method: 'POST',
    body: {
      title,
      description,
      preferred_language: preferredLanguage || 'auto',
    },
  })
}

export async function acceptProjectRequest(projectId) {
  return requestJson(`/api/projects/${projectId}/accept`, { method: 'POST' })
}

export async function fetchProjectDetail(projectId) {
  return requestJson(`/api/projects/${projectId}`)
}

export async function runProjectAnalysis(projectId, outputLanguage = null) {
  return requestJson(`/api/projects/${projectId}/analyze`, {
    method: 'POST',
    body: outputLanguage ? { output_language: outputLanguage } : {},
  })
}

export async function sendClarificationQuestions(projectId, questions) {
  return requestJson(`/api/projects/${projectId}/questions`, {
    method: 'POST',
    body: {
      questions: questions.map((q) => ({
        question_text: q.question_text,
        reason: q.reason || '',
        priority: q.priority || 'medium',
      })),
    },
  })
}

export async function submitQuestionAnswers(projectId, answers) {
  return requestJson(`/api/projects/${projectId}/questions/answers`, {
    method: 'POST',
    body: { answers },
  })
}

export async function saveProjectBrief(projectId, brief, finalize = false) {
  return requestJson(`/api/projects/${projectId}/brief`, {
    method: 'PUT',
    body: {
      brief_data: mapBriefToExportPayload(brief),
      finalize: Boolean(finalize),
    },
  })
}

export async function reviewProjectBrief(projectId, { decision, comment = '' }) {
  return requestJson(`/api/projects/${projectId}/brief/review`, {
    method: 'POST',
    body: { decision, comment },
  })
}

export async function updateProjectStatus(projectId, status) {
  return requestJson(`/api/projects/${projectId}/status`, {
    method: 'PATCH',
    body: { status },
  })
}

export async function submitProjectDelivery(
  projectId,
  { title, message, githubUrl = '', liveUrl = '', files = [] }
) {
  const baseUrl = getApiBaseUrl()
  const formData = new FormData()
  formData.append('title', title)
  formData.append('message', message)
  if (githubUrl && githubUrl.trim()) {
    formData.append('github_url', githubUrl.trim())
  }
  if (liveUrl && liveUrl.trim()) {
    formData.append('live_url', liveUrl.trim())
  }
  for (const file of files) {
    formData.append('files', file)
  }

  let response
  try {
    response = await fetch(`${baseUrl}/api/projects/${projectId}/deliveries`, {
      method: 'POST',
      headers: buildAuthHeaders(),
      body: formData,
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

  if (response.status === 401) {
    clearStoredAuthToken()
    throw new UnauthorizedError(extractApiErrorMessage(payload, response.status))
  }
  if (!response.ok) {
    throw new Error(extractApiErrorMessage(payload, response.status))
  }

  return payload
}

export async function reviewProjectDelivery(projectId, deliveryId, { decision, comment = '' }) {
  return requestJson(`/api/projects/${projectId}/deliveries/${deliveryId}/review`, {
    method: 'POST',
    body: { decision, comment },
  })
}

export async function fetchDeliveryFileDownloadUrl(projectId, deliveryId, fileId) {
  return requestJson(`/api/projects/${projectId}/deliveries/${deliveryId}/files/${fileId}/download`)
}
