import test from "node:test";
import assert from "node:assert/strict";
import { preflight } from "./preflight-local.mjs";

const safe = { BUNKER_TEST_DISPOSABLE_DB: "1", DATABASE_URL: "postgresql://fixture:fixture@127.0.0.1:5432/bunker_e2e_run1" };
const check = (overrides = {}, files = []) => preflight({ ...safe, ...overrides }, p => files.includes(p));
test("explicit disposable loopback DB accepted", () => assert.deepEqual(check(), []));
test("IPv6 loopback and public schema accepted", () => assert.deepEqual(check({ DATABASE_URL: "postgres://fixture@[::1]/bunker_e2e_x?schema=public" }), []));
for (const [name, changes] of [
  ["missing opt-in", { BUNKER_TEST_DISPOSABLE_DB: "" }],
  ["remote database", { DATABASE_URL: "postgres://fixture@database.example/bunker_e2e_run1" }],
  ["non-disposable database", { DATABASE_URL: "postgres://fixture@127.0.0.1/bunker" }],
  ["malformed URL", { DATABASE_URL: "not-a-url" }],
  ["override host query", { DATABASE_URL: safe.DATABASE_URL + "?host=database.example" }],
  ["duplicate schema", { DATABASE_URL: safe.DATABASE_URL + "?schema=public&schema=public" }],
  ["remote unpooled URL", { DATABASE_URL_UNPOOLED: "postgres://fixture@database.example/production" }],
  ["remote alternate URL", { POSTGRES_URL_NON_POOLING: "postgres://fixture@database.example/production" }],
  ["remote browser base", { BASE: "https://example.com" }],
  ["remote app URL", { APP_URL: "https://example.com" }],
  ["remote Pi API", { PI_API_BASE: "https://api.minepi.com" }],
  ["remote Studio API", { PI_APPSTUDIO_LOGIN_URL: "https://example.com" }],
  ["wallet seed", { PI_WALLET_SEED_TESTNET: "not-real-test-value" }],
  ["Pi secret", { PI_API_KEY: "not-real-test-value" }],
  ["Stripe secret", { STRIPE_SECRET_KEY: "not-real-test-value" }],
  ["email API secret", { RESEND_API_KEY: "not-real-test-value" }],
  ["hosted execution", { VERCEL: "1" }],
]) {
  test("rejects " + name, () => {
    const errors = check(changes);
    assert.ok(errors.length);
    assert.ok(!errors.join(" ").includes("not-real-test-value"));
  });
}
test("rejects dotenv and Prisma env files", () => assert.equal(check({}, [".env", ".env.production.local", "prisma/.env"]).length, 3));
test("same database alternate and local mocks accepted", () => assert.deepEqual(check({ DATABASE_URL_UNPOOLED: safe.DATABASE_URL, BASE: "http://localhost:3000", PI_API_BASE: "http://localhost:3999", PI_APPSTUDIO_LOGIN_URL: "http://localhost:3999/appstudio/login" }), []));
