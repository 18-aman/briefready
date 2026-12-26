"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChangeReview, ChangeLog } from "@/components/ChangeReview";
import {
  review,
  selectChanges,
  type Choice,
  type LogEntry,
  type Proposal,
} from "@/lib/changeReview";
import { Journey, ScopeGuide } from "@/components/ScopeGuide";
import { mergeOutput, type Output } from "@/lib/merge";
import { BriefStep } from "@/components/BriefStep";
import { Header } from "@/components/Header";
import { MaskStep } from "@/components/MaskStep";
import { ReplyStep } from "@/components/ReplyStep";
import { ReviewStep } from "@/components/ReviewStep";
import { Stepper, type WorkflowStep } from "@/components/Stepper";
import { Toast, type ToastMessage } from "@/components/Toast";
import {
  analyseMessage,
  fetchHealth,
  recomputeOutputs,
  reconcileReply,
} from "@/lib/api";
import { maskSensitiveText } from "@/lib/masking";
import {
  SAMPLE_CLIENT_MESSAGE,
  SAMPLE_CLIENT_REPLY,
  SAMPLE_MASKING_MESSAGE,
} from "@/lib/samples";
import type {
  AnalysisMode,
  BriefSections,
  Decision,
  DependencyItem,
  MaskReplacement,
  PriorityQuestion,
  ProjectType,
  ReadinessCheck,
  ReconcileChange,
  ReconcileResponse,
} from "@/lib/types";

