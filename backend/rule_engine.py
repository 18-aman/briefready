"""Deterministic rule engine for extracting scoping candidates from client requests."""

from __future__ import annotations

import re
from datetime import date, datetime
from typing import Iterable

import dateparser

from schemas import CandidateDecision, ProjectType

WORD_TO_NUM: dict[str, int] = {
    "one": 1,
    "single": 1,
    "two": 2,
    "three": 3,
    "four": 4,
    "five": 5,
    "six": 6,
    "seven": 7,
    "eight": 8,
    "nine": 9,
    "ten": 10,
    "eleven": 11,
    "twelve": 12,
    "thirteen": 13,
    "fourteen": 14,
    "fifteen": 15,
    "sixteen": 16,
    "seventeen": 17,
    "eighteen": 18,
    "nineteen": 19,
    "twenty": 20,
}

NUM_TO_WORD: dict[int, str] = {
    1: "One",
    2: "Two",
    3: "Three",
    4: "Four",
    5: "Five",
    6: "Six",
    7: "Seven",
    8: "Eight",
    9: "Nine",
    10: "Ten",
    11: "Eleven",
    12: "Twelve",
    13: "Thirteen",
    14: "Fourteen",
    15: "Fifteen",
    16: "Sixteen",
    17: "Seventeen",
    18: "Eighteen",
    19: "Nineteen",
    20: "Twenty",
}

CONDITIONAL_PATTERNS: tuple[str, ...] = (
    r"\bmaybe\b",
    r"\blater\b",
    r"\bmight\b",
    r"\bpossibly\b",
    r"\bif possible\b",
    r"\bperhaps\b",
    r"\bcould add\b",
    r"\bcould include\b",
    r"\bprobably\b",
    r"\bthinking about\b",
    r"\beventually\b",
    r"\bnice to have\b",
    r"\bsomeday\b",
    r"\bdown the line\b",
    r"\bin phase\s*2\b",
    r"\bphase\s*two\b",
    r"\bnot sure\b",
    r"\bunsure\b",
    r"\btbd\b",
    r"\bto be decided\b",
    r"\bconsidering\b",
    r"\boptional(?:ly)?\b",
    r"\bif budget allows\b",
    r"\bif time permits\b",
    r"\bfor now maybe\b",
    r"\bnot yet decided\b",
    r"\bundecided\b",
)

EXCLUSION_PATTERNS: tuple[str, ...] = (
    r"(?:^|[\s,.;:!?])no\s+",
    r"\bwithout\s+",
    r"\bexclude\s+",
    r"\bexcluding\s+",
    r"\bnot needed\b",
    r"\bnot required\b",
    r"\bdon'?t need\b",
    r"\bdo not need\b",
    r"\bdon'?t want\b",
    r"\bdo not want\b",
    r"\bwon'?t need\b",
    r"\bwill not need\b",
    r"\bno need for\b",
    r"\bdon'?t\s+(?:add|include|build)\b",
    r"\bdo\s+not\s+(?:add|include|build)\b",
    r"\bnot\s+necessary\b",
    r"\bskip\s+",
    r"\bout of scope\b",
    r"\bleave out\b",
    r"\bnever mind\b",
)

AMBIGUITY_PATTERNS: tuple[str, ...] = (
    r"\basap\b",
    r"\bas soon as possible\b",
    r"\bsoon\b",
    r"\burgent(?:ly)?\b",
    r"\bimmediately\b",
    r"\bright away\b",
    r"\bmodern\b",
    r"\ba way to\b",
    r"\bsimple\b",
    r"\bclean\b",
    r"\bsleek\b",
    r"\bminimal(?:ist)?\b",
    r"\bfresh\b",
    r"\bprofessional\b",
    r"\bnice\b",
    r"\bcool\b",
    r"\bflexible\b",
    r"\bsomething like\b",
    r"\ba few\b",
    r"\bseveral\b",
    r"\betc\.?\b",
    r"\baffordable\b",
    r"\breasonable budget\b",
    r"\bcheap\b",
)

_NUMBER_ALT = r"(?:\d{1,2}|one|single|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)"


def normalize_ws(text: str) -> str:
    """Collapse internal whitespace and normalize smart quotes/dashes for matching."""
    cleaned = (
        text.replace("\u201c", '"')
        .replace("\u201d", '"')
        .replace("\u2018", "'")
        .replace("\u2019", "'")
        .replace("\u2013", "-")
        .replace("\u2014", "-")
        .replace("\u00a0", " ")
    )
    return re.sub(r"\s+", " ", cleaned).strip()


def contains_conditional(text: str) -> bool:
    lowered = normalize_ws(text).lower()
    return any(re.search(pat, lowered) for pat in CONDITIONAL_PATTERNS)


def contains_exclusion(text: str) -> bool:
    lowered = normalize_ws(text).lower()
    return any(re.search(pat, lowered) for pat in EXCLUSION_PATTERNS)


def contains_ambiguity(text: str) -> bool:
    lowered = normalize_ws(text).lower()
    return any(re.search(pat, lowered) for pat in AMBIGUITY_PATTERNS)


