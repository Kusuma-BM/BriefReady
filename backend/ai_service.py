import json
import re
from typing import Any

import httpx
from pydantic import ValidationError

from config import Settings, get_settings
from language_utils import DetectedLanguageInfo, detect_input_language
from schemas import (
    AnalyzeResponse,
    ClarityScore,
    ClientQuestion,
    ConfirmedRequirement,
    Contradiction,
    DeliverableItem,
    LanguageInfo,
    MissingRequirement,
    ProjectOverview,
    UnclearRequirement,
    VagueTerm,
)


class AIConfigurationError(Exception):
    """Raised when required AI provider settings are missing or invalid."""


class AIRateLimitError(Exception):
    """Raised when Adaption Labs rate-limits the request (HTTP 429)."""


class AITimeoutError(Exception):
    """Raised when the request to Adaption Labs times out."""


class AIServiceError(Exception):
    """Raised when Adaption Labs returns an API error or invalid structured output."""


SYSTEM_INSTRUCTIONS = """You are BriefReady, a concise multilingual scoping analyst for English, Kannada, Hindi, Telugu, and Tamil (including mixed-language requests).
Return ONE compact raw JSON object matching the schema (no preamble/markdown). Keep every description, impact, and reason concise (1 short sentence <= 15 words). Limit each list to 3-4 high-signal items (up to 5 for `client_questions`), except include ALL genuine contradictions.

Multilingual & Evidence Rules:
- Analyze the request directly in its original language(s) without losing context.
- Write all generated text in `Required Output Language`.
- Copy `evidence`, `vague_terms.source_phrase`, and `contradictions.source_phrases` VERBATIM from `[Original Client Request]` in the original script.
- Set `evidence_translation` to a faithful translation of `evidence` ONLY when `evidence` is in a different language than `Required Output Language`; otherwise set `evidence_translation` to `""`.
- Preserve names, numbers, dates, currency values, and technical terms exactly. If uncertain about a phrase, mark it in `unclear_requirements` instead of guessing.

Section Rules:
1. `confirmed_requirements`: Only capabilities explicitly stated. NEVER infer login/auth, accounts, admin panels, responsive web support, tech stacks, or deadlines.
2. `unclear_requirements`: Subjective/vague requirements, undefined behaviors, or ambiguous scope with exact `evidence` and `impact`.
3. `missing_requirements`: Critical project/domain gaps NOT mentioned (no generic filler unless relevant). Always `"status": "not_specified"` and `"evidence": null`.
4. `deliverables_checklist`: Concrete deliverables ONLY for explicitly requested features (`completed: false`).
5. `client_questions`: Specific, prioritized (`high`/`medium`/`low`) questions tied to unclear/missing gaps; no duplicates.
6. `contradictions`: Genuine logical impossibilities ONLY (e.g., offline-only vs active internet required, no registration vs mandatory login; NEVER treat normal tension like "simple" + "all features" or ordinary missing info as a contradiction). Provide 2+ exact `source_phrases`, `summary`, `details`, `clarification_question`, or `[]` if none exist.
7. `vague_terms`: Only open-ended/ambiguous phrases causing real scope, timeline, or quality risk (e.g., "modern", "simple", "user-friendly", "ASAP", "unlimited revisions", "all necessary features", "excellent performance", "strong security"). Return `[]` if none exist; NEVER flag concrete specs like exact counts ("4 photos"), named pages, provided content, or calendar dates ("July 10"). Include `term`, exact `source_phrase`, `category` (`unclear_functionality`/`timeline_risk`/`scope_expansion`/`quality_expectations`), `risk_level` (`high`/`medium`/`low`), `reason`, `impact`, and `clarification_question`."""

HEDGING_PATTERN = re.compile(
    r"\b(maybe|might|possibly|perhaps|somehow|later|if possible|probably|not sure|haven't decided|undecided|tbd|or\b|vs\.?|asap|soon|etc\.?)\b",
    re.IGNORECASE,
)


