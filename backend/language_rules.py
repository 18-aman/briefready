"""Small, offline scoping vocabulary. Never use the English gloss as evidence."""

import re
from schemas import CandidateDecision

LOCAL = re.compile(
    r"[\u0900-\u097f]|\b(chahiye|chahie|cha[h]?iye|karna|karo|kardo|kar do|nahi|nahin|nhi|mat|bhi|hume|hame|humko|chahiy[e]n|mujhe|hamari|jaldi|shayd|shayad|baad mein|denge|dunga|dungi|paanch|panch|teen|wali|banao|banana|rakho|ka|ki|ke|hai|wala|jodo|jod do|kijiye)\b",
    re.I,
)
NEG = re.compile(
    r"नहीं|नही|मत |बिना|हटाओ|\b(nahi|nahin|nhi|mat|bina|hatao|no|without|remove|exclude|don't|not)\b",
    re.I,
)
MAYBE = re.compile(
    r"शायद|बाद में|सकते|संभव|अगर|हो सकता|(?<!\S)या |\?|\b(shayad|shayd|baad me[in]*|sakte|agar|maybe|later|optional|possibly|might|could|if|or)\b",
    re.I,
)
FEATURES = [
    (r"admin panel|एडमिन पैनल", "Admin panel"),
    (r"shopping cart|शॉपिंग कार्ट", "Shopping cart"),
    (r"contact form|संपर्क फॉर्म|कॉन्टैक्ट फॉर्म", "Contact form"),
    (r"मोबाइल ऐप", "Mobile app"),
    (r"लाइव चैट", "Live chat / chatbot"),
    (r"product catalog(?:ue)?|उत्पाद सूची", "Product catalogue"),
    (r"coupon[s]?|discount codes?|कूपन", "Discount codes"),
    (r"whatsapp integration|व्हाट्सएप इंटीग्रेशन", "WhatsApp integration"),
    (r"photo gallery|फोटो गैलरी", "Photo gallery"),
    (r"search bar|सर्च बार", "Search bar"),
]
SOFTWARE = [
    (r"login|sign up|लॉगिन", "Authentication & user roles"),
    (r"dashboard|डैशबोर्ड", "Dashboard"),
    (r"notifications?|नोटिफिकेशन", "Notifications"),
    (r"reports?|रिपोर्ट", "Reporting & export"),
]
NUMS = [
    "एक|ek",
    "दो|do",
    "तीन|teen",
    "चार|chaar|char",
    "पांच|पाँच|paanch|panch",
    "छह|छः|chhe",
    "सात|saat",
    "आठ|aath",
    "नौ|nau",
    "दस|das",
]
MONTHS = (
    "जनवरी फरवरी मार्च अप्रैल मई जून जुलाई अगस्त सितंबर अक्टूबर नवंबर दिसंबर".split()
)
EN_MONTHS = "January February March April May June July August September October November December".split()


def gloss(raw):
    s = raw.lower().translate(str.maketrans("०१२३४५६७८९", "0123456789"))
    for n, token in enumerate(NUMS, 1):
        s = re.sub(r"(?<!\w)(?:" + token + r")(?=[ -]*(?:पेज|पृष्ठ|pages?))", str(n), s)
    s = re.sub(r"(\d+)[ -]*(?:पेजों?|पेज|पृष्ठों?|पृष्ठ|pages?\b)", r"\1 pages", s)
    for h, e in zip(MONTHS, EN_MONTHS):
        s = s.replace(h, e)
    for h, e in [
        ("वेबसाइट", "website"),
        ("लॉन्च", "launch"),
        ("बजट", "budget"),
        ("मॉडर्न", "modern"),
        ("आधुनिक", "modern"),
        ("बुकिंग", "booking"),
        ("फॉर्म", "form"),
        ("टेबल", "table"),
        ("जल्दी", "soon"),
    ]:
        s = s.replace(h, e)
    s = re.sub(
        r"online payments?|ऑनलाइन (?:पेमेंट|भुगतान)|भुगतान|पेमेंट", "online payments", s
    )
    s = re.sub(r"मेन्यू|मेनू|\bmenu\b", "a menu", s)
    s = re.sub(r"\bjaldi\b", "soon", s)
    s = re.sub(r"booking (?:ka )?form", "booking request form", s)
    s = re.sub(r"(\d[\d,]*)\s*(?:रुपये|रुपए|rupaye|rupees|rs\b)", r"₹\1", s)
    if (
        re.search(r"content|text|कंटेंट|सामग्री", s)
        and re.search(
            r"\b(hum|main|mai)\b|हम|मैं|दूंगा|दूंगी|दूँगा|दूँगी|dunga|dungi", s
        )
        and re.search(
            r"देंगे|दूंगा|दूँगा|दूंगी|दूँगी|लिखेंगे|\b(denge|dunga|dungi|likhenge)\b", s
        )
    ):
        s += ". We will provide the content"
    if (
        re.search(r"content|text|कंटेंट|सामग्री", s)
        and re.search(r"\b(aap|tum)\b|आप", s)
        and re.search(r"लिख|लाओ|लाना|likh|provide", s)
    ):
        s += ". You will write the content"
    if re.search(r"लगभग|करीब|lagbhag|kareeb", s):
        s = "around " + s
    return s