def find_matching_triggers(text: str, patterns: Iterable[str]) -> list[str]:
    lowered = normalize_ws(text).lower()
    hits: list[str] = []
    for pat in patterns:
        match = re.search(pat, lowered)
        if match:
            hits.append(match.group(0).strip())
    return hits


def split_sentences(text: str) -> list[str]:
    """Split text into sentence-like chunks while keeping exact wording intact."""
    parts = re.split(r"(?<=[.!?])\s+|(?<=।)\s*|\n+", text.strip())
    return [p.strip() for p in parts if p.strip()]


def find_enclosing_sentence(full_text: str, quote: str) -> str:
    norm_quote = normalize_ws(quote).lower()
    if not norm_quote:
        return ""
    for sentence in split_sentences(full_text):
        if norm_quote in normalize_ws(sentence).lower():
            return sentence
    return quote


def _parse_page_number(raw: str) -> int | None:
    low = raw.lower().strip()
    if low.isdigit():
        val = int(low)
        return val if 1 <= val <= 100 else None
    return WORD_TO_NUM.get(low)


def _format_page_summary(count: int) -> str:
    word = NUM_TO_WORD.get(count, str(count))
    return "One page" if count == 1 else f"{word} pages"


def _extract_page_count(text: str) -> CandidateDecision | None:
    patterns = [
        rf"\b({_NUMBER_ALT})[-\s]+page\s+(?:website|site|web\s*app|app)\b",
        rf"\b(?:make it|change to|switch to|reduce to|now|just|only|need|want|around|about)\s+({_NUMBER_ALT})\s+pages\b",
        rf"\b({_NUMBER_ALT})[-\s]+pages\b",
        rf"\b({_NUMBER_ALT})[-\s]+page\b",
    ]
    for pattern in patterns:
        match = re.search(pattern, text, flags=re.IGNORECASE)
        if not match:
            continue
        raw_num = match.group(1)
        count = _parse_page_number(raw_num)
        if count is None:
            continue
        # Preserve a crisp exact phrase from the source message
        phrase = match.group(0).strip()
        # Trim leading directive verb for cleaner quote highlighting unless it clarifies a change
        if re.match(r"^(?:need|want)\s+", phrase, re.IGNORECASE):
            phrase = re.sub(r"^(?:need|want)\s+", "", phrase, flags=re.IGNORECASE).strip()
        sentence = find_enclosing_sentence(text, phrase)
        if contains_conditional(sentence):
            return CandidateDecision(
                category="page_count",
                title="Page count",
                summary=f"Tentatively {_format_page_summary(count).lower()}",
                proposed_status="Unclear",
                evidence_quote=phrase,
                origin="rules",
                is_critical_blocker=False,
            )
        return CandidateDecision(
            category="page_count",
            title="Page count",
            summary=_format_page_summary(count),
            proposed_status="Confirmed",
            evidence_quote=phrase,
            origin="rules",
            is_concrete=True,
        )

    # Ambiguous page count
    vague_match = re.search(r"\b(?:a few|several|multiple|some)\s+pages\b", text, re.IGNORECASE)
    if vague_match:
        return CandidateDecision(
            category="page_count",
            title="Page count",
            summary="Multiple pages (exact count not stated)",
            proposed_status="Unclear",
            evidence_quote=vague_match.group(0),
            origin="rules",
        )
    return None


def _extract_menu_capability(text: str) -> CandidateDecision | None:
    patterns = [
        r"\bwith\s+(?:a|an|our|the)\s+(?:online\s+|digital\s+|food\s+|cafe\s+|restaurant\s+)?menu\b",
        r"\bno\s+(?:online\s+)?menu\b",
        r"\bwithout\s+(?:a\s+)?menu\b",
        r"\b(?:online|digital|food|drink|cafe|restaurant)\s+menu\b",
        r"\bmenu\s+(?:page|section|list)\b",
        r"\b(?:a|an|our|the)\s+menu\b",
    ]
    for pat in patterns:
        match = re.search(pat, text, re.IGNORECASE)
        if match:
            quote = match.group(0).strip()
            sentence = find_enclosing_sentence(text, quote)
            if contains_exclusion(quote):
                return CandidateDecision(
                    category="menu_capability",
                    title="Menu capability",
                    summary="Excluded: menu",
                    proposed_status="Confirmed exclusion",
                    evidence_quote=quote,
                    origin="rules",
                    is_concrete=True,
                )
            if contains_conditional(sentence):
                return CandidateDecision(
                    category="menu_capability",
                    title="Menu capability",
                    summary="Possible menu capability (uncommitted)",
                    proposed_status="Unclear",
                    evidence_quote=quote,
                    origin="rules",
                )
            return CandidateDecision(
                category="menu_capability",
                title="Menu capability",
                summary="Menu capability",
                proposed_status="Confirmed",
                evidence_quote=quote,
                origin="rules",
                is_concrete=True,
            )
    return None


