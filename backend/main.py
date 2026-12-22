"""BriefReady FastAPI application."""

from __future__ import annotations

import logging
import os
import time
from collections import deque

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from decision_engine import (
    build_brief_sections,
    build_dependency_map,
    build_priority_questions,
    build_readiness_check,
    find_unassessed_sentences,
    merge_verified_decisions,
)
from llm_client import (
    LLMRequestError,
    LLMUnavailableError,
    is_llm_configured,
    propose_candidates_with_llm,
)
from reply_diff import build_reconcile_outputs, reconcile_reply
from rule_engine import extract_candidates
from schemas import (
    AnalyseRequest,
    AnalyseResponse,
    HealthResponse,
    RecomputeRequest,
    RecomputeResponse,
    ReconcileRequest,
    ReconcileResponse,
)
from scope_agent import PlanRequest, make_plan
from verification_gate import verify_candidates

load_dotenv()

logger = logging.getLogger("briefready")

APP_VERSION = "1.1.0"
# Literal code: the constant name differs between Starlette versions.
HTTP_413 = 413

MAX_PAYLOAD_CHARS = int(os.getenv("MAX_PAYLOAD_CHARS", "10000"))
RATE_LIMIT_PER_MINUTE = int(os.getenv("RATE_LIMIT_PER_MINUTE", "30"))
RAW_ALLOWED_ORIGINS = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
ALLOWED_ORIGINS = [origin.strip() for origin in RAW_ALLOWED_ORIGINS.split(",") if origin.strip()]

app = FastAPI(
    title="BriefReady API",
    description=(
        "Turn incomplete client project requests into clear, editable, evidence-backed briefs. "
        "Every candidate decision passes the programmatic No-Assumption Gate before entering the brief."
    ),
    version=APP_VERSION,
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS or ["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Accept"],
)

# Hard cap on raw request bodies, checked before JSON parsing. Reconcile requests carry
# the previous decisions too, so the cap is generous relative to MAX_PAYLOAD_CHARS.
MAX_BODY_BYTES = int(os.getenv("MAX_BODY_BYTES", str(max(MAX_PAYLOAD_CHARS * 12, 200_000))))

# Simple in-memory sliding-window rate limiter per client IP
_request_log: dict[str, deque[float]] = {}
_last_sweep = 0.0


def _sweep_request_log(now: float) -> None:
    """Drop idle IPs so the limiter's memory does not grow without bound."""
    global _last_sweep
    if now - _last_sweep < 60.0:
        return
    _last_sweep = now
    for ip in [ip for ip, ts in _request_log.items() if not ts or ts[-1] < now - 60.0]:
        _request_log.pop(ip, None)


@app.middleware("http")
async def limits_middleware(request: Request, call_next):
    if request.url.path.startswith("/api/"):
        content_length = request.headers.get("content-length")
        if content_length is not None:
            try:
                too_large = int(content_length) > MAX_BODY_BYTES
            except ValueError:
                too_large = True
            if too_large:
                return JSONResponse(
                    status_code=HTTP_413,
                    content={"detail": "Request body is too large."},
                )

        client_ip = request.client.host if request.client else "unknown"
        now = time.monotonic()
        _sweep_request_log(now)
        window_start = now - 60.0
        timestamps = _request_log.setdefault(client_ip, deque())
        while timestamps and timestamps[0] < window_start:
            timestamps.popleft()
        if len(timestamps) >= RATE_LIMIT_PER_MINUTE:
            return JSONResponse(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                content={
                    "detail": "Rate limit exceeded. Please wait a moment and try again."
                },
            )
        timestamps.append(now)
    return await call_next(request)


@app.get("/health", response_model=HealthResponse, tags=["System"])
async def health_check() -> HealthResponse:
    """Return service health and whether external AI mode is configured."""
    return HealthResponse(
        status="ok",
        ai_configured=is_llm_configured(),
        max_payload_chars=MAX_PAYLOAD_CHARS,
        version=APP_VERSION,
    )


