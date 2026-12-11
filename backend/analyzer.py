import re

from schemas import (
    AnalyzeResponse,
    ClarityScore,
    ClientQuestion,
    ConfirmedRequirement,
    Contradiction,
    DeliverableItem,
    MissingRequirement,
    ProjectOverview,
    UnclearRequirement,
    VagueTerm,
)

CONFIRMED_RULES = [
    (
        re.compile(r"\b(log\s*in|login|auth|sign\s*in|account|portal)\b", re.IGNORECASE),
        "Authenticated User Access",
        "Provide secure sign-in and dedicated account access for users.",
        ("Authentication & user workspace", "Backend / Frontend"),
    ),
    (
        re.compile(r"\b(mobile|responsive|ios|android|phone|tablet)\b", re.IGNORECASE),
        "Mobile & Responsive Support",
        "Ensure layouts and core workflows operate smoothly across mobile and desktop devices.",
        ("Responsive UI implementation & testing", "Frontend / QA"),
    ),
    (
        re.compile(r"\b(dashboard|milestone|deliverable|status|track)\b", re.IGNORECASE),
        "Dashboard & Progress Visibility",
        "Provide a structured dashboard view showing active project status or deliverables.",
        ("Core dashboard views & status tracking", "Frontend"),
    ),
    (
        re.compile(r"\b(invoice|billing|payment|stripe|square|checkout|pay)\b", re.IGNORECASE),
        "Billing or Payment Functionality",
        "Support billing visibility, invoice downloads, or payment collection.",
        ("Billing / payment workflow integration", "Backend"),
    ),
    (
        re.compile(r"\b(message|messaging|chat|notify|communication|booking|reserve|schedule)\b", re.IGNORECASE),
        "Interactive Core Workflow",
        "Enable users to complete the primary interactive workflow described in the request.",
        ("Primary user workflow module", "Full-Stack"),
    ),
]

UNCLEAR_RULES = [
    (
        re.compile(r"\b(connect|integrat|sync|billing system|api|webhook|crm)\b", re.IGNORECASE),
        "Third-Party Integration Scope",
        "External system integration is requested without specifying the provider, API format, or sync direction.",
        "Determines backend architecture, authentication flow, and integration effort.",
    ),
    (
        re.compile(r"\b(analytics|report|metrics|later|maybe|phase\s*2)\b", re.IGNORECASE),
        "Optional / Phase-2 Feature Boundaries",
        "Secondary features or analytics are mentioned tentatively without clear MVP vs. post-launch separation.",
        "Risks scope creep if expectations differ at kickoff.",
    ),
    (
        re.compile(r"\b(q[1-4]|summit|soon|asap|next week|next month|possible)\b", re.IGNORECASE),
        "Target Launch Window Specificity",
        "Timing references an informal milestone or window rather than a firm calendar date.",
        "Affects sprint sizing, QA buffer, and MVP prioritization.",
    ),
]

VAGUE_TERM_PATTERNS = [
    (
        re.compile(r"\bsomehow\b", re.IGNORECASE),
        "somehow",
        "Integration mechanism or data flow is unspecified.",
    ),
    (
        re.compile(r"\bmaybe\b", re.IGNORECASE),
        "maybe",
        "Feature inclusion in MVP vs. Phase 2 is undecided.",
    ),
    (
        re.compile(r"\blater\b", re.IGNORECASE),
        "later",
        "Post-launch timeline and dependencies are not defined.",
    ),
    (
        re.compile(r"\bsimple\b", re.IGNORECASE),
        "simple",
        "Subjective complexity term; lacks concrete acceptance criteria.",
    ),
    (
        re.compile(r"\bclean\b|\bmodern\b|\bpremium\b", re.IGNORECASE),
        "clean / modern / premium",
        "Visual quality expectation without specific design system or brand references.",
    ),
    (
        re.compile(r"\bfast\b|\bsoon\b|\basap\b", re.IGNORECASE),
        "fast / soon / ASAP",
        "Performance or delivery expectation lacks measurable targets.",
    ),
]

