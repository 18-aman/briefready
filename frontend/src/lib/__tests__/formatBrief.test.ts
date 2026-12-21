import { describe, expect, it } from "vitest";
import { formatBriefAsMarkdown, formatQuestionsAsText } from "../formatBrief";
import type { BriefSections } from "../types";

const brief: BriefSections = {
  project_title: "Cafe website",
  confirmed_deliverables: [
    {
      id: "b1",
      decision_id: "d1",
      label: "Page count: Five pages",
      evidence_quote: "five-page website",
      evidence_source: "initial",
      status: "Confirmed",
    },
    {
      id: "b2",
      decision_id: "d2",
      label: "Booking method: Request form",
      evidence_quote: "Agreed on the phone on Monday",
      evidence_source: "user",
      status: "Confirmed",
    },
  ],
  confirmed_exclusions: [
    {
      id: "b3",
      decision_id: "d3",
      label: "Online payments: Excluded: online payments",
      evidence_quote: "No online payments.",
      evidence_source: "initial",
      status: "Confirmed exclusion",
    },
  ],
  to_be_confirmed: [
    {
      id: "b4",
      decision_id: "d4",
      label: "Budget: Not stated",
      evidence_quote: "Not stated",
      evidence_source: "initial",
      status: "Missing",
    },
  ],
};

describe("formatBriefAsMarkdown", () => {
  const md = formatBriefAsMarkdown(brief);

  it("quotes the client's words for client evidence", () => {
    expect(md).toContain('- [x] Page count: Five pages (client: "five-page website")');
  });

  it("labels user-entered evidence as a user note, never as a client quote", () => {
    expect(md).toContain("- [x] Booking method: Request form (user note: Agreed on the phone on Monday)");
    expect(md).not.toContain('"Agreed on the phone on Monday"');
  });

  it("lists exclusions and open items with their status", () => {
    expect(md).toContain('- Online payments: Excluded: online payments (client: "No online payments.")');
    expect(md).toContain("- [ ] [Missing] Budget: Not stated (not stated)");
  });
});

describe("formatQuestionsAsText", () => {
  it("numbers the questions", () => {
    const text = formatQuestionsAsText([
      { rank: 1, decision_id: "d", category: "budget", question: "Budget?", reason: "r" },
      { rank: 2, decision_id: "e", category: "page_count", question: "Pages?", reason: "r" },
    ]);
    expect(text).toContain("1. Budget?\n2. Pages?");
  });

  it("handles an empty list", () => {
    expect(formatQuestionsAsText([])).toBe("No open clarification questions remain.");
  });
});