def _extract_booking_method(text: str) -> CandidateDecision | None:
    # 1. Explicit exclusion
    excl_match = re.search(
        r"\b(?:no|without|skip|exclude|(?:do\s+not|don'?t)\s+need)\s+(?:any\s+)?(?:table\s+|online\s+)?(?:booking|bookings|reservation|reservations|appointment|appointments)\b"
        r"|\b(?:booking|bookings|reservations?)\s+(?:is\s+|are\s+)?not\s+(?:needed|required|necessary)\b",
        text,
        re.IGNORECASE,
    )
    if excl_match:
        return CandidateDecision(
            category="booking_method",
            title="Booking method",
            summary="Excluded: booking feature",
            proposed_status="Confirmed exclusion",
            evidence_quote=excl_match.group(0).strip(),
            origin="rules",
            is_concrete=True,
        )

    # 2. Specific concrete booking methods (checked before vague phrases!)
    concrete_patterns: list[tuple[str, str]] = [
        (r"\b(?:simple\s+)?(?:table\s+)?booking\s+request\s+form\b", "Request form (manual confirmation)"),
        (r"\b(?:reservation|appointment)\s+request\s+form\b", "Request form (manual confirmation)"),
        (r"\brequest\s+form\b(?=\s+(?:is|to|for|with|only|enough|will|would|works)|\s*[.,!?]|$)", "Request form (manual confirmation)"),
        (r"\b(?:email|contact|inquiry|enquiry)\s+form\s+for\s+(?:bookings|reservations|tables|appointments)\b", "Inquiry form (manual confirmation)"),
        (r"\breal[-\s]?time\s+(?:[a-z]+\s+)?(?:availability|booking|bookings|reservation|reservations)\b", "Real-time availability & reservations"),
        (r"\blive\s+(?:[a-z]+\s+)?(?:slots|availability|booking|bookings|reservation|reservations|calendar)\b", "Real-time availability & reservations"),
        (r"\binstant\s+(?:booking|bookings|reservation|reservations|confirmation)\b", "Real-time availability & reservations"),
        (r"\bcalendar\s+(?:sync|integration|booking)\b", "Calendar-integrated booking"),
        (r"\b(?:opentable|resy|calendly|acuity|sevenrooms)\b", "Third-party booking integration"),
        (r"\bphone[-\s]?only\s+(?:booking|reservations)\b", "Phone-only booking"),
    ]
    for pat, summary_label in concrete_patterns:
        match = re.search(pat, text, re.IGNORECASE)
        if match:
            quote = match.group(0).strip()
            # Keep "booking request form" crisp without requiring "simple"
            if quote.lower().startswith("simple ") and "request form" in quote.lower():
                quote = quote[7:].strip()
            sentence = find_enclosing_sentence(text, quote)
            if contains_conditional(sentence):
                return CandidateDecision(
                    category="booking_method",
                    title="Booking method",
                    summary=f"Possible: {summary_label.lower()}",
                    proposed_status="Unclear",
                    evidence_quote=quote,
                    origin="rules",
                    is_critical_blocker=True,
                )
            return CandidateDecision(
                category="booking_method",
                title="Booking method",
                summary=summary_label,
                proposed_status="Confirmed",
                evidence_quote=quote,
                origin="rules",
                is_critical_blocker=True,
                is_concrete=True,
            )

    # 3. Vague booking mentions -> Unclear critical blocker
    vague_patterns = [
        r"\ba\s+way\s+to\s+(?:book|reserve)\s+(?:a\s+)?(?:tables?|slots?|appointments?|rooms?|sessions?|visits?|classes)\b",
        r"\ba\s+way\s+to\s+(?:book|reserve)\b",
        r"\b(?:book|reserve)\s+(?:a\s+|an\s+)?(?:tables?|slots?|appointments?|rooms?|sessions?|visits?|classes|online|it)\b",
        r"\b(?:booking|bookings|reservation|reservations|appointment|appointments)(?:\s+(?:tables|slots|system|feature|functionality|capability))?\b",
    ]
    for pat in vague_patterns:
        match = re.search(pat, text, re.IGNORECASE)
        if match:
            quote = match.group(0).strip()
            return CandidateDecision(
                category="booking_method",
                title="Booking method",
                summary="Booking capability requested; method undecided",
                proposed_status="Unclear",
                evidence_quote=quote,
                origin="rules",
                is_critical_blocker=True,
                reason_hint="Clarify whether this is a request form (manual confirmation) or real-time slot reservations.",
            )

    return None


