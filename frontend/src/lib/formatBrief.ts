import type { BriefItem, BriefSections, PriorityQuestion } from "./types";

/** Show where the evidence came from: the client's own words, or a note the user typed. */
function evidenceSuffix(item: BriefItem): string {
  const quote = item.evidence_quote?.trim();
  if (!quote || quote === "Not stated") return " (not stated)";
  if (item.evidence_source === "user") return ` (user note: ${quote})`;
  const who = item.evidence_source === "reply" ? "client reply" : "client";
  return ` (${who}: "${quote}")`;
}

export function formatBriefAsMarkdown(brief: BriefSections): string {
  const lines: string[] = [];
  lines.push(`# ${brief.project_title}: Draft Scope Brief`);
  lines.push("");
  lines.push("_Draft for review. Every confirmed item links to the client's own words or a labelled user note._");
  lines.push("");

  lines.push("## Confirmed Deliverables");
  if (brief.confirmed_deliverables.length === 0) {
    lines.push("- None confirmed yet.");
  } else {
    for (const item of brief.confirmed_deliverables) {
      lines.push(`- [x] ${item.label}${evidenceSuffix(item)}`);
    }
  }
  lines.push("");

  lines.push("## Confirmed Exclusions (Out of Scope)");
  if (brief.confirmed_exclusions.length === 0) {
    lines.push("- None stated.");
  } else {
    for (const item of brief.confirmed_exclusions) {
      lines.push(`- ${item.label}${evidenceSuffix(item)}`);
    }
  }
  lines.push("");

  lines.push("## To Be Confirmed");
  if (brief.to_be_confirmed.length === 0) {
    lines.push("- All items confirmed.");
  } else {
    for (const item of brief.to_be_confirmed) {
      lines.push(`- [ ] [${item.status}] ${item.label}${evidenceSuffix(item)}`);
    }
  }

  return lines.join("\n");
}

export function formatQuestionsAsText(questions: PriorityQuestion[]): string {
  if (questions.length === 0) {
    return "No open clarification questions remain.";
  }
  const lines = [
    "Hi, before I share a final quote and start building, could you please confirm these points?",
    "",
    ...questions.map((q, idx) => `${idx + 1}. ${q.question}`),
  ];
  return lines.join("\n");
}
