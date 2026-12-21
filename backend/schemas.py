"""Strict Pydantic v2 schemas for BriefReady API and internal engines."""

from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator

DecisionStatus = Literal[
    "Confirmed",
    "Confirmed exclusion",
    "Unclear",
    "Missing",
]

AnalysisMode = Literal["hybrid", "rules_only"]
ProjectType = Literal["website", "small_software"]
DiffResult = Literal["Changed", "Resolved", "Still open"]
DecisionOrigin = Literal["rules", "llm", "hybrid", "user"]
DecisionCategory = Literal[
    "page_count",
    "core_capabilities",
    "menu_capability",
    "booking_method",
    "online_payments",
    "launch_deadline",
    "design_style",
    "content_text_owner",
    "content_photo_owner",
    "budget",
    "acceptance_criteria",
    "hosting_domain",
    "revisions",
    "future_optional",
    "other",
]


class EvidenceRecord(BaseModel):
    model_config = ConfigDict(extra="ignore")

    status: DecisionStatus
    summary: str
    evidence_quote: str
    source: Literal["initial", "reply", "user"] = "initial"


class CandidateDecision(BaseModel):
    """Unverified proposal emitted by the rule engine or optional LLM."""

    model_config = ConfigDict(extra="ignore")

    category: DecisionCategory = "other"
    title: str = Field(..., min_length=1, max_length=120)
    summary: str = Field(..., min_length=1, max_length=400)
    proposed_status: DecisionStatus = "Unclear"
    evidence_quote: str = Field(default="", max_length=600)
    origin: DecisionOrigin = "rules"
    is_critical_blocker: bool = False
    is_concrete: bool = False
    parsed_date: str | None = None
    reason_hint: str | None = None


class Decision(BaseModel):
    """Verified decision after passing the No-Assumption Gate."""

    model_config = ConfigDict(extra="ignore")

    id: str = Field(..., min_length=1, max_length=80)
    category: DecisionCategory = "other"
    title: str = Field(..., min_length=1, max_length=120)
    summary: str = Field(..., min_length=1, max_length=400)
    status: DecisionStatus
    evidence_quote: str = Field(default="Not stated", max_length=600)
    evidence_source: Literal["initial", "reply", "user"] = "initial"
    origin: DecisionOrigin = "rules"
    is_critical_blocker: bool = False
    verification_note: str | None = None
    previous_value: str | None = None
    history: list[EvidenceRecord] = Field(default_factory=list)


class DependencyBranch(BaseModel):
    model_config = ConfigDict(extra="ignore")

    label: str
    scope_impact: str


class DependencyItem(BaseModel):
    model_config = ConfigDict(extra="ignore")

    decision_id: str
    confirmed_context: str
    blocker_question: str
    why_it_matters: str
    branches: list[DependencyBranch] = Field(default_factory=list)


class ReadinessCheck(BaseModel):
    model_config = ConfigDict(extra="ignore")

    status: Literal["Ready to draft", "Clarification needed"]
    is_ready: bool
    summary: str
    open_critical_blockers: list[str] = Field(default_factory=list)


class PriorityQuestion(BaseModel):
    model_config = ConfigDict(extra="ignore")

    rank: int = Field(..., ge=1, le=7)
    decision_id: str
    category: DecisionCategory
    question: str
    reason: str


class BriefItem(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str
    decision_id: str
    label: str
    evidence_quote: str
    evidence_source: Literal["initial", "reply", "user"] = "initial"
    status: DecisionStatus
    note: str | None = None


class BriefSections(BaseModel):
    model_config = ConfigDict(extra="ignore")

    project_title: str
    confirmed_deliverables: list[BriefItem] = Field(default_factory=list)
    confirmed_exclusions: list[BriefItem] = Field(default_factory=list)
    to_be_confirmed: list[BriefItem] = Field(default_factory=list)


class AnalyseRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    text: str = Field(..., min_length=1, description="Masked client request text")
    mode: AnalysisMode = "rules_only"
    project_type: ProjectType = "website"

    @field_validator("text")
    @classmethod
    def strip_and_validate(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Request text cannot be empty.")
        return cleaned


class AnalyseResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    mode_used: AnalysisMode
    ai_available: bool
    ai_fallback_used: bool = False
    ai_notice: str | None = None
    project_type: ProjectType
    decisions: list[Decision]
    readiness: ReadinessCheck
    dependency_map: list[DependencyItem]
    questions: list[PriorityQuestion] = Field(default_factory=list, max_length=7)
    brief: BriefSections
    rejected_proposals_count: int = 0
    not_assessed: list[str] = Field(
        default_factory=list,
        description="Sentences that no decision covers. The user should review them manually.",
    )


class ReconcileRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    previous_decisions: list[Decision] = Field(..., min_length=1, max_length=100)
    original_text: str = Field(..., min_length=1)
    reply_text: str = Field(..., min_length=1)
    mode: AnalysisMode = "rules_only"
    project_type: ProjectType = "website"

    @field_validator("original_text", "reply_text")
    @classmethod
    def strip_non_empty(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Text fields cannot be empty.")
        return cleaned


class ReconcileChange(BaseModel):
    model_config = ConfigDict(extra="ignore")

    decision_id: str
    category: DecisionCategory
    decision: str
    before_value: str
    after_value: str
    new_evidence_quote: str
    result: DiffResult


class ReconcileResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    mode_used: AnalysisMode
    ai_fallback_used: bool = False
    ai_notice: str | None = None
    decisions: list[Decision]
    changes: list[ReconcileChange]
    readiness: ReadinessCheck
    dependency_map: list[DependencyItem]
    questions: list[PriorityQuestion] = Field(default_factory=list, max_length=7)
    brief: BriefSections
    rejected_proposals_count: int = 0
    not_assessed: list[str] = Field(default_factory=list)


class RecomputeRequest(BaseModel):
    """Recompute readiness, dependency map, questions and brief after a manual override."""

    model_config = ConfigDict(extra="ignore")

    decisions: list[Decision] = Field(..., min_length=1, max_length=100)
    original_text: str = Field(default="", max_length=20000)
    project_type: ProjectType = "website"


class RecomputeResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    readiness: ReadinessCheck
    dependency_map: list[DependencyItem]
    questions: list[PriorityQuestion] = Field(default_factory=list, max_length=7)
    brief: BriefSections


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    ai_configured: bool
    max_payload_chars: int
    version: str = "1.0.0"
