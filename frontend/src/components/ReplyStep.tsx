"use client";

import { useMemo } from "react";
import {
  ArrowRight,
  GitCompare,
  History,
  Loader2,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { maskSensitiveText } from "@/lib/masking";
import type {
  BriefSections,
  Decision,
  ReconcileChange,
} from "@/lib/types";
import { DiffBadge, StatusBadge } from "./StatusBadge";

interface ReplyStepProps {
  rawReply: string;
  onRawReplyChange: (val: string) => void;
  onLoadSampleReply: () => void;
  onReconcile: (maskedReply: string) => void;
  isReconciling: boolean;
  errorMessage: string | null;
  changes: ReconcileChange[];
  decisions: Decision[];
  brief: BriefSections;
  reconcileNotice: string | null;
  replyCount: number;
  notAssessed: string[];
  onGoToBrief: () => void;
}

export function ReplyStep({
  rawReply,
  onRawReplyChange,
  onLoadSampleReply,
  onReconcile,
  isReconciling,
  errorMessage,
  changes,
  decisions,
  brief,
  reconcileNotice,
  replyCount,
  notAssessed,
  onGoToBrief,
}: ReplyStepProps) {
  const maskPreview = useMemo(() => maskSensitiveText(rawReply), [rawReply]);

  const updatedWithHistory = decisions.filter((d) => d.history.length > 0);

  return (
    <section aria-labelledby="step-4-heading" className="space-y-6">
      {/* Reply input card */}
      <div className="rounded-2xl border border-paper-300 bg-white p-5 shadow-card sm:p-7">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-forest-50 px-2.5 py-1 text-xs font-semibold text-forest-700">
              <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
              Step 4 · Client Reply Reconciliation Loop
            </span>
            <h2
              id="step-4-heading"
              className="mt-2 font-display text-2xl font-bold tracking-tight text-ink-900"
            >
              Paste the client&apos;s reply to verify every change
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-ink-500">
              Replies are masked locally in your browser before reconciliation. Every updated
              decision records its new quote and keeps the earlier evidence accessible.
              {replyCount > 0 &&
                ` ${replyCount} repl${replyCount === 1 ? "y" : "ies"} reconciled so far; you can paste another.`}
            </p>
          </div>
          <button
            type="button"
            onClick={onLoadSampleReply}
            className="shrink-0 rounded-xl border border-forest-200 bg-forest-50 px-3.5 py-2 text-xs font-semibold text-forest-800 transition hover:bg-forest-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600"
          >
            Load Sample Reply
          </button>
        </div>

        <div className="mt-5">
          <label
            htmlFor="client-reply-input"
            className="mb-1.5 block text-sm font-semibold text-ink-900"
          >
            Client follow-up reply
          </label>
          <textarea
            id="client-reply-input"
            rows={4}
            value={rawReply}
            onChange={(e) => onRawReplyChange(e.target.value)}
            placeholder='e.g. "Actually, make it three pages. A simple booking request form is enough. Launch by 20 January 2027."'
            className="w-full rounded-xl border border-paper-300 bg-paper-50/70 px-4 py-3 text-sm leading-relaxed text-ink-900 placeholder:text-ink-400 focus:border-forest-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-forest-500/20"
          />

          {/* Live client-side masking preview */}
          {rawReply.trim() && (
            <div className="mt-3 rounded-xl border border-paper-200 bg-paper-50 p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-forest-800">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  Local mask preview ({maskPreview.replacements.length} item
                  {maskPreview.replacements.length === 1 ? "" : "s"} redacted)
                </span>
              </div>
              <p className="mt-1.5 whitespace-pre-wrap font-mono text-xs text-ink-700">
                {maskPreview.maskedText}
              </p>
              <p className="mt-1 text-[11px] text-ink-500">
                Check for names and confidential details. The server also receives previous decisions, including your notes. In AI mode the provider may see the masked reply.
              </p>
            </div>
          )}
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-sm text-rose-900"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            disabled={!rawReply.trim() || isReconciling}
            onClick={() => onReconcile(maskPreview.maskedText)}
            className="inline-flex items-center gap-2 rounded-xl bg-forest-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-forest-800 disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600 focus-visible:ring-offset-2"
          >
            {isReconciling ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span role="status">Reconciling…</span>
              </>
            ) : (
              <>
                <GitCompare className="h-4 w-4" aria-hidden="true" />
                <span>Reconcile Reply</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Before / After Diff Table */}
      {changes.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-paper-300 bg-white shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-paper-200 px-5 py-4">
            <div>
              <h3 className="font-display text-lg font-bold text-ink-900">
                Before / After Diff
              </h3>
              <p className="text-xs text-ink-500">
                {reconcileNotice || "The editable brief has been automatically updated with every verified quote."}
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToBrief}
              className="inline-flex items-center gap-1.5 rounded-xl border border-forest-200 bg-forest-50 px-3.5 py-2 text-xs font-semibold text-forest-800 transition hover:bg-forest-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600"
            >
              <span>View Updated Brief</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* Small screens: stacked cards instead of a wide table */}
          <ul className="divide-y divide-paper-200 sm:hidden">
            {changes.map((c) => (
              <li key={`card-${c.decision_id}-${c.decision}`} data-testid="diff-row" className="space-y-1.5 px-5 py-3.5 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-ink-900">{c.decision}</span>
                  <DiffBadge result={c.result} />
                </div>
                <p className="text-xs text-ink-600">
                  <span className="font-semibold">Before:</span>{" "}
                  {c.before_value === "Missing" ? "Missing (not stated)" : c.before_value}
                </p>
                <p className="text-xs text-ink-900">
                  <span className="font-semibold">After:</span> {c.after_value}
                </p>
                {c.new_evidence_quote !== "Not stated" && (
                  <p className="font-mono text-xs text-forest-700">&ldquo;{c.new_evidence_quote}&rdquo;</p>
                )}
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead className="bg-paper-100/80 text-xs font-semibold uppercase tracking-wide text-ink-500">
                <tr>
                  <th scope="col" className="px-5 py-3">Decision</th>
                  <th scope="col" className="px-4 py-3">Before</th>
                  <th scope="col" className="px-4 py-3">After / New Evidence</th>
                  <th scope="col" className="px-5 py-3 text-right">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-paper-200">
                {changes.map((c) => (
                  <tr key={`${c.decision_id}-${c.decision}`} data-testid="diff-row" className="align-top">
                    <td className="px-5 py-3.5 font-semibold text-ink-900">
                      {c.decision}
                    </td>
                    <td className="px-4 py-3.5 text-ink-600">
                      {c.before_value === "Missing" ? "Missing (not stated)" : c.before_value}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="block font-medium text-ink-900">
                        {c.after_value}
                      </span>
                      {c.new_evidence_quote !== "Not stated" && (
                        <span className="mt-0.5 block font-mono text-xs text-forest-700">
                          &ldquo;{c.new_evidence_quote}&rdquo;
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <DiffBadge result={c.result} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {notAssessed.length > 0 && (
        <div className="rounded-2xl border border-sky-200 bg-sky-50/80 p-5 text-xs text-sky-950 shadow-card">
          <p className="font-bold">Not assessed in the latest reply ({notAssessed.length})</p>
          <p className="mt-0.5 text-sky-900">No decision covers these sentences. Review them yourself.</p>
          <ul className="mt-2 space-y-1">
            {notAssessed.map((s) => (
              <li key={s} className="rounded-lg border border-sky-200 bg-white px-3 py-1.5 font-mono text-ink-700">
                &ldquo;{s}&rdquo;
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Updated Brief Summary + Previous Evidence Trail */}
      {changes.length > 0 && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-paper-300 bg-white p-5 shadow-card">
            <h3 className="font-display text-base font-bold text-ink-900">
              Updated Brief Snapshot
            </h3>
            <p className="mt-0.5 text-xs text-ink-500">
              {brief.confirmed_deliverables.length} confirmed ·{" "}
              {brief.confirmed_exclusions.length} excluded ·{" "}
              {brief.to_be_confirmed.length} to be confirmed
            </p>
            <ul className="mt-3 space-y-2">
              {brief.confirmed_deliverables.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs"
                >
                  <span className="font-semibold text-emerald-950">{item.label}</span>
                  <span className="font-mono text-emerald-800">
                    {item.evidence_source === "user"
                      ? `User note: ${item.evidence_quote}`
                      : `\u201c${item.evidence_quote}\u201d`}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-paper-300 bg-white p-5 shadow-card">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-forest-700" aria-hidden="true" />
              <h3 className="font-display text-base font-bold text-ink-900">
                Preserved Evidence History
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-ink-500">
              Previous quotes are never overwritten silently.
            </p>
            <div className="mt-3 space-y-2.5">
              {updatedWithHistory.map((d) => (
                <div
                  key={d.id}
                  className="rounded-xl border border-paper-200 bg-paper-50 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-ink-900">{d.title}</span>
                    <StatusBadge status={d.status} compact />
                  </div>
                  <p className="mt-1 text-ink-700">
                    Now: <span className="font-semibold">{d.summary}</span>{" "}
                    {d.evidence_quote !== "Not stated" && (
                      <span className="font-mono text-forest-700">
                        (&ldquo;{d.evidence_quote}&rdquo;)
                      </span>
                    )}
                  </p>
                  {d.history.map((h, i) => (
                    <p key={i} className="mt-1 text-ink-500">
                      <span className="font-semibold">Earlier ({h.source === "initial" ? "first message" : h.source}):</span>{" "}
                      <span className="line-through decoration-ink-300">
                        {h.status}: {h.summary}
                        {h.evidence_quote !== "Not stated" && <> (&ldquo;{h.evidence_quote}&rdquo;)</>}
                      </span>
                    </p>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