export default function BriefReadyPage() {
  // Navigation & global controls
  const [currentStep, setCurrentStep] = useState<WorkflowStep>(1);
  const [maxUnlockedStep, setMaxUnlockedStep] = useState<WorkflowStep>(1);
  const [mode, setMode] = useState<AnalysisMode>("rules_only");
  const [projectType, setProjectType] = useState<ProjectType>("website");
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [backendReachable, setBackendReachable] = useState<boolean | null>(
    null,
  );

  // Step 1: Raw & Masked state (raw never leaves browser memory)
  const [rawText, setRawText] = useState("");
  const [maskPreviewOpen, setMaskPreviewOpen] = useState(false);
  const [maskedText, setMaskedText] = useState("");
  const [replacements, setReplacements] = useState<MaskReplacement[]>([]);
  const [isAnalysing, setIsAnalysing] = useState(false);
  const [analyseError, setAnalyseError] = useState<string | null>(null);

  // Step 2 & 3: Verified results
  const [modeUsed, setModeUsed] = useState<AnalysisMode>("rules_only");
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [rejectedProposalsCount, setRejectedProposalsCount] = useState(0);
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [readiness, setReadiness] = useState<ReadinessCheck | null>(null);
  const [dependencyMap, setDependencyMap] = useState<DependencyItem[]>([]);
  const [brief, setBrief] = useState<BriefSections | null>(null);
  const [questions, setQuestions] = useState<PriorityQuestion[]>([]);
  const [selectedDecisionId, setSelectedDecisionId] = useState<string | null>(
    null,
  );
  const [notAssessed, setNotAssessed] = useState<string[]>([]);

  // Step 4: Client reply loop
  const [rawReply, setRawReply] = useState("");
  // Every masked reply, oldest first, so evidence from earlier rounds stays highlightable
  const [replyTexts, setReplyTexts] = useState<string[]>([]);
  const [replyNotAssessed, setReplyNotAssessed] = useState<string[]>([]);
  const [isReconciling, setIsReconciling] = useState(false);
  const [reconcileError, setReconcileError] = useState<string | null>(null);
  const [reconcileNotice, setReconcileNotice] = useState<string | null>(null);
  const [changes, setChanges] = useState<ReconcileChange[]>([]);

  const [pending, setPending] = useState<{
    result: ReconcileResponse;
    reply: string;
    items: Proposal[];
  } | null>(null);
  const [log, setLog] = useState<LogEntry[]>([]);
  const initial = useRef<Decision[]>([]);
  const baseline = useRef<Output | null>(null);
  const [saving, setSaving] = useState(false);
  const busy = saving || isAnalysing || isReconciling;

  function applyOutput(next: Output) {
    const output =
      baseline.current && brief
        ? mergeOutput(baseline.current, { brief, questions }, next)
        : next;
    baseline.current = next;
    setQuestions(output.questions);
    setBrief(output.brief);
  }

  function invalidate() {
    if (!brief) return true;
    if (
      !window.confirm(
        "Replace this project? The review, edits and replies will be cleared.",
      )
    )
      return false;
    handleReset();
    return true;
  }

  useEffect(() => {
    if (maskPreviewOpen && currentStep === 1)
      document
        .getElementById("mask-preview-panel")
        ?.scrollIntoView({ block: "start" });
  }, [maskPreviewOpen, currentStep]);

  // Toast feedback
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (text: string, tone: ToastMessage["tone"] = "success") => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ id: Date.now(), text, tone });
      toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
    },
    [],
  );

  // Start each step at the top of the page
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [currentStep]);

  // Probe backend health & AI availability on mount
  useEffect(() => {
    let active = true;
    fetchHealth()
      .then((h) => {
        if (!active) return;
        setBackendReachable(true);
        setAiConfigured(h.ai_configured);
      })
      .catch(() => {
        if (!active) return;
        setBackendReachable(false);
        setAiConfigured(null);
      });
    return () => {
      active = false;
    };
  }, []);

  function handleLoadSample() {
    if (!invalidate()) return;
    setProjectType("website");
    setRawText(SAMPLE_CLIENT_MESSAGE);
    const result = maskSensitiveText(SAMPLE_CLIENT_MESSAGE);
    setMaskedText(result.maskedText);
    setReplacements(result.replacements);
    setMaskPreviewOpen(true);
    setAnalyseError(null);
    setCurrentStep(1);
    showToast(
      "Sample cafe request loaded. Review masked text and click Analyse.",
      "info",
    );
  }

  function handleLoadMaskingSample() {
    if (!invalidate()) return;
    setProjectType("website");
    setRawText(SAMPLE_MASKING_MESSAGE);
    const result = maskSensitiveText(SAMPLE_MASKING_MESSAGE);
    setMaskedText(result.maskedText);
    setReplacements(result.replacements);
    setMaskPreviewOpen(true);
    setAnalyseError(null);
    setCurrentStep(1);
    showToast("Loaded sample with email, phone & URL masked locally.", "info");
  }

  function handlePreviewMask() {
    const result = maskSensitiveText(rawText);
    setMaskedText(result.maskedText);
    setReplacements(result.replacements);
    setMaskPreviewOpen(true);
    setAnalyseError(null);
  }

  async function runAnalyse(overrideMode?: AnalysisMode) {
    const activeMode = overrideMode || mode;
    if (!maskedText.trim()) return;
    if (maskedText.length > 10000) {
      setAnalyseError(
        "The masked text is over the 10,000-character limit. Please shorten it.",
      );
      return;
    }
    if (
      brief &&
      !window.confirm(
        "Analyse again and replace the existing review, edits and replies?",
      )
    )
      return;
    setIsAnalysing(true);
    setAnalyseError(null);

    try {
      const response = await analyseMessage({
        text: maskedText,
        mode: activeMode,
        project_type: projectType,
      });
      baseline.current = response;
      initial.current = response.decisions;
      setPending(null);
      setLog([]);
      setRawReply("");
      setReconcileError(null);
      setModeUsed(response.mode_used);
      setAiNotice(response.ai_notice || null);
      setRejectedProposalsCount(response.rejected_proposals_count);
      setDecisions(response.decisions);
      setReadiness(response.readiness);
      setDependencyMap(response.dependency_map);
      setQuestions(response.questions);
      setBrief(response.brief);
      setNotAssessed(response.not_assessed ?? []);
      setBackendReachable(true);
      setChanges([]);
      setReplyTexts([]);
      setReplyNotAssessed([]);
      setReconcileNotice(null);

      // Auto-select booking method if present to show interactive quote highlighting immediately
      const booking = response.decisions.find(
        (d) => d.category === "booking_method",
      );
      setSelectedDecisionId(
        booking ? booking.id : response.decisions[0]?.id || null,
      );

      setMaxUnlockedStep(4);
      setCurrentStep(2);
      showToast(
        response.mode_used === "hybrid"
          ? "Request analysed and verified in Hybrid Mode."
          : "Request analysed and verified in Rules-Only Mode.",
        "success",
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Unable to reach the FastAPI backend. Check that it is running.";
      setAnalyseError(msg);
    } finally {
      setIsAnalysing(false);
    }
  }

  async function handleUpdateDecision(updated: Decision) {
    const nextDecisions = decisions.map((d) =>
      d.id === updated.id ? updated : d,
    );
    setSaving(true);
    try {
      const res = await recomputeOutputs({
        decisions: nextDecisions,
        original_text: maskedText,
        project_type: projectType,
      });
      setReadiness(res.readiness);
      setDependencyMap(res.dependency_map);
      setDecisions(nextDecisions);
      applyOutput(res);
      showToast(
        `Updated "${updated.title}" to ${updated.status}. Questions re-ranked.`,
        "success",
      );
    } catch {
      showToast(
        "Change not saved. Please check the connection and try again.",
        "warning",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleReconcile(maskedReply: string) {
    if (!maskedReply.trim() || decisions.length === 0) return;
    setIsReconciling(true);
    setReconcileError(null);

    try {
      const res = await reconcileReply({
        previous_decisions: decisions,
        original_text: maskedText,
        reply_text: maskedReply,
        mode,
        project_type: projectType,
      });
      const items = review(decisions, initial.current, res);
      if (!items.length) {
        setReconcileError(
          "No decision changed. Try a more specific reply or edit a decision in Verify Scope. " +
            (res.not_assessed || []).join(" "),
        );
        return;
      }
      setPending({ items, result: res, reply: maskedReply });
      window.scrollTo({ top: 0 });
    } catch (err) {
      setReconcileError(
        err instanceof Error
          ? err.message
          : "Failed to reconcile client reply.",
      );
    } finally {
      setIsReconciling(false);
    }
  }

  async function applyReview(choices: Record<string, Choice>) {
    if (!pending || pending.items.some((p) => !choices[p.after.id])) return;
    const { items, result, reply } = pending;
    setSaving(true);
    setReconcileError(null);
    try {
      const selected = selectChanges(decisions, result.decisions, choices);
      const output = await recomputeOutputs({
        decisions: selected,
        original_text: maskedText,
        project_type: projectType,
      });
      setDecisions(selected);
      setReadiness(output.readiness);
      setDependencyMap(output.dependency_map);
      applyOutput(output);
      setLog((old) => [
        ...old,
        ...items.map((p) => ({
          ...p,
          choice: choices[p.after.id],
          round: replyTexts.length + 1,
        })),
      ]);
      setReplyTexts((old) => [...old, reply]);
      setReplyNotAssessed(result.not_assessed ?? []);
      const changes = result.changes.filter(
        (c) => !choices[c.decision_id] || choices[c.decision_id] === "apply",
      );
      setChanges(changes);
      setPending(null);
      setRawReply("");
      setReconcileNotice(
        result.ai_notice ||
          "Only accepted changes were applied. See the decision log for other choices.",
      );
      showToast("Review saved in this session.", "success");
      window.scrollTo({ top: 0 });
    } catch {
      setReconcileError(
        "Could not update the brief. Your choices are still here. Please retry.",
      );
    } finally {
      setSaving(false);
    }
  }

  function handleReset() {
    baseline.current = null;
    initial.current = [];
    setPending(null);
    setLog([]);
    setRawText("");
    setMaskedText("");
    setReplacements([]);
    setMaskPreviewOpen(false);
    setAnalyseError(null);
    setDecisions([]);
    setReadiness(null);
    setDependencyMap([]);
    setBrief(null);
    setQuestions([]);
    setSelectedDecisionId(null);
    setNotAssessed([]);
    setModeUsed("rules_only");
    setAiNotice(null);
    setRejectedProposalsCount(0);
    setRawReply("");
    setReplyTexts([]);
    setReplyNotAssessed([]);
    setChanges([]);
    setReconcileNotice(null);
    setReconcileError(null);
    setCurrentStep(1);
    setMaxUnlockedStep(1);
    showToast("Cleared session. Ready for a new client request.", "info");
  }

  return (
    <div className="flex min-h-screen flex-col">
      <div inert={busy} className="contents">
        <Header
          mode={mode}
          onModeChange={setMode}
          aiConfigured={aiConfigured}
          backendReachable={backendReachable}
          onLoadSample={handleLoadSample}
          onReset={invalidate}
          hasResults={decisions.length > 0}
        />

        <main
          id="main-content"
          className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8"
        >
          <Stepper
            currentStep={currentStep}
            maxUnlockedStep={maxUnlockedStep}
            onSelectStep={(step) => {
              if (pending && step !== 4) {
                showToast("Apply or cancel the pending review first.", "info");
                return;
              }
              setCurrentStep(step);
            }}
          />

          <Journey
            step={currentStep}
            count={decisions.length}
            preview={maskPreviewOpen}
            open={
              decisions.filter(
                (d) => d.status === "Unclear" || d.status === "Missing",
              ).length
            }
          />
          {currentStep === 3 && (
            <ScopeGuide
              key={JSON.stringify([questions, mode])}
              questions={questions}
              decisions={decisions}
              mode={mode}
            />
          )}

          {currentStep >= 3 && !pending && <ChangeLog entries={log} />}
          {currentStep === 1 && (
            <div className="mb-4 rounded-xl bg-white p-4 text-sm shadow-card">
              <b>English · हिन्दी · Hinglish</b> — Write one decision per
              sentence. Common phrases are mapped to English. Check the original
              quotes before sharing.
              <div className="mt-2 flex flex-wrap gap-3">
                {[
                  [
                    "हिन्दी उदाहरण",
                    "हमें पाँच पेज की वेबसाइट चाहिए। मेन्यू चाहिए। ऑनलाइन भुगतान नहीं चाहिए। जल्दी लॉन्च करें।",
                  ],
                  [
                    "Hinglish sample",
                    "Hume paanch pages ki website chahiye. Menu bhi chahiye. Online payment nahi chahiye. Content hum denge.",
                  ],
                ].map(([label, value]) => (
                  <button
                    key={label}
                    className="rounded-lg bg-forest-50 px-3 py-2 font-semibold text-forest-800"
                    onClick={() => {
                      if (!invalidate()) return;
                      setRawText(value);
                      setProjectType("website");
                      setMaskedText(value);
                      setReplacements([]);
                      setMaskPreviewOpen(true);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
          {currentStep === 1 && (
            <MaskStep
              rawText={rawText}
              onRawTextChange={(val) => {
                if (!invalidate()) return;
                setRawText(val);
                if (maskPreviewOpen) {
                  setMaskPreviewOpen(false);
                }
              }}
              projectType={projectType}
              onProjectTypeChange={(value) => {
                if (value !== projectType && invalidate())
                  setProjectType(value);
              }}
              mode={mode}
              onLoadSample={handleLoadSample}
              onLoadMaskingSample={handleLoadMaskingSample}
              maskPreviewOpen={maskPreviewOpen}
              maskedText={maskedText}
              onMaskedTextChange={(value) => {
                const original = rawText;
                if (!invalidate()) return;
                setRawText(original);
                setReplacements(replacements);
                setMaskPreviewOpen(true);
                setMaskedText(value);
              }}
              replacements={replacements}
              onPreviewMask={handlePreviewMask}
              onAnalyse={() => runAnalyse()}
              isAnalysing={isAnalysing}
              errorMessage={analyseError}
              backendReachable={backendReachable}
              onSwitchToRulesOnly={() => {
                setMode("rules_only");
                void runAnalyse("rules_only");
              }}
            />
          )}

          {currentStep === 2 && readiness && (
            <ReviewStep
              maskedText={maskedText}
              rawText={rawText}
              replyTexts={replyTexts}
              notAssessed={notAssessed}
              decisions={decisions}
              readiness={readiness}
              dependencyMap={dependencyMap}
              modeUsed={modeUsed}
              aiNotice={aiNotice}
              rejectedProposalsCount={rejectedProposalsCount}
              selectedDecisionId={selectedDecisionId}
              onSelectDecision={setSelectedDecisionId}
              onUpdateDecision={handleUpdateDecision}
              onNext={() => setCurrentStep(3)}
            />
          )}

          {currentStep === 3 && brief && (
            <BriefStep
              brief={brief}
              questions={questions}
              onBriefChange={setBrief}
              onQuestionsChange={setQuestions}
              onCopySuccess={(msg) => showToast(msg, "success")}
              onCopyError={(msg) => showToast(msg, "warning")}
              onNext={() => setCurrentStep(4)}
            />
          )}

          {pending && (
            <ChangeReview
              items={pending.items}
              error={reconcileError}
              unmatched={pending.result.not_assessed ?? []}
              onCancel={() => {
                setPending(null);
                setReconcileError(null);
              }}
              onApply={applyReview}
            />
          )}
          {currentStep === 4 && !pending && (
            <button
              className="mb-4 rounded-xl bg-forest-50 p-3 text-sm font-semibold text-forest-800"
              onClick={() =>
                setRawReply(
                  "Ab teen pages karo. Add Stripe payments. Admin dashboard bhi add karo.",
                )
              }
            >
              Try a conflicting reply with extra work
            </button>
          )}
          {currentStep === 4 && brief && !pending && (
            <ReplyStep
              rawReply={rawReply}
              onRawReplyChange={setRawReply}
              onLoadSampleReply={() => {
                setRawReply(SAMPLE_CLIENT_REPLY);
                showToast("Sample client reply loaded.", "info");
              }}
              onReconcile={handleReconcile}
              isReconciling={isReconciling}
              errorMessage={reconcileError}
              changes={changes}
              decisions={decisions}
              brief={brief}
              reconcileNotice={reconcileNotice}
              replyCount={replyTexts.length}
              notAssessed={replyNotAssessed}
              onGoToBrief={() => setCurrentStep(3)}
            />
          )}
        </main>

        <footer className="border-t border-paper-300/80 bg-paper-50/70 py-4 text-center text-xs text-ink-500">
          BriefReady · No database, no login, session-only browser state · Draft
          briefs need human review before they are sent
        </footer>
      </div>
      {busy && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-forest-800 px-5 py-3 text-sm text-white"
        >
          {saving
            ? "Saving decision…"
            : isAnalysing
              ? "Checking the request…"
              : "Comparing replies…"}
        </div>
      )}
      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
