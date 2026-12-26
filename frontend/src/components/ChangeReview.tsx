import { useState } from "react";
import type { Choice, Proposal, LogEntry } from "@/lib/changeReview";
import type { Decision } from "@/lib/types";
function Evidence({ label, value }: { label: string; value?: Decision }) {
  return (
    <div className="min-w-0 rounded-xl bg-paper-100 p-4">
      <p className="text-xs font-bold uppercase tracking-wide text-ink-500">
        {label} · {value?.status || "Outside current scope"}
      </p>
      <p className="my-2 font-semibold">{value?.summary || "No agreed item"}</p>
      {value && value.status !== "Missing" && (
        <blockquote
          dir="auto"
          className="border-l-2 border-forest-300 pl-3 text-sm"
        >
          {value.evidence_source === "user" ? "User note · " : ""}“
          {value.evidence_quote}”
        </blockquote>
      )}
    </div>
  );
}
export function ChangeReview({
  items,
  onApply,
  onCancel,
  error,
  unmatched,
}: {
  items: Proposal[];
  onApply: (choices: Record<string, Choice>) => void;
  onCancel: () => void;
  error: string | null;
  unmatched: string[];
}) {
  const [choices, pick] = useState<Record<string, Choice>>({});
  const left = items.filter((p) => !choices[p.after.id]).length;
  const asks = items
    .filter((p) => choices[p.after.id] === "ask")
    .map((p) => p.question);
  return (
    <section className="space-y-4" aria-label="Proposed changes">
      <div className="rounded-2xl border border-forest-200 bg-forest-50 p-5">
        <h2 className="font-display text-2xl font-bold">
          Review before updating
        </h2>
        <p className="my-2 font-semibold">
          {items.filter((p) => p.conflict).length} conflicts ·{" "}
          {items.filter((p) => p.extra).length} possible additions
        </p>
        <p className="text-sm">
          Nothing has changed yet. Compare each reply with the current
          decisions. Approve extra work only after agreeing the price and
          timeline with the client. Ask client keeps the current scope and saves
          a follow-up question.
        </p>
        {unmatched.length > 0 && (
          <p className="mt-3 text-sm text-amber-900">
            Check manually · {unmatched.join(" / ")}
          </p>
        )}
      </div>
      {items.map((p) => (
        <article
          key={p.after.id}
          data-testid="proposal"
          className="rounded-2xl border border-paper-300 bg-white p-5 shadow-card"
        >
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <h3 className="font-display text-lg font-bold">{p.after.title}</h3>
            {p.conflict && (
              <strong className="rounded-lg bg-rose-50 px-2 py-1 text-xs text-rose-800">
                Conflict
              </strong>
            )}
            {p.extra && (
              <strong className="rounded-lg bg-amber-100 px-2 py-1 text-xs text-amber-900">
                Scope increase · approval needed
              </strong>
            )}
            {!p.extra && !p.conflict && (
              <span className="text-sm text-forest-700">Clarification</span>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Evidence label="Current" value={p.before} />
            <Evidence label="Proposed" value={p.after} />
          </div>
          <p className="mt-3 text-sm text-ink-500">
            First review · {p.original?.summary || "Not included"}
          </p>
          <p className="my-2 text-sm">
            <b>May affect</b> · {p.impact}
          </p>
          <div
            role="group"
            aria-label={p.after.title + " resolution"}
            className="mt-4 flex flex-wrap gap-2"
          >
            {(["keep", "ask", "apply"] as Choice[]).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={choices[p.after.id] === key}
                onClick={() => pick({ ...choices, [p.after.id]: key })}
                className="rounded-xl border border-forest-200 px-3 py-2 text-sm font-semibold text-forest-800 aria-pressed:bg-forest-700 aria-pressed:text-white"
              >
                {key === "keep"
                  ? "Keep current"
                  : key === "ask"
                    ? "Ask client"
                    : p.after.status === "Unclear"
                      ? "Keep as unclear"
                      : p.extra
                        ? "Client approved"
                        : "Use reply"}
              </button>
            ))}
          </div>
        </article>
      ))}
      {asks.length > 0 && (
        <textarea
          className="w-full rounded-xl p-3"
          readOnly
          aria-label="Questions for approval"
          value={asks.join("\n")}
        />
      )}
      {error && (
        <p role="alert" className="text-rose-800">
          {error}
        </p>
      )}
      <div className="sticky bottom-2 flex flex-wrap items-center gap-3 rounded-xl bg-forest-900 p-4 text-white shadow-card">
        <button onClick={onCancel}>Cancel review</button>
        <span className="ml-auto text-sm" role="status">
          {left} undecided
        </span>
        <button
          disabled={!!left}
          onClick={() => onApply(choices)}
          className="rounded-lg bg-white px-4 py-2 font-semibold text-forest-900 disabled:opacity-50"
        >
          Apply decisions
        </button>
      </div>
    </section>
  );
}
export function ChangeLog({ entries }: { entries: LogEntry[] }) {
  if (!entries.length) return null;
  const latest = entries.filter(
    (e, i) =>
      e.choice === "ask" &&
      !entries
        .slice(i + 1)
        .some(
          (x) =>
            x.after.title === e.after.title &&
            x.after.category === e.after.category,
        ),
  );
  return (
    <div className="mb-4 rounded-xl border border-paper-300 bg-white p-4">
      {latest.length > 0 && (
        <div className="mb-3 text-sm">
          <b>Awaiting client confirmation · outside the approved changes</b>
          <textarea
            readOnly
            aria-label="Pending client questions"
            className="mt-2 w-full rounded-lg border p-2"
            value={latest.map((x) => x.question).join("\n")}
          />
        </div>
      )}
      <details>
        <summary className="cursor-pointer font-semibold">
          Decision log ({entries.length})
        </summary>
        {entries.map((e, i) => (
          <p key={i} className="mt-3 text-sm">
            Reply {e.round} · <b>{e.after.title}</b> ·{" "}
            {e.choice === "apply"
              ? "Applied"
              : e.choice === "ask"
                ? "Marked for clarification"
                : "Kept current"}{" "}
            · {e.before?.summary || "Not included"} → proposed “
            {e.after.evidence_quote}”
          </p>
        ))}
      </details>
    </div>
  );
}
