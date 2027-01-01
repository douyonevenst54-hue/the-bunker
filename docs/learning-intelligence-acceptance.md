# Learning Intelligence acceptance gates

Development-only validation for the shared missed-decision practice, local learning memory and adaptive challenge features. This is not a clinical sign-off or a production release approval.

## Test commands
- `node tests/content-audit.cjs`: structural, scoring, language, practice, memory, adaptive and integrated lifecycle checks. Includes `tests/learning-integration.cjs`.
- `npm run lint`: TypeScript checks.
- `bash tests/run-e2e.sh`: isolated API, database and mocked-payment acceptance. Requires the disposable database preflight and local mock configuration in the script.
- `UI_TESTS=1 bash tests/run-e2e.sh`: additionally checks the full opt-in learning flow on a mobile browser, bilingual UI, storage deletion and existing gameplay suites.

## Acceptance conditions
- Every wrong decision is correctly classified, with safety-critical errors prioritized and the official score/pass status unchanged.
- Only signed-off exact versions enable ordinary practice and local memory. Adaptive challenges additionally require a previously passed, currently accessible room.
- Local memory is explicit opt-in, stores decision references only, rejects corrupted review state and remains local. Duplicate attempts and stale recall responses cannot progress a cycle.
- Scheduled recall intervals are sequential 1, 3 and 7 days; a wrong recall resets the sequence. Immediate and adaptive practice cannot alter the scheduled record.
- Adaptive sessions prioritize approved safety-sensitive and recurring decisions, avoid repeating a decision within the session, and never modify official attempts, rewards or learning memory.
- English/Haitian Creole explanations are drawn only from existing content; these tests do not validate clinical accuracy or establish educational effectiveness in real learners.
- CI browser and API acceptance must both succeed before considering release. An authorized human must approve relevant bilingual safety content and any production release separately.

No production data, live payment, wallet, deployment or main-branch operation is required for these checks.