def _build_strict_response_schema() -> dict[str, Any]:
    """Return a flattened JSON Schema compatible with strict structured output decoding."""
    return {
        "type": "object",
        "additionalProperties": False,
        "required": [
            "project_overview",
            "confirmed_requirements",
            "unclear_requirements",
            "missing_requirements",
            "deliverables_checklist",
            "client_questions",
            "clarity_score",
            "vague_terms",
            "contradictions",
        ],
        "properties": {
            "project_overview": {
                "type": "object",
                "additionalProperties": False,
                "required": ["project_title", "client_context", "target_timeline", "summary"],
                "properties": {
                    "project_title": {"type": "string"},
                    "client_context": {"type": "string"},
                    "target_timeline": {"type": "string"},
                    "summary": {"type": "string"},
                },
            },
            "confirmed_requirements": {
                "type": "array",
                "items": {
                    "type": "object",
                    "additionalProperties": False,
                    "required": ["title", "description", "evidence", "evidence_translation"],
                    "properties": {
                        "title": {"type": "string"},
                        "description": {"type": "string"},
                        "evidence": {"type": "string"},
                        "evidence_translation": {"type": "string"},
                    },
                },
            },
            "unclear_requirements": {
                "type": "array",
                "items": {
                    "type": "object",
                    "additionalProperties": False,
                    "required": ["title", "description", "impact", "evidence", "evidence_translation"],
                    "properties": {
                        "title": {"type": "string"},
                        "description": {"type": "string"},
                        "impact": {"type": "string"},
                        "evidence": {"type": "string"},
                        "evidence_translation": {"type": "string"},
                    },
                },
            },
            "missing_requirements": {
                "type": "array",
                "items": {
                    "type": "object",
                    "additionalProperties": False,
                    "required": ["title", "description", "impact", "status", "evidence"],
                    "properties": {
                        "title": {"type": "string"},
                        "description": {"type": "string"},
                        "impact": {"type": "string"},
                        "status": {"type": "string", "enum": ["not_specified"]},
                        "evidence": {"type": "null"},
                    },
                },
            },
            "deliverables_checklist": {
                "type": "array",
                "items": {
                    "type": "object",
                    "additionalProperties": False,
                    "required": ["title", "owner", "completed"],
                    "properties": {
                        "title": {"type": "string"},
                        "owner": {"type": "string"},
                        "completed": {"type": "boolean"},
                    },
                },
            },
            "client_questions": {
                "type": "array",
                "items": {
                    "type": "object",
                    "additionalProperties": False,
                    "required": ["question", "reason", "priority"],
                    "properties": {
                        "question": {"type": "string"},
                        "reason": {"type": "string"},
                        "priority": {"type": "string", "enum": ["high", "medium", "low"]},
                    },
                },
            },
            "clarity_score": {
                "type": "object",
                "additionalProperties": False,
                "required": ["score", "label", "note"],
                "properties": {
                    "score": {"type": "integer"},
                    "label": {"type": "string"},
                    "note": {"type": "string"},
                },
            },
            "vague_terms": {
                "type": "array",
                "items": {
                    "type": "object",
                    "additionalProperties": False,
                    "required": [
                        "term",
                        "source_phrase",
                        "category",
                        "risk_level",
                        "reason",
                        "impact",
                        "clarification_question",
                    ],
                    "properties": {
                        "term": {"type": "string"},
                        "source_phrase": {"type": "string"},
                        "category": {
                            "type": "string",
                            "enum": [
                                "unclear_functionality",
                                "timeline_risk",
                                "scope_expansion",
                                "quality_expectations",
                            ],
                        },
                        "risk_level": {
                            "type": "string",
                            "enum": ["high", "medium", "low"],
                        },
                        "reason": {"type": "string"},
                        "impact": {"type": "string"},
                        "clarification_question": {"type": "string"},
                    },
                },
            },
            "contradictions": {
                "type": "array",
                "items": {
                    "type": "object",
                    "additionalProperties": False,
                    "required": [
                        "summary",
                        "details",
                        "source_phrases",
                        "clarification_question",
                    ],
                    "properties": {
                        "summary": {"type": "string"},
                        "details": {"type": "string"},
                        "source_phrases": {
                            "type": "array",
                            "items": {"type": "string"},
                        },
                        "clarification_question": {"type": "string"},
                    },
                },
            },
        },
    }


