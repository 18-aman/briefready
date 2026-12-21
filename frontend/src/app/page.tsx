"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BriefStep } from "@/components/BriefStep";
import { Header } from "@/components/Header";
import { MaskStep } from "@/components/MaskStep";
import { ReplyStep } from "@/components/ReplyStep";
import { ReviewStep } from "@/components/ReviewStep";
import { Stepper, type WorkflowStep } from "@/components/Stepper";
import { Toast, type ToastMessage } from "@/components/Toast";
import { analyseMessage, fetchHealth, recomputeOutputs, reconcileReply } from "@/lib/api";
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
} from "@/lib/types";

const CRITICAL_CATEGORIES = new Set([
  "booking_method",
  "launch_deadline",
  "acceptance_criteria",
]);

function recomputeBriefFromDecisions(
  decisions: Decision[],
  existingTitle: string
): BriefSections {
  const deliverables = [];
  const exclusions = [];
  const tbc = [];

  for (const d of decisions) {
    const item = {
      id: `brief-${d.id}`,
      decision_id: d.id,
      label:
        d.summary.toLowerCase() !== d.title.toLowerCase()
          ? `${d.title}: ${d.summary}`
          : d.title,
      evidence_quote: d.evidence_quote,
      evidence_source: d.evidence_source,
      status: d.status,
      note: d.verification_note,
    };
    if (d.status === "Confirmed") deliverables.push(item);
    else if (d.status === "Confirmed exclusion") exclusions.push(item);
    else tbc.push(item);
  }

  return {
    project_title: existingTitle,
    confirmed_deliverables: deliverables,
    confirmed_exclusions: exclusions,
    to_be_confirmed: tbc,
  };
}

function recomputeReadiness(decisions: Decision[]): ReadinessCheck {
  const openBlockers = decisions
    .filter(
      (d) =>
        (d.is_critical_blocker || CRITICAL_CATEGORIES.has(d.category)) &&
        (d.status === "Unclear" || d.status === "Missing")
    )
    .map((d) => d.title);

  if (openBlockers.length > 0) {
    return {
      status: "Clarification needed",
      is_ready: false,
      summary: `Do not quote or start building yet. Critical open decisions: ${openBlockers.join(", ")}.`,
      open_critical_blockers: openBlockers,
    };
  }
  return {
    status: "Ready to draft",
    is_ready: true,
    summary: "All critical scope blockers are settled with verified client quotes.",
    open_critical_blockers: [],
  };
}

export default function BriefReadyPage() {
  // Navigation & global controls
  const [currentStep, setCurrentStep] = useState<WorkflowStep>(1);
  const [maxUnlockedStep, setMaxUnlockedStep] = useState<WorkflowStep>(1);
  const [mode, setMode] = useState<AnalysisMode>("rules_only");
  const [projectType, setProjectType] = useState<ProjectType>("website");
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [backendReachable, setBackendReachable] = useState<boolean | null>(null);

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
  const [selectedDecisionId, setSelectedDecisionId] = useState<string | null>(null);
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
    []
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
        setMode(h.ai_configured ? "hybrid" : "rules_only");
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
    setRawText(SAMPLE_CLIENT_MESSAGE);
    const result = maskSensitiveText(SAMPLE_CLIENT_MESSAGE);
    setMaskedText(result.maskedText);
    setReplacements(result.replacements);
    setMaskPreviewOpen(true);
    setAnalyseError(null);
    setCurrentStep(1);
    showToast("Sample cafe request loaded. Review masked text and click Analyse.", "info");
  }

  function handleLoadMaskingSample() {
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
      setAnalyseError("The masked text is over the 10,000-character limit. Please shorten it.");
      return;
    }
    setIsAnalysing(true);
    setAnalyseError(null);

    try {
      const response = await analyseMessage({
        text: maskedText,
        mode: activeMode,
        project_type: projectType,
      });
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
      const booking = response.decisions.find((d) => d.category === "booking_method");
      setSelectedDecisionId(booking ? booking.id : response.decisions[0]?.id || null);

      setMaxUnlockedStep(4);
      setCurrentStep(2);
      showToast(
        response.mode_used === "hybrid"
          ? "Request analysed and verified in Hybrid Mode."
          : "Request analysed and verified in Rules-Only Mode.",
        "success"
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
    const nextDecisions = decisions.map((d) => (d.id === updated.id ? updated : d));
    const title = brief?.project_title || "Client project";
    // Update immediately in the browser, then let the backend rebuild questions and the
    // dependency map with the same deterministic rules used during analysis.
    setDecisions(nextDecisions);
    setReadiness(recomputeReadiness(nextDecisions));
    setBrief(recomputeBriefFromDecisions(nextDecisions, title));
    try {
      const res = await recomputeOutputs({
        decisions: nextDecisions,
        original_text: maskedText,
        project_type: projectType,
      });
      setReadiness(res.readiness);
      setDependencyMap(res.dependency_map);
      setQuestions(res.questions);
      setBrief({ ...res.brief, project_title: title });
      showToast(`Updated "${updated.title}" to ${updated.status}. Questions re-ranked.`, "success");
    } catch {
      showToast(
        `Updated "${updated.title}". Could not re-rank questions (API unreachable); review them manually.`,
        "warning"
      );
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
      setDecisions(res.decisions);
      setChanges(res.changes);
      setReadiness(res.readiness);
      setDependencyMap(res.dependency_map);
      setQuestions(res.questions);
      setBrief(res.brief);
      setReplyTexts((prev) => [...prev, maskedReply]);
      setReplyNotAssessed(res.not_assessed ?? []);
      setRawReply("");
      setReconcileNotice(
        res.ai_notice ||
          `Reconciled ${res.changes.length} decision(s) — brief and history updated.`
      );
      showToast("Client reply reconciled. Diff table and brief updated.", "success");
    } catch (err) {
      setReconcileError(
        err instanceof Error ? err.message : "Failed to reconcile client reply."
      );
    } finally {
      setIsReconciling(false);
    }
  }

  function handleReset() {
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
      <Header
        mode={mode}
        onModeChange={setMode}
        aiConfigured={aiConfigured}
        backendReachable={backendReachable}
        onLoadSample={handleLoadSample}
        onReset={handleReset}
        hasResults={decisions.length > 0}
      />

      <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <Stepper
          currentStep={currentStep}
          maxUnlockedStep={maxUnlockedStep}
          onSelectStep={setCurrentStep}
        />

        {currentStep === 1 && (
          <MaskStep
            rawText={rawText}
            onRawTextChange={(val) => {
              setRawText(val);
              if (maskPreviewOpen) {
                setMaskPreviewOpen(false);
              }
            }}
            projectType={projectType}
            onProjectTypeChange={setProjectType}
            mode={mode}
            onLoadSample={handleLoadSample}
            onLoadMaskingSample={handleLoadMaskingSample}
            maskPreviewOpen={maskPreviewOpen}
            maskedText={maskedText}
            onMaskedTextChange={setMaskedText}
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

        {currentStep === 4 && brief && (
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
        BriefReady · No database, no login, session-only browser state · Draft briefs need human review before they are sent
      </footer>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
