"use client";

import {
  AlertTriangle,
  ArrowRightLeft,
  Ban,
  CheckCircle2,
  CircleDashed,
  Clock,
} from "lucide-react";
import type { DecisionStatus, DiffResult } from "@/lib/types";

interface StatusBadgeProps {
  status: DecisionStatus;
  compact?: boolean;
}

const STATUS_STYLES: Record<
  DecisionStatus,
  {
    bg: string;
    text: string;
    border: string;
    icon: typeof CheckCircle2;
  }
> = {
  Confirmed: {
    bg: "bg-emerald-50",
    text: "text-emerald-900",
    border: "border-emerald-300",
    icon: CheckCircle2,
  },
  "Confirmed exclusion": {
    bg: "bg-slate-100",
    text: "text-slate-800",
    border: "border-slate-300",
    icon: Ban,
  },
  Unclear: {
    bg: "bg-amber-50",
    text: "text-amber-900",
    border: "border-amber-300",
    icon: AlertTriangle,
  },
  Missing: {
    bg: "bg-rose-50",
    text: "text-rose-900",
    border: "border-rose-300",
    icon: CircleDashed,
  },
};

export function StatusBadge({ status, compact = false }: StatusBadgeProps) {
  const style = STATUS_STYLES[status];
  const Icon = style.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap ${style.bg} ${style.text} ${style.border} ${
        compact ? "px-2 py-0.5 text-xs" : "px-2.5 py-1 text-xs"
      }`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

interface DiffBadgeProps {
  result: DiffResult;
}

const DIFF_STYLES: Record<
  DiffResult,
  {
    bg: string;
    text: string;
    border: string;
    icon: typeof CheckCircle2;
  }
> = {
  Changed: {
    bg: "bg-sky-50",
    text: "text-sky-900",
    border: "border-sky-300",
    icon: ArrowRightLeft,
  },
  Resolved: {
    bg: "bg-emerald-50",
    text: "text-emerald-900",
    border: "border-emerald-300",
    icon: CheckCircle2,
  },
  "Still open": {
    bg: "bg-amber-50",
    text: "text-amber-900",
    border: "border-amber-300",
    icon: Clock,
  },
};

export function DiffBadge({ result }: DiffBadgeProps) {
  const style = DIFF_STYLES[result];
  const Icon = style.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${style.bg} ${style.text} ${style.border}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{result}</span>
    </span>
  );
}
