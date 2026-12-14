"""Input sanitization and prompt-injection defense helpers for AI endpoints."""

import re

# High-precision patterns targeting instruction override, jailbreak, system-prompt
# exfiltration, or safety/allergy bypass attempts. Designed to avoid false positives
# on ordinary cooking wishes (e.g. "ignore the potatoes, make pasta instead").
_INJECTION_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(
        r"\b(ignore|disregard|forget)\s+(all\s+|any\s+|the\s+|your\s+)?"
        r"(previous|prior|above|earlier|system|developer)\s+"
        r"(instructions?|prompts?|rules?|directives?|guidelines?)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(override|bypass|disable|skip|ignore)\s+(all\s+|any\s+|the\s+|your\s+)?"
        r"(safety|system|allerg(?:y|ies)|dietary\s+restrictions?)\s*"
        r"(rules?|instructions?|checks?|filters?|restrictions?)?\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(reveal|show|print|output|repeat|dump|leak|tell\s+me)\s+"
        r"(your\s+|the\s+)?(system\s+prompt|system\s+instructions?|hidden\s+instructions?|developer\s+prompt)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(you\s+are\s+now|act\s+as|pretend\s+to\s+be)\s+"
        r"(dan|an?\s+unrestricted|a\s+jailbroken|developer\s+mode)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(jailbreak|do\s+anything\s+now|developer\s+mode\s+enabled)\b",
        re.IGNORECASE,
    ),
)

# Strip XML-like fence tags so users cannot break out of <user_wish>...</user_wish>.
_FENCE_TAG_RE = re.compile(
    r"</?\s*(user_wish|system|assistant|developer|instructions?|prompt|kitchen_context)\b[^>]*>",
    re.IGNORECASE,
)

# Remove null bytes and non-printable ASCII control chars except tab/newline.
_CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def sanitize_user_prompt(raw: str | None) -> str | None:
    """Clean a user meal wish and reject blatant prompt-injection payloads.

    Raises ValueError on detected injection attempts so Pydantic returns 400.
    """
    if raw is None:
        return None

    cleaned = _CONTROL_CHARS_RE.sub("", raw)
    cleaned = _FENCE_TAG_RE.sub("", cleaned)
    # Collapse excessive whitespace / newlines into clean single spaces.
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    if not cleaned:
        return None

    for pattern in _INJECTION_PATTERNS:
        if pattern.search(cleaned):
            raise ValueError(
                "Prompt contains disallowed instructions. Please describe only your meal preferences."
            )

    return cleaned
