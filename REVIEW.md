# BriefReady review and handoff

The starting point was the team's supplied briefready-main archive. The existing Next.js app already masked contact details, showed citations, supported manual overrides and exported Markdown. FastAPI already combined rules with optional AI proposals, verified quotes, ranked questions and reconciled replies. Keep those contributions separate from the changes below.

## Three changes to demonstrate

1. **Guided review.** The workspace shows the next action, with a CSS 3D stack linked to the selected step. Reduced motion disables the animation. On phones each decision groups its status, evidence and edit control together. Try “Build a modern website quickly.” Both “modern” and “quickly” should remain unclear. Check that no date was invented.
2. **Scope agent.** Load the café example, analyse it, inspect the booking quote and open Edit & Copy. Select a launch goal and draft a short message. The browser selects nonempty, unresolved questions. POST /api/plan receives categories, blocker flags, goal and mode. The optional model receives only categories, flags and goal. It must return a permutation of the question indices. FastAPI validates that order, moves critical items first and returns at most three indices. The browser inserts the existing wording and lets the user edit and copy. A missing key or invalid model answer uses goal-specific rules. A missing endpoint uses the current question order. This is a constrained ranking agent. It cannot send a message, change evidence or approve scope. The separate hybrid extraction path still sends approved text to the provider.
3. **Reliable revisions.** Rename the project and edit the payment exclusion. Apply the sample reply. Check five pages becoming three, the booking method and the updated title and exclusion. The browser compares the previous server output, local edits and fresh server output. Unchanged evidence retains edits and deletions. Changed evidence takes precedence. Custom items remain user notes. Recompute commits related outputs together after success. Replacing a reviewed request requires confirmation. No database or cross-session recovery is provided.

## Validation and limitations

Run the suites in README. The planner tests mock the model selection boundary, including invalid indices, duplicates and a rules-only check. Browser tests use the real local API with rules only. No live paid provider, real-user study, independent accuracy benchmark or production deployment is claimed. The synthetic development run covered 117 decisions in 12 requests with two status mismatches. A matching quote alone cannot prove that a summary is correct. Review all edits, unassessed phrases and personal data manually. The agent can only sort the current shortlist. An edited follow-up is temporary. Refreshing the page clears work.

For a usability check, ask a first-time user to process a vague request, find one quote, send nothing, copy three questions and apply a reply. With consent record time, misclicks, whether they spotted missing information and one improvement. Keep actual results separate from automated tests. Next priorities are held-out requests, keyboard and screen-reader review, and explicit conflict review for changed edits.

## Release

Deploy the FastAPI change first using the existing backend service. Check /health and POST /api/plan. Set LLM_API_KEY only on the server if using AI. The default model is gpt-4o-mini via an OpenAI-compatible endpoint. The planner has an eight-second HTTP timeout. Set ALLOWED_ORIGINS to include the exact approved preview and production origins. In Vercel use frontend as the root and NEXT_PUBLIC_API_URL for the backend origin. Rebuild after changing it. Run the café loop against the preview before merging. If necessary revert the frontend first. The added endpoint is independent of the existing API routes.

Disclose the supplied base, AI-assisted changes and external providers. Check the official build window and record actual contributor names and work from reviewed commits. This package contains no fabricated participant credits or development history.
