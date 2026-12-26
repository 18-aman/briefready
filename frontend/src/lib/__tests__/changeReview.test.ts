import { expect, test } from "vitest";
import { review, selectChanges } from "../changeReview";
import type { Decision, ReconcileResponse } from "../types";

const initial: Decision = {
  id: "p",
  category: "page_count",
  title: "Page count",
  summary: "Five pages",
  status: "Confirmed",
  evidence_quote: "5 pages",
  evidence_source: "initial",
  origin: "rules",
  history: [],
  is_critical_blocker: false,
};
function compare(before: Decision, after: Decision, quote = "reply") {
  return review([before], [before], {
    decisions: [after],
    changes: [{ decision_id: after.id, new_evidence_quote: quote }],
  } as ReconcileResponse);
}
test("distinguishes a reduction from additional work", () => {
  expect(
    compare(initial, { ...initial, summary: "Three pages" })[0],
  ).toMatchObject({ extra: false, conflict: true });
  expect(
    compare(initial, { ...initial, summary: "Twelve pages" })[0],
  ).toMatchObject({ extra: true, conflict: true });
  const rounds: Decision = {
    ...initial,
    category: "revisions",
    summary: "Three rounds of revisions",
  };
  expect(
    compare(rounds, { ...rounds, summary: "One round of revisions" })[0].extra,
  ).toBe(false);
});
test("an exclusion reversal needs approval while unanswered items are skipped", () => {
  const payment: Decision = {
    ...initial,
    category: "online_payments",
    title: "Online payments",
    status: "Confirmed exclusion",
    summary: "No payments",
  };
  const after: Decision = {
    ...payment,
    status: "Confirmed",
    summary: "Stripe",
  };
  expect(compare(payment, after)[0]).toMatchObject({
    conflict: true,
    extra: true,
  });
  expect(compare(payment, after, "Not stated")).toEqual([]);
});
test("only explicit approvals enter the brief", () => {
  const next = [
    { ...initial, summary: "Six pages" },
    { ...initial, id: "d", summary: "Dashboard" },
  ];
  expect(selectChanges([initial], next, { p: "keep", d: "ask" })).toEqual([
    initial,
  ]);
  expect(selectChanges([initial], next, { d: "apply" })).toEqual([
    initial,
    next[1],
  ]);
});
