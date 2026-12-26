"""Decision engine: merges verified decisions, builds dependency map, readiness check, brief, and top 7 questions."""

from __future__ import annotations

import re

from schemas import (
    BriefItem,
    BriefSections,
    Decision,
    DecisionCategory,
    DependencyBranch,
    DependencyItem,
    PriorityQuestion,
    ProjectType,
    ReadinessCheck,
)

CRITICAL_CATEGORIES: tuple[DecisionCategory, ...] = (
    "booking_method",
    "launch_deadline",
    "acceptance_criteria",
)

CATEGORY_ORDER: dict[DecisionCategory, int] = {
    "page_count": 1,
    "menu_capability": 2,
    "core_capabilities": 3,
    "booking_method": 4,
    "online_payments": 5,
    "launch_deadline": 6,
    "design_style": 7,
    "content_photo_owner": 8,
    "content_text_owner": 9,
    "budget": 10,
    "acceptance_criteria": 11,
    "hosting_domain": 12,
    "revisions": 13,
    "future_optional": 14,
    "other": 15,
}

STATUS_PRIORITY: dict[str, int] = {
    "Confirmed exclusion": 4,
    "Confirmed": 3,
    "Unclear": 2,
    "Missing": 1,
}

# Topic impact: how much an unresolved answer can change scope, cost or schedule (1-10).
# Provisional weights, to be reviewed after user research.
TOPIC_IMPACT: dict[DecisionCategory, int] = {
    "booking_method": 10,
    "launch_deadline": 9,
    "online_payments": 9,
    "core_capabilities": 8,
    "page_count": 8,
    "acceptance_criteria": 8,
    "budget": 7,
    "content_text_owner": 6,
    "content_photo_owner": 5,
    "design_style": 5,
    "revisions": 5,
    "hosting_domain": 4,
    "menu_capability": 4,
    "future_optional": 3,
    "other": 3,
}

# Openness: how far a decision is from being settled.
OPENNESS: dict[str, float] = {"Missing": 1.0, "Unclear": 0.8}


def merge_verified_decisions(
    rule_decisions: list[Decision],
    llm_decisions: list[Decision],
) -> list[Decision]:
    """Merge rule-verified and LLM-verified decisions without losing deterministic coverage.

    For singleton categories, prefer higher-priority status (never override a rule-flagged
    Unclear conditional item with an LLM Confirmed item, because both passed the gate).
    For multi-item categories (`future_optional`, `core_capabilities`, `other`), deduplicate
    by normalized title.
    """
    multi_categories: set[DecisionCategory] = {"future_optional", "core_capabilities", "other"}
    merged: dict[str, Decision] = {}

    def _key(d: Decision) -> str:
        if d.category in multi_categories:
            return f"{d.category}:{re.sub(r'[^a-z0-9]+', '_', d.title.lower()).strip('_')}"
        return d.category

    for d in rule_decisions:
        merged[_key(d)] = d

    for d in llm_decisions:
        k = _key(d)
        if k not in merged:
            merged[k] = d
        else:
            existing = merged[k]
            # Upgrade Missing -> anything with verified verbatim evidence
            if existing.status == "Missing" and d.status != "Missing" and d.evidence_quote != "Not stated":
                merged[k] = d.model_copy(
                    update={
                        "id": existing.id,
                        "origin": "hybrid",
                        "is_critical_blocker": existing.is_critical_blocker or d.is_critical_blocker,
                    }
                )
            elif existing.status == "Unclear" and d.status == "Confirmed exclusion":
                merged[k] = d.model_copy(
                    update={
                        "id": existing.id,
                        "origin": "hybrid",
                        "is_critical_blocker": existing.is_critical_blocker or d.is_critical_blocker,
                    }
                )

    ordered = sorted(
        merged.values(),
        key=lambda d: (CATEGORY_ORDER.get(d.category, 99), d.title.lower()),
    )
    return ordered


def build_readiness_check(decisions: list[Decision]) -> ReadinessCheck:
    """Flag 'Clarification needed' whenever critical blockers remain Unclear or Missing."""
    open_blockers: list[str] = []
    for d in decisions:
        is_critical = d.is_critical_blocker or d.category in CRITICAL_CATEGORIES
        if is_critical and d.status in {"Unclear", "Missing"}:
            open_blockers.append(d.title)

    if open_blockers:
        joined = ", ".join(open_blockers)
        return ReadinessCheck(
            status="Clarification needed",
            is_ready=False,
            summary=f"Do not quote or start building yet. Critical open decisions: {joined}.",
            open_critical_blockers=open_blockers,
        )

    return ReadinessCheck(
        status="Ready to draft",
        is_ready=True,
        summary="All critical scope blockers are settled with verified client quotes.",
        open_critical_blockers=[],
    )


