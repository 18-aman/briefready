"use client";

import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

export interface ToastMessage {
  id: number;
  text: string;
  tone: "success" | "info" | "warning";
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  if (!toast) return null;

  const toneClasses =
    toast.tone === "success"
      ? "border-emerald-300 bg-forest-800 text-white"
      : toast.tone === "warning"
        ? "border-amber-300 bg-amber-900 text-amber-50"
        : "border-paper-300 bg-ink-900 text-white";

  const Icon = toast.tone === "success" ? CheckCircle2 : toast.tone === "warning" ? AlertTriangle : Info;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 max-w-sm"
    >
      <div
        className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-lift ${toneClasses}`}
      >
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="flex-1">{toast.text}</span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="rounded-md p-1 opacity-80 transition hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
