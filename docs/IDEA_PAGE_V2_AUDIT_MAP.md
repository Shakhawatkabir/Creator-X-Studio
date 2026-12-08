# Creator X Studio — Idea Page v2.0 Codebase Audit & Implementation Map

**Repository:** `https://github.com/Shakhawatkabir/Creator-X-Studio`  
**Active Branch / Commit:** `main` @ `9cf302f`  
**Audit Date:** 2026-12-08  

---

## 1. Architecture & Stack Baseline (Verified)

| Layer | Verified Implementation |
|---|---|
| **Framework & Language** | React `19.1.0`, TypeScript `5.8.3`, Vite `6.3.5`, Tailwind CSS `4.1.6` |
| **State & Persistence** | Zustand `5.0.4` (`src/store/useStudioStore.ts`, `src/store/useWorkforceStore.ts`) + browser `IndexedDB` (`src/utils/mediaDb.ts`) |
| **Desktop & Local Bridge** | Electron `45.6.1` (`electron/main.cjs`, `electron/preload.cjs`) + Node HTTP bridge (`server/index.mjs` on port `4310`) |
| **Test & Verification** | `node scripts/run-tests.mjs` (`esbuild` bundle -> Node `--test` runner, 24 passing tests in `tests/workflowAndSecurity.test.ts`), `tsc -b --force`, `vite build` |

---

## 2. Feature Audit Matrix

| Feature Area | Status | Existing Files / Services to Reuse | Gaps / Next Actions |
|---|---|---|---|
| **Global Shell & Navigation** | `working` | `src/App.tsx`, `TopBar.tsx`, `GlobalSyncVersionBar.tsx`, `BottomDock.tsx` | Keep untouched; integrates cleanly. |
| **Original Idea & AI Refinement** | `working` | `src/services/ideaLabEngine.ts`, `src/services/flowPipeline.ts`, `IdeaLabWorkspace.tsx` | Add explicit `ValueProvenance` (`user_provided`, `ai_suggested`, etc.) tags. |
| **Output Categories (Video/Image/Audio)** | `working` | `IdeaLabWorkspace.tsx`, `ideaLabEngine.ts` | Operational & non-destructive. |
| **Production Modes (AI / Live-Action / Hybrid)** | `missing` | `StudioProject` (`src/types/studio.ts`) | Add `productionMode` selector & mode-gated optional Production Planning without blocking AI mode. |
| **Screenplay Editor & Script Lock** | `partial` | `BrainstormPage.tsx` (`script` tab), `storyVersions` in `useStudioStore.ts` | Add `scriptDraftStatus`, immutable `scriptLocked` guard, and configurable revision metadata (`12A`/`12B`, revision label/color). |
| **Scene & Sequence Management** | `working` | `ProductionBlueprintWorkspace.tsx`, `StoryboardPage.tsx`, `useStudioStore.ts` | Stable UUID `SceneItem.id` preserved across reorders. |
| **Script Breakdown & Configurable Taxonomy** | `missing` | `ProductionBlueprintWorkspace.tsx`, `StudioProject` | Add configurable `BreakdownCategoryConfig[]` (add/rename/enable/disable) & scene-linked `ProductionElementItem[]` + department filter. |
| **Cast, Board, Image, Video Handoffs** | `working` | `useStudioStore.ts` (`syncMeta`, `outdatedStages`, `syncPipelineAcrossPages`, `syncIdeaLabToPipeline`), `promptInheritance.ts` | Maintain non-destructive downstream protection. |
| **Asset & Folder Explorer** | `working` | `IdeaAssetExplorer.tsx`, `useStudioStore.ts` (`ideaAssetFolders`, `ideaAssetDocuments`), `mediaDb.ts` | Operational with 9 default folders + custom folders + drag/drop. |
| **AI Workforce & Agent Sidebar** | `working` | `agentOrchestrator.ts` (19 specialists), `useWorkforceStore.ts`, `IdeaAgentSidebar.tsx` | Connected; runs are logged in `agentRunLogs`. |
| **Optional Live-Action Paperwork (Stripboard/DOOD/Call Sheet)** | `partial` | Mode-gated optional section in Idea Page | Keep optional and non-blocking for AI-only projects. |

---

## 3. Data Migration & Regression Risks

- **Zero Breaking Schema Changes:** All new fields (`productionMode`, `scriptDraftStatus`, `scriptLocked`, `breakdownCategories`, `productionElements`, `provenance`) are **optional** on `StudioProject` and `IdeaRequirementField` with safe defaults (`'ai'` mode, unlocked draft). Existing `.cxstudio` bundles and `localStorage` projects hydrate without migration loss.
- **Cross-Page Safety:** `Cast`, `Board`, `Image`, `Video`, `Edit`, `Color`, `Audio`, and `Deliver` pages are not altered destructively. Upstream changes from Idea continue setting `syncMeta.outdatedStages` cleanly without erasing downstream work.
- **Security & Secret Hygiene:** Zero `VITE_*` secrets; local keys remain runtime/bridge-scoped; Electron file-URL safety verified by Test 22.