def build_dependency_map(decisions: list[Decision]) -> list[DependencyItem]:
    """Explain why open blockers matter with concrete scope branches."""
    items: list[DependencyItem] = []

    for d in decisions:
        if d.status not in {"Unclear", "Missing"}:
            continue

        if d.category == "booking_method":
            items.append(
                DependencyItem(
                    decision_id=d.id,
                    confirmed_context=(
                        "Table-booking capability requested"
                        if re.search(r"\btables?\b", d.evidence_quote, re.IGNORECASE)
                        else "Booking capability requested"
                    ),
                    blocker_question="Which booking method?",
                    why_it_matters="The booking flow changes backend work, third-party fees, and testing effort drastically.",
                    branches=[
                        DependencyBranch(
                            label="Branch A: Request form & manual confirmation",
                            scope_impact="Simple form submission sent to staff by email; cafe confirms manually.",
                        ),
                        DependencyBranch(
                            label="Branch B: Real-time availability & reservations",
                            scope_impact="Live table/slot inventory, conflict prevention, cancellations, and admin dashboard.",
                        ),
                    ],
                )
            )
        elif d.category == "launch_deadline":
            items.append(
                DependencyItem(
                    decision_id=d.id,
                    confirmed_context="Timeline requested",
                    blocker_question="What is the exact launch date?",
                    why_it_matters="An unspecified phrase like 'ASAP' hides whether phased delivery or overtime is needed.",
                    branches=[
                        DependencyBranch(
                            label="Branch A: Fixed tight deadline",
                            scope_impact="Requires MVP launch first (core pages + essential flow) and deferred nice-to-haves.",
                        ),
                        DependencyBranch(
                            label="Branch B: Flexible schedule",
                            scope_impact="Standard sequential design, content review, and QA cycle without rush costs.",
                        ),
                    ],
                )
            )
        elif d.category == "acceptance_criteria":
            items.append(
                DependencyItem(
                    decision_id=d.id,
                    confirmed_context="Project completion handover",
                    blocker_question="How will completion be agreed?",
                    why_it_matters="Without clear sign-off criteria, revisions and launch approvals can stretch indefinitely.",
                    branches=[
                        DependencyBranch(
                            label="Branch A: Basic functional sign-off",
                            scope_impact="Checklist of agreed pages/forms verified on mobile and desktop.",
                        ),
                        DependencyBranch(
                            label="Branch B: Detailed QA & performance bar",
                            scope_impact="Formal Lighthouse/accessibility targets, cross-browser matrix, and UAT window.",
                        ),
                    ],
                )
            )
        elif d.category == "online_payments":
            items.append(
                DependencyItem(
                    decision_id=d.id,
                    confirmed_context="Payments mentioned ambiguously",
                    blocker_question="Are online payments in scope for v1?",
                    why_it_matters="Payment gateways add security, compliance, refund handling, and account onboarding.",
                    branches=[
                        DependencyBranch(
                            label="Branch A: No online payments",
                            scope_impact="Keep checkout out of scope; handle payment in person or offline.",
                        ),
                        DependencyBranch(
                            label="Branch B: Gateway integration",
                            scope_impact="Integrate Stripe/Razorpay/PayPal, webhooks, receipts, and error states.",
                        ),
                    ],
                )
            )

    return items


def _question_for_decision(d: Decision) -> tuple[str, str]:
    cat = d.category
    if cat == "booking_method":
        return (
            "Booking: should customers use a simple request form (manual confirmation) or see real-time available slots?",
            "Biggest swing in backend complexity and cost.",
        )
    if cat == "launch_deadline":
        return (
            "What exact calendar date should the project launch?",
            "Replaces vague urgency ('ASAP') with a testable schedule.",
        )
    if cat == "page_count":
        return (
            "Which exact pages do you need and what should each page do?",
            "Defines design, copy, and build scope per page.",
        )
    if cat == "acceptance_criteria":
        return (
            "How will we agree that the project is complete and ready to launch?",
            "Prevents open-ended revision loops during handover.",
        )
    if cat == "content_text_owner":
        return (
            "Who is providing the final text/copy for each page, and by when?",
            "Missing copy is a common cause of launch delays.",
        )
    if cat == "content_photo_owner":
        return (
            "Who will deliver the final photos (and confirm resolution/licensing) before launch?",
            "Determines whether stock sourcing or photography delays apply.",
        )
    if cat == "design_style":
        return (
            "Which design style, brand colours, or 2-3 example sites match what you have in mind?",
            "Clarifies subjective terms like 'modern' before design begins.",
        )
    if cat == "budget":
        return (
            "Do you have a target budget range for this initial version?",
            "Helps propose the right scope vs. phased options.",
        )
    if cat == "online_payments":
        return (
            "Do you need online payments in this first release, and if so which provider?",
            "Affects gateway setup, security review, and timeline.",
        )
    if cat == "hosting_domain":
        return (
            "Who will set up and pay for hosting and the domain name?",
            "Hosting choice affects setup work, running costs and handover.",
        )
    if cat == "revisions":
        return (
            "How many rounds of design or content revisions should the quote include?",
            "Unbounded revisions are a common cause of unpaid rework.",
        )
    if cat == "core_capabilities":
        return (
            f"For '{d.title}', what exactly should it do in the first version?",
            "Feature workflows drive most of the build effort.",
        )
    if cat == "menu_capability":
        return (
            "Should the menu be a web page you can edit, or a PDF/image you send us?",
            "Menu format changes content-management work.",
        )
    if cat == "future_optional":
        return (
            f"Should '{d.title}' stay out of v1 as a future phase, or be quoted separately now?",
            "Keeps conditional ideas from silently creeping into v1.",
        )
    return (
        f"Can you clarify the expected scope for: {d.title}?",
        "Removes ambiguity before development starts.",
    )


