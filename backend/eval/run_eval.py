"""BriefReady evaluation script.

Runs every labelled case through the real API (in-process) and reports the metrics
from the Round 1 plan:

  - Exact evidence quote validity
  - False Confirmation Rate (incorrect Confirmed / all predicted Confirmed)
  - Confirmed recall
  - Missing-decision recall
  - Macro F1 across the three main labels (Confirmed, Unclear, Missing)
  - Client reply reconciliation accuracy
  - Median analysis time

Usage (from backend/):
    python -m eval.run_eval                       # rules-only
    python -m eval.run_eval --mode hybrid         # needs LLM_API_KEY in the environment
    python -m eval.run_eval --compare             # rules-only and hybrid side by side
    python -m eval.run_eval --verbose             # list every mismatch
    python -m eval.run_eval --json results.json   # also write machine-readable results

Dates in the dataset are judged against a fixed reference day (default 2026-12-01)
so results do not change as real time passes. Override with --today YYYY-MM-DD.
"""

from __future__ import annotations

import argparse
import json
import statistics
import sys
import time
from datetime import date
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi.testclient import TestClient  # noqa: E402

import main  # noqa: E402
import rule_engine  # noqa: E402
from llm_client import is_llm_configured  # noqa: E402
from verification_gate import extract_verbatim_quote  # noqa: E402

DATASET = Path(__file__).with_name("dataset.json")
SINGLETON_CATEGORIES = (
    "page_count",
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
)
FEATURE_CATEGORIES = {"future_optional", "core_capabilities", "other"}
MAIN_LABELS = ("Confirmed", "Unclear", "Missing")
ABSENT = "absent"


def _main_label(status: str) -> str:
    """Collapse Confirmed exclusion into Confirmed for the three-label F1."""
    return "Confirmed" if status in {"Confirmed", "Confirmed exclusion"} else status


def _predicted_items(decisions: list[dict]) -> dict[str, str]:
    items: dict[str, str] = {}
    for d in decisions:
        if d["category"] in FEATURE_CATEGORIES:
            items[f"{d['category']}:{d['title']}"] = d["status"]
        else:
            items[d["category"]] = d["status"]
    return items


def _expected_items(case: dict) -> dict[str, str]:
    expected = {cat: case["labels"].get(cat, ABSENT) for cat in SINGLETON_CATEGORIES}
    for title, status in case.get("features", {}).items():
        expected[f"feature:{title}"] = status
    return expected


def _match_feature(pred: dict[str, str], title: str) -> tuple[str | None, str]:
    for key, status in pred.items():
        cat, _, pred_title = key.partition(":")
        if cat in FEATURE_CATEGORIES and pred_title.lower() == title.lower():
            return key, status
    return None, ABSENT


