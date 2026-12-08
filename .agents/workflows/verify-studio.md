# Workflow: Verify Studio

1. Run TypeScript check: `npx.cmd tsc -b --force`.
2. Run test suite: `npm.cmd test` (`node scripts/run-tests.mjs`).
3. Run production build: `npm.cmd run build`.
4. Start dev server (`npm run dev`) and inspect modified studios in the browser (layout, Smart Asset Vault, AI Agent Panel, interactive controls, responsive sizing, console errors, and network calls).
5. Review `git status` to ensure `.env.local`, secrets, temporary files, and unintended binaries are not staged.
6. Log exact command outputs, pass counts, browser findings (or environment blockers), and remaining gaps in `docs/CREATOR_X_PROGRESS.md`.