@app.post("/api/analyse", response_model=AnalyseResponse, tags=["Scoping"])
async def analyse_request(payload: AnalyseRequest) -> AnalyseResponse:
    """Analyse a masked client request in Hybrid (Rules + AI) or Rules-Only mode."""
    if len(payload.text) > MAX_PAYLOAD_CHARS:
        raise HTTPException(
            status_code=HTTP_413,
            detail=f"Request text exceeds maximum allowed length of {MAX_PAYLOAD_CHARS} characters.",
        )

    # 1. Deterministic rule engine extraction + verification gate
    rule_candidates = extract_candidates(
        payload.text,
        project_type=payload.project_type,
        include_missing_defaults=True,
    )
    verified_rules, rejected_count = verify_candidates(
        rule_candidates,
        source_text=payload.text,
        evidence_source="initial",
        id_prefix="dec",
    )

    # 2. Optional AI proposal layer (only in hybrid mode)
    llm_verified = []
    mode_used = payload.mode
    ai_available = is_llm_configured()
    ai_fallback_used = False
    ai_notice: str | None = None

    if payload.mode == "hybrid":
        if not ai_available:
            ai_fallback_used = True
            mode_used = "rules_only"
            ai_notice = (
                "AI key is not configured on the backend. Completed analysis in Rules-Only Mode."
            )
        else:
            try:
                llm_candidates = await propose_candidates_with_llm(
                    message_text=payload.text,
                    project_type=payload.project_type,
                )
                llm_verified, llm_rejected = verify_candidates(
                    llm_candidates,
                    source_text=payload.text,
                    evidence_source="initial",
                    id_prefix="llm",
                )
                rejected_count += llm_rejected
                if llm_rejected > 0:
                    ai_notice = (
                        f"No-Assumption Gate rejected {llm_rejected} AI proposal(s) without an exact quote match."
                    )
            except (LLMUnavailableError, LLMRequestError) as exc:
                logger.warning("AI analysis failed: %s", exc)
                ai_fallback_used = True
                mode_used = "rules_only"
                llm_verified = []
                ai_notice = (
                    f"AI analysis failed ({exc}). Switched cleanly to Rules-Only Mode."
                )

    # 3. Merge & build decision outputs
    decisions = merge_verified_decisions(verified_rules, llm_verified)
    readiness = build_readiness_check(decisions)
    dependency_map = build_dependency_map(decisions)
    questions = build_priority_questions(decisions, max_questions=7)
    brief = build_brief_sections(
        decisions,
        project_type=payload.project_type,
        source_text=payload.text,
    )

    return AnalyseResponse(
        mode_used=mode_used,
        ai_available=ai_available,
        ai_fallback_used=ai_fallback_used,
        ai_notice=ai_notice,
        project_type=payload.project_type,
        decisions=decisions,
        readiness=readiness,
        dependency_map=dependency_map,
        questions=questions,
        brief=brief,
        rejected_proposals_count=rejected_count,
        not_assessed=find_unassessed_sentences(payload.text, decisions),
    )


@app.post("/api/reconcile", response_model=ReconcileResponse, tags=["Scoping"])
async def reconcile_client_reply(payload: ReconcileRequest) -> ReconcileResponse:
    """Reconcile a client follow-up reply against previous decisions with a Before/After diff."""
    total_chars = len(payload.original_text) + len(payload.reply_text)
    if total_chars > MAX_PAYLOAD_CHARS * 2 or len(payload.reply_text) > MAX_PAYLOAD_CHARS:
        raise HTTPException(
            status_code=HTTP_413,
            detail=f"Reply text exceeds maximum allowed length of {MAX_PAYLOAD_CHARS} characters.",
        )

    mode_used = payload.mode
    ai_fallback_used = False
    ai_notice: str | None = None
    extra_llm_decisions = []
    extra_rejected = 0

    if payload.mode == "hybrid":
        if not is_llm_configured():
            ai_fallback_used = True
            mode_used = "rules_only"
            ai_notice = (
                "AI key is not configured on the backend. Reconciled reply in Rules-Only Mode."
            )
        else:
            try:
                llm_candidates = await propose_candidates_with_llm(
                    message_text=payload.reply_text,
                    project_type=payload.project_type,
                    context_note="This is a client follow-up reply clarifying an earlier request.",
                )
                extra_llm_decisions, extra_rejected = verify_candidates(
                    llm_candidates,
                    source_text=payload.reply_text,
                    evidence_source="reply",
                    id_prefix="llm-rep",
                )
            except (LLMUnavailableError, LLMRequestError) as exc:
                logger.warning("AI reconciliation failed: %s", exc)
                ai_fallback_used = True
                mode_used = "rules_only"
                extra_llm_decisions = []
                ai_notice = (
                    f"AI reconciliation failed ({exc}). Completed in Rules-Only Mode."
                )

    updated_decisions, changes, rejected = reconcile_reply(
        previous_decisions=payload.previous_decisions,
        original_text=payload.original_text,
        reply_text=payload.reply_text,
        project_type=payload.project_type,
        extra_llm_decisions=extra_llm_decisions,
    )
    readiness, dependency_map, questions, brief = build_reconcile_outputs(
        updated_decisions=updated_decisions,
        project_type=payload.project_type,
        original_text=payload.original_text,
    )

    return ReconcileResponse(
        mode_used=mode_used,
        ai_fallback_used=ai_fallback_used,
        ai_notice=ai_notice,
        decisions=updated_decisions,
        changes=changes,
        readiness=readiness,
        dependency_map=dependency_map,
        questions=questions,
        brief=brief,
        rejected_proposals_count=rejected + extra_rejected,
        not_assessed=find_unassessed_sentences(payload.reply_text, updated_decisions),
    )


@app.post("/api/recompute", response_model=RecomputeResponse, tags=["Scoping"])
async def recompute_outputs(payload: RecomputeRequest) -> RecomputeResponse:
    """Rebuild readiness, dependency map, questions and brief after a manual override.

    Deterministic: no AI call. The brief is assembled by code from the decisions as given.
    """
    readiness = build_readiness_check(payload.decisions)
    return RecomputeResponse(
        readiness=readiness,
        dependency_map=build_dependency_map(payload.decisions),
        questions=build_priority_questions(payload.decisions, max_questions=7),
        brief=build_brief_sections(
            payload.decisions,
            project_type=payload.project_type,
            source_text=payload.original_text,
        ),
    )


@app.post("/api/plan", tags=["Scoping"])
async def plan_follow_up(payload: PlanRequest):
    return await make_plan(payload)
