# BriefReady

**Turn incomplete client requests into clear, editable, evidence-backed briefs before development begins.**

Team ArgonX · Round 2 build (core MVP)

**Original deployment (verify after merge):** https://briefready-mocha-tau.vercel.app · **API health:** https://briefready-api-n1ry.onrender.com/health

> The demo API runs on Render's free plan and sleeps when idle. If the first analysis is slow, wait about 50 seconds while it wakes up.

BriefReady takes a raw client email or chat message, masks contact details in the browser, and works out which project decisions are **Confirmed**, **Unclear** or **Missing**. Check the quote for each extracted confirmation. Manual entries can include user notes. It then drafts an editable brief and up to seven client questions, and updates both when the client replies.

It runs in two modes:

- **Rules-Only Mode** (no AI): a deterministic rule engine. Works with no API key.
- **Hybrid Mode** (rules + AI): an optional OpenAI-compatible model suggests extra decisions. Every suggestion still has to pass the same checks.

---

## Guided review update

See [review notes](REVIEW.md) for the demo, tests, limitations and rollout. Rules only is the default. Choose **Use AI** explicitly to enable hybrid processing. In Edit & Copy, select an estimate, launch or sign-off goal and click **Draft follow-up**. Edit and copy the short message before moving on.

## The three Round 1 commitments, and where they live

| Commitment | What it does | Code |
| --- | --- | --- |
| **Verified citations (No-Assumption Gate)** | Every quote must appear verbatim in the message. Conditional wording ("maybe", "later") can never be Confirmed. Explicit rejections ("no online payments") become Confirmed exclusions. AI suggestions with invented quotes are dropped. | [`backend/verification_gate.py`](backend/verification_gate.py) |
| **Client reply loop** | Paste a reply and get a Before / After table (Changed, Resolved, Still open). Earlier values and quotes are kept in each decision's history. A reply that reopens a settled decision is shown as Changed, never resolved silently. | [`backend/reply_diff.py`](backend/reply_diff.py), [`ReplyStep.tsx`](frontend/src/components/ReplyStep.tsx) |
| **Works without AI** | Rules-Only Mode covers a fixed checklist. Sentences no decision covers are listed as **Not assessed**, so nothing is silently ignored. If the AI provider fails, analysis falls back to rules and says so. | [`backend/rule_engine.py`](backend/rule_engine.py), [`decision_engine.py`](backend/decision_engine.py) |

Supporting features from the plan: Readiness Check, Decision Dependency Map, question ranking (critical blockers first, then topic impact × openness), browser-side masking with a preview, and manual overrides that are labelled as user notes.

---

## Workflow

1. **Paste & Mask.** A browser-side pass masks emails (`[EMAIL_1]`), phone numbers (`[PHONE_1]`) and URLs (`[URL_1]`). You review and can edit the masked text. Only that masked text is sent to the API.
2. **Verify Scope.** The original request and the decision table are side by side. Clicking a decision highlights its quote. Each row shows its status, evidence and the gate's note. **Edit** lets you override a decision; confirming one requires the client's words or your own note on how it was confirmed, and user notes are always labelled as such.
3. **Edit & Copy.** An editable brief (Confirmed Deliverables / Confirmed Exclusions / To Be Confirmed) and up to 7 ranked questions. **Copy Brief** gives Markdown and **Copy Questions** gives plain text. Nothing is sent to the client automatically.
4. **Reply Loop.** Paste the client's reply (also masked) to get the Before / After table and an updated brief. You can repeat this for several rounds.

The decisions tracked are: page count, menu, booking method, online payments, launch date, design style, text owner, photo owner, budget, acceptance criteria, hosting & domain, revision rounds, optional future features, and core software capabilities (for the Small software project type).

---

## Repository layout

```text
briefready/
├── backend/                      Python, FastAPI, Pydantic v2, dateparser
│   ├── main.py                   API routes, CORS, body-size limit, per-IP rate limit
│   ├── schemas.py                Strict Pydantic models (the API contract)
│   ├── rule_engine.py            Deterministic extraction rules
│   ├── verification_gate.py      No-Assumption Gate
│   ├── decision_engine.py        Merge, readiness, dependency map, questions, brief, not-assessed
│   ├── reply_diff.py             Client reply reconciliation
│   ├── llm_client.py             Optional OpenAI-compatible client (Hybrid Mode)
│   ├── eval/                     Labelled evaluation set + metrics script
│   └── tests/                    pytest suite (50 tests)
├── frontend/                     Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS
│   ├── src/app/page.tsx          4-step workflow (session-only state)
│   ├── src/components/           Mask, Review, Brief, Reply steps and shared UI
│   ├── src/lib/                  API client, masking, brief formatting, types (+ Vitest tests)
│   └── e2e/                      Playwright end-to-end tests (desktop + mobile)
├── render.yaml                   Render Blueprint for the API
└── .github/workflows/ci.yml      Tests, evaluation, build and E2E on every push
```

---

## Run it locally

Prerequisites: **Python 3.11+** (3.12 recommended) and **Node.js 20+**.

