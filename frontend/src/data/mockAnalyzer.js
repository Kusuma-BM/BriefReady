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

const PRESET_ANALYSES = {
  'saas-portal': {
    overview: {
      projectTitle: 'B2B Consulting Client Portal',
      clientContext: 'B2B consulting firm transitioning from ad-hoc email and Google Drive workflows',
      timeline: 'Target launch before Q3 summit (exact date unconfirmed)',
      summary:
        'Design and build a responsive client portal enabling customers to authenticate, track project milestones, download invoices, and communicate directly with consultants.',
    },
    clarityScore: {
      score: 64,
      label: 'Moderate Clarity',
      note: 'Placeholder score based on ratio of confirmed scope to open ambiguities and missing specs.',
    },
    confirmedRequirements: [
      {
        id: 'conf-1',
        title: 'Authenticated Client Access',
        description: 'Clients must be able to log in securely to access their dedicated workspace.',
        evidence: 'so customers can log in, view project milestones, download invoices',
      },
      {
        id: 'conf-2',
        title: 'Milestone & Deliverable Visibility',
        description: 'Dashboard displaying active project deliverables and milestone progress.',
        evidence: 'a dashboard showing active deliverables',
      },
      {
        id: 'conf-3',
        title: 'Invoice Downloads',
        description: 'Self-service access for clients to view and download billing invoices.',
        evidence: 'download invoices',
      },
      {
        id: 'conf-4',
        title: 'Client-Consultant Messaging',
        description: 'Built-in communication channel between customers and consulting staff.',
        evidence: 'message our consultants',
      },
      {
        id: 'conf-5',
        title: 'Responsive Mobile Experience',
        description: 'Full usability across desktop and mobile viewports with a clean, modern UI.',
        evidence: 'definitely needs to work great on mobile too',
      },
    ],
    unclearRequirements: [
      {
        id: 'unc-1',
        title: 'Billing System Integration Scope',
        description: 'Unclear which billing platform is used and whether invoices sync live or via PDF upload.',
        impact: 'Determines API integration effort and webhook architecture.',
        evidence: 'needs to connect with our billing system somehow',
      },
      {
        id: 'unc-2',
        title: 'Future Analytics Expectations',
        description: 'No definition of which KPIs, charts, or time ranges belong in MVP vs Phase 2.',
        impact: 'Could cause scope creep if reporting is expected at launch.',
        evidence: 'maybe some simple analytics later',
      },
      {
        id: 'unc-3',
        title: 'Launch Deadline Specificity',
        description: 'Target is anchored to "Q3 summit" without a firm calendar date or UAT buffer.',
        impact: 'Affects sprint planning and MVP feature prioritization.',
        evidence: "hoping to launch before our Q3 summit if possible",
      },
    ],
    missingRequirements: [
      {
        id: 'miss-1',
        title: 'User Roles & Permissions Matrix',
        description: 'No mention of admin vs. consultant vs. client-viewer access rules or multi-user client orgs.',
        impact: 'Critical for data isolation between consulting clients.',
      },
      {
        id: 'miss-2',
        title: 'Notification & Email Preferences',
        description: 'Unspecified whether new messages, invoices, or milestone updates trigger email alerts.',
        impact: 'Required to replace existing email workflows reliably.',
      },
      {
        id: 'miss-3',
        title: 'Google Drive Migration / File Storage',
        description: 'No clarity on whether historical Drive documents must be migrated or linked.',
        impact: 'Impacts onboarding effort and storage limits.',
      },
      {
        id: 'miss-4',
        title: 'Budget & Support Expectations',
        description: 'No budget ceiling, hosting preference, or post-launch maintenance plan stated.',
        impact: 'Needed to propose an accurate fixed-scope or phased estimate.',
      },
    ],
    deliverables: [
      { id: 'del-1', title: 'Discovery & technical architecture brief', owner: 'PM / Tech Lead', completed: true },
      { id: 'del-2', title: 'Wireframes & UI design system (desktop + mobile)', owner: 'Product Design', completed: false },
      { id: 'del-3', title: 'Authentication & role-based client workspace', owner: 'Backend / Frontend', completed: false },
      { id: 'del-4', title: 'Milestones, deliverables & messaging modules', owner: 'Full-Stack', completed: false },
      { id: 'del-5', title: 'Invoice integration & QA testing before Q3 summit', owner: 'Engineering / QA', completed: false },
    ],
    questions: [
      {
        id: 'q-1',
        question: 'Which billing system do you currently use (e.g., Stripe, QuickBooks, Xero), and do you need automated invoice syncing or manual PDF uploads for MVP?',
        reason: 'Clarifies billing integration complexity',
      },
      {
        id: 'q-2',
        question: 'What is the exact calendar date of your Q3 summit, and what is the minimum feature set required to go live by then?',
        reason: 'Locks down launch timeline and MVP scope',
      },
      {
        id: 'q-3',
        question: 'Can multiple stakeholders from the same client company log in, and should they see the same data or have separate permissions?',
        reason: 'Defines multi-tenant access model',
      },
      {
        id: 'q-4',
        question: 'Do historical files in Google Drive need to be migrated into the portal, or only new deliverables going forward?',
        reason: 'Prevents unexpected data migration work',
      },
      {
        id: 'q-5',
        question: 'Should consultants and clients receive email notifications when a new message or invoice is posted?',
        reason: 'Ensures smooth communication handoff',
      },
    ],
  },
  'booking-redesign': {
    overview: {
      projectTitle: 'Multi-Location Wellness Studio Website & Booking Platform',
      clientContext: '3-location wellness studio upgrading marketing presence and online class reservations',
      timeline: 'Pending photography delivery next week; target launch date TBD',
      summary:
        'Redesign the studio marketing website with SEO-focused pages, an interactive multi-location class schedule with filters, online booking/payments, and staff-friendly schedule management.',
    },
    clarityScore: {
      score: 71,
      label: 'Good Baseline Clarity',
      note: 'Placeholder score reflecting clear core booking flows with payment provider and CMS details still open.',
    },
    confirmedRequirements: [
      {
        id: 'conf-1',
        title: 'Multi-Location Class Schedule',
        description: 'Weekly class schedule supporting all 3 studio locations with instructor and class-type filters.',
        evidence: 'browse weekly schedules, filter by instructor or class type, and reserve a spot online',
      },
      {
        id: 'conf-2',
        title: 'Visual Brand Direction',
        description: 'Sage green and cream color palette paired with new studio photography.',
        evidence: 'brand colors are sage green and cream, and we have new photography coming next week',
      },
      {
        id: 'conf-3',
        title: 'Staff Schedule Management',
        description: 'Non-technical front-desk staff can update class times independently.',
        evidence: 'easy for our front-desk staff to update class times without calling a developer',
      },
      {
        id: 'conf-4',
        title: 'Performance & SEO Foundation',
        description: 'Fast page loads and search-engine-friendly site structure.',
        evidence: 'fast, SEO-friendly',
      },
    ],
    unclearRequirements: [
      {
        id: 'unc-1',
        title: 'Payment Processor Selection',
        description: 'Client has not chosen between Stripe and Square for checkout and membership credits.',
        impact: 'Changes checkout SDK, POS sync, and fee structure.',
        evidence: "haven't decided on Stripe vs Square yet",
      },
      {
        id: 'unc-2',
        title: 'Membership Credit Rules',
        description: 'Unclear how monthly credits renew, expire, roll over, or handle late cancellations.',
        impact: 'Directly drives booking ledger and refund logic.',
        evidence: 'pay when they book or use their monthly membership credits',
      },
    ],
    missingRequirements: [
      {
        id: 'miss-1',
        title: 'Existing Booking Software & Data',
        description: 'No mention of whether an existing tool (e.g., Mindbody, ClassPass) holds current member balances.',
        impact: 'Critical if active member credits must carry over at launch.',
      },
      {
        id: 'miss-2',
        title: 'Waitlist, Cancellation & Capacity Policies',
        description: 'No rules provided for class capacity limits, waitlists, or cancellation windows.',
        impact: 'Essential for real-world front-desk operations.',
      },
      {
        id: 'miss-3',
        title: 'Target Launch Date & Budget',
        description: 'No target go-live date or budget range specified.',
        impact: 'Needed to align custom build vs. embedded booking engine options.',
      },
    ],
    deliverables: [
      { id: 'del-1', title: 'Information architecture & SEO sitemap', owner: 'UX / Strategy', completed: true },
      { id: 'del-2', title: 'Sage & cream responsive design system', owner: 'UI Design', completed: false },
      { id: 'del-3', title: 'Filterable 3-location schedule & booking flow', owner: 'Frontend', completed: false },
      { id: 'del-4', title: 'Payment & membership credit checkout integration', owner: 'Backend', completed: false },
      { id: 'del-5', title: 'Front-desk CMS training & launch checklist', owner: 'PM / QA', completed: false },
    ],
    questions: [
      {
        id: 'q-1',
        question: 'Are you currently using a studio platform like Mindbody or Square Appointments, and do existing member credits need to be migrated?',
        reason: 'Determines migration and integration approach',
      },
      {
        id: 'q-2',
        question: 'Between Stripe and Square, do you already use one for in-studio point-of-sale purchases?',
        reason: 'Helps finalize payment provider quickly',
      },
      {
        id: 'q-3',
        question: 'What are your policies for class capacity limits, waitlists, and late cancellations or no-shows?',
        reason: 'Defines booking business rules',
      },
      {
        id: 'q-4',
        question: 'What is your target launch window once the new photography arrives next week?',
        reason: 'Establishes delivery timeline',
      },
    ],
  },
}

