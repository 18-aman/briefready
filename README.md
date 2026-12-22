[![BriefReady — A request form or live reservations? Ask before you quote.](docs/story/film/cover.svg)](https://briefready-mocha-tau.vercel.app)

<div align="center">

**[Try BriefReady](https://briefready-mocha-tau.vercel.app)　 · 　[Watch the 18-second story](docs/story/briefready.gif)　 · 　[Run locally](#run-it-locally)　 · 　[See test results](#evaluation)**

</div>

**BriefReady** helps freelancers and small teams turn a client message into a brief they can edit, check and share. Every time the client replies, you can see what changed and what still needs an answer.

## One café, two messages

![01 — The message. Five pages. One big question. What happens when a guest clicks Book?](docs/story/film/1.svg)

> Hi, we need a modern five-page website for our cafe with a menu and a way to book tables. No online payments. Maybe add a loyalty programme later. We need it ASAP. My nephew can take photos.

A form can send the booking request to café staff. Live reservations need an availability calendar and a way to stop two people booking the same table. **Which one should you price?**

[Open the demo](https://briefready-mocha-tau.vercel.app), choose **Try an example** and keep **Rules only** on. Check the privacy preview before you click **Analyse Request**. The browser masks common emails, phone numbers and links. Remove any other sensitive details yourself.

<details>
<summary>See the original request and the privacy preview</summary>

![The fictional café message and editable masked text](docs/story/request.png)

</details>

![02 — The evidence. What did the owner agree to? A menu is in. Online payments are out.](docs/story/film/2.svg)

Select **Booking method**. BriefReady highlights “a way to book tables” in the original message. That phrase confirms the need for bookings but leaves the method open.

![Original request alongside the decision review with the booking phrase highlighted](docs/story/evidence.png)

| What the owner wrote | What goes into the brief |
| --- | --- |
| “five-page website” | **Confirmed** · Five pages in the first draft. |
| “No online payments.” | **Excluded** · Leave checkout out of the estimate. |
| “Maybe add a loyalty programme later.” | **Unclear** · Keep it as a possible future request. |
| No instructions for final approval | **Missing** · Ask how the owner will sign off. |

![03 — The follow-up. Three questions before a quote. Booking method, launch date and sign-off.](docs/story/film/3.svg)

In **Edit & Copy**, choose **Prepare an estimate** and click **Draft follow-up**. The scope agent selects up to three open questions. Here’s a shorter version you could send.

> Hi! Should customers send a request or book a free slot directly?<br>
> What would you like to check before approving the site?<br>
> Which date should it go live?

**Copy Brief** gives you the checklist. **Copy Questions** gives you the question list. You choose what to share.

<details>
<summary>See the scope agent and editable brief</summary>

![The scope agent ranks the questions beside the draft checklist](docs/story/questions.png)

</details>

![04 — The reply. Five pages become three. A request form is enough. Approval is still open.](docs/story/film/4.svg)

> Actually, make it three pages. A simple booking request form is enough. Launch by 20 January 2027.

Open **Reply Loop**, select **Load Sample Reply**, then **Reconcile Reply**. The original five-page request stays in the history.

![Before and after comparison of the revised page count, booking method, deadline and open decisions](docs/story/reply.png)

**The next message is much simpler.** “Who will check the finished site, and what should work before you approve it?”

The example is fictional. Screenshots show the local rules-only build. The [hosted API](https://briefready-api-n1ry.onrender.com/health) may need a moment to wake up. Copy your work before refreshing the page.

---

## How it works

```mermaid
flowchart TD
    A["Preview in the browser"] --> B["FastAPI analysis"]
    B --> C["Rules"]
    B -->|Opt in| D["AI proposals"]
    C --> E["Check evidence"]
    D --> E
    E --> F["Review decisions and edit brief"]
    F --> G["Prioritise open questions"]
    G --> H["Review and copy manually"]
    H -->|Paste a reply| I["Compare decisions and keep history"]
    I --> F
```

- [Verification](backend/verification_gate.py) checks quotes against the message. A matching quote still needs human interpretation.
- [Scope agent](backend/scope_agent.py) ranks existing topics. In AI mode the ranking request contains topic categories, critical flags and the goal. The separate extraction step can send approved text to the provider. Invalid rankings fall back to rules.
- [Reply comparison](backend/reply_diff.py) records earlier decisions. The [browser merge](frontend/src/lib/merge.ts) retains local edits where the underlying evidence and generated wording are unchanged.
- [Review notes](REVIEW.md) cover the demo, limitations, testing plan and rollout. Copy the brief before refreshing because this workspace is temporary.

<details>
<summary><strong>Round 1 commitments and the code behind them</strong></summary>


| Commitment | What it does | Code |
| --- | --- | --- |
| **Verified citations (No-Assumption Gate)** | Every quote must appear verbatim in the message. Conditional wording ("maybe", "later") can never be Confirmed. Explicit rejections ("no online payments") become Confirmed exclusions. AI suggestions with invented quotes are dropped. | [`backend/verification_gate.py`](backend/verification_gate.py) |
| **Client reply loop** | Paste a reply and get a Before / After table (Changed, Resolved, Still open). Earlier values and quotes are kept in each decision's history. A reply that reopens a settled decision is shown as Changed, never resolved silently. | [`backend/reply_diff.py`](backend/reply_diff.py), [`ReplyStep.tsx`](frontend/src/components/ReplyStep.tsx) |
| **Works without AI** | Rules-Only Mode covers a fixed checklist. Sentences no decision covers are listed as **Not assessed**, so nothing is silently ignored. If the AI provider fails, analysis falls back to rules and says so. | [`backend/rule_engine.py`](backend/rule_engine.py), [`decision_engine.py`](backend/decision_engine.py) |

Supporting features from the plan: Readiness Check, Decision Dependency Map, question ranking (critical blockers first, then topic impact × openness), browser-side masking with a preview, and manual overrides that are labelled as user notes.

---

</details>

<details>
<summary>Repository layout</summary>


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

</details>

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

## Developer reference

<details>
<summary><strong>Environment variables, API routes and deployment</strong></summary>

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

</details>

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

<details>
<summary><strong>Round 2 development notes and fixes</strong></summary>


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

</details>

## AI assistance disclosure

The original project disclosed AI debugging assistance. OpenAI Codex assisted with the project, including frontend implementation, agent logic, state handling, tests, documentation and the animated illustrations. The optional Hybrid Mode calls an external model chosen by whoever deploys it; no model is trained or fine-tuned. The team is responsible for reviewing every change and for the final submission.

Main open-source dependencies: FastAPI, Pydantic, Uvicorn, dateparser, httpx, Next.js, React, Tailwind CSS, lucide-react and Fontsource (Inter, Plus Jakarta Sans and JetBrains Mono, all under the SIL Open Font License). Check each project's licence before redistribution.

The café illustrations use lettering from Space Grotesk, DM Sans and Fraunces. The main story stays readable with reduced motion enabled.
