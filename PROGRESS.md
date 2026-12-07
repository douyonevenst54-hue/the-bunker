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
