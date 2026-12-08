# Creator X Studio — Master Test & Verification Plan

## 1. Automated Verification Suite (`npm.cmd test` -> `scripts/run-tests.mjs`)

`scripts/run-tests.mjs` bundles `tests/workflowAndSecurity.test.ts` with `esbuild` and runs `node --test`.

### Existing Verified Test Coverage (26 / 26 Passing at Baseline)
1. **Pipeline & Approval Engine (Tests 1–2, 6–8, 19, 21, 23–26):**
   - Non-blocking stage indicators (`isStageLocked`, `getMissingImportantSteps`), Stage 05 VO/skip validation, Idea refinement & `ProductionBlueprint` runtime reconciliation, Cast weather continuity & legacy v4.0 -> v4.2 migration, Resolve System/User preferences & snapshot rollback, BottomDock 3-LED traffic lights, Idea Board branching & exports, Idea Lab v2.0 production modes / `scriptLocked` / breakdown elements, Master Project Graph (`CHAR-xx`, `SH-xx`, `CLIP-xx`, `lookHistory`, `pinnedCharacterVersions`, `resyncShotCharacters`).
2. **Timeline & Post-Production Store (Tests 10–12, 16):**
   - Edit split/insert/V2 overlay/keyframes/transition, Project Settings persistence, blank new project guarantee, dynamic multi-track video/audio additions & layer moves.
3. **AI Agents, Skills, Upload & Local Tooling (Tests 3, 9, 13–15, 17–18, 20):**
   - 19-agent / 30-skill registry & Prompt Doctor, AI UI Control execution & `aiControlStatus`, Upscayl CLI argument sanitization, Unicode studio fonts, Idea upload extraction, 42-skill Workforce OS & sandbox evaluator, generation error formatting & Pollinations cooldown, splash/semver updater.
4. **Security & Whole-App Static UI Audit (Tests 4–5, 22):**
   - `.cxstudio` 8-folder ZIP round-trip stripping API keys, zero `VITE_*` secret usage, hardened Bridge/API endpoints, zero dead `<button>` elements missing `onClick`, zero `window.alert/confirm/prompt`, zero `href="#"`, zero root-relative `/...` asset paths, zero hardcoded Bengali Unicode in `.tsx`.

---

## 2. Planned Regression Tests to Add During Phases 02–14

- **Test 27 (Vault & Metadata):** Custom folder nesting (`SCN_xx/SH_xx`), folder/asset rename, move/copy, missing `mediaId` detection, and real export asset indexing.
- **Test 28 (Cast & Board Integrity):** 7 independent trait lock anchors, `Back View` slot persistence, shot prompt revision history, and scene CRUD ordering.
- **Test 29 (Image/Video Honest Validation & Player):** Non-synthetic continuity checklist (`validatePairedKeyframes` without fabricated percentage), video version retention, and clip extension metadata chaining.
- **Test 30 (Color/Audio Real Computation):** Pixel-sampled scope histograms (`ColorScopesCanvas` helper), per-node parameters, real PCM RMS/LUFS calculation in `audioTools.ts` (replacing hardcoded initial constants), and dynamic `A1–A7+` track creation.
- **Test 31 (Export Queue Persistence & QC):** `RenderJob`, `ExportPreset`, and `ExportAsset` persistence across store rehydration, gap/audio-clip QC diagnostics, and overwrite protection.
- **Test 32 (Unified Multi-Agent Command -> Workforce Integration):** Studio agent command creates structured `WorkforceTaskEnvelope`, respects approval gate before overwriting approved data, and updates `agentRunLogs`.

---

## 3. Master Acceptance Test Matrix (Part 22)

| Acceptance Test | Scope | Execution Method | Environment Notes |
|---|---|---|---|
| **Test 01 — Full Production Creation** | New project -> Idea -> Refine -> Approve -> Cast -> Board -> Image A/B -> Video -> Edit -> Color -> Audio -> Export | Automated state + Live Browser E2E | AI image/video/LLM requires OpenRouter/Gemini/Groq/HF key or Local Bridge (Ollama/ComfyUI); offline animatic/WAV/WebM fallback verifiable locally. |
| **Test 02 — Regeneration & Restore** | Keyframe variation -> approve new -> compare -> restore earlier version -> check downstream links | Unit/Store Test + Browser UI | Verifiable locally (`frameVersions`, `videoVersions`, `lookHistory`). |
| **Test 03 — Character Continuity** | Create character -> lock anchors -> render shot -> edit character -> verify `v1 -> v2` & downstream `Sync Update Available` -> `Keep v1` / `Auto-Sync` | Automated Test 26 + Browser UI | Verifiable locally without external keys. |
| **Test 04 — Agent Communication** | Ask Idea/studio agent -> structured task created -> orchestrator tracks stage -> user approves/rejects -> saved in history | Automated Test 32 + Browser UI | Task & approval flow local; LLM text generation requires configured key or fallback. |
| **Test 05 — Data Persistence** | Create project -> upload assets -> generate storyboard -> save versions -> reload browser -> reopen project | Browser + IndexedDB persistence test | Must verify across real page reload (`localStorage` + `IndexedDB`). |
| **Test 06 — Editing & Rendering** | Add clips -> reorder -> trim -> add audio -> apply grade -> export WebM/MP4 -> verify rendered output | Browser + `videoRenderer.ts` (+ Bridge FFmpeg if installed) | WebM/WAV browser render always available; MP4/MOV requires Bridge + FFmpeg in `PATH`. |
| **Test 07 — Failure Recovery** | Unavailable/rate-limited provider -> real `GenerationError` surfaced -> input preserved -> retry succeeds | Automated Test 18 + Browser network block test | Simulates offline/429 provider cleanly without faking success. |

---

## 4. Build & Browser Verification Commands (PowerShell 5.1)
```powershell
npx.cmd tsc -b --force; if ($LASTEXITCODE -eq 0) { npm.cmd test }; if ($LASTEXITCODE -eq 0) { npm.cmd run build }
```
- **Browser QA Checklist (per completed studio):** Start `npm run dev`, open `http://localhost:5173/`, test desktop (`1440x900`) and compact (`1024x768`) layouts, verify `SmartAssetVault` & `AICopilotDrawer` collapse/resize, inspect Console & Network tabs for 0 errors, capture screenshots to artifact directory.
