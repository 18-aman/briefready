"use client";

import { useEffect, useMemo, useRef } from "react";
import type { Decision, DecisionStatus } from "@/lib/types";

interface HighlightedMessageProps {
  text: string;
  decisions: Decision[];
  selectedDecisionId: string | null;
  onSelectDecision: (decisionId: string) => void;
  sourceFilter?: "initial" | "reply";
}

interface TextSpan {
  start: number;
  end: number;
  decision: Decision;
}

const HIGHLIGHT_COLORS: Record<DecisionStatus, { idle: string; active: string }> = {
  Confirmed: {
    idle: "bg-emerald-100/70 text-emerald-950 hover:bg-emerald-200/80 border-b-2 border-emerald-400",
    active: "bg-emerald-300 text-emerald-950 ring-2 ring-emerald-700 border-b-2 border-emerald-700",
  },
  "Confirmed exclusion": {
    idle: "bg-slate-200/75 text-slate-900 hover:bg-slate-300/80 border-b-2 border-slate-400",
    active: "bg-slate-300 text-slate-950 ring-2 ring-slate-700 border-b-2 border-slate-700",
  },
  Unclear: {
    idle: "bg-amber-100/90 text-amber-950 hover:bg-amber-200 border-b-2 border-amber-400",
    active: "bg-amber-300 text-amber-950 ring-2 ring-amber-700 border-b-2 border-amber-700",
  },
  Missing: {
    idle: "",
    active: "",
  },
};

function findMatchRange(haystack: string, quote: string): { start: number; end: number } | null {
  const cleaned = quote.trim();
  if (!cleaned || cleaned.toLowerCase() === "not stated") return null;

  const lowerHay = haystack.toLowerCase();
  const lowerNeedle = cleaned.toLowerCase();
  const directIdx = lowerHay.indexOf(lowerNeedle);
  if (directIdx !== -1) {
    return { start: directIdx, end: directIdx + cleaned.length };
  }

  // Fallback whitespace-normalized index mapping
  const chars: string[] = [];
  const idxMap: number[] = [];
  let prevWs = true;
  for (let i = 0; i < haystack.length; i++) {
    const ch = haystack[i];
    if (/\s/.test(ch)) {
      if (!prevWs) {
        chars.push(" ");
        idxMap.push(i);
        prevWs = true;
      }
    } else {
      chars.push(ch.toLowerCase());
      idxMap.push(i);
      prevWs = false;
    }
  }
  const normHay = chars.join("").trim();
  const normNeedle = lowerNeedle.replace(/\s+/g, " ");
  const pos = normHay.indexOf(normNeedle);
  if (pos === -1) return null;
  const origStart = idxMap[pos];
  const origEnd = idxMap[pos + normNeedle.length - 1] + 1;
  return { start: origStart, end: origEnd };
}

export function HighlightedMessage({
  text,
  decisions,
  selectedDecisionId,
  onSelectDecision,
  sourceFilter = "initial",
}: HighlightedMessageProps) {
  const activeRef = useRef<HTMLButtonElement | null>(null);
  const previousSelectedRef = useRef<string | null>(selectedDecisionId);

  const segments = useMemo(() => {
    const spans: TextSpan[] = [];
    for (const d of decisions) {
      if (d.evidence_source !== sourceFilter) continue;
      if (!d.evidence_quote || d.evidence_quote === "Not stated") continue;
      const range = findMatchRange(text, d.evidence_quote);
      if (range) {
        spans.push({ start: range.start, end: range.end, decision: d });
      }
    }

    // Prioritize selected decision first so it always renders clearly if quotes overlap
    spans.sort((a, b) => {
      const aSelected = a.decision.id === selectedDecisionId ? 0 : 1;
      const bSelected = b.decision.id === selectedDecisionId ? 0 : 1;
      if (aSelected !== bSelected) return aSelected - bSelected;
      if (a.start !== b.start) return a.start - b.start;
      return b.end - a.end;
    });

    const nonOverlapping: TextSpan[] = [];
    for (const span of spans) {
      const overlaps = nonOverlapping.some(
        (existing) => span.start < existing.end && span.end > existing.start
      );
      if (!overlaps) {
        nonOverlapping.push(span);
      }
    }
    nonOverlapping.sort((a, b) => a.start - b.start);

    const out: Array<
      | { kind: "text"; key: string; value: string }
      | { kind: "mark"; key: string; value: string; decision: Decision }
    > = [];
    let cursor = 0;
    for (const span of nonOverlapping) {
      if (span.start > cursor) {
        out.push({
          kind: "text",
          key: `t-${cursor}`,
          value: text.slice(cursor, span.start),
        });
      }
      out.push({
        kind: "mark",
        key: `m-${span.decision.id}-${span.start}`,
        value: text.slice(span.start, span.end),
        decision: span.decision,
      });
      cursor = span.end;
    }
    if (cursor < text.length) {
      out.push({
        kind: "text",
        key: `t-${cursor}`,
        value: text.slice(cursor),
      });
    }
    return out;
  }, [text, decisions, selectedDecisionId, sourceFilter]);

  // Scroll only when the user picks a different decision, not on the initial auto-selection
  // (that would push the Readiness Check banner off-screen right after analysis).
  useEffect(() => {
    if (previousSelectedRef.current === selectedDecisionId) return;
    previousSelectedRef.current = selectedDecisionId;
    if (selectedDecisionId && activeRef.current) {
      const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      activeRef.current.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "nearest" });
    }
  }, [selectedDecisionId]);

  return (
    <div className="whitespace-pre-wrap rounded-xl border border-paper-200 bg-paper-50/80 p-5 text-[15px] leading-8 text-ink-900">
      {segments.map((seg) => {
        if (seg.kind === "text") {
          return <span key={seg.key}>{seg.value}</span>;
        }
        const isActive = seg.decision.id === selectedDecisionId;
        const colorSet = HIGHLIGHT_COLORS[seg.decision.status];
        return (
          <button
            key={seg.key}
            ref={isActive ? activeRef : undefined}
            type="button"
            onClick={() => onSelectDecision(seg.decision.id)}
            title={`${seg.decision.title} (${seg.decision.status}) — click to inspect`}
            aria-label={`Highlight for ${seg.decision.title}, status ${seg.decision.status}`}
            className={`inline cursor-pointer rounded px-1 py-0.5 text-left font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-700 ${
              isActive ? `${colorSet.active} quote-active-pulse` : colorSet.idle
            }`}
          >
            {seg.value}
          </button>
        );
      })}
    </div>
  );
}