def _extract_online_payments(text: str) -> CandidateDecision | None:
    for sentence in split_sentences(text):
        if re.search(
            r"\b(?:online\s+payments?|payments?|checkout|stripe|paypal|razorpay|card\s+payments?|pay\s+online|billing|e-?commerce)\b",
            sentence,
            re.IGNORECASE,
        ):
            # Prefer exact sentence if concise and contains the exclusion/commitment
            if contains_exclusion(sentence) and contains_conditional(sentence):
                return CandidateDecision(
                    category="online_payments",
                    title="Online payments",
                    summary="Not needed now, but may be wanted later (uncommitted)",
                    proposed_status="Unclear",
                    evidence_quote=sentence.strip(),
                    origin="rules",
                )
            if contains_exclusion(sentence):
                quote = sentence.strip()
                if len(quote) > 120:
                    m = re.search(
                        r"(?:no|without|exclude|excluding|skip|don'?t\s+need|do\s+not\s+need)\s+[^.,;!?]*(?:payments?|checkout|stripe|paypal|razorpay|billing)[^.,;!?]*\.?",
                        sentence,
                        re.IGNORECASE,
                    )
                    if m:
                        quote = m.group(0).strip()
                return CandidateDecision(
                    category="online_payments",
                    title="Online payments",
                    summary="Excluded: online payments",
                    proposed_status="Confirmed exclusion",
                    evidence_quote=quote,
                    origin="rules",
                    is_concrete=True,
                )
            if contains_conditional(sentence):
                return CandidateDecision(
                    category="online_payments",
                    title="Online payments",
                    summary="Online payments mentioned conditionally",
                    proposed_status="Unclear",
                    evidence_quote=sentence.strip(),
                    origin="rules",
                )
            # Check if specific gateway is named
            gw = re.search(r"\b(stripe|paypal|razorpay|square|adyen)\b", sentence, re.IGNORECASE)
            if gw:
                return CandidateDecision(
                    category="online_payments",
                    title="Online payments",
                    summary=f"Online payments via {gw.group(1)}",
                    proposed_status="Confirmed",
                    evidence_quote=sentence.strip(),
                    origin="rules",
                    is_concrete=True,
                )
            return CandidateDecision(
                category="online_payments",
                title="Online payments",
                summary="Online payments mentioned; provider and flow undecided",
                proposed_status="Unclear",
                evidence_quote=sentence.strip(),
                origin="rules",
            )
    return None


def _extract_future_optional(text: str) -> list[CandidateDecision]:
    results: list[CandidateDecision] = []
    seen_labels: set[str] = set()

    feature_keywords = [
        (r"loyalty\s+program(?:me)?", "Loyalty programme"),
        (r"\bblog\b", "Blog"),
        (r"\bnewsletter\b", "Newsletter"),
        (r"\bmobile\s+app\b", "Mobile app"),
        (r"\bchat(?:bot)?\s*(?:widget)?\b", "Live chat / chatbot"),
        (r"\bmulti-?language|\bmultilingual\b", "Multilingual support"),
        (r"\bgift\s+cards?\b", "Gift cards"),
        (r"\bdark\s+mode\b", "Dark mode"),
        (r"\banalytics\b", "Analytics"),
        (r"\bseo\b", "SEO setup"),
    ]

    for sentence in split_sentences(text):
        for pat, label in feature_keywords:
            if label in seen_labels:
                continue
            if re.search(pat, sentence, re.IGNORECASE):
                seen_labels.add(label)
                if contains_exclusion(sentence) and contains_conditional(sentence):
                    results.append(
                        CandidateDecision(
                            category="future_optional",
                            title=label,
                            summary=f"{label}: not now, possibly later (uncommitted)",
                            proposed_status="Unclear",
                            evidence_quote=sentence.strip(),
                            origin="rules",
                        )
                    )
                elif contains_exclusion(sentence):
                    results.append(
                        CandidateDecision(
                            category="future_optional",
                            title=label,
                            summary=f"Excluded: {label.lower()}",
                            proposed_status="Confirmed exclusion",
                            evidence_quote=sentence.strip(),
                            origin="rules",
                            is_concrete=True,
                        )
                    )
                elif contains_conditional(sentence):
                    results.append(
                        CandidateDecision(
                            category="future_optional",
                            title=label,
                            summary=f"Possible future feature: {label.lower()} (not committed)",
                            proposed_status="Unclear",
                            evidence_quote=sentence.strip(),
                            origin="rules",
                        )
                    )
                else:
                    results.append(
                        CandidateDecision(
                            category="future_optional",
                            title=label,
                            summary=f"{label} requested (scope details pending)",
                            proposed_status="Unclear",
                            evidence_quote=sentence.strip(),
                            origin="rules",
                        )
                    )

    return results


def _format_parsed_date(dt: datetime) -> str:
    return f"{dt.day} {dt.strftime('%b %Y')}"


def _today() -> date:
    """Current date (wrapped so tests can pin it)."""
    return date.today()


