# Testing & Verification Requirements

1. **Mandatory Verification Gates per Phase:**
   - TypeScript strict check: `npx.cmd tsc -b --force` (0 errors)
   - Automated unit/integration/UI-audit suite: `npm.cmd test` (`node scripts/run-tests.mjs` — all tests in `tests/workflowAndSecurity.test.ts` passing)
   - Production bundle build: `npm.cmd run build` (`tsc -b && vite build` succeeding)
2. **Whole-App Static Hygiene Audit (Test 22):** Enforces zero `<button>` elements missing `onClick`, zero `window.alert/confirm/prompt`, zero `href="#"`, zero root-relative `/...` asset paths, and zero Bengali Unicode characters in `.tsx`.
3. **Test Isolation:** Every store mutation test in `tests/workflowAndSecurity.test.ts` must snapshot and restore `beforeProject` (and preferences) inside a `finally` block.
4. **Browser Visual & Runtime Verification:** Start the Vite dev server (and Local Bridge where relevant), inspect each modified studio in a real browser, verify layout, Smart Asset Vault, AI Agent panel, console errors, and network requests. If Chrome DevTools remote debugging is disabled/unavailable in the environment, record the exact blocker honestly without fabricating browser verification.
5. **Truthful Classification:** In `docs/CREATOR_X_PROGRESS.md` and `docs/FINAL_IMPLEMENTATION_REPORT.md`, separate: (a) Fully working & verified, (b) Frontend awaiting backend integration, (c) Backend awaiting provider credentials/local services, (d) Simulated fixtures/fallbacks, and (e) Unimplemented features.
