import type { Decision, ReconcileResponse } from "./types";

export type Choice = "keep" | "apply" | "ask";
export type Proposal = {
  before?: Decision;
  after: Decision;
  original?: Decision;
  conflict: boolean;
  extra: boolean;
  impact: string;
  question: string;
};
export type LogEntry = Proposal & { choice: Choice; round: number };

const work = new Set([
  "core_capabilities",
  "online_payments",
  "menu_capability",
  "booking_method",
  "future_optional",
  "other",
  "hosting_domain",
]);
const impacts: Partial<Record<Decision["category"], string>> = {
  page_count: "Page designs, navigation, content and testing",
  online_payments: "Checkout, payment provider, refunds and testing",
  booking_method: "Booking form, availability and staff workflow",
  menu_capability: "Menu page, layout and food content",
  launch_deadline: "Delivery schedule and testing time",
  budget: "Estimate and agreed deliverables",
  revisions: "Review rounds and delivery time",
  hosting_domain: "DNS, hosting charges and launch",
  content_photo_owner: "Photo collection and page delivery",
  content_text_owner: "Page copy and handover",
  acceptance_criteria: "Final checks and client sign-off",
  design_style: "Page templates and design review",
};
function impact(d: Decision) {
  if (impacts[d.category]) return impacts[d.category]!;
  if (/login|authentication/i.test(d.title))
    return "Sign-in screens, account data and access control";
  if (/dashboard|admin/i.test(d.title))
    return "Admin screens, data access and permissions";
  if (/cart|catalogue|discount/i.test(d.title))
    return "Product pages, pricing and checkout";
  return d.title + " implementation, integration and testing";
}
function count(d?: Decision) {
  const token = d?.summary
    .toLowerCase()
    .match(/^(\d+|[a-z]+) (?:pages?|rounds?)\b/)?.[1];
  if (!token) return 0;
  return (
    Number(token) ||
    Math.max(
      0,
      "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty"
        .split(" ")
        .indexOf(token),
    )
  );
}
export function review(
  previous: Decision[],
  original: Decision[],
  result: ReconcileResponse,
): Proposal[] {
  return result.changes
    .flatMap((change) => {
      const after = result.decisions.find((d) => d.id === change.decision_id);
      if (!after || change.new_evidence_quote === "Not stated") return [];
      const before = previous.find((d) => d.id === after.id);
      const first = original.find((d) => d.id === after.id);
      const conflict =
        !!before &&
        ["Confirmed", "Confirmed exclusion"].includes(before.status);
      const newWork =
        work.has(after.category) &&
        (!before ||
          before.status === "Missing" ||
          before.status === "Confirmed exclusion" ||
          after.category === "future_optional" ||
          (conflict && after.status === "Confirmed"));
      const increase =
        (after.category === "page_count" || after.category === "revisions") &&
        count(after) > count(before) &&
        count(before) > 0;
      const extra =
        after.status !== "Confirmed exclusion" && (newWork || increase);
      const question = extra
        ? "Can you approve the change to " +
          after.title.toLowerCase() +
          " and agree on any extra cost or delivery time?"
        : "Can you confirm the final decision on " +
          after.title.toLowerCase() +
          "?";
      return [
        {
          before,
          after,
          original: first,
          conflict,
          extra,
          impact: impact(after),
          question,
        },
      ];
    })
    .sort(
      (a, b) =>
        Number(b.conflict) - Number(a.conflict) ||
        Number(b.extra) - Number(a.extra),
    );
}
export function selectChanges(
  previous: Decision[],
  next: Decision[],
  choices: Record<string, Choice>,
) {
  return next.flatMap((d) => {
    if (choices[d.id] === "apply") return [d];
    return previous.filter((old) => old.id === d.id);
  });
}
