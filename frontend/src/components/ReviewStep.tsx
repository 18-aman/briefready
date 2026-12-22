"use client";

import { useState } from "react";
import {
  AlertOctagon,
  ArrowRight,
  CheckCircle2,
  GitBranch,
  History,
  Pencil,
  Save,
  ScanSearch,
  ShieldCheck,
  X,
} from "lucide-react";
import type {
  AnalysisMode,
  Decision,
  DecisionStatus,
  DependencyItem,
  ReadinessCheck,
} from "@/lib/types";
import { HighlightedMessage } from "./HighlightedMessage";
import { StatusBadge } from "./StatusBadge";

interface ReviewStepProps {
  maskedText: string;
  rawText: string;
  replyTexts: string[];
  notAssessed: string[];
  decisions: Decision[];
  readiness: ReadinessCheck;
  dependencyMap: DependencyItem[];
  modeUsed: AnalysisMode;
  aiNotice: string | null;
  rejectedProposalsCount: number;
  selectedDecisionId: string | null;
  onSelectDecision: (id: string) => void;
  onUpdateDecision: (updated: Decision) => void;
  onNext: () => void;
}

const ALL_STATUSES: DecisionStatus[] = [
  "Confirmed",
  "Confirmed exclusion",
  "Unclear",
  "Missing",
];