MISSING_BASELINE_ITEMS = [
    (
        "User Roles & Permissions",
        "Access levels, admin capabilities, and multi-user permissions are not specified.",
        "Required to design authorization rules and data isolation.",
    ),
    (
        "Budget & Hosting Constraints",
        "Target budget range, cloud provider preference, and ongoing support expectations are not specified.",
        "Needed to align technical scope and deployment architecture.",
    ),
    (
        "Acceptance Criteria & Launch Sign-Off",
        "QA benchmarks, browser/device matrix, and final stakeholder sign-off process are not specified.",
        "Prevents launch delays during user acceptance testing.",
    ),
]

CONTRADICTION_PAIRS = [
    (
        re.compile(r"\b(no login|without login|public only|no account)\b", re.IGNORECASE),
        re.compile(r"\b(log\s*in|login|user account|personal dashboard|invoice)\b", re.IGNORECASE),
        "Anonymous access vs. authenticated data",
        "Request references avoiding user login while also requiring private account or billing features.",
    ),
    (
        re.compile(r"\b(simple|quick|minimal|mvp|without calling a developer)\b", re.IGNORECASE),
        re.compile(r"\b(billing system|analytics|multi-location|custom integration|api)\b", re.IGNORECASE),
        "Lightweight scope vs. complex integrations",
        "Request frames the build as simple or low-maintenance while introducing multi-system integrations or analytics.",
    ),
]


def _split_sentences(text: str) -> list[str]:
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+|\n+", text) if s.strip()]
    return sentences if sentences else [text.strip()]


def _clip_phrase(phrase: str, max_len: int = 160) -> str:
    return phrase if len(phrase) <= max_len else f"{phrase[: max_len - 3].rstrip()}..."


def _find_evidence_sentence(sentences: list[str], pattern: re.Pattern[str], fallback: str) -> str:
    for sentence in sentences:
        if pattern.search(sentence):
            return _clip_phrase(sentence)
    return _clip_phrase(fallback)


def _extract_vague_terms(sentences: list[str]) -> list[VagueTerm]:
    found: list[VagueTerm] = []
    seen_terms: set[str] = set()
    for sentence in sentences:
        for pattern, label, reason in VAGUE_TERM_PATTERNS:
            if label not in seen_terms and pattern.search(sentence):
                seen_terms.add(label)
                found.append(
                    VagueTerm(
                        term=label,
                        source_phrase=_clip_phrase(sentence),
                        reason=reason,
                    )
                )
    return found


def _extract_contradictions(sentences: list[str]) -> list[Contradiction]:
    full_text = " ".join(sentences)
    found: list[Contradiction] = []
    for pattern_a, pattern_b, summary, details in CONTRADICTION_PAIRS:
        if pattern_a.search(full_text) and pattern_b.search(full_text):
            phrase_a = _find_evidence_sentence(sentences, pattern_a, sentences[0])
            phrase_b = _find_evidence_sentence(sentences, pattern_b, sentences[-1])
            if phrase_a != phrase_b:
                found.append(
                    Contradiction(
                        summary=summary,
                        details=details,
                        source_phrases=[phrase_a, phrase_b],
                    )
                )
    return found