def _snap_to_verbatim_phrase(candidate: str, source_text: str) -> str | None:
    """Return the matching verbatim substring from source_text, or None if ungrounded."""
    cleaned = candidate.strip().strip("\"'“”")
    if not cleaned:
        return None

    # Direct exact or case-insensitive substring match
    idx = source_text.lower().find(cleaned.lower())
    if idx != -1:
        return source_text[idx : idx + len(cleaned)]

    # ZWNJ/ZWJ-tolerant exact slice match for Indic scripts (e.g., ವೆಬ್‌ಸೈಟ್ vs ವೆಬ್ಸೈಟ್)
    norm_chars: list[str] = []
    norm_to_orig: list[int] = []
    for orig_idx, ch in enumerate(source_text):
        if ch not in ("\u200c", "\u200d"):
            norm_chars.append(ch.lower())
            norm_to_orig.append(orig_idx)
    norm_source = "".join(norm_chars)
    norm_cleaned = re.sub(r"[\u200c\u200d]", "", cleaned.lower())
    if norm_cleaned:
        n_idx = norm_source.find(norm_cleaned)
        if n_idx != -1:
            start_orig = norm_to_orig[n_idx]
            end_orig = norm_to_orig[n_idx + len(norm_cleaned) - 1] + 1
            return source_text[start_orig:end_orig]

    # Whitespace-normalized regex match to preserve exact original characters
    tokens = re.findall(r"\S+", cleaned)
    if not tokens:
        return None
    pattern = r"\s+".join(re.escape(tok) for tok in tokens)
    match = re.search(pattern, source_text, flags=re.IGNORECASE)
    if match:
        return match.group(0)

    # Word-token overlap fallback: locate the sentence in source_text sharing strong keyword overlap
    candidate_words = [
        w.lower()
        for w in re.findall(
            r"[A-Za-z0-9\u0900-\u097F\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF]{2,}",
            cleaned,
        )
        if len(w) >= 3 or ord(w[0]) > 127
    ]
    if not candidate_words:
        return None

    sentences = [s.strip() for s in re.split(r"(?<=[.!?।])\s+|\n+", source_text) if s.strip()]
    best_sentence = None
    best_hits = 0
    for sentence in sentences:
        sentence_lower = sentence.lower()
        hits = 0
        for w in set(candidate_words):
            if ord(w[0]) <= 127:
                if re.search(rf"\b{re.escape(w)}\b", sentence_lower):
                    hits += 1
            elif w in sentence_lower:
                hits += 1
        if hits > best_hits:
            best_hits = hits
            best_sentence = sentence

    min_required = 1 if len(set(candidate_words)) == 1 else 2
    if best_sentence and best_hits >= min_required:
        return best_sentence
    return None


def _normalized_key(text: str) -> str:
    return re.sub(
        r"[^a-z0-9\u0900-\u097F\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF]+",
        " ",
        text.lower(),
    ).strip()


def _is_similar_title(title_key: str, seen_keys: set[str]) -> bool:
    if title_key in seen_keys:
        return True
    words_a = set(title_key.split())
    if len(words_a) < 2:
        return False
    for existing in seen_keys:
        words_b = set(existing.split())
        if len(words_b) < 2:
            continue
        overlap = len(words_a & words_b)
        union = len(words_a | words_b)
        if union > 0 and (overlap / union) >= 0.75:
            return True
    return False


def _is_hedged_item(title: str, description: str, verbatim: str) -> bool:
    if HEDGING_PATTERN.search(f"{title} {description}"):
        return True
    return bool(HEDGING_PATTERN.search(verbatim)) and len(verbatim.split()) <= 8


