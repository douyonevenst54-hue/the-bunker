// Mandatory guard before the disposable test runner migrates or starts a server.
// Never print connection strings, secrets, or environment file contents.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const localDatabase = (raw) => {
  try {
    const url = new URL(raw);
    return ["postgres:", "postgresql:"].includes(url.protocol)
      && ["127.0.0.1", "[::1]"].includes(url.hostname)
      && /^\/bunker_e2e_[a-z0-9_]+$/.test(url.pathname)
      && !url.hash
      && [...url.searchParams].every(([k, v]) => k === "schema" && v === "public")
      && url.searchParams.getAll("schema").length <= 1
      && !!url.username;
  } catch { return false; }
};

export function preflight(env, hasFile) {
  const errors = [];
  if (env.BUNKER_TEST_DISPOSABLE_DB !== "1") errors.push("Set BUNKER_TEST_DISPOSABLE_DB=1 only for a fresh disposable local database.");
  if (!localDatabase(env.DATABASE_URL)) errors.push("DATABASE_URL must target a loopback PostgreSQL database named bunker_e2e_<suffix>.");
  for (const name of ["DATABASE_URL_UNPOOLED", "POSTGRES_URL_NON_POOLING"]) {
    if (env[name] && env[name] !== env.DATABASE_URL) errors.push(name + " must be unset or exactly match the isolated DATABASE_URL.");
  }
  for (const name of ["BASE", "APP_URL"]) {
    if (env[name] && env[name] !== "http://localhost:3000") errors.push(name + " must be unset or the local test server.");
  }
  for (const name of ["PI_API_BASE", "PI_APPSTUDIO_LOGIN_URL"]) {
    const expected = name === "PI_API_BASE" ? "http://localhost:3999" : "http://localhost:3999/appstudio/login";
    if (env[name] && env[name] !== expected) errors.push(name + " must be unset or the local Pi mock.");
  }
  // The runner supplies mock credentials itself. An inherited real credential or
  // wallet seed is never needed, even if the mock would otherwise override it.
  for (const name of Object.keys(env)) {
    if (/^(PI_(API_KEY|WALLET_SEED)|STRIPE_(SECRET_KEY|WEBHOOK_SECRET|PRICE_)|RESEND_API_KEY)/.test(name) && env[name]) {
      errors.push("Unset inherited payment/email configuration: " + name);
    }
  }
  if (env.VERCEL || env.VERCEL_ENV) errors.push("Run locally, not in a hosted deployment environment.");
  for (const path of [".env", ".env.local", ".env.production", ".env.production.local", ".env.development", ".env.development.local", ".env.test", ".env.test.local", "prisma/.env"]) {
    if (hasFile(path)) errors.push("Use a clean checkout without environment file: " + path);
  }
  return errors;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const failures = preflight(process.env, existsSync);
  if (failures.length) {
    console.error("[test preflight] REFUSED\n" + failures.join("\n"));
    process.exitCode = 1;
  } else {
    console.log("[test preflight] PASS — explicit disposable loopback database; no inherited live payment configuration.");
  }
}
