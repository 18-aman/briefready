import { useState } from "react";
import {
  Check,
  Copy,
  FileText,
  MessagesSquare,
  ScanLine,
  Sparkles,
} from "lucide-react";
import { planFollowUp } from "@/lib/api";
import { formatQuestionsAsText } from "@/lib/formatBrief";
import type { AnalysisMode, Decision, PriorityQuestion } from "@/lib/types";

export function Journey({
  step,
  count,
  open,
  preview,
}: {
  step: number;
  count: number;
  open: number;
  preview: boolean;
}) {
  const titles = [
    "Turn a message into a brief.",
    "Check the evidence.",
    "Prepare your client handoff.",
    "See what changed.",
  ];
  const hints = [
    preview
      ? "Check the privacy preview below, then analyse the request."
      : "Paste a request or try the café example. Review the wording before sharing it with the server.",
    open +
      " of " +
      count +
      " decisions need clarification. Select a decision to check its source, then open the editable brief.",
    "Edit your checklist and copy the brief. For a shorter message, let the scope agent pick up to three questions.",
    "Paste the client’s response. Compare changes, then return to the brief for the next round.",
  ];
  return (
    <aside className="journey mb-5">
      <div className="relative z-10">
        <div className="font-mono text-xs uppercase tracking-widest text-emerald-200">
          Project workspace　/　0{step} of 04
        </div>
        <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight sm:text-4xl">
          {titles[step - 1]}
        </h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-emerald-50">
          {hints[step - 1]}
        </p>
      </div>
      <div className="scene" aria-hidden="true">
        <div className="deck" key={step}>
          {[MessagesSquare, ScanLine, FileText, Check].map((Icon, i) => (
            <div
              key={i}
              className={i === step - 1 ? "sheet current" : "sheet"}
              style={{ transform: "translateZ(" + i * 27 + "px)" }}
            >
              <Icon size={23} />
              <span>0{i + 1}</span>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}

export function ScopeGuide({
  questions,
  decisions,
  mode,
}: {
  questions: PriorityQuestion[];
  decisions: Decision[];
  mode: AnalysisMode;
}) {
  const [goal, setGoal] = useState<"estimate" | "launch" | "handover">(
    "estimate",
  );
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState("");
  const [feedback, setFeedback] = useState("");
  const available = questions.filter(
    (q) =>
      q.question.trim() &&
      decisions.some(
        (d) =>
          d.id === q.decision_id && ["Unclear", "Missing"].includes(d.status),
      ),
  );
  if (!available.length) return null;
  async function run() {
    setBusy(true);
    setFeedback("");
    const topics = available.map((q) => ({
      category: q.category,
      critical: decisions.some(
        (d) => d.id === q.decision_id && d.is_critical_blocker,
      ),
    }));
    let selected = available.slice(0, 3);
    let source = "Server unavailable · using existing question order";
    try {
      const result = await planFollowUp({ goal, topics, mode });
      selected = result.indices.map((i) => available[i]);
      source =
        result.source === "ai"
          ? "AI ranked"
          : mode === "hybrid"
            ? "AI unavailable · rules ranked"
            : "Rules ranked";
    } catch {
      /* The server may still be running the previous API version. */
    }
    setDraft(formatQuestionsAsText(selected));
    setStatus(
      source +
        " · " +
        selected.map((q) => q.category.replaceAll("_", " ")).join(" / "),
    );
    setBusy(false);
  }
  return (
    <section className="mb-5 rounded-2xl border border-forest-200 bg-forest-50 p-5">
      <h3 className="flex items-center gap-2 font-display text-lg font-bold text-forest-800">
        <Sparkles size={19} /> Scope agent
      </h3>
      <p className="my-2 text-sm">
        What do you need to settle first? Critical decisions come first. Only
        topic labels and blocker flags accompany your goal. Nothing is sent to
        the client.
      </p>
      <div className="flex flex-wrap gap-2">
        <select
          aria-label="Follow-up goal"
          disabled={busy}
          className="rounded-xl border border-forest-200 px-3 py-2 text-sm"
          value={goal}
          onChange={(e) => {
            setGoal(e.target.value as typeof goal);
            setStatus("");
            setDraft("");
            setFeedback("");
          }}
        >
          <option value="estimate">Prepare an estimate</option>
          <option value="launch">Plan the launch</option>
          <option value="handover">Agree on sign-off</option>
        </select>
        <button
          disabled={busy}
          className="rounded-xl bg-forest-700 px-4 py-2 text-sm font-semibold text-white"
          onClick={run}
        >
          {busy ? "Ranking…" : "Draft follow-up"}
        </button>
      </div>
      <div role="status" className="mt-2 text-xs text-forest-800">
        {status}
      </div>
      {status && (
        <>
          <textarea
            aria-label="Client follow-up"
            className="my-2 w-full rounded-xl border border-forest-200 p-3 text-sm"
            rows={7}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setFeedback("");
            }}
          />
          <button
            disabled={!draft.trim()}
            className="inline-flex items-center gap-2 text-sm font-bold text-forest-800"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(draft);
                setFeedback("Copied");
              } catch {
                setFeedback("Select the message above and copy manually.");
              }
            }}
          >
            <Copy size={15} /> Copy follow-up
          </button>{" "}
          <span role="status" className="text-xs">
            {feedback}
          </span>
          <p className="mt-1 text-xs">
            Temporary draft. Copy before changing goals, editing questions or
            leaving this step.
          </p>
        </>
      )}
    </section>
  );
}