TIMELINE_CUE_PATTERN = re.compile(
    r"(?:"
    r"\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|q[1-4]|week|weeks|month|months|day|days|year|deadline|timeline|launch|by\s+\w+|before\s+\w+|asap|as soon as possible|soon|tomorrow|next\s+\w+|20\d{2})\b"
    r"|ವಾರ|ದಿನ|ತಿಂಗಳು|ಬೇಗ|ತಕ್ಷಣ"
    r"|सप्ताह|हफ्ते|हफ़्ते|दिन|महीने|महीना|जल्द|तुरंत"
    r"|వారం|వారాలు|రోజు|నెల|త్వరగా|వెంటనే"
    r"|வாரம்|நாள்|நாட்கள்|மாதம்|விரைவில்|உடனடியாக"
    r"|\b\d+\b"
    r")",
    re.IGNORECASE,
)

# Guard against common unrequested inferences in Confirmed Requirements
UNSTATED_INFERENCE_GUARDS = [
    (
        re.compile(r"\b(auth|authentication|login|log\s*in|sign\s*in|sign\s*up|registration|password)\b", re.IGNORECASE),
        re.compile(r"\b(auth|authentication|login|log\s*in|sign\s*in|sign\s*up|register|registration|account|accounts|password)\b", re.IGNORECASE),
    ),
    (
        re.compile(r"\b(responsive|mobile[- ]friendly|cross[- ]browser)\b", re.IGNORECASE),
        re.compile(r"\b(responsive|mobile[- ]friendly|browser|web\s*app|website|desktop)\b", re.IGNORECASE),
    ),
    (
        re.compile(r"\b(admin\s*panel|admin\s*dashboard|back\s*office|cms)\b", re.IGNORECASE),
        re.compile(r"\b(admin|back\s*office|cms|staff\s*portal|manage\s*content)\b", re.IGNORECASE),
    ),
]

PRIORITY_ORDER = {"high": 0, "medium": 1, "low": 2}


def _has_unstated_inference(title: str, description: str, source_text: str) -> bool:
    claim = f"{title} {description}"
    for claim_pattern, source_pattern in UNSTATED_INFERENCE_GUARDS:
        if claim_pattern.search(claim) and not source_pattern.search(source_text):
            return True
    return False


