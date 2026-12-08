# Workflow: Implement Phase

1. Confirm milestone scope, dependencies, and acceptance criteria in `docs/CREATOR_X_IMPLEMENTATION_PLAN.md`.
2. Verify Git working tree safety and create a Git checkpoint commit when safe and approved before starting the phase.
3. Inspect target files (`src/types/studio.ts`, `src/store/useStudioStore.ts`, relevant `src/services/*`, `src/pages/*`, `server/index.mjs`).
4. Implement changes reusing existing store/service/UI primitives, preserving non-destructive versioning, and avoiding duplicate sidebars or fake controls.
5. Add regression assertions to `tests/workflowAndSecurity.test.ts`.
6. Execute `/verify-studio` (`tsc -b --force`, `npm test`, `npm run build`, and browser verification) and record results in `docs/CREATOR_X_PROGRESS.md`.