export function ReviewStep({
  maskedText,
  rawText,
  replyTexts,
  notAssessed,
  decisions,
  readiness,
  dependencyMap,
  modeUsed,
  aiNotice,
  rejectedProposalsCount,
  selectedDecisionId,
  onSelectDecision,
  onUpdateDecision,
  onNext,
}: ReviewStepProps) {
  const [viewMode, setViewMode] = useState<"masked" | "local_raw">("masked");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] = useState<DecisionStatus>("Unclear");
  const [draftSummary, setDraftSummary] = useState("");
  const [draftEvidence, setDraftEvidence] = useState("");
  const [draftError, setDraftError] = useState<string | null>(null);

  const hasMaskDiff = rawText.trim() !== maskedText.trim();

  const counts = {
    confirmed: decisions.filter((d) => d.status === "Confirmed").length,
    exclusions: decisions.filter((d) => d.status === "Confirmed exclusion").length,
    unclear: decisions.filter((d) => d.status === "Unclear").length,
    missing: decisions.filter((d) => d.status === "Missing").length,
  };

  function startEdit(d: Decision) {
    setEditingId(d.id);
    setDraftStatus(d.status);
    setDraftSummary(d.summary);
    setDraftEvidence(d.evidence_quote === "Not stated" ? "" : d.evidence_quote);
    setDraftError(null);
    onSelectDecision(d.id);
  }

  function saveEdit(d: Decision) {
    const trimmedEvidence = draftEvidence.trim() || "Not stated";
    const isConfirming = draftStatus === "Confirmed" || draftStatus === "Confirmed exclusion";
    const wasConfirmed = d.status === "Confirmed" || d.status === "Confirmed exclusion";
    if (isConfirming && trimmedEvidence === "Not stated") {
      // A confirmation needs a source: the client's words or the user's own attestation.
      setDraftError(
        "Add the client's words, or a note on how this was confirmed (e.g. \"Agreed on a call, 3 Jan\")."
      );
      return;
    }
    if (isConfirming && !wasConfirmed && trimmedEvidence === d.evidence_quote) {
      // The original quote was judged Unclear/Missing, so it cannot back a confirmation.
      setDraftError(
        "The client's original words did not settle this. Replace them with a note on how this was confirmed (e.g. \"Agreed on a call, 3 Jan\")."
      );
      return;
    }
    const changed =
      d.status !== draftStatus ||
      d.summary !== draftSummary.trim() ||
      d.evidence_quote !== trimmedEvidence;
    if (!changed) {
      setEditingId(null);
      return;
    }
    const nextHistory = [
      ...d.history,
      {
        status: d.status,
        summary: d.summary,
        evidence_quote: d.evidence_quote,
        source: d.evidence_source,
      },
    ];
    // Keep the original source if the client's quote was left untouched; otherwise the
    // evidence is now the user's own note and is labelled that way everywhere.
    const evidenceUnchanged = trimmedEvidence === d.evidence_quote && d.evidence_source !== "user";
    onUpdateDecision({
      ...d,
      status: draftStatus,
      summary: draftSummary.trim() || d.summary,
      evidence_quote: trimmedEvidence,
      origin: "user",
      evidence_source: evidenceUnchanged ? d.evidence_source : "user",
      verification_note: evidenceUnchanged
        ? "Status or summary changed by the user; evidence is the client's original quote."
        : "Manually overridden by the user; evidence is a user note, not a client quote.",
      history: nextHistory,
    });
    setEditingId(null);
  }

  return (
    <section aria-labelledby="step-2-heading" className="space-y-6">
      {/* Readiness Check Banner */}
      <div
        role="region"
        aria-label="Readiness check"
        className={`rounded-2xl border p-5 shadow-card ${
          readiness.is_ready
            ? "border-emerald-300 bg-emerald-50/90 text-emerald-950"
            : "border-amber-300 bg-amber-50/95 text-amber-950"
        }`}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            {readiness.is_ready ? (
              <CheckCircle2
                className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700"
                aria-hidden="true"
              />
            ) : (
              <AlertOctagon
                className="mt-0.5 h-6 w-6 shrink-0 text-amber-700"
                aria-hidden="true"
              />
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider opacity-80">
                  Readiness Check
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                    readiness.is_ready
                      ? "border-emerald-400 bg-white text-emerald-900"
                      : "border-amber-400 bg-white text-amber-900"
                  }`}
                >
                  {readiness.status}
                </span>
                <span className="rounded-full border border-paper-300 bg-white/80 px-2.5 py-0.5 text-[11px] font-medium text-ink-700">
                  {modeUsed === "hybrid" ? "Hybrid (Rules + AI)" : "Rules-Only Mode"}
                </span>
              </div>
              <p className="mt-1 text-sm font-medium">{readiness.summary}</p>
              {aiNotice && (
                <p className="mt-1 text-xs opacity-90">{aiNotice}</p>
              )}
              {rejectedProposalsCount > 0 && (
                <p className="mt-1 text-xs font-semibold">
                  No-Assumption Gate blocked {rejectedProposalsCount} unverified proposal(s).
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onNext}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-forest-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-forest-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600 focus-visible:ring-offset-1"
          >
            <span>Open Editable Brief</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Summary pills */}
        <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
          <span className="rounded-full border border-emerald-300 bg-white/80 px-2.5 py-1 text-emerald-900">
            {counts.confirmed} Confirmed
          </span>
          <span className="rounded-full border border-slate-300 bg-white/80 px-2.5 py-1 text-slate-800">
            {counts.exclusions} Exclusion{counts.exclusions === 1 ? "" : "s"}
          </span>
          <span className="rounded-full border border-amber-300 bg-white/80 px-2.5 py-1 text-amber-900">
            {counts.unclear} Unclear
          </span>
          <span className="rounded-full border border-rose-300 bg-white/80 px-2.5 py-1 text-rose-900">
            {counts.missing} Missing
          </span>
        </div>
      </div>

      {/* Split Review Screen */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Panel: Original / Masked Message */}
        <div className="flex flex-col gap-4 lg:sticky lg:top-24 lg:col-span-5 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto">
          <div className="rounded-2xl border border-paper-300 bg-white p-5 shadow-card">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2
                  id="step-2-heading"
                  className="font-display text-lg font-bold text-ink-900"
                >
                  Original request
                </h2>
                <p className="text-xs text-ink-500">
                  Click a decision row (or any highlight) to inspect exact source evidence.
                </p>
              </div>
              {hasMaskDiff && (
                <div className="inline-flex rounded-lg border border-paper-300 bg-paper-50 p-0.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setViewMode("masked")}
                    aria-pressed={viewMode === "masked"}
                    className={`rounded-md px-2 py-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600 ${
                      viewMode === "masked"
                        ? "bg-white text-forest-800 shadow-sm"
                        : "text-ink-500"
                    }`}
                  >
                    Masked
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("local_raw")}
                    aria-pressed={viewMode === "local_raw"}
                    title="Unmasked text, shown only in this browser"
                    className={`rounded-md px-2 py-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600 ${
                      viewMode === "local_raw"
                        ? "bg-white text-forest-800 shadow-sm"
                        : "text-ink-500"
                    }`}
                  >
                    Local raw
                  </button>
                </div>
              )}
            </div>

            <HighlightedMessage
              text={viewMode === "local_raw" ? rawText : maskedText}
              decisions={decisions}
              selectedDecisionId={selectedDecisionId}
              onSelectDecision={onSelectDecision}
              sourceFilter="initial"
            />

            {replyTexts.map((replyText, idx) => (
              <div className="mt-4" key={`reply-${idx}`}>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-forest-700">
                  Client reply {replyTexts.length > 1 ? idx + 1 : ""}
                </p>
                <HighlightedMessage
                  text={replyText}
                  decisions={decisions}
                  selectedDecisionId={selectedDecisionId}
                  onSelectDecision={onSelectDecision}
                  sourceFilter="reply"
                />
              </div>
            ))}

            <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-ink-500">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-300" aria-hidden="true" />
                Confirmed
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-slate-300" aria-hidden="true" />
                Exclusion
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-amber-300" aria-hidden="true" />
                Unclear
              </span>
              <span>Missing items have no quote, so nothing is highlighted.</span>
            </div>
          </div>

          {notAssessed.length > 0 && (
            <div
              role="region"
              aria-label="Not assessed"
              className="rounded-2xl border border-sky-200 bg-sky-50/80 p-5 shadow-card"
            >
              <div className="flex items-center gap-2">
                <ScanSearch className="h-4 w-4 text-sky-800" aria-hidden="true" />
                <h3 className="text-sm font-bold text-sky-950">
                  Not assessed ({notAssessed.length})
                </h3>
              </div>
              <p className="mt-1 text-xs text-sky-900">
                No decision covers these sentences. {modeUsed === "rules_only" ? "Rules-Only Mode checks a fixed checklist, so " : ""}
                read them yourself and add anything important with Edit or in the brief.
              </p>
              <ul className="mt-2 space-y-1.5">
                {notAssessed.map((sentence) => (
                  <li
                    key={sentence}
                    className="rounded-lg border border-sky-200 bg-white px-3 py-2 font-mono text-xs text-ink-700"
                  >
                    &ldquo;{sentence}&rdquo;
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Right Panel: Decision Review Table */}
        <div className="space-y-6 lg:col-span-7">
          <div className="overflow-hidden rounded-2xl border border-paper-300 bg-white shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-paper-200 px-5 py-4">
              <div>
                <h3 className="font-display text-lg font-bold text-ink-900">
                  Decision review
                </h3>
                <p className="text-xs text-ink-500">
                  Every Confirmed item passed exact-quote & commitment checks.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-forest-50 px-2.5 py-1 text-xs font-semibold text-forest-700">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                No-Assumption Gate active
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="decisions w-full min-w-[600px] border-collapse text-left text-sm">
                <thead className="bg-paper-100/80 text-xs font-semibold uppercase tracking-wide text-ink-500">
                  <tr>
                    <th scope="col" className="px-4 py-3">Decision</th>
                    <th scope="col" className="px-3 py-3">Status</th>
                    <th scope="col" className="px-3 py-3">Evidence</th>
                    <th scope="col" className="px-4 py-3 text-right">Override</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-200">
                  {decisions.map((d) => {
                    const isSelected = d.id === selectedDecisionId;
                    const isEditing = editingId === d.id;

                    return (
                      <tr
                        key={d.id}
                        onClick={() => !isEditing && onSelectDecision(d.id)}
                        className={`align-top transition ${
                          isSelected
                            ? "bg-forest-50/70"
                            : "cursor-pointer hover:bg-paper-50"
                        }`}
                      >
                        {isEditing ? (
                          <td colSpan={4} className="bg-forest-50/50 p-4">
                            <div className="space-y-3">
                              <div className="flex items-center justify-between">
                                <span className="text-sm font-bold text-ink-900">
                                  Edit decision: {d.title}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setEditingId(null)}
                                  aria-label="Cancel editing"
                                  className="rounded-lg p-1 text-ink-500 hover:bg-white hover:text-ink-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600"
                                >
                                  <X className="h-4 w-4" aria-hidden="true" />
                                </button>
                              </div>
                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div>
                                  <label
                                    htmlFor={`status-${d.id}`}
                                    className="mb-1 block text-xs font-semibold text-ink-700"
                                  >
                                    Status label
                                  </label>
                                  <select
                                    id={`status-${d.id}`}
                                    value={draftStatus}
                                    onChange={(e) =>
                                      setDraftStatus(e.target.value as DecisionStatus)
                                    }
                                    className="w-full rounded-lg border border-paper-300 bg-white px-3 py-2 text-sm text-ink-900 focus:border-forest-500 focus:outline-none focus:ring-2 focus:ring-forest-500/20"
                                  >
                                    {ALL_STATUSES.map((s) => (
                                      <option key={s} value={s}>
                                        {s}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label
                                    htmlFor={`summary-${d.id}`}
                                    className="mb-1 block text-xs font-semibold text-ink-700"
                                  >
                                    Decision summary
                                  </label>
                                  <input
                                    id={`summary-${d.id}`}
                                    type="text"
                                    value={draftSummary}
                                    onChange={(e) => setDraftSummary(e.target.value)}
                                    className="w-full rounded-lg border border-paper-300 bg-white px-3 py-2 text-sm text-ink-900 focus:border-forest-500 focus:outline-none focus:ring-2 focus:ring-forest-500/20"
                                  />
                                </div>
                              </div>
                              <div>
                                <label
                                  htmlFor={`evidence-${d.id}`}
                                  className="mb-1 block text-xs font-semibold text-ink-700"
                                >
                                  Evidence: the client&apos;s words, or your note on how it was confirmed
                                </label>
                                <input
                                  id={`evidence-${d.id}`}
                                  type="text"
                                  value={draftEvidence}
                                  aria-invalid={draftError ? true : undefined}
                                  aria-describedby={draftError ? `evidence-error-${d.id}` : undefined}
                                  onChange={(e) => {
                                    setDraftEvidence(e.target.value);
                                    setDraftError(null);
                                  }}
                                  placeholder="Not stated"
                                  className="w-full rounded-lg border border-paper-300 bg-white px-3 py-2 text-sm text-ink-900 focus:border-forest-500 focus:outline-none focus:ring-2 focus:ring-forest-500/20"
                                />
                                {draftError && (
                                  <p
                                    id={`evidence-error-${d.id}`}
                                    role="alert"
                                    className="mt-1 text-xs font-medium text-rose-800"
                                  >
                                    {draftError}
                                  </p>
                                )}
                                <p className="mt-1 text-[11px] text-ink-500">
                                  If you change the wording it is saved as your own note and labelled
                                  &ldquo;user note&rdquo;, never as a client quote.
                                </p>
                              </div>
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingId(null)}
                                  className="rounded-lg border border-paper-300 bg-white px-3 py-1.5 text-xs font-semibold text-ink-700 hover:bg-paper-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => saveEdit(d)}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-forest-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-forest-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600 focus-visible:ring-offset-1"
                                >
                                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                                  Save override
                                </button>
                              </div>
                            </div>
                          </td>
                        ) : (
                          <>
                            <td className="px-4 py-3.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectDecision(d.id);
                                }}
                                className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600"
                              >
                                <span className="block font-semibold text-ink-900">
                                  {d.title}
                                  {d.is_critical_blocker &&
                                    (d.status === "Unclear" || d.status === "Missing") && (
                                      <span className="ml-1.5 inline-flex items-center rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-900">
                                        Blocker
                                      </span>
                                    )}
                                </span>
                                <span className="mt-0.5 block text-xs text-ink-500">
                                  {d.summary}
                                </span>
                              </button>
                              {d.history.length > 0 && (
                                <details className="mt-1 text-[11px]">
                                  <summary className="inline-flex cursor-pointer items-center gap-1 font-medium text-forest-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600">
                                    <History className="h-3 w-3" aria-hidden="true" />
                                    Updated ({d.history.length} earlier value
                                    {d.history.length === 1 ? "" : "s"})
                                  </summary>
                                  <ul className="mt-1 space-y-0.5 text-ink-500">
                                    {d.history.map((h, i) => (
                                      <li key={i}>
                                        {h.status}: {h.summary}
                                        {h.evidence_quote !== "Not stated" && (
                                          <> ({h.source === "user" ? "user note" : h.source}: &ldquo;{h.evidence_quote}&rdquo;)</>
                                        )}
                                      </li>
                                    ))}
                                  </ul>
                                </details>
                              )}
                            </td>
                            <td className="px-3 py-3.5">
                              <StatusBadge status={d.status} />
                            </td>
                            <td className="px-3 py-3.5">
                              {d.evidence_quote === "Not stated" ? (
                                <span className="text-xs italic text-ink-400">
                                  Not stated
                                </span>
                              ) : d.evidence_source === "user" ? (
                                <span className="block text-xs leading-relaxed text-ink-700">
                                  <span className="mr-1 rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-900">
                                    User note
                                  </span>
                                  {d.evidence_quote}
                                </span>
                              ) : (
                                <span className="block font-mono text-xs leading-relaxed text-ink-700">
                                  {d.evidence_source === "reply" && (
                                    <span className="mr-1 font-sans text-[10px] font-bold uppercase tracking-wide text-forest-700">
                                      Reply
                                    </span>
                                  )}
                                  &ldquo;{d.evidence_quote}&rdquo;
                                </span>
                              )}
                              {d.verification_note && (
                                <span className="mt-1 block text-[11px] text-ink-400">
                                  {d.verification_note}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3.5 text-right">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  startEdit(d);
                                }}
                                aria-label={`Edit or override ${d.title}`}
                                className="inline-flex items-center gap-1 rounded-lg border border-paper-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-ink-700 transition hover:border-forest-300 hover:text-forest-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600"
                              >
                                <Pencil className="h-3 w-3" aria-hidden="true" />
                                <span>Edit</span>
                              </button>
                            </td>
                          </>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Decision Dependency Map */}
          <div className="rounded-2xl border border-paper-300 bg-white p-5 shadow-card">
            <div className="flex items-center gap-2">
              <GitBranch className="h-5 w-5 text-forest-700" aria-hidden="true" />
              <h3 className="font-display text-lg font-bold text-ink-900">
                Decision Dependency Map
              </h3>
            </div>
            <p className="mt-1 text-xs text-ink-500">
              Explains why unresolved blockers change architecture, timeline, and price before development begins.
            </p>

            {dependencyMap.length === 0 ? (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-900">
                No critical open dependency blockers remain. Every major branching choice is settled.
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {dependencyMap.map((item) => (
                  <div
                    key={item.decision_id}
                    className="rounded-xl border border-paper-200 bg-paper-50 p-4"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-semibold text-emerald-900">
                        Context: {item.confirmed_context}
                      </span>
                      <span className="text-ink-400" aria-hidden="true">→</span>
                      <span className="rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 font-bold text-amber-950">
                        Open blocker: {item.blocker_question}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-ink-600">{item.why_it_matters}</p>
                    <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {item.branches.map((branch) => (
                        <div
                          key={branch.label}
                          className="rounded-lg border border-paper-300 bg-white p-3"
                        >
                          <p className="text-xs font-bold text-forest-800">
                            {branch.label}
                          </p>
                          <p className="mt-1 text-xs text-ink-600">
                            {branch.scope_impact}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
