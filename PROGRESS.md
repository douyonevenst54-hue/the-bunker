# Progress

## 2026-12-07: audit + Pi reward double-payout fix

**Audit.** `npm ci`, `npm run lint` (`tsc --noEmit`) and `npm run build` (no `DATABASE_URL`, so migrations skip) all pass. `npm audit`: 1 critical, 6 high (on TODO). No secrets found in the tree or git history; `.pi-onboard.json` holds only public Pi app ids. Findings are in TODO.md.

**Built (TODO item 1).** `payRoom1Reward` in `lib/piPayout.ts` read the payout row, then created the Pi payment and sent on-chain without any lock. Two claims at the same time (double tap, two tabs, a retry while the first is still running) could both create a Pi payment and both send coins. A request that arrived while another was still sending also saw `status = "submitting"`, found nothing on chain yet and sent again.
- Each irreversible step now takes a lock with one conditional `updateMany` (`pending → creating` before creating the Pi payment, `created → submitting` before sending). A request that loses gets `{ status: "busy" }`, and the route returns 409 `payoutBusy` (the UI already shows "try again in a minute" for any non-OK response).
- A lock older than 5 minutes counts as a crashed request and can be taken over. 5 minutes is longer than the 180 s time bound on the transaction, so by then an old send has either landed or can never land. A taken-over send checks the chain by memo (`findSentTx`) before it resends, as before.
- If creating the Pi payment fails, the row goes back to `pending` so a retry can try again.
- `tests/e2e.mjs`: the "interrupted payout" test now seeds a real Pi payment id (a `submitting` row always has one). It checks that a fresh `submitting` row is not sent again (409) and that a stale one resumes and completes. A new test fires 5 concurrent claims and expects exactly one Pi payment, then a paid reward.

**Verification.**
- `npm run lint`: pass.
- `AUTH_SECRET=<placeholder> npm run build`: pass.
- `node --check tests/e2e.mjs`: pass.
- `tests/run-e2e.sh` was **not run**: it needs a Postgres server and `psql`, and none is available here. Run `DATABASE_URL=... ./tests/run-e2e.sh` against a throwaway database before merging.

**Open / notes.**
- Behavior change: after a send fails partway (for example a Horizon timeout), a retry now waits up to 5 minutes before it resends. Before, it checked the chain and could resend immediately. This is deliberate, because it is what makes a resend safe.
- Not fixed (it was already there): if a request crashes after Pi created the payment but before its id was saved, a retry after 5 minutes creates a new Pi payment. Pi's `incomplete_server_payments` endpoint could be used to recover the first one. **Question for the owner:** is that worth building before A2U rewards run on Mainnet, or will rewards stay Testnet-only?
- `next build` rewrites `tsconfig.json` (`jsx: react-jsx`, adds `.next/dev/types`). I reverted that here to keep this PR focused, and it is listed on the TODO under CI.

## 2026-12-08 — Pi payments: grant only verified, correctly priced, known products

**What changed.**
- `lib/pi.ts`: new `paidKind(p)` (the kind only if it is an own key of `PI_PRICES` and the amount equals its price; otherwise `null`, so `metadata: null`, `"gold"` or `"toString"` are refused) and `isVerifiedPayment(p)` (Pi reports `developer_approved` and `transaction_verified`, not cancelled, and a txid exists).
- `app/api/pi/payments/route.ts`: `markComplete` no longer defaults to `"supporter"`; it grants nothing unless both checks pass, and records the txid Pi verified. The supporter badge is only given for `kind === "supporter"`.
  - `complete`: 400 `bad_amount` for an unknown kind / wrong price; 409 `not_verified` when Pi hasn't verified the transaction or the client's txid isn't the payment's own transaction. Nothing is completed with Pi in those cases.
  - `recover`: a paid payment with an unknown kind / wrong price returns 400 and is left alone; a paid but not-yet-verified payment returns `state: "pending"` (not cancelled, not granted) for a later sign-in.
  - `approve` uses the same `paidKind` check.
- `tests/pi-mock.mjs`: `/__submit` simulates the Pioneer signing the transaction and Pi verifying it (or not). `tests/e2e.mjs`: existing flows submit a verified tx before `complete`; new checks cover no transaction, unverified transaction, mismatched txid, unknown/missing/prototype kinds, wrong price, and an unverified `recover`.

**Verification.**
- `npm ci`, `npm run lint` (`tsc --noEmit`): pass.
- `DATABASE_URL=postgresql://u@127.0.0.1:5433/bunker ./tests/run-e2e.sh` against a throwaway local Postgres 16 (runs `prisma migrate deploy`, `npm run build`, the Pi mock and `tests/e2e.mjs`): build passes, 213 checks, ALL PASSED. This also exercises PR #1's payout tests, which were not run yesterday.
- `next build` rewrote `tsconfig.json` again; reverted (still on the TODO under CI).

**Open questions for the owner.**
- A paid payment with an unknown kind or wrong price (for example if `PI_PASS_AMOUNT` changes between approval and completion) is now left incomplete on Pi, which can block that Pioneer from starting new payments until it is resolved. Should those be completed without a grant (and refunded by hand), or granted at the price that was approved?
- A `complete` that arrives before Pi has verified the transaction now gets 409 and the UI shows the generic error; the payment is finished at the next sign-in via `recover`. Should the client retry `complete` a few times instead?
