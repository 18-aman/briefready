"use client";

import { useState } from "react";
import {
  ArrowRight,
  Ban,
  Check,
  CheckSquare,
  Copy,
  HelpCircle,
  MessageSquarePlus,
  Plus,
  Trash2,
} from "lucide-react";
import { formatBriefAsMarkdown, formatQuestionsAsText } from "@/lib/formatBrief";
import type { BriefItem, BriefSections, PriorityQuestion } from "@/lib/types";
import { StatusBadge } from "./StatusBadge";

interface BriefStepProps {
  brief: BriefSections;
  questions: PriorityQuestion[];
  onBriefChange: (updated: BriefSections) => void;
  onQuestionsChange: (updated: PriorityQuestion[]) => void;
  onCopySuccess: (message: string) => void;
  onCopyError?: (message: string) => void;
  onNext: () => void;
}

async function writeClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the legacy path
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

function EvidenceLine({ item }: { item: BriefItem }) {
  if (!item.evidence_quote || item.evidence_quote === "Not stated") {
    return <span className="font-mono text-[11px] italic text-ink-500">Not stated</span>;
  }
  if (item.evidence_source === "user") {
    return (
      <span className="text-[11px] text-ink-600">
        <span className="mr-1 rounded bg-violet-100 px-1 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-900">
          User note
        </span>
        {item.evidence_quote}
      </span>
    );
  }
  return (
    <span className="font-mono text-[11px] text-ink-600">
      {item.evidence_source === "reply" ? "Reply: " : ""}&ldquo;{item.evidence_quote}&rdquo;
    </span>
  );
}

type GroupKey = "confirmed_deliverables" | "confirmed_exclusions" | "to_be_confirmed";

