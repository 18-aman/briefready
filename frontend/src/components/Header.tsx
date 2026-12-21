"use client";

import { FileCheck2, RotateCcw, ShieldCheck, Sparkles, WifiOff } from "lucide-react";
import type { AnalysisMode } from "@/lib/types";

interface HeaderProps {
  mode: AnalysisMode;
  onModeChange: (mode: AnalysisMode) => void;
  aiConfigured: boolean | null;
  backendReachable: boolean | null;
  onLoadSample: () => void;
  onReset: () => void;
  hasResults: boolean;
}

export function Header({
  mode,
  onModeChange,
  aiConfigured,
  backendReachable,
  onLoadSample,
  onReset,
  hasResults,
}: HeaderProps) {
  return (
    <header className="relative z-30 border-b lg:sticky lg:top-0 border-paper-300/90 bg-paper-50/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3.5 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest-700 text-paper-50 shadow-sm">
            <FileCheck2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-lg font-extrabold tracking-tight text-forest-800 sm:text-xl">
                BriefReady
              </h1>
              <span className="hidden rounded-full border border-forest-200 bg-forest-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-forest-700 sm:inline-block">
                Evidence-backed
              </span>
            </div>
            <p className="text-xs text-ink-500 sm:text-sm">
              Turn incomplete client requests into clear, editable briefs.
            </p>
          </div>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Mode Toggle Switch */}
          <div
            role="group"
            aria-label="Analysis mode"
            className="inline-flex items-center rounded-xl border border-paper-300 bg-white p-1 shadow-sm"
          >
            <button
              type="button"
              onClick={() => onModeChange("hybrid")}
              aria-pressed={mode === "hybrid"}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600 focus-visible:ring-offset-1 ${
                mode === "hybrid"
                  ? "bg-forest-700 text-white shadow-sm"
                  : "text-ink-700 hover:bg-paper-100"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Hybrid (Rules + AI)</span>
            </button>
            <button
              type="button"
              onClick={() => onModeChange("rules_only")}
              aria-pressed={mode === "rules_only"}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600 focus-visible:ring-offset-1 ${
                mode === "rules_only"
                  ? "bg-forest-700 text-white shadow-sm"
                  : "text-ink-700 hover:bg-paper-100"
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Rules-Only Mode</span>
            </button>
          </div>

          {aiConfigured === false && mode === "hybrid" && (
            <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-900">
              AI key not set · falls back to Rules-Only
            </span>
          )}

          {backendReachable === false && (
            <span
              role="status"
              className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-900"
            >
              <WifiOff className="h-3 w-3" aria-hidden="true" />
              API not reachable yet
            </span>
          )}

          <button
            type="button"
            onClick={onLoadSample}
            className="inline-flex items-center gap-1.5 rounded-xl border border-forest-200 bg-forest-50 px-3 py-2 text-xs font-semibold text-forest-800 transition hover:bg-forest-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600 focus-visible:ring-offset-1"
          >
            Load Sample Request
          </button>

          {hasResults && (
            <button
              type="button"
              onClick={onReset}
              aria-label="Start over with a new request"
              className="inline-flex items-center gap-1.5 rounded-xl border border-paper-300 bg-white px-3 py-2 text-xs font-medium text-ink-700 transition hover:bg-paper-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600 focus-visible:ring-offset-1"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
