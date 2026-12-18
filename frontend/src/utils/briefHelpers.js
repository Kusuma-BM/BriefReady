export const MIN_INPUT_CHARS = 30
export const MAX_INPUT_CHARS = 10000
export const MIN_WORD_COUNT = 5

export const OUTPUT_LANGUAGE_OPTIONS = [
  { value: 'auto', label: 'Same as input language' },
  { value: 'English', label: 'English' },
  { value: 'Kannada', label: 'Kannada (ಕನ್ನಡ)' },
  { value: 'Hindi', label: 'Hindi (हिन्दी)' },
  { value: 'Telugu', label: 'Telugu (తెలుగు)' },
  { value: 'Tamil', label: 'Tamil (தமிழ்)' },
]

const SCRIPT_PATTERNS = {
  Kannada: /[\u0C80-\u0CFF]/g,
  Hindi: /[\u0900-\u097F]/g,
  Telugu: /[\u0C00-\u0C7F]/g,
  Tamil: /[\u0B80-\u0BFF]/g,
  English: /[A-Za-z]/g,
}

function hasSupportedLetter(token) {
  for (let i = 0; i < token.length; i += 1) {
    const code = token.charCodeAt(i)
    if (
      (code >= 65 && code <= 90) ||
      (code >= 97 && code <= 122) ||
      (code >= 0x0900 && code <= 0x097f) ||
      (code >= 0x0b80 && code <= 0x0bff) ||
      (code >= 0x0c00 && code <= 0x0cff)
    ) {
      return true
    }
  }
  return false
}

function countMeaningfulWords(text) {
  return text
    .split(/[\s,.;:!?।()[\]{}"'“”/\\|-]+/)
    .filter((token) => token.length >= 2 && hasSupportedLetter(token)).length
}

export function detectInputLanguagePreview(text) {
  const trimmed = (text || '').trim()
  if (!trimmed) {
    return null
  }

  const counts = {}
  let total = 0
  for (const [lang, regex] of Object.entries(SCRIPT_PATTERNS)) {
    const matches = trimmed.match(regex)
    const count = matches ? matches.length : 0
    counts[lang] = count
    total += count
  }

  if (total === 0) {
    return null
  }

  const present = Object.entries(counts)
    .filter(([, count]) => count >= 3 && count / total >= 0.08)
    .sort((a, b) => b[1] - a[1])
    .map(([lang]) => lang)

  if (present.length === 0) {
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0]
    return { detectedLanguage: top, isMixed: false, languagesDetected: [top] }
  }

  const indic = present.filter((lang) => lang !== 'English')
  let primary = present[0]
  if (indic.length > 0) {
    const indicTop = indic.sort((a, b) => counts[b] - counts[a])[0]
    if (counts[indicTop] >= 5 || counts[indicTop] >= counts.English) {
      primary = indicTop
    }
  }

  const significant = present.filter((lang) => counts[lang] >= 6 && counts[lang] / total >= 0.12)
  const isMixed = significant.length >= 2
  return {
    detectedLanguage: primary,
    isMixed,
    languagesDetected: isMixed ? significant : [primary],
  }
}

let nextIdCounter = 1

export function createItemId(prefix) {
  nextIdCounter += 1
  return `${prefix}-${nextIdCounter}`
}

export const EXAMPLE_REQUESTS = [
  {
    id: 'saas-portal',
    label: 'B2B Client Portal',
    text: `Hey team! We need to build a modern client portal for our B2B consulting firm so customers can log in, view project milestones, download invoices, and message our consultants. It should feel clean and premium like Linear or Stripe, and definitely needs to work great on mobile too.

Right now our team manages everything across email and Google Drive and it's getting messy. We'd like a dashboard showing active deliverables and maybe some simple analytics later. Also needs to connect with our billing system somehow, and we're hoping to launch before our Q3 summit if possible. Let us know what you need from us to get started!`,
  },
  {
    id: 'booking-redesign',
    label: 'Wellness Booking Site',
    text: `Hi! We are looking to redesign our wellness studio website and add online class booking for our 3 locations. Visitors should be able to browse weekly schedules, filter by instructor or class type, and reserve a spot online.

We want people to pay when they book or use their monthly membership credits, though we haven't decided on Stripe vs Square yet. Our brand colors are sage green and cream, and we have new photography coming next week. Ideally the site is fast, SEO-friendly, and easy for our front-desk staff to update class times without calling a developer.`,
  },
]

export function buildEvidenceList(confirmedRequirements, unclearRequirements) {
  const list = []
  confirmedRequirements.forEach((item) => {
    if (item.evidence) {
      list.push({
        id: `ev-${item.id}`,
        phrase: item.evidence,
        translation: item.evidenceTranslation || '',
        category: 'Confirmed',
        interpretation: item.title,
      })
    }
  })
  unclearRequirements.forEach((item) => {
    if (item.evidence) {
      list.push({
        id: `ev-${item.id}`,
        phrase: item.evidence,
        translation: item.evidenceTranslation || '',
        category: 'Unclear',
        interpretation: item.title,
      })
    }
  })
  return list
}

export function validateClientInput(text) {
  const trimmed = text.trim()
  if (!trimmed) {
    return 'Please paste or enter client requirements before analyzing.'
  }
  if (trimmed.length < MIN_INPUT_CHARS) {
    return `Please provide at least ${MIN_INPUT_CHARS} characters so BriefReady has enough context to analyze.`
  }
  if (trimmed.length > MAX_INPUT_CHARS) {
    return `Input exceeds the ${MAX_INPUT_CHARS.toLocaleString()} character limit. Please shorten the text.`
  }
  if (countMeaningfulWords(trimmed) < MIN_WORD_COUNT) {
    return `Please include at least ${MIN_WORD_COUNT} meaningful words so BriefReady can analyze your request.`
  }
  return ''
}

export const PROJECT_STATUS_STEPS = [
  'Open',
  'Assigned',
  'Clarification',
  'Brief Approved',
  'In Progress',
  'Delivered',
  'Completed',
]

export const MAX_DELIVERY_FILES = 10
export const MAX_DELIVERY_FILE_BYTES = 10 * 1024 * 1024
export const MAX_DELIVERY_TOTAL_BYTES = 25 * 1024 * 1024
export const DELIVERY_FILE_ACCEPT =
  '.zip,.pdf,.docx,.txt,.md,.csv,.log,.png,.jpg,.jpeg,.py,.js,.jsx,.ts,.tsx,.css,.html,.json,.sql,.yml,.yaml,.xml'

export function formatFileSize(bytes) {
  const num = Number(bytes) || 0
  if (num < 1024) return `${num} B`
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`
  return `${(num / (1024 * 1024)).toFixed(2)} MB`
}

export function getStatusBadgeClass(status) {
  switch (status) {
    case 'Open':
      return 'status-badge status-open'
    case 'Assigned':
      return 'status-badge status-assigned'
    case 'Clarification':
      return 'status-badge status-clarification'
    case 'Brief Approved':
      return 'status-badge status-approved'
    case 'In Progress':
      return 'status-badge status-progress'
    case 'Delivered':
      return 'status-badge status-delivered'
    case 'Completed':
      return 'status-badge status-completed'
    default:
      return 'status-badge'
  }
}

export function formatProjectDate(isoString) {
  if (!isoString) return 'Just now'
  try {
    return new Date(isoString).toLocaleString([], {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return isoString
  }
}