### 1. Backend (FastAPI)

```bash
cd backend
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# macOS / Linux:      source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env          # Windows: copy .env.example .env
uvicorn main:app --reload --port 8000
```

- Health check: http://localhost:8000/health
- Interactive API docs: http://localhost:8000/docs

You do **not** need an `LLM_API_KEY`. Leave it empty and the app runs in Rules-Only Mode.

### 2. Frontend (Next.js)

In a second terminal:

```bash
cd frontend
npm install
cp .env.example .env.local    # Windows: copy .env.example .env.local
npm run dev
```

Open http://localhost:3000 and click **Try an example** (or **Sample with email/phone/URL** to see masking).

---

## Tests

| Suite | Command | What it covers |
| --- | --- | --- |
| Backend unit + API (50) | `cd backend && pytest -q` | Gate rules, rule engine, regressions, reply loop, recompute, size and rate limits, Hybrid Mode with a mocked AI provider (fabricated quotes rejected, provider failures fall back) |
| Frontend unit (24) | `cd frontend && npm test` | Masking (emails, Indian/UK/US phone formats, numbers that must *not* be masked), brief Markdown output |
| Type check | `cd frontend && npm run typecheck` | |
| End-to-end (11 active, 1 mobile skip) | start both servers, then `cd frontend && npx playwright install chromium && npm run test:e2e` | Full workflow on desktop and mobile, override rules, Not assessed panel, skip link |

---

## Evaluation

The Round 1 plan set target metrics. [`backend/eval/run_eval.py`](backend/eval/run_eval.py) computes them by running labelled cases through the real API.

```bash
cd backend
python -m eval.run_eval            # rules-only
python -m eval.run_eval --compare  # rules-only vs hybrid (needs LLM_API_KEY)
python -m eval.run_eval --verbose  # list every mismatch
```

Current result on the **development set** (12 synthetic requests, 117 labelled decisions, 3 reply cases, rules-only):

| Metric | Result | Round 1 target |
| --- | --- | --- |
| Exact evidence quote validity | 100% | 100% |
| False Confirmation Rate | 0% (0 of 34) | below 5% |
| Missing-decision recall | 100% | above 85% |
| Macro F1 (Confirmed / Unclear / Missing) | 0.98 | at least 0.85 |
| Reply reconciliation accuracy | 100% | above 90% |
| Median analysis time | 0.01 s | below 10 s |

**Please read these numbers with care.** The cases are synthetic, written by the team, labelled by one person, and they are the *development* split: some rules were improved while these cases were being written. They show that the pipeline and the metrics work. They are **not** evidence of real-world accuracy. The held-out set (40 consented real or clearly labelled synthetic requests, double-labelled), the AI-only vs rules-only vs hybrid comparison, and user testing are planned for Round 3. The two remaining mismatches are left visible on purpose ("landing page" is not read as one page; "No rush on timing" is reported as Missing rather than Unclear).

---

## Environment variables

### Backend (`backend/.env.example`)

