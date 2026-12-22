import type { BriefSections, PriorityQuestion } from "./types";

export type Output = { brief: BriefSections; questions: PriorityQuestion[] };

// Three-way merge. A real change in evidence takes priority over a local edit.
export function mergeOutput(base: Output, local: Output, next: Output): Output {
  const brief = { ...next.brief, project_title: local.brief.project_title };
  const stable = new Set<string>();
  for (const group of [
    "confirmed_deliverables",
    "confirmed_exclusions",
    "to_be_confirmed",
  ] as const) {
    const previous = base.brief[group];
    const edited = local.brief[group];
    brief[group] = next.brief[group]
      .flatMap((item) => {
        const old = previous.find((x) => x.decision_id === item.decision_id);
        if (
          !old ||
          old.label !== item.label ||
          old.status !== item.status ||
          old.evidence_quote !== item.evidence_quote ||
          old.evidence_source !== item.evidence_source
        )
          return [item];
        stable.add(item.decision_id);
        const kept = edited.find((x) => x.decision_id === item.decision_id);
        return kept ? [{ ...item, label: kept.label }] : [];
      })
      .concat(edited.filter((x) => x.id.startsWith("custom-")));
  }
  const questions = next.questions
    .flatMap((q) => {
      if (
        !stable.has(q.decision_id) ||
        !base.questions.some(
          (x) => x.decision_id === q.decision_id && x.question === q.question,
        )
      )
        return [q];
      const edited = local.questions.find(
        (x) => x.decision_id === q.decision_id,
      );
      return edited ? [{ ...q, question: edited.question }] : [];
    })
    .map((q, i) => ({ ...q, rank: i + 1 }));
  return { brief, questions };
}
