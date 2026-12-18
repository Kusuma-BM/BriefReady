from dataclasses import dataclass
import re

SUPPORTED_LANGUAGES = ("English", "Kannada", "Hindi", "Telugu", "Tamil")

LANGUAGE_ALIASES = {
    "auto": "auto",
    "same": "auto",
    "same_as_input": "auto",
    "same as input": "auto",
    "same as input language": "auto",
    "en": "English",
    "english": "English",
    "kn": "Kannada",
    "kannada": "Kannada",
    "hi": "Hindi",
    "hindi": "Hindi",
    "te": "Telugu",
    "telugu": "Telugu",
    "ta": "Tamil",
    "tamil": "Tamil",
}

SCRIPT_PATTERNS = {
    "Kannada": re.compile(r"[\u0C80-\u0CFF]"),
    "Hindi": re.compile(r"[\u0900-\u097F]"),
    "Telugu": re.compile(r"[\u0C00-\u0C7F]"),
    "Tamil": re.compile(r"[\u0B80-\u0BFF]"),
    "English": re.compile(r"[A-Za-z]"),
}

UNICODE_WORD_PATTERN = re.compile(
    r"[A-Za-z\u0900-\u097F\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF]{2,}"
)


@dataclass(frozen=True)
class DetectedLanguageInfo:
    detected_language: str
    output_language: str
    is_mixed: bool
    languages_detected: list[str]


def normalize_output_language(value: str) -> str:
    """Validate and normalize output_language into 'auto' or one of the 5 supported languages."""
    key = (value or "").strip().lower()
    if key in LANGUAGE_ALIASES:
        return LANGUAGE_ALIASES[key]
    raise ValueError(
        "Unsupported output language. Choose 'auto' or one of: English, Kannada, Hindi, Telugu, Tamil."
    )


def count_unicode_words(text: str) -> int:
    """Count meaningful words across English, Kannada, Hindi, Telugu, and Tamil scripts."""
    return len(UNICODE_WORD_PATTERN.findall(text))


def detect_input_language(text: str, requested_output: str = "auto") -> DetectedLanguageInfo:
    """Detect input script language(s) and resolve the target output language."""
    counts = {lang: len(pattern.findall(text)) for lang, pattern in SCRIPT_PATTERNS.items()}
    total_chars = sum(counts.values())

    if total_chars == 0:
        resolved_out = "English" if requested_output == "auto" else requested_output
        return DetectedLanguageInfo(
            detected_language="English",
            output_language=resolved_out,
            is_mixed=False,
            languages_detected=["English"],
        )

    present = [
        lang
        for lang, count in sorted(counts.items(), key=lambda kv: kv[1], reverse=True)
        if count >= 3 and (count / total_chars) >= 0.08
    ]
    if not present:
        top_lang = max(counts, key=counts.get)
        present = [top_lang]

    # Prefer a substantially present Indic language when English technical terms are mixed in
    indic_present = [lang for lang in present if lang != "English"]
    if indic_present:
        indic_top = max(indic_present, key=lambda lang: counts[lang])
        if counts[indic_top] >= 5 or counts[indic_top] >= counts["English"]:
            primary = indic_top
        else:
            primary = present[0]
    else:
        primary = present[0]

    significant_languages = [
        lang for lang in present if counts[lang] >= 6 and (counts[lang] / total_chars) >= 0.12
    ]
    is_mixed = len(significant_languages) >= 2
    languages_detected = significant_languages if is_mixed else [primary]
    resolved_output = primary if requested_output == "auto" else requested_output

    return DetectedLanguageInfo(
        detected_language=primary,
        output_language=resolved_output,
        is_mixed=is_mixed,
        languages_detected=languages_detected,
    )