def build_priority_questions(decisions: list[Decision], max_questions: int = 7) -> list[PriorityQuestion]:
    """Rank up to 7 open questions that most change scope and cost."""
    open_decisions = [d for d in decisions if d.status in {"Unclear", "Missing"}]

    # Combine text + photo owner question only if both are open and we're tight on 7 slots
    has_text = any(d.category == "content_text_owner" for d in open_decisions)
    has_photo = any(d.category == "content_photo_owner" for d in open_decisions)

    def score(d: Decision) -> float:
        return TOPIC_IMPACT.get(d.category, 3) * OPENNESS.get(d.status, 0.5)

    # Critical blockers first, then topic impact x openness, then a stable tie-break.
    ranked = sorted(
        open_decisions,
        key=lambda d: (
            0 if d.is_critical_blocker or d.category in CRITICAL_CATEGORIES else 1,
            -score(d),
            CATEGORY_ORDER.get(d.category, 99),
            d.title.lower(),
        ),
    )

    questions: list[PriorityQuestion] = []
    for d in ranked:
        if len(questions) >= max_questions:
            break
        if has_text and has_photo and d.category == "content_photo_owner":
            continue
        if has_text and has_photo and d.category == "content_text_owner":
            q_text = "Who provides the final text copy and final photos, and when will they be ready?"
            reason = "Content readiness determines design and launch timing."
        else:
            q_text, reason = _question_for_decision(d)
        questions.append(
            PriorityQuestion(
                rank=len(questions) + 1,
                decision_id=d.id,
                category=d.category,
                question=q_text,
                reason=reason,
            )
        )

    return questions


def infer_project_title(text: str, project_type: ProjectType) -> str:
    low = text.lower()
    if "cafe" in low or "café" in low or "coffee shop" in low:
        return "Cafe website"
    if "restaurant" in low or "bistro" in low or "bakery" in low:
        return "Restaurant website"
    if project_type == "small_software":
        return "Small software project"
    return "Client website project"


def build_brief_sections(
    decisions: list[Decision],
    project_type: ProjectType = "website",
    source_text: str = "",
) -> BriefSections:
    """Group verified decisions into Confirmed Deliverables, Confirmed Exclusions, and To Be Confirmed."""
    deliverables: list[BriefItem] = []
    exclusions: list[BriefItem] = []
    tbc: list[BriefItem] = []

    for d in decisions:
        item = BriefItem(
            id=f"brief-{d.id}",
            decision_id=d.id,
            label=f"{d.title}: {d.summary}" if d.summary.lower() != d.title.lower() else d.title,
            evidence_quote=d.evidence_quote,
            evidence_source=d.evidence_source,
            status=d.status,
            note=d.verification_note,
        )
        if d.status == "Confirmed":
            deliverables.append(item)
        elif d.status == "Confirmed exclusion":
            exclusions.append(item)
        else:
            tbc.append(item)

    return BriefSections(
        project_title=infer_project_title(source_text, project_type),
        confirmed_deliverables=deliverables,
        confirmed_exclusions=exclusions,
        to_be_confirmed=tbc,
    )


_GREETING = re.compile(
    r"^(?:hi|hello|hey|dear|thanks|thank you|many thanks|regards|best|cheers|kind regards|sincerely)\b",
    re.IGNORECASE,
)


def find_unassessed_sentences(text: str, decisions: list[Decision], limit: int = 10) -> list[str]:
    """Return sentences that no decision's evidence covers, so the user can review them.

    Rules only cover a fixed checklist. Anything outside it is shown as "Not assessed"
    instead of being silently ignored.
    """
    from rule_engine import normalize_ws, split_sentences

    quotes = [
        normalize_ws(d.evidence_quote).lower()
        for d in decisions
        if d.evidence_quote and d.evidence_quote != "Not stated"
    ]
    unassessed: list[str] = []
    for sentence in split_sentences(text):
        norm = normalize_ws(sentence).lower()
        words = re.findall(r"[a-z0-9']+", norm)
        if len(words) < 3 and not re.search(r"[\u0900-\u097f]", sentence):
            continue
        if _GREETING.match(norm) and len(words) <= 6:
            continue
        covered = any(q and (q in norm or norm in q) for q in quotes)
        if not covered:
            unassessed.append(sentence.strip())
        if len(unassessed) >= limit:
            break
    return unassessed