def _normalize_and_verify_analysis(
    brief: AnalyzeResponse,
    client_request: str,
    lang_info: DetectedLanguageInfo | None = None,
) -> AnalyzeResponse:
    """Enforce grounding, deduplication, and Confirmed/Unclear/Missing invariants."""
    seen_titles: set[str] = set()
    confirmed: list[ConfirmedRequirement] = []
    unclear: list[UnclearRequirement] = []
    keep_translation = bool(
        lang_info and (lang_info.output_language != lang_info.detected_language or lang_info.is_mixed)
    )

    # First pass: verify unclear requirements so hedged topics stay in unclear if duplicated
    for item in brief.unclear_requirements:
        verbatim = _snap_to_verbatim_phrase(item.evidence, client_request)
        title_key = _normalized_key(item.title)
        if not verbatim or not title_key or _is_similar_title(title_key, seen_titles):
            continue
        seen_titles.add(title_key)
        translation = item.evidence_translation.strip() if keep_translation else ""
        if translation.lower() == verbatim.lower():
            translation = ""
        unclear.append(
            UnclearRequirement(
                id=f"unc-{len(unclear) + 1}",
                title=item.title.strip(),
                description=item.description.strip(),
                impact=item.impact.strip(),
                evidence=verbatim,
                evidence_translation=translation,
            )
        )

    # Second pass: verify confirmed requirements and reclassify hedged items
    for item in brief.confirmed_requirements:
        verbatim = _snap_to_verbatim_phrase(item.evidence, client_request)
        title_key = _normalized_key(item.title)
        if not verbatim or not title_key or _is_similar_title(title_key, seen_titles):
            continue
        if _has_unstated_inference(item.title, item.description, client_request):
            continue
        seen_titles.add(title_key)

        translation = item.evidence_translation.strip() if keep_translation else ""
        if translation.lower() == verbatim.lower():
            translation = ""

        if _is_hedged_item(item.title, item.description, verbatim):
            unclear.append(
                UnclearRequirement(
                    id=f"unc-{len(unclear) + 1}",
                    title=item.title.strip(),
                    description=item.description.strip(),
                    impact="Uses tentative or open-ended wording that needs client confirmation before scoping.",
                    evidence=verbatim,
                    evidence_translation=translation,
                )
            )
            continue

        confirmed.append(
            ConfirmedRequirement(
                id=f"conf-{len(confirmed) + 1}",
                title=item.title.strip(),
                description=item.description.strip(),
                evidence=verbatim,
                evidence_translation=translation,
            )
        )

    # Missing requirements: deduplicate and force status="not_specified", evidence=None
    missing: list[MissingRequirement] = []
    for item in brief.missing_requirements:
        title_key = _normalized_key(item.title)
        if not title_key or _is_similar_title(title_key, seen_titles):
            continue
        seen_titles.add(title_key)
        missing.append(
            MissingRequirement(
                id=f"miss-{len(missing) + 1}",
                title=item.title.strip(),
                description=item.description.strip(),
                impact=item.impact.strip(),
                status="not_specified",
                evidence=None,
            )
        )

    # Deduplicate deliverables (dropping unstated inferred modules) and questions (sorted by priority)
    deliverables: list[DeliverableItem] = []
    seen_deliv: set[str] = set()
    for item in brief.deliverables_checklist:
        key = _normalized_key(item.title)
        if not key or key in seen_deliv or _has_unstated_inference(item.title, "", client_request):
            continue
        seen_deliv.add(key)
        deliverables.append(
            DeliverableItem(
                id=f"del-{len(deliverables) + 1}",
                title=item.title.strip(),
                owner=item.owner.strip() or "Freelancer",
                completed=bool(item.completed),
            )
        )

    sorted_questions = sorted(
        brief.client_questions,
        key=lambda q: PRIORITY_ORDER.get(q.priority, 1),
    )
    questions: list[ClientQuestion] = []
    seen_questions: set[str] = set()
    for item in sorted_questions:
        key = _normalized_key(item.question)
        if not key or key in seen_questions:
            continue
        seen_questions.add(key)
        questions.append(
            ClientQuestion(
                id=f"q-{len(questions) + 1}",
                question=item.question.strip(),
                reason=item.reason.strip(),
                priority=item.priority,
            )
        )

    # Verify vague_terms and contradictions against original client text
    vague_terms: list[VagueTerm] = []
    seen_vague_terms: set[str] = set()
    for vt in brief.vague_terms:
        verbatim = _snap_to_verbatim_phrase(vt.source_phrase, client_request)
        if not verbatim:
            continue
        term_key = _normalized_key(vt.term)
        if not term_key or _is_similar_title(term_key, seen_vague_terms):
            continue
        seen_vague_terms.add(term_key)
        vague_terms.append(
            VagueTerm(
                term=vt.term.strip(),
                source_phrase=verbatim,
                category=vt.category,
                risk_level=vt.risk_level,
                reason=vt.reason.strip(),
                impact=vt.impact.strip() or "May expand project scope, timeline, or cost without clearer criteria.",
                clarification_question=(
                    vt.clarification_question.strip()
                    or f'What specific expectations or boundaries do you have for "{vt.term.strip()}"?'
                ),
            )
        )

    vague_terms.sort(key=lambda vt: PRIORITY_ORDER.get(vt.risk_level, 1))

    contradictions: list[Contradiction] = []
    seen_contradictions: set[tuple[str, ...]] = set()
    seen_contradiction_titles: set[str] = set()
    for con in brief.contradictions:
        grounded_phrases: list[str] = []
        for phrase in con.source_phrases:
            verbatim = _snap_to_verbatim_phrase(phrase, client_request)
            if verbatim and verbatim not in grounded_phrases:
                grounded_phrases.append(verbatim)
        if len(grounded_phrases) < 2:
            continue
        phrase_sig = tuple(sorted(_normalized_key(p) for p in grounded_phrases))
        summary_key = _normalized_key(con.summary)
        if phrase_sig in seen_contradictions or (
            summary_key and _is_similar_title(summary_key, seen_contradiction_titles)
        ):
            continue
        seen_contradictions.add(phrase_sig)
        if summary_key:
            seen_contradiction_titles.add(summary_key)
        contradictions.append(
            Contradiction(
                summary=con.summary.strip(),
                details=con.details.strip(),
                source_phrases=grounded_phrases,
                clarification_question=(
                    con.clarification_question.strip()
                    or "Which of these conflicting requirements should take priority for this project?"
                ),
            )
        )

    score_val = max(0, min(100, brief.clarity_score.score))
    raw_timeline = brief.project_overview.target_timeline.strip() or "Not specified"
    if not TIMELINE_CUE_PATTERN.search(client_request):
        raw_timeline = "Not specified"

    overview = ProjectOverview(
        project_title=brief.project_overview.project_title.strip(),
        client_context=brief.project_overview.client_context.strip(),
        target_timeline=raw_timeline,
        summary=brief.project_overview.summary.strip(),
    )

    resolved_lang_info = LanguageInfo(
        detected_language=lang_info.detected_language if lang_info else "English",
        output_language=lang_info.output_language if lang_info else "English",
        is_mixed=lang_info.is_mixed if lang_info else False,
        languages_detected=lang_info.languages_detected if lang_info else ["English"],
    )

    return AnalyzeResponse(
        language_info=resolved_lang_info,
        project_overview=overview,
        confirmed_requirements=confirmed,
        unclear_requirements=unclear,
        missing_requirements=missing,
        deliverables_checklist=deliverables,
        client_questions=questions,
        clarity_score=ClarityScore(
            score=score_val,
            label=brief.clarity_score.label.strip(),
            note=brief.clarity_score.note.strip(),
        ),
        vague_terms=vague_terms,
        contradictions=contradictions,
    )


