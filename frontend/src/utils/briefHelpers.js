export const MIN_INPUT_CHARS = 30
export const MAX_INPUT_CHARS = 10000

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
  return ''
}
