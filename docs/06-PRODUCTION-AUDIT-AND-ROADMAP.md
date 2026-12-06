# Creator X Studio — Production Codebase Audit & Architecture Upgrade

## 1. Existing Capabilities (Verified & Preserved)
- **9-Workspace Studio Shell (`src/App.tsx`, `src/components/layout/BottomDock.tsx`, `TopBar.tsx`)**: Preserves exact workspace order (`01 Brainstorm`, `02 Storyboard`, `03 Characters`, `04 Images`, `05 Video & Sound`, `06 Edit`, `07 Color`, `08 Fairlight`, `09 Deliver`).
- **Post-Production Suite (Workspaces 06–09)**: Multi-track NLE timeline (`EditPage`), DaVinci Resolve-style Primaries/Qualifier/Scopes/LUTs (`ColorPage`), Web Audio Fairlight DSP mixer & loudness metering (`AudioPage`), and WebM/FFmpeg transcode render queue (`DeliverPage`).
- **IndexedDB Media Vault (`src/utils/mediaDb.ts`)**: Stores binary `Blob`s (`image/*`, `video/*`, `audio/*`) outside `localStorage` with ref-counted ObjectURL cleanup (`useResolvedMediaUrl.ts`).
- **Hardened Loopback Bridge (`server/index.mjs`)**: Bound to `127.0.0.1:4310`, exact-origin CORS allowlist, timing-safe Bearer session token authentication, request size caps, and DNS-verified SSRF protection.

## 2. Critical Gaps & Risks Identified in Audit
1. **P0 Credential Exposure Risk**: `.env.local` previously contained `VITE_OPENROUTER_API_KEY`, and `src/services/aiEngine.ts` read `import.meta.env.VITE_OPENROUTER_API_KEY`. Any `VITE_*` variable is bundled into client JS during `vite build`.
   - **Fix**: Remove all `VITE_*` provider keys; route web deployments through serverless `/api/ai/chat` (`api/ai/chat.mjs`) and local/desktop runs through `/api/ai/chat` on `server/index.mjs` using server-only `process.env.*`. Strip any user-typed keys from project exports and logs.
2. **Sequential Approval State Machine**: `ProductionStageBar` previously allowed jumping or approving even with critical missing requirements and lacked explicit `LOCKED -> READY -> VALIDATING -> BLOCKED -> NEEDS_REVIEW -> READY_FOR_APPROVAL -> APPROVED` transitions and upstream-change staleness propagation.
3. **Stage 05 Audio-Visual Completeness**: Stage 05 (`VideoStudioPage`) handled video clips only, lacking integrated scene Voiceover TTS, Music generation, Sound Effects synthesis, AV Sync Preview, and explicit optional-asset skip records.
4. **Agent & Skill Coverage**: `agentOrchestrator.ts` had 6 agents without a formal Skill Registry, Prompt Doctor diff workflow, or supervisory Master Problem Solver with least-privilege template agent creation.
5. **Portable Binary Packaging**: `.cxproj.json` exported JSON metadata without embedding IndexedDB binary media (`PNG` / `WebM` / `WAV`), meaning media blobs could not move across machines.
   - **Fix**: Implement pure-TypeScript PKZIP `.cxstudio` packaging (`src/utils/zipArchive.ts` + `src/utils/projectBundle.ts`) embedding all binary media inside the canonical 8-folder production hierarchy while preserving `.cxproj.json` import compatibility.
6. **Automated Test Coverage**: Repository had no automated unit/integration test suite (`npm test`).

## 3. Execution Architecture
- **Server-Side AI Proxy**: `api/ai/chat.mjs` (Vercel Serverless) + `server/index.mjs` (`/api/ai/chat`) + Vite dev proxy.
- **Registries & Engines**:
  - `src/services/skillRegistry.ts` (30 modular validated skills)
  - `src/services/agentRegistry.ts` (18 specialist agents + Master Problem Solver + least-privilege custom agent templates)
  - `src/services/approvalEngine.ts` (11-state sequential stage machine + RED/AMBER/GREEN/APPROVED validation + staleness propagation)
  - `src/services/promptDoctor.ts` (task-aware structured prompt builders, pre-flight validation, and Prompt Doctor diff repair)
  - `src/services/stageAudioEngine.ts` (real WAV Voiceover TTS, multi-oscillator Music synthesis, and scene SFX synthesis persisted to IndexedDB)
  - `src/utils/zipArchive.ts` & `src/utils/projectBundle.ts` (`.cxstudio` binary ZIP package export/import + legacy `.cxproj.json` support)