def evaluate(mode: str, verbose: bool = False) -> dict:
    data = json.loads(DATASET.read_text(encoding="utf-8"))
    client = TestClient(main.app)
    main.RATE_LIMIT_PER_MINUTE = 10_000  # the eval sends many requests in a row

    timings: list[float] = []
    quotes_total = quotes_valid = 0
    pred_confirmed = pred_confirmed_correct = 0
    label_confirmed = label_confirmed_found = 0
    label_missing = label_missing_found = 0
    exact_matches = items_total = 0
    unlabelled_predictions = 0
    confusion: dict[tuple[str, str], int] = {}
    mismatches: list[str] = []
    ai_fallbacks = 0
    analysed: dict[str, dict] = {}

    for case in data["cases"]:
        start = time.perf_counter()
        res = client.post(
            "/api/analyse",
            json={"text": case["text"], "mode": mode, "project_type": case["project_type"]},
        )
        timings.append(time.perf_counter() - start)
        res.raise_for_status()
        body = res.json()
        analysed[case["id"]] = body
        if body.get("ai_fallback_used"):
            ai_fallbacks += 1

        for d in body["decisions"]:
            if d["evidence_quote"] != "Not stated" and d["evidence_source"] == "initial":
                quotes_total += 1
                if extract_verbatim_quote(case["text"], d["evidence_quote"]) is not None:
                    quotes_valid += 1

        pred = _predicted_items(body["decisions"])
        expected = _expected_items(case)
        used_pred_keys: set[str] = set()

        for key, exp in expected.items():
            if key.startswith("feature:"):
                pred_key, got = _match_feature(pred, key.split(":", 1)[1])
                if pred_key:
                    used_pred_keys.add(pred_key)
            else:
                got = pred.get(key, ABSENT)
                used_pred_keys.add(key)

            if exp == ABSENT and got == ABSENT:
                continue  # correctly silent
            items_total += 1
            exp_main = ABSENT if exp == ABSENT else _main_label(exp)
            got_main = ABSENT if got == ABSENT else _main_label(got)
            confusion[(exp_main, got_main)] = confusion.get((exp_main, got_main), 0) + 1

            if got == exp:
                exact_matches += 1
            else:
                mismatches.append(f"{case['id']:28} {key:32} expected {exp:20} got {got}")

            if got in {"Confirmed", "Confirmed exclusion"}:
                pred_confirmed += 1
                if got == exp:
                    pred_confirmed_correct += 1
            if exp in {"Confirmed", "Confirmed exclusion"}:
                label_confirmed += 1
                if got == exp:
                    label_confirmed_found += 1
            if exp == "Missing":
                label_missing += 1
                if got == "Missing":
                    label_missing_found += 1

        # Feature predictions with no label are reported, and counted as false confirmations.
        for key, status in pred.items():
            cat = key.partition(":")[0]
            if cat in FEATURE_CATEGORIES and key not in used_pred_keys:
                unlabelled_predictions += 1
                mismatches.append(f"{case['id']:28} {key:32} expected {'(no label)':20} got {status}")
                if status in {"Confirmed", "Confirmed exclusion"}:
                    pred_confirmed += 1

    # Macro F1 over the three main labels
    f1_scores: dict[str, float] = {}
    for label in MAIN_LABELS:
        tp = confusion.get((label, label), 0)
        fp = sum(v for (e, g), v in confusion.items() if g == label and e != label)
        fn = sum(v for (e, g), v in confusion.items() if e == label and g != label)
        precision = tp / (tp + fp) if tp + fp else 0.0
        recall = tp / (tp + fn) if tp + fn else 0.0
        f1_scores[label] = 2 * precision * recall / (precision + recall) if precision + recall else 0.0

    # Reply reconciliation
    reply_total = reply_correct = 0
    for rc in data.get("reply_cases", []):
        initial = next(c for c in data["cases"] if c["id"] == rc["initial_case"])
        res = client.post(
            "/api/reconcile",
            json={
                "previous_decisions": analysed[initial["id"]]["decisions"],
                "original_text": initial["text"],
                "reply_text": rc["reply"],
                "mode": mode,
                "project_type": initial["project_type"],
            },
        )
        res.raise_for_status()
        changes = res.json()["changes"]
        by_key: dict[str, str] = {}
        for ch in changes:
            if ch["category"] in FEATURE_CATEGORIES:
                by_key[f"future_optional:{ch['decision']}"] = ch["result"]
                by_key[f"{ch['category']}:{ch['decision']}"] = ch["result"]
            else:
                by_key[ch["category"]] = ch["result"]
        for key, exp in rc["expected"].items():
            reply_total += 1
            got = by_key.get(key, "(no change row)")
            if got == exp:
                reply_correct += 1
            else:
                mismatches.append(f"{rc['id']:28} {key:32} expected {exp:20} got {got}")

    def pct(n: int, d: int) -> float | None:
        return round(100.0 * n / d, 1) if d else None

    results = {
        "mode": mode,
        "cases": len(data["cases"]),
        "reply_cases": len(data.get("reply_cases", [])),
        "labelled_items": items_total,
        "ai_fallbacks": ai_fallbacks,
        "exact_quote_validity_pct": pct(quotes_valid, quotes_total),
        "quotes_checked": quotes_total,
        "false_confirmation_rate_pct": pct(pred_confirmed - pred_confirmed_correct, pred_confirmed),
        "false_confirmations": pred_confirmed - pred_confirmed_correct,
        "predicted_confirmed": pred_confirmed,
        "confirmed_recall_pct": pct(label_confirmed_found, label_confirmed),
        "missing_recall_pct": pct(label_missing_found, label_missing),
        "exact_status_accuracy_pct": pct(exact_matches, items_total),
        "macro_f1_three_labels": round(sum(f1_scores.values()) / len(f1_scores), 3),
        "f1_by_label": {k: round(v, 3) for k, v in f1_scores.items()},
        "reply_reconciliation_accuracy_pct": pct(reply_correct, reply_total),
        "reply_items": reply_total,
        "unlabelled_feature_predictions": unlabelled_predictions,
        "median_analysis_seconds": round(statistics.median(timings), 3) if timings else None,
        "mismatches": mismatches,
    }
    if verbose:
        print(f"\n--- Mismatches ({mode}) ---")
        for line in mismatches or ["(none)"]:
            print("  " + line)
    return results