def generate_mock_analysis(client_request: str) -> AnalyzeResponse:
    """Build a deterministic, evidence-backed mock project brief from raw client text."""
    sentences = _split_sentences(client_request)
    first_sentence = sentences[0]
    word_count = len(re.findall(r"\S+", client_request))

    confirmed: list[ConfirmedRequirement] = []
    unclear: list[UnclearRequirement] = []
    deliverables: list[DeliverableItem] = [
        DeliverableItem(
            id="del-1",
            title="Project brief & technical specification sign-off",
            owner="PM / Tech Lead",
            completed=True,
        ),
        DeliverableItem(
            id="del-2",
            title="UX wireframes & responsive UI design",
            owner="Product Design",
            completed=False,
        ),
    ]

    for idx, (pattern, title, description, deliverable_meta) in enumerate(CONFIRMED_RULES, start=1):
        if pattern.search(client_request):
            confirmed.append(
                ConfirmedRequirement(
                    id=f"conf-{len(confirmed) + 1}",
                    title=title,
                    description=description,
                    evidence=_find_evidence_sentence(sentences, pattern, first_sentence),
                )
            )
            deliverables.append(
                DeliverableItem(
                    id=f"del-{len(deliverables) + 1}",
                    title=deliverable_meta[0],
                    owner=deliverable_meta[1],
                    completed=False,
                )
            )

    if not confirmed:
        confirmed.append(
            ConfirmedRequirement(
                id="conf-1",
                title="Primary Project Objective",
                description="Core functional request captured from the client's opening statement.",
                evidence=_clip_phrase(first_sentence),
            )
        )

    for pattern, title, description, impact in UNCLEAR_RULES:
        if pattern.search(client_request):
            unclear.append(
                UnclearRequirement(
                    id=f"unc-{len(unclear) + 1}",
                    title=title,
                    description=description,
                    impact=impact,
                    evidence=_find_evidence_sentence(sentences, pattern, first_sentence),
                )
            )

    if not unclear:
        fallback_sentence = sentences[1] if len(sentences) > 1 else first_sentence
        unclear.append(
            UnclearRequirement(
                id="unc-1",
                title="Detailed Workflow & Edge Cases",
                description="High-level goals are stated, but step-by-step acceptance criteria need confirmation.",
                impact="Clarifying edge cases prevents rework during engineering sprints.",
                evidence=_clip_phrase(fallback_sentence),
            )
        )

    missing = [
        MissingRequirement(
            id=f"miss-{idx}",
            title=title,
            description=description,
            impact=impact,
            status="not_specified",
            evidence=None,
        )
        for idx, (title, description, impact) in enumerate(MISSING_BASELINE_ITEMS, start=1)
    ]

    deliverables.append(
        DeliverableItem(
            id=f"del-{len(deliverables) + 1}",
            title="QA verification & launch readiness walkthrough",
            owner="Engineering / QA",
            completed=False,
        )
    )

    vague_terms = _extract_vague_terms(sentences)
    contradictions = _extract_contradictions(sentences)

    questions = [
        ClientQuestion(
            id=f"q-{idx}",
            question=f"Regarding '{item.title}': {item.description} Can you share exact requirements or provider details?",
            reason=item.impact,
            priority="high",
        )
        for idx, item in enumerate(unclear, start=1)
    ]
    questions.append(
        ClientQuestion(
            id=f"q-{len(questions) + 1}",
            question="Who are the distinct user roles, and what permissions should each role have?",
            reason="Addresses missing role and permission specifications",
            priority="high",
        )
    )
    questions.append(
        ClientQuestion(
            id=f"q-{len(questions) + 1}",
            question="What is your target budget range and firm launch deadline?",
            reason="Addresses missing timeline and budget constraints",
            priority="medium",
        )
    )

    total_items = len(confirmed) + len(unclear) + len(missing)
    raw_score = round((len(confirmed) / max(1, total_items)) * 100 + 25 - len(vague_terms) * 3 - len(contradictions) * 5)
    score = max(30, min(88, raw_score))
    label = "Good Baseline Clarity" if score >= 70 else "Moderate Clarity" if score >= 52 else "Needs Clarification"

    has_timeline_hint = bool(re.search(r"\b(q[1-4]|week|month|deadline|launch|summit)\b", client_request, re.IGNORECASE))
    overview = ProjectOverview(
        project_title="Client Project Brief (Mock Analysis)",
        client_context=f"Parsed from {len(sentences)} statement(s) ({word_count} words)",
        target_timeline="Tentative timing mentioned — confirm exact date" if has_timeline_hint else "Not specified in client request",
        summary=f"Structured brief extracted from client input: \"{_clip_phrase(first_sentence, 140)}\"",
    )

    return AnalyzeResponse(
        project_overview=overview,
        confirmed_requirements=confirmed,
        unclear_requirements=unclear,
        missing_requirements=missing,
        deliverables_checklist=deliverables,
        client_questions=questions,
        clarity_score=ClarityScore(
            score=score,
            label=label,
            note="Mock heuristic score; will be replaced by Adaption Labs AI evaluation later.",
        ),
        vague_terms=vague_terms,
        contradictions=contradictions,
    )