def extract(text, project_type, include_missing_defaults, engine):
    local = bool(LOCAL.search(text))
    result = [] if local else engine(text, project_type, False)
    for phrase in re.split(r"(?<=[।.!?;])\s*|\n+|(?<!\d),|,(?!\d)", text):
        raw = phrase.strip()
        if not raw or len(raw) > 600:
            continue
        neg = bool(NEG.search(raw))
        uncertain = bool(
            MAYBE.search(raw) or re.search(r"लगभग|करीब|lagbhag|kareeb", raw, re.I)
        )
        if local:
            parts = re.split(r"\s+(?:और|लेकिन|aur|lekin|but)\s+", raw, flags=re.I)
            for part in parts:
                if not part:
                    continue
                s = gloss(part)
                if len(s) > 580:
                    continue
                negative = bool(NEG.search(part))
                if negative:
                    s = "no " + s.replace("a menu", "menu")
                for item in engine(s, project_type, False):
                    item.evidence_quote = part
                    if uncertain or (
                        negative
                        and item.category
                        not in {
                            "online_payments",
                            "booking_method",
                            "menu_capability",
                            "core_capabilities",
                        }
                    ):
                        item.proposed_status = "Unclear"
                        item.summary = item.title + " needs confirmation"
                    elif negative:
                        item.proposed_status = "Confirmed exclusion"
                        item.summary = "Excluded: " + item.title.lower()
                    elif (
                        item.category == "content_text_owner"
                        and "We will provide the content" in s
                    ):
                        item.summary = "Client will provide the text"
                    elif (
                        item.category == "content_text_owner"
                        and "You will write the content" in s
                    ):
                        item.summary = "Developer will provide the text"
                    result.append(item)
        for pattern, title in FEATURES + (
            SOFTWARE if project_type == "website" or local else []
        ):
            if not re.search(r"(?<!\w)(?:" + pattern + r")(?!\w)", raw, re.I):
                continue
            mixed = neg and re.search(r"\band\b|\baur\b|और|लेकिन|\bbut\b", raw, re.I)
            tentative = (
                uncertain
                or mixed
                or not (
                    neg
                    or re.search(
                        r"\b(add|need|want|include|build|implement|require|provide|with|enable|chahiye|karo|jodo|chahie|banao)\b|चाहिए|जोड़|बना|रख",
                        raw,
                        re.I,
                    )
                )
            )
            if tentative and not uncertain and not mixed and not local:
                # Only recognise explicit standalone requests in the extended vocabulary.
                continue
            status = (
                "Unclear"
                if tentative
                else "Confirmed exclusion" if neg else "Confirmed"
            )
            result.append(
                CandidateDecision(
                    category="core_capabilities",
                    title=title,
                    summary=(
                        title + " needs confirmation"
                        if tentative
                        else ("Excluded: " if neg else "") + title
                    ),
                    proposed_status=status,
                    evidence_quote=raw,
                    is_concrete=not tentative,
                )
            )
    # Collapse duplicate mentions within one message conservatively.
    # Two incompatible mentions in one turn must not become a confirmed fact.
    grouped = {}
    for c in result:
        key = (
            c.category,
            (
                c.title
                if c.category in {"core_capabilities", "future_optional", "other"}
                else ""
            ),
        )
        prior = grouped.get(key)
        if prior and (
            prior.proposed_status != c.proposed_status or prior.summary != c.summary
        ):
            prior.proposed_status = "Unclear"
            prior.summary = (
                prior.title + " has conflicting statements. Check the message."
            )
        elif prior is None:
            grouped[key] = c
    result = list(grouped.values())
    for item in result:
        if item.proposed_status != "Confirmed" or item.category != "content_text_owner":
            continue
        if re.search(r"\byou (?:will )?(?:write|provide)", item.evidence_quote, re.I):
            item.summary = "Developer will provide the text"
        elif re.search(
            r"\b(?:we|i)(?: will|'ll)? (?:write|provide|send)",
            item.evidence_quote,
            re.I,
        ):
            item.summary = "Client will provide the text"
    if include_missing_defaults:
        present = {c.category for c in result}
        result.extend(
            c for c in engine("", project_type, True) if c.category not in present
        )
    return result
