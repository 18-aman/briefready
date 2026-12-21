export type DecisionStatus =
  | "Confirmed"
  | "Confirmed exclusion"
  | "Unclear"
  | "Missing";

export type AnalysisMode = "hybrid" | "rules_only";
export type ProjectType = "website" | "small_software";
export type DiffResult = "Changed" | "Resolved" | "Still open";
export type DecisionOrigin = "rules" | "llm" | "hybrid" | "user";
export type EvidenceSource = "initial" | "reply" | "user";

export type DecisionCategory =
  | "page_count"
  | "core_capabilities"
  | "menu_capability"
  | "booking_method"
  | "online_payments"
  | "launch_deadline"
  | "design_style"
  | "content_text_owner"
  | "content_photo_owner"
  | "budget"
  | "acceptance_criteria"
  | "hosting_domain"
  | "revisions"
  | "future_optional"
  | "other";

export interface EvidenceRecord {
  status: DecisionStatus;
  summary: string;
  evidence_quote: string;
  source: EvidenceSource;
}

export interface Decision {
  id: string;
  category: DecisionCategory;
  title: string;
  summary: string;
  status: DecisionStatus;
  evidence_quote: string;
  evidence_source: EvidenceSource;
  origin: DecisionOrigin;
  is_critical_blocker: boolean;
  verification_note?: string | null;
  previous_value?: string | null;
  history: EvidenceRecord[];
}

export interface DependencyBranch {
  label: string;
  scope_impact: string;
}

export interface DependencyItem {
  decision_id: string;
  confirmed_context: string;
  blocker_question: string;
  why_it_matters: string;
  branches: DependencyBranch[];
}

export interface ReadinessCheck {
  status: "Ready to draft" | "Clarification needed";
  is_ready: boolean;
  summary: string;
  open_critical_blockers: string[];
}

export interface PriorityQuestion {
  rank: number;
  decision_id: string;
  category: DecisionCategory;
  question: string;
  reason: string;
}

export interface BriefItem {
  id: string;
  decision_id: string;
  label: string;
  evidence_quote: string;
  evidence_source?: EvidenceSource;
  status: DecisionStatus;
  note?: string | null;
}

export interface BriefSections {
  project_title: string;
  confirmed_deliverables: BriefItem[];
  confirmed_exclusions: BriefItem[];
  to_be_confirmed: BriefItem[];
}

export interface AnalyseResponse {
  mode_used: AnalysisMode;
  ai_available: boolean;
  ai_fallback_used: boolean;
  ai_notice?: string | null;
  project_type: ProjectType;
  decisions: Decision[];
  readiness: ReadinessCheck;
  dependency_map: DependencyItem[];
  questions: PriorityQuestion[];
  brief: BriefSections;
  rejected_proposals_count: number;
  not_assessed: string[];
}

export interface ReconcileChange {
  decision_id: string;
  category: DecisionCategory;
  decision: string;
  before_value: string;
  after_value: string;
  new_evidence_quote: string;
  result: DiffResult;
}

export interface ReconcileResponse {
  mode_used: AnalysisMode;
  ai_fallback_used: boolean;
  ai_notice?: string | null;
  decisions: Decision[];
  changes: ReconcileChange[];
  readiness: ReadinessCheck;
  dependency_map: DependencyItem[];
  questions: PriorityQuestion[];
  brief: BriefSections;
  rejected_proposals_count: number;
  not_assessed: string[];
}

export interface RecomputeResponse {
  readiness: ReadinessCheck;
  dependency_map: DependencyItem[];
  questions: PriorityQuestion[];
  brief: BriefSections;
}

export interface HealthResponse {
  status: "ok";
  ai_configured: boolean;
  max_payload_chars: number;
  version: string;
}

export interface MaskReplacement {
  placeholder: string;
  kind: "email" | "phone" | "url";
  original: string;
}

export interface MaskResult {
  maskedText: string;
  replacements: MaskReplacement[];
}
