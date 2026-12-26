# P0.1 regression baseline — December 25, 2026

## Read-only release inventory

- main and release/2026-12-25: identical at d1bf094228aedf621bfe3da07ace9f23b5a2666f.
- Before P0 changes, dev/hackathon-next was one commit ahead (POST_SUBMISSION_PLAN.md only; 8f995536b5863a431ee01b53a928bcff206347e6).
- Vercel production deployment dpl_EHSGnu7Kchtzf5X61hbPehyL5cuF: READY, main at d1bf094228aedf621bfe3da07ace9f23b5a2666f.
- Alias read-only checks: buildthebunker.com, pi.buildthebunker.com, play.buildthebunker.com resolve to that production deployment in Vercel. testnet.buildthebunker.com points to READY deployment dpl_28jFR8jFpkpPoNPjJx2XShMGckk3 (fix/player-entry-retention, same commit d1bf0942). This does not independently prove PiNet registration or wallet approval.
- Deployment config explicitly disables automatic Git deployments for dev/hackathon-next and release/2026-12-25. No alias, setting, deployment or database changed.
- Keep actual production deployment and prior READY rollback candidate recorded in Vercel before release; rollback is a separate owner-approved operation. Never automatically relink an alias to recover a failed preview.

## P0 changes

tests/preflight-local.mjs: preflight refuses missing explicit disposable opt-in, remote/non-disposable database URLs, conflicting unpooled URLs, remote test server/API endpoints, inherited payment/email credentials, hosted execution and local environment files. Errors omit connection strings and secret values. A loopback URL is not proof of isolation (a local tunnel could reach shared infrastructure); operator must verify the database is freshly created and not a tunnel.

tests/preflight-local.test.mjs: 21 checks (positive and refusal fixtures).

tests/run-e2e.sh: invokes the guard before any migration or build; pins local mock URLs; uses a fixed fixture auth secret; marks the verified-by-operator local DB as isolated for mock-wallet checks. The fake-payment flags in the existing test script are mock-only and must never be copied to deployment configuration.

## Acceptance evidence

| Check | Result |
|---|---|
| Release vs main compare, deployment and alias inventory | PASS (read-only) |
| Guard unit tests (Node v24) | 21/21 PASS |
| Guard module syntax | PASS |
| bash syntax of guarded runner | PASS |
| Runner with remote fixture URL and npx tripwire | PASS: exit 1 before npx invoked |
| Full TypeScript lint / build / DB-backed API suite | NOT RUN |
| Mobile and 3D/Lite browser regression | NOT RUN |
| Bilingual educational sign-off / safety audit | Separate P0.2 gate, not completed |

Direct checkout was unavailable due to certificate validation failure; the relevant source files were inspected through the GitHub connector. No PostgreSQL/psql executable was present in this workspace. No shared DB credentials were accessed, no actual migrations or payment calls executed, and no existing gameplay functionality changed. Full local/isolated regression remains required before implementation or release.

## Reproduce on an isolated development machine

Use a clean checkout of dev/hackathon-next, without .env files, secrets or database tunnels. Start an existing local PostgreSQL instance, create a fresh database named bunker_e2e_<unique_suffix> using a disposable restricted role, and use its loopback URL. No cloud production credentials. The exact database provisioning command depends on the operator's local PostgreSQL setup.

```bash
node --test tests/preflight-local.test.mjs
# After creating the fresh disposable local DB and installing dependencies:
# set DATABASE_URL to that fresh DB's loopback URL, never a remote URL.
export BUNKER_TEST_DISPOSABLE_DB=1
npm ci
npm run lint
UI_TESTS=1 bash tests/run-e2e.sh
```

For UI_TESTS, install the compatible Playwright/browser tooling in the local test environment; do not provision paid services. Run the baseline on the protected release snapshot in a separately isolated checkout/DB if a before/after comparison is needed. The original release runner lacks the new guard; use the development guard before any release-snapshot run.

## Next milestone

Review existing tests/ui-water-mobile.mjs: it already covers iPhone/Pixel quick play, touch targets, guided entry, draft resume, stages and completion; expand only missing coverage (first-time guest without wallet consent, EN/HT and 360px layout, blocked 3D context, return to persisted progress, no access bypass). app/page.tsx already exposes a quick start, 3D option, and returning-player readiness card. Room3DLoader already contains WebGL fallback and a render boundary. Avoid duplicating these existing features.

P1 should begin once a full disposable baseline is green and the safety review gate is assessed. Focus on placing the returning-player continuation action before the detailed readiness breakdown, validating keyboard/mobile UX, and preserving existing room entitlement, score, progress and wallet boundaries.
