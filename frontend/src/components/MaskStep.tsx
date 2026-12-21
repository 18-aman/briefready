"use client";

import {
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { AnalysisMode, MaskReplacement, ProjectType } from "@/lib/types";

interface MaskStepProps {
  rawText: string;
  onRawTextChange: (val: string) => void;
  projectType: ProjectType;
  onProjectTypeChange: (val: ProjectType) => void;
  mode: AnalysisMode;
  onLoadSample: () => void;
  onLoadMaskingSample: () => void;
  maskPreviewOpen: boolean;
  maskedText: string;
  onMaskedTextChange: (val: string) => void;
  replacements: MaskReplacement[];
  onPreviewMask: () => void;
  onAnalyse: () => void;
  isAnalysing: boolean;
  errorMessage: string | null;
  backendReachable: boolean | null;
  onSwitchToRulesOnly: () => void;
}

export function MaskStep({
  rawText,
  onRawTextChange,
  projectType,
  onProjectTypeChange,
  mode,
  onLoadSample,
  onLoadMaskingSample,
  maskPreviewOpen,
  maskedText,
  onMaskedTextChange,
  replacements,
  onPreviewMask,
  onAnalyse,
  isAnalysing,
  errorMessage,
  backendReachable,
  onSwitchToRulesOnly,
}: MaskStepProps) {
  const charCount = rawText.length;
  const overLimit = charCount > 10000;
  const maskedOverLimit = maskedText.length > 10000;

  return (
    <section aria-labelledby="step-1-heading" className="space-y-6">
      {/* Intro card */}
      <div className="rounded-2xl border border-paper-300 bg-white p-5 shadow-card sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-forest-50 px-2.5 py-1 text-xs font-semibold text-forest-700">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Step 1 · Raw text stays strictly in your browser
            </span>
            <h2
              id="step-1-heading"
              className="mt-2 font-display text-2xl font-bold tracking-tight text-ink-900"
            >
              Paste the client request & preview masked text
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-ink-500">
              Before anything leaves your browser, BriefReady runs a local regex pass to mask
              emails, phone numbers, and URLs. Review and edit the masked version before analysing.
            </p>
          </div>

          <fieldset className="shrink-0">
            <legend className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ink-500">
              Project type
            </legend>
            <div className="inline-flex rounded-xl border border-paper-300 bg-paper-50 p-1">
              <button
                type="button"
                onClick={() => onProjectTypeChange("website")}
                aria-pressed={projectType === "website"}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600 ${
                  projectType === "website"
                    ? "bg-white text-forest-800 shadow-sm"
                    : "text-ink-600 hover:text-ink-900"
                }`}
              >
                Website
              </button>
              <button
                type="button"
                onClick={() => onProjectTypeChange("small_software")}
                aria-pressed={projectType === "small_software"}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600 ${
                  projectType === "small_software"
                    ? "bg-white text-forest-800 shadow-sm"
                    : "text-ink-600 hover:text-ink-900"
                }`}
              >
                Small software
              </button>
            </div>
          </fieldset>
        </div>

        <div className="mt-5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="raw-client-message"
              className="text-sm font-semibold text-ink-900"
            >
              Raw client message (email or chat paste)
            </label>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <button
                type="button"
                onClick={onLoadSample}
                className="font-semibold text-forest-700 underline decoration-forest-300 underline-offset-2 hover:text-forest-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600"
              >
                Cafe sample
              </button>
              <button
                type="button"
                onClick={onLoadMaskingSample}
                className="font-semibold text-ink-500 underline decoration-paper-300 underline-offset-2 hover:text-forest-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600"
              >
                Sample with email/phone/URL
              </button>
              <span
                className={`font-mono ${
                  overLimit ? "font-semibold text-rose-700" : "text-ink-400"
                }`}
              >
                {charCount.toLocaleString()} / 10,000
              </span>
            </div>
          </div>

          <textarea
            id="raw-client-message"
            rows={5}
            value={rawText}
            onChange={(e) => onRawTextChange(e.target.value)}
            placeholder="Paste an email, WhatsApp chat, or brief message from your client..."
            className="w-full rounded-xl border border-paper-300 bg-paper-50/70 px-4 py-3 text-sm leading-relaxed text-ink-900 placeholder:text-ink-400 focus:border-forest-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-forest-500/20"
          />

          {overLimit && (
            <p className="mt-1.5 text-xs font-medium text-rose-700">
              Message exceeds the 10,000-character backend limit. Please shorten it before analysing.
            </p>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-ink-500">
            <ShieldCheck className="h-4 w-4 text-forest-600" aria-hidden="true" />
            <span>
              Auto-masks emails, phone numbers & URLs locally before calling the API.
            </span>
          </div>

          <button
            type="button"
            onClick={onPreviewMask}
            disabled={!rawText.trim() || overLimit}
            className="inline-flex items-center gap-2 rounded-xl bg-forest-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-forest-800 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600 focus-visible:ring-offset-2"
          >
            <Eye className="h-4 w-4" aria-hidden="true" />
            <span>Preview Masked Text</span>
          </button>
        </div>
      </div>

      {/* Mask Preview & Approval Card */}
      {maskPreviewOpen && (
        <div
          id="mask-preview-panel"
          className="rounded-2xl border-2 border-forest-200 bg-white p-5 shadow-card sm:p-7"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                Mask Preview & Approval
              </span>
              <h3 className="mt-1.5 font-display text-lg font-bold text-ink-900">
                Inspect and approve what gets sent to the backend
              </h3>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-paper-300 bg-paper-50 px-3 py-1.5 text-xs font-medium text-ink-700">
              {mode === "hybrid" ? (
                <>
                  <Sparkles className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                  Mode: Hybrid (Rules + AI)
                </>
              ) : (
                <>
                  <ShieldCheck className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                  Mode: Rules-Only (No AI)
                </>
              )}
            </span>
          </div>

          {/* Detected masked items */}
          <div className="mt-4 rounded-xl border border-paper-200 bg-paper-50 p-3.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">
              Detected & masked items ({replacements.length})
            </p>
            {replacements.length === 0 ? (
              <p className="mt-1.5 text-xs text-ink-600">
                No emails, phone numbers, or URLs were detected. You can still manually redact
                names, addresses, or client secrets in the box below before clicking Analyse.
              </p>
            ) : (
              <ul className="mt-2 flex flex-wrap gap-2">
                {replacements.map((item) => (
                  <li
                    key={item.placeholder}
                    className="inline-flex items-center gap-2 rounded-lg border border-forest-200 bg-white px-2.5 py-1 text-xs"
                  >
                    <span className="rounded bg-forest-100 px-1.5 py-0.5 font-mono font-semibold text-forest-800">
                      {item.placeholder}
                    </span>
                    <span className="text-ink-500 capitalize">{item.kind}:</span>
                    <span
                      className="max-w-[200px] truncate font-mono text-ink-700"
                      title="Shown only here in your browser; never sent"
                    >
                      {item.original}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-4">
            <label
              htmlFor="approved-masked-text"
              className="mb-1.5 block text-sm font-semibold text-ink-900"
            >
              Editable masked text (this is the only text sent to FastAPI)
            </label>
            <textarea
              id="approved-masked-text"
              rows={5}
              value={maskedText}
              onChange={(e) => onMaskedTextChange(e.target.value)}
              className="w-full rounded-xl border border-forest-300 bg-forest-50/25 px-4 py-3 font-mono text-sm leading-relaxed text-ink-900 focus:border-forest-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-forest-500/20"
            />
            <p className="mt-1.5 text-xs text-ink-500">
              Automated masking cannot catch every name, price, address or confidential detail. Please
              double-check before analysing.
              {mode === "hybrid" &&
                " In Hybrid mode this masked text is also sent to the configured external AI provider."}
            </p>
            {maskedOverLimit && (
              <p className="mt-1 text-xs font-medium text-rose-700">
                The masked text is over the 10,000-character limit.
              </p>
            )}
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mt-4 flex flex-col gap-3 rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Could not complete analysis</p>
                  <p className="mt-0.5 text-xs text-rose-800">{errorMessage}</p>
                </div>
              </div>
              {mode === "hybrid" && (
                <button
                  type="button"
                  onClick={onSwitchToRulesOnly}
                  className="shrink-0 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-900 transition hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600"
                >
                  Switch to Rules-Only Mode
                </button>
              )}
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
            {backendReachable === false && !errorMessage && (
              <p className="text-xs text-rose-800">
                The API did not answer the health check. Analysis will retry when you click.
              </p>
            )}
            <button
              type="button"
              onClick={onAnalyse}
              disabled={!maskedText.trim() || isAnalysing || maskedOverLimit}
              className="inline-flex items-center gap-2 rounded-xl bg-forest-700 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-forest-800 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600 focus-visible:ring-offset-2"
            >
              {isAnalysing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span role="status">Analysing…</span>
                </>
              ) : (
                <>
                  <span>Analyse Request</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
