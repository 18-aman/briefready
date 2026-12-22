"""A bounded planner. The provider can select question indices, never write scope."""
import json
import os
from typing import Literal

import httpx
from pydantic import BaseModel, Field

from schemas import DecisionCategory, AnalysisMode
from llm_client import is_llm_configured, _extract_json_object


class Topic(BaseModel):
    category: DecisionCategory
    critical: bool


class PlanRequest(BaseModel):
    topics: list[Topic] = Field(min_length=1, max_length=7)
    goal: Literal["estimate", "launch", "handover"]
    mode: AnalysisMode


FOCUS = {
    "estimate": ["booking_method", "core_capabilities", "page_count", "online_payments", "budget"],
    "launch": ["launch_deadline", "hosting_domain", "content_text_owner", "content_photo_owner"],
    "handover": ["acceptance_criteria", "revisions", "hosting_domain", "content_text_owner"],
}


async def select_order(plan: PlanRequest) -> list[int]:
    key = os.environ["LLM_API_KEY"].strip()
    url = os.getenv("LLM_BASE_URL", "https://api.openai.com/v1").rstrip("/")
    async with httpx.AsyncClient(timeout=8) as client:
        response = await client.post(
            url + "/chat/completions",
            headers={"Authorization": f"Bearer {key}"},
            json={
                "model": os.getenv("LLM_MODEL", "gpt-4o-mini"),
                "response_format": {"type": "json_object"},
                "messages": [
                    {"role": "system", "content": (
                        'Rank open client questions for the stated goal. Prioritise upstream '
                        'dependencies and costly changes. Return JSON {"order":[0,1,...]} '
                        'including every zero-based topic index exactly once.')},
                    {"role": "user", "content": plan.model_dump_json(exclude={"mode"})},
                ],
            },
        )
        response.raise_for_status()
        return _extract_json_object(response.json()["choices"][0]["message"]["content"])["order"]


async def make_plan(plan: PlanRequest):
    indices = list(range(len(plan.topics)))
    focus = FOCUS[plan.goal]
    order = sorted(indices, key=lambda i: focus.index(plan.topics[i].category)
                   if plan.topics[i].category in focus else len(focus))
    source = "rules"
    if plan.mode == "hybrid" and is_llm_configured():
        try:
            proposed = await select_order(plan)
            if (isinstance(proposed, list) and all(type(i) is int for i in proposed)
                    and sorted(proposed) == indices):
                order, source = proposed, "ai"
        except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError):
            pass
    order.sort(key=lambda i: not plan.topics[i].critical)
    return {"indices": order[:3], "source": source}
