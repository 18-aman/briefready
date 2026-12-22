import { expect, test } from "vitest";
import { mergeOutput, type Output } from "../merge";

test("preserve deletions and additions, but changed evidence replaces stale labels", () => {
  const base: Output = {
    brief: {
      project_title: "Test",
      confirmed_deliverables: ["a", "b", "c"].map((id) => ({
        id,
        decision_id: id,
        label: id,
        evidence_quote: id,
        status: "Confirmed",
      })),
      confirmed_exclusions: [],
      to_be_confirmed: [],
    },
    questions: [],
  };
  const edited = structuredClone(base);
  const rows = edited.brief.confirmed_deliverables;
  rows[0].label = "new";
  rows[1].label = "old";
  rows[2].id = "custom-1";
  rows[2].decision_id = "custom-1";
  rows[2].label = "added";
  const next = structuredClone(base);
  next.brief.confirmed_deliverables[1].evidence_quote = "changed";
  expect(
    mergeOutput(base, edited, next).brief.confirmed_deliverables.map(
      (x) => x.label,
    ),
  ).toEqual(["new", "b", "added"]);
});