_MONTH = (
    r"(?:january|february|march|april|may|june|july|august|september|october|november|december"
    r"|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)\.?"
)
_ORD = r"(?:st|nd|rd|th)?"
# Explicit dates, most specific first. "may"/"march" alone are not treated as dates.
_EXPLICIT_DATE_PATTERNS: tuple[tuple[str, bool], ...] = (
    (rf"\b\d{{1,2}}{_ORD}\s+(?:of\s+)?{_MONTH},?\s+\d{{4}}\b", True),
    (rf"\b{_MONTH}\s+\d{{1,2}}{_ORD},?\s+\d{{4}}\b", True),
    (r"\b\d{4}-\d{2}-\d{2}\b", True),
    (r"\b\d{1,2}[/.]\d{1,2}[/.]\d{4}\b", True),
    (rf"\b\d{{1,2}}{_ORD}\s+(?:of\s+)?{_MONTH}(?!\w)", False),
    (rf"\b{_MONTH}\s+\d{{1,2}}{_ORD}\b(?!\s*(?:pages?|days?|weeks?|%))", False),
)
_MONTH_ONLY_PATTERN = (
    r"\b(?:(?:by|before|in|until|end\s+of|early|mid|late)\s+)(?:the\s+)?(?:end\s+of\s+)?"
    r"(?:january|february|march|april|june|july|august|september|october|november|december|may)(?:\s+\d{4})?\b"
)
_DEADLINE_CUE = (
    r"\b(?:launch|launched|live|ready|deliver|delivered|delivery|deadline|due|finish|finished|complete|completed"
    r"|done|go[-\s]live|by|before|until|no\s+later\s+than|target|need\s+it|needed)\b"
)
_RELATIVE_TIMING = (
    r"\b(ASAP|quickly|as soon as possible|urgent(?:ly)?|right away|immediately|as fast as possible|soon"
    r"|this (?:week|month)|next (?:week|month|monday|tuesday|wednesday|thursday|friday|saturday|sunday)"
    r"|(?:by |before )?(?:the )?end of (?:the |this |next )?(?:week|month|year|quarter)"
    r"|(?:in|within) (?:a|one|two|three|four|five|six|\d+) (?:days?|weeks?|months?))\b"
)


def _parse_explicit_date(phrase: str) -> datetime | None:
    cleaned = re.sub(r"(\d)(?:st|nd|rd|th)\b", r"\1", phrase)
    cleaned = re.sub(r"\bof\b", " ", cleaned, flags=re.IGNORECASE)
    return dateparser.parse(
        cleaned,
        settings={
            "PREFER_DATES_FROM": "future",
            "DATE_ORDER": "DMY",
            "RETURN_AS_TIMEZONE_AWARE": False,
            "RELATIVE_BASE": datetime.combine(_today(), datetime.min.time()),
        },
    )


def _extract_launch_deadline(text: str) -> CandidateDecision | None:
    """Find the launch deadline. Only an explicit, future, unconditional date with a
    deadline cue becomes Confirmed; everything else stays Unclear."""
    for sentence in split_sentences(text):
        has_cue = bool(re.search(_DEADLINE_CUE, sentence, re.IGNORECASE))
        for pattern, has_year in _EXPLICIT_DATE_PATTERNS:
            match = re.search(pattern, sentence, re.IGNORECASE)
            if not match:
                continue
            dt = _parse_explicit_date(match.group(0))
            if dt is None:
                continue
            date_phrase = match.group(0).strip()
            parsed_str = _format_parsed_date(dt)
            is_past = dt.date() < _today()
            if not has_cue and is_past:
                # e.g. "We opened on 5 March 2019": a historical date, not a deadline
                break
            quote = sentence.strip() if (has_cue and len(sentence) <= 100) else date_phrase

            def unclear(summary: str) -> CandidateDecision:
                return CandidateDecision(
                    category="launch_deadline",
                    title="Launch date",
                    summary=summary,
                    proposed_status="Unclear",
                    evidence_quote=quote,
                    origin="rules",
                    is_critical_blocker=True,
                    parsed_date=parsed_str,
                )

            if contains_conditional(sentence):
                return unclear(f"Target date around {parsed_str} (tentative)")
            if is_past:
                return unclear(f"{date_phrase} is in the past; confirm the real launch date")
            if not has_cue:
                return unclear(f"Date mentioned ({parsed_str}); not clearly the launch deadline")
            if not has_year:
                return unclear(f"{date_phrase} (year not stated; next occurrence is {parsed_str})")
            return CandidateDecision(
                category="launch_deadline",
                title="Launch date",
                summary=parsed_str,
                proposed_status="Confirmed",
                evidence_quote=quote,
                origin="rules",
                is_critical_blocker=True,
                is_concrete=True,
                parsed_date=parsed_str,
            )

    month_only = re.search(_MONTH_ONLY_PATTERN, text, re.IGNORECASE)
    if month_only:
        phrase = month_only.group(0).strip()
        return CandidateDecision(
            category="launch_deadline",
            title="Launch date",
            summary=f"{phrase} (month only; no exact date)",
            proposed_status="Unclear",
            evidence_quote=phrase,
            origin="rules",
            is_critical_blocker=True,
        )

    relative = re.search(_RELATIVE_TIMING, text, re.IGNORECASE)
    if relative:
        raw_quote = relative.group(0).strip()
        return CandidateDecision(
            category="launch_deadline",
            title="Launch date",
            summary=f"{raw_quote} (no exact launch date)",
            proposed_status="Unclear",
            evidence_quote=raw_quote,
            origin="rules",
            is_critical_blocker=True,
        )

    return None


