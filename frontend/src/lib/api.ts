import type {
  AnalyseResponse,
  AnalysisMode,
  Decision,
  HealthResponse,
  ProjectType,
  RecomputeResponse,
  ReconcileResponse,
} from "./types";

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
).replace(/\/+$/, "");

// Free hosting tiers (e.g. Render) can take ~50 s to wake from sleep, so allow for it.
const REQUEST_TIMEOUT_MS = 70_000;

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status?: number
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function parseErrorDetail(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { detail?: unknown };
    if (typeof data?.detail === "string") {
      return data.detail;
    }
    // FastAPI validation errors arrive as a list of { msg } objects
    if (Array.isArray(data?.detail)) {
      const msgs = data.detail
        .map((d) => (d && typeof d === "object" && "msg" in d ? String(d.msg) : ""))
        .filter(Boolean);
      if (msgs.length) return msgs.join(" ");
    }
  } catch {
    // ignore JSON parsing error
  }
  if (res.status === 429) return "Too many requests. Please wait a minute and try again.";
  if (res.status === 413) return "The text is too long for the server. Please shorten it.";
  return `Request failed with status ${res.status}.`;
}

async function request<T>(path: string, init?: RequestInit, timeoutMs = REQUEST_TIMEOUT_MS): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError(
        "The BriefReady API did not respond in time. If it is on a free host it may be waking up; please try again."
      );
    }
    throw new ApiError(
      `Cannot reach the BriefReady API at ${API_BASE_URL}. Check that the backend is running.`
    );
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    throw new ApiError(await parseErrorDetail(res), res.status);
  }
  return (await res.json()) as T;
}

function postJson<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function fetchHealth(): Promise<HealthResponse> {
  return request<HealthResponse>("/health", { method: "GET", cache: "no-store" });
}

export function analyseMessage(params: {
  text: string;
  mode: AnalysisMode;
  project_type: ProjectType;
}): Promise<AnalyseResponse> {
  return postJson<AnalyseResponse>("/api/analyse", params);
}

export function reconcileReply(params: {
  previous_decisions: Decision[];
  original_text: string;
  reply_text: string;
  mode: AnalysisMode;
  project_type: ProjectType;
}): Promise<ReconcileResponse> {
  return postJson<ReconcileResponse>("/api/reconcile", params);
}

export function recomputeOutputs(params: {
  decisions: Decision[];
  original_text: string;
  project_type: ProjectType;
}): Promise<RecomputeResponse> {
  return postJson<RecomputeResponse>("/api/recompute", params);
}

export function getApiBaseUrl(): string {
  return API_BASE_URL;
}

export function planFollowUp(params: {
  topics: {category: Decision["category"]; critical: boolean}[];
  goal: "estimate" | "launch" | "handover";
  mode: AnalysisMode;
}) {
  return postJson<{indices: number[]; source: "ai" | "rules"}>("/api/plan", params);
}