def _extract_output_text(response_data: dict[str, Any]) -> str:
    """Extract assistant text from Adaption Responses API JSON payload."""
    top_text = response_data.get("output_text")
    if isinstance(top_text, str) and top_text.strip():
        return top_text.strip()

    chunks: list[str] = []
    for item in response_data.get("output", []):
        if not isinstance(item, dict) or item.get("type") != "message":
            continue
        for part in item.get("content", []):
            if not isinstance(part, dict):
                continue
            part_type = part.get("type")
            if part_type == "refusal":
                refusal_msg = part.get("refusal") or "Model refused to process the request."
                raise AIServiceError(str(refusal_msg))
            if part_type == "output_text" and isinstance(part.get("text"), str):
                chunks.append(part["text"])

    combined = "\n".join(chunks).strip()
    if not combined:
        raise AIServiceError("AI response did not contain any output text.")
    return combined


def _extract_json_text(raw_text: str) -> str:
    """Strip reasoning tags/markdown fences and isolate the JSON object payload."""
    cleaned = re.sub(r"<think>[\s\S]*?</think>", "", raw_text, flags=re.IGNORECASE).strip()

    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", cleaned, re.IGNORECASE)
    if fence_match:
        cleaned = fence_match.group(1).strip()

    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end != -1 and end > start:
        return cleaned[start : end + 1]
    return cleaned


def _inject_placeholder_ids(parsed: Any) -> Any:
    """Populate default item IDs before Pydantic validation when omitted by the LLM schema."""
    if not isinstance(parsed, dict):
        return parsed
    list_prefixes = {
        "confirmed_requirements": "conf",
        "unclear_requirements": "unc",
        "missing_requirements": "miss",
        "deliverables_checklist": "del",
        "client_questions": "q",
    }
    for field_name, prefix in list_prefixes.items():
        items = parsed.get(field_name)
        if isinstance(items, list):
            for idx, item in enumerate(items, start=1):
                if isinstance(item, dict) and not item.get("id"):
                    item["id"] = f"{prefix}-{idx}"
    return parsed