def _extract_design_style(text: str) -> CandidateDecision | None:
    # Concrete design references
    ref_match = re.search(
        r"\b(?:figma|brand\s+guide(?:lines)?|style\s+guide|design\s+system|reference\s+sites?)\b|\blike\s+\[URL_\d+\]",
        text,
        re.IGNORECASE,
    )
    if ref_match:
        sentence = find_enclosing_sentence(text, ref_match.group(0))
        if contains_exclusion(sentence) or contains_conditional(sentence) or re.search(r"\byet\b", sentence, re.IGNORECASE):
            return CandidateDecision(
                category="design_style",
                title="Website design style",
                summary="Design reference mentioned but not provided yet",
                proposed_status="Unclear",
                evidence_quote=sentence.strip(),
                origin="rules",
            )
        return CandidateDecision(
            category="design_style",
            title="Website design style",
            summary="Design reference or brand guide provided",
            proposed_status="Confirmed",
            evidence_quote=ref_match.group(0).strip(),
            origin="rules",
            is_concrete=True,
        )

    # Vague style adjectives
    style_match = re.search(
        r"\b(modern|simple(?=\s+(?:website|site|design|look|layout|style|ui)\b)|minimalist|minimal|clean|sleek|fresh|professional|stylish|vibrant|cozy|warm|rustic|bold|classic|retro|trendy)\b",
        text,
        re.IGNORECASE,
    )
    if style_match:
        word = style_match.group(0).strip()
        return CandidateDecision(
            category="design_style",
            title="Website design style",
            summary=f"{word.capitalize()} (no reference sites or brand guide yet)",
            proposed_status="Unclear",
            evidence_quote=word,
            origin="rules",
        )
    return None


def _extract_content_owners(text: str) -> tuple[CandidateDecision | None, CandidateDecision | None]:
    photo_candidate: CandidateDecision | None = None
    text_candidate: CandidateDecision | None = None

    for sentence in split_sentences(text):
        low = sentence.lower()
        # Photo ownership
        if photo_candidate is None and re.search(r"\b(?:photos?|photography|images?|pictures?|shots?)\b", low):
            if re.search(r"\b(?:can\s+take|might\s+take|maybe|probably|could\s+provide|nephew|friend|cousin)\b", low):
                photo_candidate = CandidateDecision(
                    category="content_photo_owner",
                    title="Photo content owner",
                    summary="Tentative source mentioned; delivery timeline and final selection unclear",
                    proposed_status="Unclear",
                    evidence_quote=sentence.strip(),
                    origin="rules",
                )
            elif re.search(r"\b(?:(?:we|i)\s+will\s+(?:provide|send|supply)|(?:we|i)'?ll\s+(?:provide|send|supply)|will\s+be\s+(?:provided|supplied|sent)|already\s+(?:have|hired|taken)|attached|stock\s+photos|you\s+source|photographer\s+(?:is\s+)?(?:already\s+)?hired)\b", low):
                photo_candidate = CandidateDecision(
                    category="content_photo_owner",
                    title="Photo content owner",
                    summary="Photo source specified",
                    proposed_status="Confirmed",
                    evidence_quote=sentence.strip(),
                    origin="rules",
                    is_concrete=True,
                )
            else:
                photo_candidate = CandidateDecision(
                    category="content_photo_owner",
                    title="Photo content owner",
                    summary="Photos mentioned; ownership not confirmed",
                    proposed_status="Unclear",
                    evidence_quote=sentence.strip(),
                    origin="rules",
                )

        # Text/copy ownership
        if text_candidate is None and re.search(r"\b(?:copywriting|copywriter|website\s+copy|page\s+copy|text\s+content|written\s+content|all\s+the\s+text|content\s+writing|(?:write|provide|supply|send)\s+(?:all\s+)?(?:the\s+|our\s+)?(?:text|copy|content|wording))\b", low):
            if contains_conditional(sentence) or not re.search(r"\b(?:will\s+(?:provide|write|send|supply)|(?:we|i)'?ll\s+(?:provide|write|send|supply)|already\s+have|you\s+(?:write|will\s+write)|(?:we|i)\s+(?:provide|write))\b", low):
                text_candidate = CandidateDecision(
                    category="content_text_owner",
                    title="Text content owner",
                    summary="Text content mentioned; writer/owner not settled",
                    proposed_status="Unclear",
                    evidence_quote=sentence.strip(),
                    origin="rules",
                )
            else:
                text_candidate = CandidateDecision(
                    category="content_text_owner",
                    title="Text content owner",
                    summary="Text content owner stated",
                    proposed_status="Confirmed",
                    evidence_quote=sentence.strip(),
                    origin="rules",
                    is_concrete=True,
                )

    return text_candidate, photo_candidate


def _extract_budget(text: str) -> CandidateDecision | None:
    amount_match = re.search(
        r"(?:[\$\£\€\₹]\s?\d[\d,]*(?:\.\d{1,2})?(?:\s?[kK])?|\b\d[\d,]*\s?(?:usd|eur|gbp|inr|rs\.?|rupees|dollars|pounds|euros)\b|\bbudget\s+(?:is|of|around|about|up\s+to|under)\s+[\$\£\€\₹]?\d[\d,]*(?:\s?[kK])?)",
        text,
        re.IGNORECASE,
    )
    if amount_match:
        quote = amount_match.group(0).strip()
        sentence = find_enclosing_sentence(text, quote)
        if contains_conditional(sentence) or re.search(r"\b(?:around|about|roughly|approx)\b", sentence, re.IGNORECASE):
            return CandidateDecision(
                category="budget",
                title="Budget",
                summary=f"Approximate budget {quote} (needs confirmation)",
                proposed_status="Unclear",
                evidence_quote=quote,
                origin="rules",
            )
        return CandidateDecision(
            category="budget",
            title="Budget",
            summary=f"Budget stated: {quote}",
            proposed_status="Confirmed",
            evidence_quote=quote,
            origin="rules",
            is_concrete=True,
        )

    without_conditions = re.sub(r"\b(?:if|when)\s+(?:the\s+)?budget\s+(?:allows|permits)\b", " ", text, flags=re.IGNORECASE)
    vague_budget = re.search(r"\b(?:low|tight|small|affordable|limited|reasonable)\s+budget\b|\bbudget\b", without_conditions, re.IGNORECASE)
    if vague_budget:
        return CandidateDecision(
            category="budget",
            title="Budget",
            summary="Budget mentioned without a numeric range",
            proposed_status="Unclear",
            evidence_quote=find_enclosing_sentence(text, vague_budget.group(0)),
            origin="rules",
        )
    return None


