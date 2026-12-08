# Workflow: Audit Project

1. Inspect workspace root, Git branch, staged/unstaged/untracked changes (`git status`, `git diff`), and commit history (`git log`) without discarding user work.
2. Verify `package.json` scripts/dependencies, `tsconfig*.json`, `vite.config.ts`, `vercel.json`, `electron/main.cjs`, `.env.example`, and `.env.local` key names (never print secret values).
3. Inspect `src/App.tsx`, `src/types/studio.ts`, `src/store/useStudioStore.ts`, `src/store/useWorkforceStore.ts`, all 9 page components (`src/pages/*.tsx`), `src/services/*.ts`, `src/utils/*.ts`, `api/ai/*.mjs`, and `server/index.mjs`.
4. Run baseline checks: `npx.cmd tsc -b --force`, `npm.cmd test`, and `npm.cmd run build`.
5. Document verified reality, 9-studio dependency map, gaps, and quality gates in `docs/CREATOR_X_AUDIT.md`, `docs/CREATOR_X_ARCHITECTURE.md`, `docs/CREATOR_X_DATA_FLOW.md`, `docs/CREATOR_X_IMPLEMENTATION_PLAN.md`, `docs/CREATOR_X_TEST_PLAN.md`, and `docs/CREATOR_X_PROGRESS.md`.