const KEYWORD_RULES = [
  {
    pattern: /\b(login|auth|sign in|signup|account|users?|roles?|permissions?)\b/i,
    confirmed: {
      title: 'User Authentication & Access',
      description: 'Provide user sign-in and account access tailored to the stated audience.',
    },
    deliverable: { title: 'Authentication & user access flow', owner: 'Backend / Frontend' },
  },
  {
    pattern: /\b(mobile|responsive|ios|android|phone|tablet)\b/i,
    confirmed: {
      title: 'Mobile & Responsive Support',
      description: 'Ensure layouts and interactions adapt cleanly across mobile and desktop screens.',
    },
    deliverable: { title: 'Responsive UI verification across breakpoints', owner: 'Frontend / QA' },
  },
  {
    pattern: /\b(dashboard|analytics|report|metrics|charts?)\b/i,
    confirmed: {
      title: 'Dashboard & Reporting Views',
      description: 'Surface key operational status and metrics in a structured dashboard view.',
    },
    deliverable: { title: 'Core dashboard layout & summary widgets', owner: 'Frontend' },
  },
  {
    pattern: /\b(pay|payment|stripe|square|billing|invoice|checkout|subscription)\b/i,
    confirmed: {
      title: 'Billing & Payment Workflow',
      description: 'Support payment collection, invoicing, or billing visibility as requested.',
    },
    deliverable: { title: 'Billing / payment integration setup', owner: 'Backend' },
  },
  {
    pattern: /\b(api|integrat|sync|webhook|crm|erp|drive|slack|email)\b/i,
    unclear: {
      title: 'Third-Party Integration Depth',
      description: 'External integration mentioned without specifying API credentials, sync direction, or error handling.',
      impact: 'Significantly affects technical estimation and edge-case handling.',
    },
    question: {
      question: 'Which exact third-party tools need to integrate at launch, and is data sync one-way or two-way?',
      reason: 'Clarifies integration boundaries',
    },
  },
  {
    pattern: /\b(soon|asap|q[1-4]|next month|next week|maybe|later|somehow|kind of|like)\b/i,
    unclear: {
      title: 'Tentative Scope or Timeline Language',
      description: 'Request includes open-ended phrasing around timing, priorities, or future features.',
      impact: 'Needs firm MVP boundaries before committing to a schedule.',
    },
    question: {
      question: 'Which items are strict MVP requirements for launch versus nice-to-have additions for Phase 2?',
      reason: 'Protects schedule and budget',
    },
  },
]

