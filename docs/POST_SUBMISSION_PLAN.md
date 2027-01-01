# THE BUNKER — Post-submission improvement design
**Date:** 2026-12-25 · **Status:** Design only; implementation and release gates below
**Development branch:** `dev/hackathon-next`
**Protected reference:** `release/2026-12-25` (existing release branch; do not assume it matches the live alias without a deployment audit)

## 1. Objective and operating boundaries

Improve the mobile learning experience and preparedness outcomes after Pi Next submission, while retaining the stable experience demonstrated to judges. The existing README lists six rooms, three emergency scenarios, bilingual content, guest and registered play, 3D/Lite modes, server-scored progress, and Pi-specific access. Do not redesign those working flows wholesale.

- Leave main, release/stable branches, submitted video, PiNet link, domain settings, production aliases, production database, and real payments unchanged.
- Existing `vercel.json` explicitly disables Git deployment for `dev/hackathon-next`; preserve this setting. No manual preview or production deployment without separate owner approval. Do not assume a preview database is isolated just because it is named preview.
- Mainnet wallet review is external. Six successful Testnet reward transfers to six recipient addresses were observed before submission; that does not prove a production purchase or six distinct humans. No live transaction or payment activation to prove this claim.
- No new paid services. No new dependency without necessity, compatibility, license and security review.
- Prioritize improving Room 1 and retention before adding new rooms, emergencies or monetization. Existing safety draft PR #5 stays subject to bilingual human review; do not bulk merge it. PR #6 is a separate Testnet payment recovery draft; review/replay in isolation before considering any adoption.

## 2. P0 — protect baseline, test infrastructure, and safety

### P0.1 Regression and release inventory
Record the actual live deployment commit and aliases read-only, then separately record `main`, `release/2026-12-25`, and `dev/hackathon-next` heads. Document rollback procedure without performing it. Establish a reproducible local baseline using a disposable PostgreSQL instance and mocked Pi API. Do not fetch or log secrets. Run lint, build, API regressions, and browser checks against sandbox fixtures only.

Repository evidence: `package.json` defines TypeScript lint and build; `tests/run-e2e.sh` runs migrations, build, API tests, and optional UI tests; `scripts/migrate-deploy.mjs` skips shared preview database migrations but build can migrate when a database URL is set. Never run the test script against a shared connection. Audit CI file inventory before relying on any workflow.

Acceptance: documented baseline and exact commit; no traced network call to real Pi/Stripe payment endpoints; no production migration; test failures reported with evidence rather than waived.

### P0.2 Education safety gate
Use an editorial register for each safety-critical instruction, question, answer, explanation and translation in all six rooms and the existing power outage, hurricane and flood levels. Record primary official source, date/version, applicability, proposed English and Haitian Creole, reviewer and approval status. Reconcile PR #5 item-by-item against current content and trusted guidance before implementation. Preserve server-side critical-error checks, answer keys and progress integrity. Treat education as practice, not certification; avoid implying a score guarantees real-world safety. Do not add new high-risk scenarios until review is complete.

Acceptance: every changed safety-critical item has explicit human approval in both languages, scoring regression passing, and no unintended bypasses. Review rejected or pending items separately.

## 3. P1 — frictionless player journey (first implementation milestone)

### UX concept
A returning player should see a directly actionable continuation card at the top; a first-time player should see one primary free learning action. Keep THE BUNKER's existing dark/gold visual identity, bilingual language switch, readiness profile, six-room floor map and existing eligibility policies.

**Home / first visit:** heading, succinct purpose, primary “Start Room 1” action, secondary “Lite mode” choice, language control. Pi sign-in is optional until an account-specific action needs it, subject to existing access rules. No wallet permission prompt during basic play.

**Home / return:** show next intended lesson, 0–100 learning score with context, current stage and one “Continue” action. Completed rooms remain replayable. Locked rooms explain prerequisites without misleading payment calls-to-action. No account identity change or entitlement change.

**Room 1 / 3D:** retain guided door entry, tool identification, placement, survival terminal and feedback. Improve touch target spacing, short visible next-step cue, inspect panel readable without scene labels overlaying, responsive camera controls, and a clear Lite fallback for WebGL failure/weak devices. Reuse the same content, scoring, unlock checks and persistence. Do not introduce an alternate bypass route.

**Recovery:** bounded loading, cancel/retry surfaces, resume after refreshing or switching modes, explicit save confirmation. If server write fails, show a recoverable error rather than falsely claiming progress was saved.

Likely integration: `app/page.tsx` already loads progress, rewards, readiness and language; `app/room/[id]/3d/page.tsx` already enforces room unlock and membership and loads `components/bunker3d/Room3DLoader`. Inspect existing 2D and 3D clients before altering. Prefer additive components and existing data structures.

