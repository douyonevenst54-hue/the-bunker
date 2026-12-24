// Runs Prisma migrations at build time only for production or explicitly isolated previews.
import { spawnSync } from "node:child_process";
// Preview builds must not apply migrations to shared database credentials:
// only a preview whose database is confirmed isolated may migrate.
if (process.env.VERCEL === "1" && process.env.VERCEL_ENV !== "production" && process.env.BUNKER_ISOLATED_PREVIEW_DB !== "1") {
  console.log("[migrate] Non-production build without an isolated database: skipping migrations.");
  process.exit(0);
}
if (process.env.VERCEL_ENV === "preview" && process.env.VERCEL_GIT_COMMIT_REF === "fix/player-entry-retention" && process.env.BUNKER_ISOLATED_PREVIEW_DB === "1") {
  const audit = spawnSync(process.execPath, ["scripts/inspect-ongoing-testnet-payment.mjs", "--release-check"], { stdio: "inherit" });
  if (audit.status !== 0) process.exit(audit.status ?? 1);
}
const direct = process.env.DATABASE_URL_UNPOOLED || process.env.POSTGRES_URL_NON_POOLING || process.env.DATABASE_URL;
if (!direct) { console.log("[migrate] No DATABASE_URL set. Skipping migrations."); process.exit(0); }
const r = spawnSync("npx", ["prisma", "migrate", "deploy"], { stdio: "inherit", env: { ...process.env, DATABASE_URL: direct } });
process.exit(r.status ?? 1);
