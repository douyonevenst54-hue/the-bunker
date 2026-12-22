// Runs Prisma migrations at build time only for production or explicitly isolated previews.
import { spawnSync } from "node:child_process";
if (process.env.VERCEL_ENV === "preview" && process.env.BUNKER_ISOLATED_PREVIEW_DB !== "1") {
  console.log("[migrate] Preview database isolation not confirmed; skipping migrations.");
  process.exit(0);
}
if (process.env.VERCEL_ENV === "preview" && process.env.VERCEL_GIT_COMMIT_REF === "fix/player-entry-retention" && process.env.BUNKER_ISOLATED_PREVIEW_DB === "1") {
  const audit = spawnSync(process.execPath, ["scripts/inspect-ongoing-testnet-payment.mjs", "--release-check"], { stdio: "inherit" });
  if (audit.status !== 0) process.exit(audit.status ?? 1);
  const reconcile = spawnSync(process.execPath, ["scripts/reconcile-ongoing-testnet-payment.mjs", "--execute", "026d098c579cb3a0088f2fd29ea8eeaede7eb205fe0201b4fa412119c0bcea44"], { stdio: "inherit" });
  if (reconcile.status !== 0) process.exit(reconcile.status ?? 1);
  const after = spawnSync(process.execPath, ["scripts/inspect-ongoing-testnet-payment.mjs", "--release-check"], { stdio: "inherit" });
  if (after.status !== 0) process.exit(after.status ?? 1);
}
const direct = process.env.DATABASE_URL_UNPOOLED || process.env.POSTGRES_URL_NON_POOLING || process.env.DATABASE_URL;
if (!direct) { console.log("[migrate] No DATABASE_URL set. Skipping migrations."); process.exit(0); }
const r = spawnSync("npx", ["prisma", "migrate", "deploy"], { stdio: "inherit", env: { ...process.env, DATABASE_URL: direct } });
process.exit(r.status ?? 1);