def _parse_structured_brief(
    raw_text: str,
    client_request: str,
    lang_info: DetectedLanguageInfo | None = None,
) -> AnalyzeResponse:
    json_text = _extract_json_text(raw_text)
    try:
        parsed = json.loads(json_text)
    except json.JSONDecodeError as exc:
        raise AIServiceError("AI returned malformed JSON output.") from exc

    parsed = _inject_placeholder_ids(parsed)
    try:
        validated = AnalyzeResponse.model_validate(parsed)
    except ValidationError as exc:
        raise AIServiceError("AI returned structured output that failed schema validation.") from exc

    return _normalize_and_verify_analysis(validated, client_request, lang_info)


async def analyze_with_adaption(
    client_request: str,
    settings: Settings | None = None,
    output_language: str = "auto",
) -> AnalyzeResponse:
    """Send client_request to Adaption Labs Responses API and return validated AnalyzeResponse."""
    cfg = settings or get_settings()
    if not cfg.adaption_api_key:
        raise AIConfigurationError("ADAPTION_API_KEY is not configured on the server.")

    lang_info = detect_input_language(client_request, output_language)
    mixed_note = (
        f" (mixed-language input: {', '.join(lang_info.languages_detected)})"
        if lang_info.is_mixed
        else ""
    )
    user_input = (
        f"[Language Settings]\n"
        f"- Detected Input Language: {lang_info.detected_language}{mixed_note}\n"
        f"- Required Output Language: {lang_info.output_language}\n\n"
        f"[Original Client Request]\n{client_request}"
    )

    url = f"{cfg.adaption_base_url}/api/v1/responses"
    headers = {
        "Authorization": f"Bearer {cfg.adaption_api_key}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": cfg.adaption_model,
        "instructions": SYSTEM_INSTRUCTIONS,
        "input": user_input,
        "temperature": 0.6,
        "max_output_tokens": 32768,
        "reasoning": {"effort": "low"},
        "store": False,
        "text": {
            "format": {
                "type": "json_schema",
                "name": "BriefReadyAnalysis",
                "strict": True,
                "schema": _build_strict_response_schema(),
            }
        },
    }

    try:
        async with httpx.AsyncClient(timeout=cfg.adaption_timeout_seconds) as client:
            response = await client.post(url, headers=headers, json=payload)
    except httpx.TimeoutException as exc:
        raise AITimeoutError("Adaption Labs API request timed out.") from exc
    except httpx.RequestError as exc:
        raise AIServiceError("Failed to connect to the Adaption Labs API.") from exc

    if response.status_code == 429:
        raise AIRateLimitError("Adaption Labs rate limit or credit quota exceeded. Please try again later.")
    if response.status_code in (401, 403):
        raise AIConfigurationError("Adaption Labs API authentication failed. Check server API key configuration.")
    if response.status_code >= 400:
        detail_msg = ""
        try:
            err_body = response.json()
            if isinstance(err_body, dict):
                err_obj = err_body.get("error")
                if isinstance(err_obj, dict) and err_obj.get("message"):
                    detail_msg = f" ({err_obj['message']})"
                elif isinstance(err_obj, str):
                    detail_msg = f" ({err_obj})"
        except ValueError:
            pass
        raise AIServiceError(
            f"Adaption Labs API returned an error (HTTP {response.status_code}){detail_msg}."
        )

    try:
        response_json = response.json()
    except ValueError as exc:
        raise AIServiceError("Adaption Labs API returned a non-JSON HTTP response.") from exc

    if not isinstance(response_json, dict):
        raise AIServiceError("Unexpected response format from Adaption Labs API.")

    if response_json.get("status") == "incomplete":
        incomplete_details = response_json.get("incomplete_details")
        reason = (
            incomplete_details.get("reason")
            if isinstance(incomplete_details, dict)
            else None
        )
        if reason:
            raise AIServiceError(
                f"AI response was truncated before completion ({reason})."
            )
        raise AIServiceError("AI response was truncated before completion.")

    output_text = _extract_output_text(response_json)
    return _parse_structured_brief(output_text, client_request, lang_info)