def _extract_acceptance_criteria(text: str) -> CandidateDecision | None:
    for sentence in split_sentences(text):
        if re.search(
            r"\b(?:acceptance\s+criteria|done\s+when|complete\s+when|success\s+(?:criteria|means)|sign[-\s]?off|approval\s+process|definition\s+of\s+done)\b",
            sentence,
            re.IGNORECASE,
        ):
            if contains_conditional(sentence):
                return CandidateDecision(
                    category="acceptance_criteria",
                    title="Acceptance criteria",
                    summary="Acceptance criteria mentioned tentatively",
                    proposed_status="Unclear",
                    evidence_quote=sentence.strip(),
                    origin="rules",
                    is_critical_blocker=True,
                )
            return CandidateDecision(
                category="acceptance_criteria",
                title="Acceptance criteria",
                summary="Acceptance criteria stated",
                proposed_status="Confirmed",
                evidence_quote=sentence.strip(),
                origin="rules",
                is_critical_blocker=True,
                is_concrete=True,
            )
    return None


def _extract_hosting(text: str) -> CandidateDecision | None:
    match = re.search(r"\b(?:hosting|web\s+host|domain(?:\s+name)?|servers?)\b", text, re.IGNORECASE)
    if not match:
        return None
    sentence = find_enclosing_sentence(text, match.group(0))
    low = sentence.lower()
    settled = re.search(
        r"\b(?:already\s+(?:have|own|bought)|we\s+(?:have|own)|our\s+own|existing|(?:we|i)'?ll\s+(?:handle|manage|pay\s+for)"
        r"|you\s+(?:can\s+)?(?:handle|host|set\s+up|manage)|please\s+(?:handle|host|set\s+up)|include\s+hosting)\b",
        low,
    )
    if settled and not contains_conditional(sentence):
        return CandidateDecision(
            category="hosting_domain",
            title="Hosting & domain",
            summary="Hosting/domain responsibility stated",
            proposed_status="Confirmed",
            evidence_quote=sentence.strip(),
            origin="rules",
            is_concrete=True,
        )
    return CandidateDecision(
        category="hosting_domain",
        title="Hosting & domain",
        summary="Hosting/domain mentioned; who sets it up and pays is not settled",
        proposed_status="Unclear",
        evidence_quote=sentence.strip(),
        origin="rules",
    )


def _extract_revisions(text: str) -> CandidateDecision | None:
    match = re.search(
        rf"\b(?:({_NUMBER_ALT})\s+)?(?:rounds?\s+of\s+(?:revisions?|changes|edits|feedback)|revisions?|revision\s+rounds?)\b"
        r"|\bunlimited\s+(?:changes|revisions|edits)\b",
        text,
        re.IGNORECASE,
    )
    if not match:
        return None
    sentence = find_enclosing_sentence(text, match.group(0))
    count = _parse_page_number(match.group(1)) if match.group(1) else None
    if count and not contains_conditional(sentence):
        return CandidateDecision(
            category="revisions",
            title="Revision rounds",
            summary=f"{_format_page_summary(count).replace('pages', 'rounds').replace('page', 'round')} of revisions",
            proposed_status="Confirmed",
            evidence_quote=match.group(0).strip(),
            origin="rules",
            is_concrete=True,
        )
    return CandidateDecision(
        category="revisions",
        title="Revision rounds",
        summary="Revisions mentioned; number of rounds not agreed",
        proposed_status="Unclear",
        evidence_quote=sentence.strip(),
        origin="rules",
    )