Acceptance:
- 360x640, 390x844, 430x932, desktop; no horizontal scroll, overlay or inaccessible primary action; keyboard navigation and visible focus; meaningful labels and reduced-motion support.
- Goal: start Room 1 from home in at most two intentional taps without an unnecessary wallet request. Measure rather than assert improvement.
- Simulated slow network, consent cancel, reload, tab return, WebGL unavailable, touch/keyboard, EN/HT (long text) all behave safely.
- Progress survives reload/mode switch where existing persistence permits; correct score and room unlock; critical unsafe answer still blocks unlock; no premium bypass; no test or production wallet requests during guest flow.

## 4. P2 — learning effectiveness and accessibility

- Consistent instructional pattern: objective -> interaction -> immediate explanation -> retry -> summary/checklist.
- Add a short optional before/after knowledge check using approved content. Treat score as knowledge practice. Keep original scoring/unlocking and existing attempts intact; no surprise new requirement for previously passed rooms.
- Improve checklist usability and share controls; sharing remains opt-in, revocable and free from wallet identifiers or sensitive personal details.
- Expand consistent Lite/3D parity across all six rooms; audit screen reader support, contrast, text resizing, touch targets and bilingual terminology. Each lesson assesses knowledge rather than memorization alone.
- Review existing pregnancy/medical/food/water/energy advice with appropriate authoritative sources and expert sign-off; no unreviewed medical or emergency advice.

Acceptance: identical results for equivalent answers in Lite and 3D; correct/incorrect/critical reasons consistent in EN/HT; no accessibility blockers on the main flow; saved completion and retry regression; baseline versus new UX measured with volunteers.

## 5. P3 — learning funnel and privacy-preserving feedback

Use existing progress and event infrastructure first; confirm schema, data retention, and analytics access before adding events.
Proposed anonymous milestones: home_view, room1_start, mode_selected, door_entered, first_item_inspected, stage_completed, room1_completed, checklist_opened, next_room_started, recovery_shown. Define distinct session counts and denominators consistently, deduplicate retry events, and separate real pilot from fixtures. Do not collect free text, IP, wallet address, Pi UID, name, email, token or health data for these metrics. Avoid adding trackers or sending telemetry to third parties.

Metrics: Room 1 start rate = unique sessions with room1_start / eligible home sessions; completion rate = unique room1 completers / unique starters; median time to first item among valid starts; mode-switch recovery rate; next-room continuation rate among completers. Report sample size, observation window, EN/HT and device categories only when sufficient for privacy. Establish baseline before targets; proposed pilot goal +10 percentage points completion and reduced entry latency, not a promised result. No public analytics or personal leaderboard changes.

Acceptance: event whitelist, dedupe and consent tests; no wallet identifiers; operational dashboard uses aggregate counts only; existing historical metrics not reinterpreted as actual start events.

## 6. P4 — Pi identity and payment readiness (mock-only)

- Preserve separate App Studio, Developer Portal Testnet and Mainnet identities. User session identity must not be changed by a wallet-only token. Bounded errors and retry messaging in both languages. The current `app/api/pi/reward/route.ts` checks the token UID and wallet scope; keep this control.
- Reconcile outstanding Testnet payments only as a read-only diagnostic until explicitly approved; existing PR #6 addresses ongoing-payment recovery. Verify on mock chain and DB fixtures: duplicate/retried claims, pending and mismatched transactions, wrong recipient/network, expired/denied permissions, incorrect price, revoked session, interrupted complete, foreign app token. Never issue a real transaction in any development test.
- Provide honest disabled/pending states for Mainnet purchasing; no change to prices, paywall policy or gift caps. Validate server-side status and entitlements; fail closed on uncertain payment.
- Maintain a domain/identity inventory to verify the eventual approved URL when the owner supplies it; do not change the current public PiNet link or domain.

Acceptance: no real wallet seed/API key, no live money, no Mainnet enablement or cross-app identity fallback; mock U2A/A2U test evidence; payment settings unchanged.

## 7. Ordered delivery gates

| Phase | Scope | Evidence before advancing |
|---|---|---|
| P0 | Baseline + safety register | exact deployment/branch audit; disposable DB and mock-only baseline; human content review |
| P1 | Home, guided Room 1, resume + Lite fallback | mobile/browser regressions, identity and access regressions, bilingual review |
| P2 | Learning feedback and accessibility | approved content, score parity, accessibility and save tests |
| P3 | Funnel and privacy | event schema/consent/dedupe, measured pilot baseline |
| P4 | Payment readiness, mock only | replay/security evidence, no live calls; separate review of pending wallet status |
| Release | Owner review | explicit approval before preview/deploy, merge, domain, database or payments |

Definition of done: commit on development branch only, describe exact changed files, test commands/results, unresolved risks, and owner decision needed. Review all changes against the protected release; do not merge or deploy automatically. If the existing deployed version differs from the release reference, report discrepancy and pause integration.

## 8. Near-term proposed work

1. Validate baseline and identify the first-room UX components and regressions (P0).
2. Produce static home/Room 1 interaction prototypes, then implement small additive changes after baseline (P1).
3. Present an evidence-based comparison to the owner; keep production stable throughout.
