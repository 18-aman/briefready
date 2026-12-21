"use client";

import { Check } from "lucide-react";

export type WorkflowStep = 1 | 2 | 3 | 4;

interface StepperProps {
  currentStep: WorkflowStep;
  maxUnlockedStep: WorkflowStep;
  onSelectStep: (step: WorkflowStep) => void;
}

const STEPS: { id: WorkflowStep; label: string; sub: string }[] = [
  { id: 1, label: "Paste & Mask", sub: "Privacy preview" },
  { id: 2, label: "Verify Scope", sub: "Quotes & blockers" },
  { id: 3, label: "Edit & Copy", sub: "Brief & questions" },
  { id: 4, label: "Reply Loop", sub: "Before / After diff" },
];

export function Stepper({
  currentStep,
  maxUnlockedStep,
  onSelectStep,
}: StepperProps) {
  return (
    <nav aria-label="BriefReady workflow steps" className="mb-6">
      <ol className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {STEPS.map((step) => {
          const isCurrent = step.id === currentStep;
          const isDone = step.id < currentStep || (step.id < maxUnlockedStep && step.id !== currentStep);
          const isUnlocked = step.id <= maxUnlockedStep;

          return (
            <li key={step.id}>
              <button
                type="button"
                disabled={!isUnlocked}
                onClick={() => onSelectStep(step.id)}
                aria-current={isCurrent ? "step" : undefined}
                className={`group flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600 focus-visible:ring-offset-1 ${
                  isCurrent
                    ? "border-forest-700 bg-forest-700 text-white shadow-card"
                    : isUnlocked
                      ? "border-paper-300 bg-white text-ink-900 hover:border-forest-300 hover:bg-forest-50/40"
                      : "cursor-not-allowed border-paper-200 bg-paper-100/70 text-ink-400"
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    isCurrent
                      ? "bg-white text-forest-800"
                      : isDone
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-paper-200 text-ink-500"
                  }`}
                >
                  {isDone && !isCurrent ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    step.id
                  )}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-bold sm:text-sm">
                    {step.label}
                  </span>
                  <span
                    className={`block truncate text-[11px] ${
                      isCurrent ? "text-forest-100" : "text-ink-500"
                    }`}
                  >
                    {step.sub}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