def _extract_software_capabilities(text: str) -> list[CandidateDecision]:
    results: list[CandidateDecision] = []
    cap_patterns = [
        (r"\b(?:user\s+auth(?:entication)?|login|sign\s+up|accounts?|roles?|rbac)\b", "Authentication & user roles"),
        (r"\b(?:admin\s+)?dashboard\b", "Dashboard"),
        (r"\b(?:reports?|reporting|csv\s+export|pdf\s+export|export\s+data)\b", "Reporting & export"),
        (r"\b(?:notifications?|email\s+alerts?|sms\s+alerts?|push\s+notifications?)\b", "Notifications"),
        (r"\b(?:api\s+integration|webhook[s]?|sync\s+with)\b", "External integrations"),
    ]
    for pat, label in cap_patterns:
        match = re.search(pat, text, re.IGNORECASE)
        if not match:
            continue
        quote = match.group(0).strip()
        sentence = find_enclosing_sentence(text, quote)
        if contains_exclusion(sentence):
            results.append(
                CandidateDecision(
                    category="core_capabilities",
                    title=label,
                    summary=f"Excluded: {label.lower()}",
                    proposed_status="Confirmed exclusion",
                    evidence_quote=sentence.strip(),
                    origin="rules",
                    is_concrete=True,
                )
            )
        elif contains_conditional(sentence) or contains_ambiguity(quote):
            results.append(
                CandidateDecision(
                    category="core_capabilities",
                    title=label,
                    summary=f"{label} mentioned; exact workflow unclear",
                    proposed_status="Unclear",
                    evidence_quote=sentence.strip(),
                    origin="rules",
                )
            )
        else:
            results.append(
                CandidateDecision(
                    category="core_capabilities",
                    title=label,
                    summary=label,
                    proposed_status="Confirmed",
                    evidence_quote=quote,
                    origin="rules",
                    is_concrete=True,
                )
            )
    return results


def _english_candidates(
    text: str,
    project_type: ProjectType = "website",
    include_missing_defaults: bool = True,
) -> list[CandidateDecision]:
    """Run deterministic scoping rules and return candidate decisions."""
    candidates: list[CandidateDecision] = []

    page = _extract_page_count(text)
    if page:
        candidates.append(page)

    menu = _extract_menu_capability(text)
    if menu:
        candidates.append(menu)

    booking = _extract_booking_method(text)
    if booking:
        candidates.append(booking)

    payments = _extract_online_payments(text)
    if payments:
        candidates.append(payments)

    future_items = _extract_future_optional(text)
    candidates.extend(future_items)

    deadline = _extract_launch_deadline(text)
    if deadline:
        candidates.append(deadline)

    design = _extract_design_style(text)
    if design:
        candidates.append(design)

    text_owner, photo_owner = _extract_content_owners(text)
    if photo_owner:
        candidates.append(photo_owner)
    if text_owner:
        candidates.append(text_owner)

    budget = _extract_budget(text)
    if budget:
        candidates.append(budget)

    acceptance = _extract_acceptance_criteria(text)
    if acceptance:
        candidates.append(acceptance)

    hosting = _extract_hosting(text)
    if hosting:
        candidates.append(hosting)

    revisions = _extract_revisions(text)
    if revisions:
        candidates.append(revisions)

    if project_type == "small_software":
        candidates.extend(_extract_software_capabilities(text))

    if include_missing_defaults:
        present = {c.category for c in candidates}
        if "launch_deadline" not in present:
            candidates.append(
                CandidateDecision(
                    category="launch_deadline",
                    title="Launch date",
                    summary="Not stated",
                    proposed_status="Missing",
                    evidence_quote="Not stated",
                    origin="rules",
                    is_critical_blocker=True,
                )
            )
        if "content_text_owner" not in present:
            candidates.append(
                CandidateDecision(
                    category="content_text_owner",
                    title="Text content owner",
                    summary="Not stated",
                    proposed_status="Missing",
                    evidence_quote="Not stated",
                    origin="rules",
                )
            )
        if "budget" not in present:
            candidates.append(
                CandidateDecision(
                    category="budget",
                    title="Budget",
                    summary="Not stated",
                    proposed_status="Missing",
                    evidence_quote="Not stated",
                    origin="rules",
                )
            )
        if "acceptance_criteria" not in present:
            candidates.append(
                CandidateDecision(
                    category="acceptance_criteria",
                    title="Acceptance criteria",
                    summary="Not stated",
                    proposed_status="Missing",
                    evidence_quote="Not stated",
                    origin="rules",
                    is_critical_blocker=True,
                )
            )
        if "hosting_domain" not in present:
            candidates.append(
                CandidateDecision(
                    category="hosting_domain",
                    title="Hosting & domain",
                    summary="Not stated",
                    proposed_status="Missing",
                    evidence_quote="Not stated",
                    origin="rules",
                )
            )
        if "revisions" not in present:
            candidates.append(
                CandidateDecision(
                    category="revisions",
                    title="Revision rounds",
                    summary="Not stated",
                    proposed_status="Missing",
                    evidence_quote="Not stated",
                    origin="rules",
                )
            )
        if project_type == "website" and "design_style" not in present:
            candidates.append(
                CandidateDecision(
                    category="design_style",
                    title="Website design style",
                    summary="Not stated",
                    proposed_status="Missing",
                    evidence_quote="Not stated",
                    origin="rules",
                )
            )
        if project_type == "website" and "page_count" not in present:
            candidates.append(
                CandidateDecision(
                    category="page_count",
                    title="Page count",
                    summary="Not stated",
                    proposed_status="Missing",
                    evidence_quote="Not stated",
                    origin="rules",
                )
            )

    return candidates


def extract_candidates(text: str, project_type: ProjectType = "website",
                       include_missing_defaults: bool = True) -> list[CandidateDecision]:
    from language_rules import extract
    return extract(text, project_type, include_missing_defaults, _english_candidates)