function splitSentences(text) {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12)
}

function findMatchingSentence(sentences, regex, fallback) {
  const match = sentences.find((s) => regex.test(s))
  if (match) {
    return match.length > 130 ? `${match.slice(0, 127)}...` : match
  }
  return fallback
}

function buildDynamicAnalysis(rawText) {
  const sentences = splitSentences(rawText)
  const firstSentence = sentences[0] || rawText.trim().slice(0, 120)

  const confirmedRequirements = []
  const unclearRequirements = []
  const deliverables = [
    { id: 'del-1', title: 'Project scope & technical specification sign-off', owner: 'PM / Lead', completed: true },
    { id: 'del-2', title: 'UX wireframes & responsive UI design', owner: 'Design', completed: false },
  ]
  const questions = []

  KEYWORD_RULES.forEach((rule, index) => {
    if (!rule.pattern.test(rawText)) return
    const evidence = findMatchingSentence(sentences, rule.pattern, firstSentence)

    if (rule.confirmed) {
      confirmedRequirements.push({
        id: `conf-dyn-${index}`,
        title: rule.confirmed.title,
        description: rule.confirmed.description,
        evidence,
      })
    }
    if (rule.unclear) {
      unclearRequirements.push({
        id: `unc-dyn-${index}`,
        title: rule.unclear.title,
        description: rule.unclear.description,
        impact: rule.unclear.impact,
        evidence,
      })
    }
    if (rule.deliverable) {
      deliverables.push({
        id: `del-dyn-${index}`,
        title: rule.deliverable.title,
        owner: rule.deliverable.owner,
        completed: false,
      })
    }
    if (rule.question) {
      questions.push({
        id: `q-dyn-${index}`,
        question: rule.question.question,
        reason: rule.question.reason,
      })
    }
  })

  if (confirmedRequirements.length === 0) {
    confirmedRequirements.push({
      id: 'conf-fallback-1',
      title: 'Core Project Request',
      description: 'Primary business objective captured from the initial client message.',
      evidence: firstSentence,
    })
  }

  if (unclearRequirements.length === 0 && sentences.length > 1) {
    unclearRequirements.push({
      id: 'unc-fallback-1',
      title: 'Implementation Details & Acceptance Criteria',
      description: 'High-level goal is stated, but concrete user flows and edge cases are not yet defined.',
      impact: 'Requires a short discovery workshop before sprint estimation.',
      evidence: sentences[1].length > 130 ? `${sentences[1].slice(0, 127)}...` : sentences[1],
    })
  }

  const missingRequirements = [
    {
      id: 'miss-dyn-1',
      title: 'Target Launch Date & Milestones',
      description: 'No firm deadline or review cadence is specified in the pasted request.',
      impact: 'Needed to establish delivery phases and resource allocation.',
    },
    {
      id: 'miss-dyn-2',
      title: 'Success Metrics & Constraints',
      description: 'Budget range, hosting preferences, and measurable success criteria are absent.',
      impact: 'Prevents misaligned technical architecture choices.',
    },
    {
      id: 'miss-dyn-3',
      title: 'Stakeholder Approval & Content Ownership',
      description: 'Unclear who owns final copy, brand assets, and user acceptance testing sign-off.',
      impact: 'Common source of pre-launch delays.',
    },
  ]

  deliverables.push({
    id: 'del-final',
    title: 'QA testing, stakeholder walkthrough & launch handoff',
    owner: 'Engineering / QA',
    completed: false,
  })

  if (questions.length < 3) {
    questions.push(
      {
        id: 'q-base-1',
        question: 'What is your target launch window, and are there any fixed business events driving that date?',
        reason: 'Establishes schedule constraints',
      },
      {
        id: 'q-base-2',
        question: 'Who will provide final brand assets, copy, and UAT sign-off during the build?',
        reason: 'Clarifies client responsibilities',
      },
      {
        id: 'q-base-3',
        question: 'Are there existing systems, accounts, or data exports we need to work around?',
        reason: 'Uncovers hidden technical dependencies',
      }
    )
  }

  const totalSignals = confirmedRequirements.length + unclearRequirements.length + missingRequirements.length
  const computedScore = Math.max(
    38,
    Math.min(82, Math.round((confirmedRequirements.length / Math.max(1, totalSignals)) * 100 + 28))
  )

  return {
    overview: {
      projectTitle: 'Custom Client Project Brief',
      clientContext: `Extracted from ${sentences.length} client statement${sentences.length === 1 ? '' : 's'} (${rawText.trim().split(/\s+/).length} words)`,
      timeline: /\b(q[1-4]|week|month|deadline|launch)\b/i.test(rawText)
        ? 'Tentative timing mentioned — requires date confirmation'
        : 'Not specified in request',
      summary: `Structured project brief generated from client requirements: "${firstSentence.length > 140 ? `${firstSentence.slice(0, 137)}...` : firstSentence}"`,
    },
    clarityScore: {
      score: computedScore,
      label: computedScore >= 70 ? 'Good Baseline Clarity' : computedScore >= 55 ? 'Moderate Clarity' : 'Needs Clarification',
      note: 'Placeholder score calculated locally until AI/backend scoring is connected.',
    },
    confirmedRequirements,
    unclearRequirements,
    missingRequirements,
    deliverables,
    questions,
  }
}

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

/**
 * Simulates an async project brief analysis using mock/local extraction.
 * Throws a readable error if input contains no meaningful words (e.g., symbols only).
 */
export function analyzeClientRequest(rawText) {
  return new Promise((resolve, reject) => {
    const trimmed = rawText.trim()

    setTimeout(() => {
      const words = trimmed.match(/[a-zA-Z]{2,}/g) || []
      if (words.length < 5) {
        reject(
          new Error(
            'Could not extract meaningful project requirements from this input. Please include at least a few descriptive sentences.'
          )
        )
        return
      }

      const matchedPreset = EXAMPLE_REQUESTS.find((ex) => ex.text.trim() === trimmed)
      const base = matchedPreset
        ? structuredClone(PRESET_ANALYSES[matchedPreset.id])
        : buildDynamicAnalysis(trimmed)

      const evidence = buildEvidenceList(base.confirmedRequirements, base.unclearRequirements)

      resolve({
        ...base,
        evidence,
        sourceText: trimmed,
        generatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      })
    }, 750)
  })
}