TARGETS = {
    "exact_quote_validity_pct": ("100%", lambda v: v == 100.0),
    "false_confirmation_rate_pct": ("below 5%", lambda v: v < 5.0),
    "missing_recall_pct": ("above 85%", lambda v: v > 85.0),
    "macro_f1_three_labels": ("at least 0.85", lambda v: v >= 0.85),
    "reply_reconciliation_accuracy_pct": ("above 90%", lambda v: v > 90.0),
    "median_analysis_seconds": ("below 10 s", lambda v: v < 10.0),
}


def print_report(all_results: list[dict]) -> None:
    rows = [
        ("Exact evidence quote validity (%)", "exact_quote_validity_pct"),
        ("False Confirmation Rate (%)", "false_confirmation_rate_pct"),
        ("Confirmed recall (%)", "confirmed_recall_pct"),
        ("Missing-decision recall (%)", "missing_recall_pct"),
        ("Exact status accuracy (%)", "exact_status_accuracy_pct"),
        ("Macro F1 (Confirmed/Unclear/Missing)", "macro_f1_three_labels"),
        ("Reply reconciliation accuracy (%)", "reply_reconciliation_accuracy_pct"),
        ("Median analysis time (s)", "median_analysis_seconds"),
    ]
    first = all_results[0]
    print(
        f"\nBriefReady evaluation: {first['cases']} synthetic development cases, "
        f"{first['labelled_items']} labelled decisions, {first['reply_cases']} reply cases"
    )
    header = f"{'Metric':40}" + "".join(f"{r['mode']:>14}" for r in all_results) + "   Target"
    print(header)
    print("-" * len(header))
    for label, key in rows:
        values = "".join(f"{str(r[key]):>14}" for r in all_results)
        target = TARGETS.get(key, ("", None))[0]
        print(f"{label:40}{values}   {target}")
    for r in all_results:
        print(
            f"\n[{r['mode']}] false confirmations: {r['false_confirmations']} of {r['predicted_confirmed']} "
            f"predicted Confirmed; mismatches: {len(r['mismatches'])}; AI fallbacks: {r['ai_fallbacks']}"
        )
    print("\nSynthetic development data only. These are not held-out results and not user-study results.")


def main_cli() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--mode", choices=["rules_only", "hybrid"], default="rules_only")
    parser.add_argument("--compare", action="store_true", help="Run rules_only and hybrid")
    parser.add_argument("--verbose", action="store_true")
    parser.add_argument("--json", type=Path, help="Write results to this JSON file")
    parser.add_argument("--today", default="2026-12-01", help="Reference date for judging deadlines")
    args = parser.parse_args()

    reference = date.fromisoformat(args.today)
    rule_engine._today = lambda: reference  # type: ignore[assignment]

    modes = ["rules_only", "hybrid"] if args.compare else [args.mode]
    if "hybrid" in modes and not is_llm_configured():
        print("Note: LLM_API_KEY is not set, so hybrid mode will fall back to rules-only.")
    results = [evaluate(m, verbose=args.verbose) for m in modes]
    print_report(results)
    if args.json:
        args.json.write_text(json.dumps(results, indent=2), encoding="utf-8")
        print(f"\nWrote {args.json}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main_cli())
