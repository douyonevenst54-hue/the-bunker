#!/usr/bin/env bash
# Full local test: fresh Postgres DB, migrations, production build, server, end-to-end checks.
# Needs: a fresh local bunker_e2e_<suffix> PostgreSQL database and BUNKER_TEST_DISPOSABLE_DB=1.
# Run node --test tests/preflight-local.test.mjs before the E2E suite.
set -euo pipefail
cd "$(dirname "$0")/.."
node tests/preflight-local.mjs
# Never inherit a real authentication secret; all subsequent payment calls use the local mock.
export PI_API_BASE="http://localhost:3999"
export PI_APPSTUDIO_LOGIN_URL="http://localhost:3999/appstudio/login"
export APP_URL="http://localhost:3000"
export BUNKER_ISOLATED_PREVIEW_DB="1"
# 127.0.0.1 stands in for pi.buildthebunker.com (needed at build time too: next.config sets the framing headers)
export PI_HOSTS="pi.buildthebunker.com,127.0.0.1"
export AUTH_SECRET="test-secret-test-secret-test-secret-1234"

npx prisma migrate deploy
npm run build
# Bundle the room content so the test can build real answers.
npx -y esbuild@0.25 lib/rooms/index.ts --bundle --format=esm --platform=node --outfile=.test-build/rooms.mjs --log-level=warning
npx -y esbuild@0.25 lib/scenarios/index.ts --bundle --format=esm --platform=node --outfile=.test-build/scenarios.mjs --log-level=warning
npx -y esbuild@0.25 lib/survival/index.ts --bundle --format=esm --platform=node --outfile=.test-build/survival.mjs --log-level=warning

node tests/pi-mock.mjs > /tmp/pimock.log 2>&1 &
PI_VALIDATION_KEY=test-validation-key PI_VALIDATION_KEY_STUDIO=studio-validation-key PI_HOSTS=pi.buildthebunker.com,127.0.0.1,play.buildthebunker.com,thebunker-pi.vercel.app,testnet.buildthebunker.com PI_API_KEY_TESTNET=test-pi-key PI_API_KEY_APPSTUDIO=appstudio-key PI_API_BASE=http://localhost:3999 PI_APPSTUDIO_LOGIN_URL=http://localhost:3999/appstudio/login PI_API_KEY=test-pi-key PI_PAYMENTS_MAINNET=open PI_A2U_REWARD=all PI_A2U_FAKE_CHAIN=1 PAYWALL=on STRIPE_WEBHOOK_SECRET=whsec_test_bunker ADMIN_EMAILS=admin@example.com EMAIL_DEV_LOG=1 APP_URL=http://localhost:3000 RESEND_API_KEY= PORT=3000 npm start > /tmp/next.log 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null || true' EXIT
for i in $(seq 1 60); do curl -sf http://localhost:3000/ >/dev/null && break; sleep 1; done

STRIPE_WEBHOOK_SECRET=whsec_test_bunker node tests/e2e.mjs
if [ "${UI_TESTS:-0}" = "1" ]; then node tests/ui-water-mobile.mjs && node tests/ui-place.mjs && node tests/ui-resume.mjs && node tests/ui-scenario.mjs && node tests/ui-3d.mjs && node tests/ui-map.mjs; fi