export function BriefStep({
  brief,
  questions,
  onBriefChange,
  onQuestionsChange,
  onCopySuccess,
  onCopyError,
  onNext,
}: BriefStepProps) {
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [copiedQuestions, setCopiedQuestions] = useState(false);

  async function copyBrief() {
    if (!(await writeClipboard(formatBriefAsMarkdown(brief)))) {
      onCopyError?.("Copy failed. Your browser blocked clipboard access.");
      return;
    }
    setCopiedBrief(true);
    onCopySuccess("Brief copied as Markdown.");
    setTimeout(() => setCopiedBrief(false), 2000);
  }

  async function copyQuestions() {
    if (!(await writeClipboard(formatQuestionsAsText(questions)))) {
      onCopyError?.("Copy failed. Your browser blocked clipboard access.");
      return;
    }
    setCopiedQuestions(true);
    onCopySuccess("Client questions copied. Send them yourself by email or chat.");
    setTimeout(() => setCopiedQuestions(false), 2000);
  }

  function updateItemLabel(group: GroupKey, id: string, label: string) {
    onBriefChange({
      ...brief,
      [group]: brief[group].map((item) =>
        item.id === id ? { ...item, label } : item
      ),
    });
  }

  function removeItem(group: GroupKey, id: string) {
    onBriefChange({
      ...brief,
      [group]: brief[group].filter((item) => item.id !== id),
    });
  }

  function addItem(group: GroupKey) {
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const newItem: BriefItem = {
      id: `custom-${stamp}`,
      decision_id: `custom-${stamp}`,
      label:
        group === "confirmed_exclusions"
          ? "Excluded item..."
          : group === "to_be_confirmed"
            ? "Open point to clarify..."
            : "New deliverable...",
      evidence_quote: "Added manually by the user",
      evidence_source: "user",
      status:
        group === "confirmed_exclusions"
          ? "Confirmed exclusion"
          : group === "to_be_confirmed"
            ? "Unclear"
            : "Confirmed",
    };
    onBriefChange({
      ...brief,
      [group]: [...brief[group], newItem],
    });
  }

  function updateQuestion(rank: number, question: string) {
    onQuestionsChange(
      questions.map((q) => (q.rank === rank ? { ...q, question } : q))
    );
  }

  function removeQuestion(rank: number) {
    const filtered = questions
      .filter((q) => q.rank !== rank)
      .map((q, idx) => ({ ...q, rank: idx + 1 }));
    onQuestionsChange(filtered);
  }

  const groups: {
    key: GroupKey;
    title: string;
    subtitle: string;
    icon: typeof CheckSquare;
    accent: string;
    emptyText: string;
  }[] = [
    {
      key: "confirmed_deliverables",
      title: "Confirmed Deliverables",
      subtitle: "Commitments backed by the client's exact words or a labelled user note.",
      icon: CheckSquare,
      accent: "text-emerald-800 bg-emerald-50 border-emerald-200",
      emptyText: "No deliverables confirmed yet.",
    },
    {
      key: "confirmed_exclusions",
      title: "Confirmed Exclusions",
      subtitle: "Explicitly out of scope — kept outside the build list.",
      icon: Ban,
      accent: "text-slate-800 bg-slate-100 border-slate-200",
      emptyText: "No explicit exclusions stated.",
    },
    {
      key: "to_be_confirmed",
      title: "To Be Confirmed",
      subtitle: "Unclear, conditional, or missing items requiring a client answer.",
      icon: HelpCircle,
      accent: "text-amber-900 bg-amber-50 border-amber-200",
      emptyText: "Everything is confirmed.",
    },
  ];

  return (
    <section aria-labelledby="step-3-heading" className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Editable Brief & Checklist */}
        <div className="rounded-2xl border border-paper-300 bg-white p-5 shadow-card sm:p-6 lg:col-span-7">
          <div className="flex flex-col gap-3 border-b border-paper-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              <span className="text-xs font-bold uppercase tracking-wider text-forest-700">
                Editable Brief & Checklist
              </span>
              <input
                id="step-3-heading"
                aria-label="Project brief title"
                type="text"
                value={brief.project_title}
                onChange={(e) =>
                  onBriefChange({ ...brief, project_title: e.target.value })
                }
                className="mt-1 block w-full rounded-lg border border-transparent bg-transparent px-1 font-display text-2xl font-bold text-ink-900 hover:border-paper-300 focus:border-forest-500 focus:bg-paper-50 focus:outline-none focus:ring-2 focus:ring-forest-500/20"
              />
            </div>

            <button
              type="button"
              onClick={copyBrief}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-forest-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-forest-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600 focus-visible:ring-offset-1"
            >
              {copiedBrief ? (
                <>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Copy Brief</span>
                </>
              )}
            </button>
          </div>

          <div className="mt-5 space-y-6">
            {groups.map((group) => {
              const Icon = group.icon;
              const items = brief[group.key];
              return (
                <div key={group.key}>
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border ${group.accent}`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div>
                        <h3 className="text-sm font-bold text-ink-900">
                          {group.title}{" "}
                          <span className="font-normal text-ink-400">
                            ({items.length})
                          </span>
                        </h3>
                        <p className="text-xs text-ink-500">{group.subtitle}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => addItem(group.key)}
                      className="inline-flex items-center gap-1 rounded-lg border border-paper-300 bg-paper-50 px-2.5 py-1 text-xs font-semibold text-ink-700 transition hover:bg-forest-50 hover:text-forest-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add
                    </button>
                  </div>

                  {items.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-paper-300 bg-paper-50/70 px-4 py-3 text-xs italic text-ink-500">
                      {group.emptyText}
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {items.map((item) => (
                        <li
                          key={item.id}
                          className="rounded-xl border border-paper-200 bg-paper-50/70 p-3 transition hover:border-paper-300"
                        >
                          <div className="flex items-start gap-2">
                            <div className="min-w-0 flex-1">
                              <textarea
                                aria-label={`${group.title} item`}
                                value={item.label}
                                rows={item.label.length > 60 ? 2 : 1}
                                onChange={(e) =>
                                  updateItemLabel(group.key, item.id, e.target.value)
                                }
                                className="w-full resize-none rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-sm font-medium text-ink-900 [field-sizing:content] hover:border-paper-300 focus:border-forest-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-forest-500/20"
                              />
                              <div className="mt-1 flex flex-wrap items-center gap-2 px-1.5">
                                {group.key === "to_be_confirmed" && (
                                  <StatusBadge status={item.status} compact />
                                )}
                                <EvidenceLine item={item} />
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeItem(group.key, item.id)}
                              aria-label={`Remove ${item.label}`}
                              className="rounded-lg p-1.5 text-ink-400 transition hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Priority Client Questions */}
        <div className="flex flex-col gap-5 lg:col-span-5">
          <div className="rounded-2xl border border-paper-300 bg-white p-5 shadow-card sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-paper-200 pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-ink-900">
                  Questions to send the client
                </h3>
                <p className="text-xs text-ink-500">
                  Up to 7 priority questions ranked by scope & cost impact.
                </p>
              </div>
              <button
                type="button"
                onClick={copyQuestions}
                className="inline-flex items-center gap-1.5 rounded-xl border border-forest-200 bg-forest-50 px-3.5 py-2 text-xs font-semibold text-forest-800 transition hover:bg-forest-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600"
              >
                {copiedQuestions ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy Questions</span>
                  </>
                )}
              </button>
            </div>

            {questions.length === 0 ? (
              <p className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-900">
                No open questions left — your brief is ready to quote.
              </p>
            ) : (
              <ol className="mt-4 space-y-3">
                {questions.map((q, idx) => (
                  <li
                    key={`${q.decision_id}-${q.rank}`}
                    className="rounded-xl border border-paper-200 bg-paper-50 p-3.5"
                  >
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-forest-700 text-xs font-bold text-white">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <textarea
                          rows={2}
                          aria-label={`Priority question ${idx + 1}`}
                          value={q.question}
                          onChange={(e) => updateQuestion(q.rank, e.target.value)}
                          className="w-full resize-none rounded-md border border-transparent bg-transparent px-1 py-0.5 text-sm font-medium text-ink-900 hover:border-paper-300 focus:border-forest-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-forest-500/20"
                        />
                        <p className="mt-1 px-1 text-[11px] text-ink-500">
                          Why it matters: {q.reason}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeQuestion(q.rank)}
                        aria-label={`Remove question ${idx + 1}`}
                        className="rounded-lg p-1 text-ink-400 transition hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {/* CTA to Step 4 */}
          <div className="rounded-2xl border border-forest-200 bg-forest-800 p-5 text-paper-50 shadow-card">
            <div className="flex items-start gap-3">
              <MessageSquarePlus
                className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300"
                aria-hidden="true"
              />
              <div>
                <h4 className="font-display text-base font-bold">
                  Got a client reply?
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-forest-100">
                  Paste their follow-up message to reconcile changes, produce a verified
                  Before / After diff table, and automatically update this brief while keeping
                  previous evidence intact.
                </p>
                <button
                  type="button"
                  onClick={onNext}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-forest-900 shadow-sm transition hover:bg-paper-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-forest-800"
                >
                  <span>Go to Reply Loop</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