| Variable | Default | Description |
| --- | --- | --- |
| `LLM_API_KEY` | empty | Server-side key for Hybrid Mode. Empty means Rules-Only. |
| `LLM_BASE_URL` | `https://api.openai.com/v1` | Any OpenAI-compatible endpoint (OpenAI, Groq, OpenRouter, etc.). |
| `LLM_MODEL` | `gpt-4o-mini` | Model used to suggest candidate decisions. |
| `LLM_TIMEOUT_SECONDS` | `20` | After this, analysis falls back to Rules-Only. |
| `ALLOWED_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | Comma-separated CORS origins. |
| `MAX_PAYLOAD_CHARS` | `10000` | Maximum characters per message. |
| `MAX_BODY_BYTES` | `200000` | Raw request body cap, checked before JSON parsing. |
| `RATE_LIMIT_PER_MINUTE` | `30` | In-memory per-IP limit for `/api/*`. |

### Frontend (`frontend/.env.example`)

| Variable | Default | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8000` | Backend base URL, no trailing slash. |

---

## API

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | `{ status, ai_configured, max_payload_chars, version }` |
| `POST` | `/api/plan` | Goal, mode and up to seven topic descriptors → up to three indices and ranking source |
| `POST` | `/api/analyse` | `{ text, mode, project_type }` → verified decisions, readiness, dependency map, up to 7 questions, brief, `not_assessed` sentences |
| `POST` | `/api/reconcile` | `{ previous_decisions, original_text, reply_text, mode, project_type }` → updated decisions, `changes` (Changed / Resolved / Still open), recomputed outputs |
| `POST` | `/api/recompute` | `{ decisions, original_text, project_type }` → readiness, dependency map, questions and brief after a manual override (no AI call) |

Full schemas: `/docs` on a running backend.

---

## Deploy (Render + Vercel)

**Backend on Render.** In Render choose **New → Blueprint** and select this repository; [`render.yaml`](render.yaml) configures everything. Then set `ALLOWED_ORIGINS` to your Vercel URL, and optionally `LLM_API_KEY`. If you'd rather create the Web Service by hand, use root directory `backend`, build command `pip install -r requirements.txt` and start command `uvicorn main:app --host 0.0.0.0 --port $PORT --proxy-headers --forwarded-allow-ips="*"`. The proxy flags let the rate limiter see real client IPs.

**Frontend on Vercel.** Import the repository with root directory `frontend` (Next.js preset) and set `NEXT_PUBLIC_API_URL` to the Render URL. Fonts are bundled locally, so the build does not need to reach Google Fonts.

Render's free plan sleeps when idle, and the first request can take about 50 seconds. The frontend waits up to 70 seconds and shows a clear message if the API is still waking. Open `/health` once before a live demo.

---

## Security and privacy

- No database, no login, no messaging integrations. All state lives in the browser session.
- Analysis sends the approved preview to the API and, in Hybrid mode, the AI provider. If nothing is detected this can be identical to the input. Recompute and reconciliation also send decisions, including user notes, to the API. Masking covers emails, phone numbers and URLs only: names, prices, addresses and business details can remain, and the UI says so.
- The API key stays on the server. Request bodies are size-limited before parsing, `/api/*` is rate-limited per IP, and CORS is restricted to configured origins.
- Client text is wrapped in `<UNTRUSTED_CLIENT_MESSAGE>` delimiters for the AI. The model can only return candidate decisions in a fixed schema; it cannot set flags or send anything, and every candidate passes the gate.
- These steps reduce risk; they do not remove it. Drafts need human review before they are sent.
- Dependency audit: Next.js was upgraded from 15.1.6 to 15.5.31 to fix critical advisories (including remote code execution in the React flight protocol). `npm audit` still reports a PostCSS advisory in the copy bundled inside Next.js's build tooling. It only processes this project's own CSS at build time and is fixed in Next.js 16 (a major upgrade, planned separately).

## Accessibility

Status badges always pair colour with an icon and a text label. All controls are buttons, links or labelled form fields with visible focus rings. There is a skip link, the layout is responsive (the diff table becomes cards on small screens), smooth scrolling respects reduced-motion settings, and small text meets WCAG AA contrast. A full WCAG 2.2 AA audit with assistive technology is planned for Round 3.

---

## Round 2 review: what changed

Fixes from a full review of the Round 1 codebase:

**False confirmations and misclassifications (rule engine and gate)**
- A historical year ("our cafe opened in 2019") was confirmed as the launch date. Launch dates are now confirmed only for an explicit, future, unconditional date with a deadline cue. Past dates, dates without a year, month-only dates and relative timing ("next Friday") stay Unclear.
- "No figma yet" was confirmed as a design reference; "like [URL_1]" never matched because of a regex word-boundary bug.
- Any quote containing "no" could turn a deadline, budget or owner into a "Confirmed exclusion". Exclusions are now limited to scope features.
- "Our recipe book" was read as a booking request; "We need booking." was missed.
- "Please don't add a blog" was read as a blog request; "We'll provide all the text" did not confirm the text owner; "real-time room availability" was missed.
- A conditional exclusion showed the summary "Excluded: …" on an Unclear item.
- "can take" counted as conditional wording everywhere.

**Reply loop:** decision IDs could repeat across several reply rounds; a reply reopening a confirmed exclusion showed as "Still open" instead of "Changed".

**Overrides:** editing a decision did not re-rank the questions or update the dependency map. A user could confirm an item with no evidence, or upgrade an Unclear item using the client's original vague quote. User notes were shown in the brief as if they were client quotes.

**Privacy:** Indian-format phone numbers (`+91 98765 43210`, `9876543210`), including the one in the app's own masking sample, were not masked and would have been sent to the API.

**Robustness:** the 413 constant name breaks on some Starlette versions; there was no body-size check before parsing; malformed AI JSON could cause a 500; AI error messages included raw provider details; the rate limiter's memory grew without bound.

**Build and UI:** the production build failed without access to Google Fonts. The sticky "Original request" card covered the panel below it. The page scrolled itself down after analysis, hiding the Readiness Check. The mobile header covered a quarter of the screen. Small grey text failed contrast. Copying failed silently when the clipboard API was blocked.

**Added:** hosting & domain and revision-rounds decisions, the Not assessed list, `/api/recompute`, the evaluation script and dataset, regression tests, mocked Hybrid Mode tests, Vitest and Playwright suites, CI, and the Render Blueprint.

---

## AI assistance disclosure

The original project disclosed AI debugging assistance. OpenAI Codex assisted with this proposed update, including frontend implementation, agent logic, state handling, tests and documentation. The optional Hybrid Mode calls an external model chosen by whoever deploys it; no model is trained or fine-tuned. The team is responsible for reviewing every change and for the final submission.

Main open-source dependencies: FastAPI, Pydantic, Uvicorn, dateparser, httpx, Next.js, React, Tailwind CSS, lucide-react and Fontsource (Inter, Plus Jakarta Sans and JetBrains Mono, all under the SIL Open Font License). Check each project's licence before redistribution.
