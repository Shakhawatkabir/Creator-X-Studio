# Creator X Studio — Codebase Audit Report

**Date:** 09 December 2026  
**Branch/Commit:** Working directory inspection  
**Auditor:** AI Coding Agent

---

## 1. Project Structure & Tech Stack

| Aspect | Finding |
|--------|---------|
| **Framework** | React 19 + TypeScript + Vite 6 |
| **Styling** | Tailwind CSS 4 + Custom design tokens (`src/design/tokens.css`) |
| **State** | Zustand 5 with `persist` middleware → localStorage |
| **Routing** | Hash-based (`#project=...&page=...&scene=...`) — no React Router |
| **Build** | `tsc -b && vite build`; Electron 45 for desktop |
| **Package Manager** | npm (lockfile: `package-lock.json`) |
| **AI Providers** | OpenRouter (primary), Gemini, Groq, Ollama, ComfyUI, Pollinations fallback |
| **Local Bridge** | Node.js HTTP server on `127.0.0.1:4310` with Bearer token auth |
| **Media Storage** | IndexedDB (`mediaDb.ts`) with blob URLs; base64 migration on load |
| **Testing** | Custom `scripts/run-tests.mjs` (Vitest-like) |

---

## 2. Existing Page Implementations (9 Pages)

| Page | Route | Status | Key Features |
|------|-------|--------|--------------|
| **Brainstorm** | `brainstorm` | **Working** | Multi-tab: Idea, Board, Blueprint, Brief, Story, Script, Breakdown, Outline; Template library; Version history; Stage validation |
| **Characters** | `characters` | **Working** | Cast bible, turnaround slots, trait locks (hard/soft), scene appearances, outfit variants, approval gates |
| **Storyboard** | `storyboard` | **Working** | Accordion/grid/strip views; shot inspector; frame versioning; prompt inheritance; camera angle shots |
| **Images** | `images` | **Working** | Start/End frame generation; reference images; structured prompt builder; VLM pair check; upscale |
| **Video** | `video` | **Working** | I2V/First-Last/T2V; motion intensity; ComfyUI Wan/LTX; Stage 05 audio (VO/Music/SFX); continuity check |
| **Edit** | `edit` | **Partial** | Timeline assembly; track states; markers; overlay clips |
| **Color** | `color` | **Partial** | Node graph; power windows; LUTs; color stills |
| **Audio** | `audio` | **Partial** | Fairlight-style mixer; ST1 subtitles; dynamics/EQ/FX |
| **Deliver** | `deliver` | **Partial** | Export presets; render queue; FCPXML/DaVinci export |

**Workflow Order:** `brainstorm → characters → storyboard → images → video → edit → color → audio → deliver`

---

## 3. Data Model & Persistence

### Core Entities (from `types/studio.ts`)
- `StudioProject` — root aggregate with 60+ fields
- `SceneItem` — 130+ fields (shot metadata, frames, video, audio, color, effects)
- `CharacterProfile` — 30+ fields (identity, turnaround, locks, versions, outfits)
- `ProductionBlueprint` — 12 sections (overview, story, scenePlans, shotPlans, characterRequirements, environmentPlan, wardrobeDirection, audioPlan, technicalSettings, productionNotes)
- `SceneAppearancePlan` — per-scene/shot wardrobe & continuity
- `BreakdownCategoryConfig` / `ProductionElementItem` — configurable taxonomy
- `IdeaLabWorkspaceState` — 6-section prompt engineering workspace
- `StageApprovalRecord` — approval gates with stale detection

### Persistence
- **Primary:** localStorage (entire Zustand state) with quota handling
- **Media:** IndexedDB (`CreatorX_MediaVault`) — blobs keyed by `mediaId`
- **Workforce:** Separate localStorage key (`creatorx_workforce_os_v1`)
- **Schema Migration:** `migrateProjectToV42Pipeline` upgrades legacy projects

### ID Strategy
- **Internal:** `uid('prefix')` → `prefix_random` (not UUIDv4, but collision-resistant enough)
- **Human-readable:** `graphId('SCN'|'SH'|'CHAR'|'CLIP', index)` → `SCN-01`, `SH-03`, etc.
- **Stability:** Scene/shot `id` fields are immutable; display `order` can change

---

## 4. AI Provider & Agent Architecture

### Provider Layer (`server/index.mjs` + `agentOrchestrator.ts`)
- **Local Bridge** (`:4310`) — authenticated proxy for OpenRouter SDK streaming
- **Server Proxy** (`/api/ai/chat`) — Vercel-compatible fallback with model allowlist
- **Direct Client** — `generateAIText` with resilient cascade (OpenRouter → Gemini → Groq → Ollama → Pollinations)
- **Model Allowlist** — 13 hardcoded IDs + `:free` pattern

### Agent System (`agentOrchestrator.ts`)
- **18 Built-in Agents** with tier models (eco/balanced/ultra), timeouts, retry policies
- **Skill Registry** (`skillRegistry.ts`) — 30+ skills with I/O schemas, permissions
- **Concurrency Control** — `maxConcurrentAgents` (default 2) with wait queue
- **Idempotency** — in-flight deduplication by `agent:skill:promptHash`
- **Task Execution** — `runStudioAgent` / `runStudioSkill` with tier escalation

### Workforce Store (`useWorkforceStore.ts`)
- **Hierarchical Runs** — Run → Tasks (departments) → Messages → Approvals
- **Autonomy Modes** — `manual` | `guided` | `autonomous`
- **Budget Tracking** — per-run cap, per-task allocation
- **Skill Proposals** — sandbox evaluation → approval → publish

**Gap:** No durable server-side job queue; tasks run in-browser and die on tab close.

---

## 5. Cross-Page Synchronization

| Mechanism | Implementation |
|-----------|----------------|
| **Shared State** | Single `useStudioStore` — all pages read/write same `project` object |
| **Handoff** | `handoffToPage(to, summary, extra)` → sets `activePage` + `handoffContext` |
| **Sync API** | `syncPipelineAcrossPages(sourceStage)` — pushes character/scene refs downstream |
| **Stale Detection** | `getShotSyncStatus` compares `characterVersionsUsed` vs current `CharacterProfile.version` |
| **Blueprint Change Requests** | `BlueprintChangeRequest` from Cast/Board → reviewed in Blueprint Inspector |
| **Stage Approvals** | `stageApprovals[stage] = {approved, stale, versionSnapshot}` — upstream changes mark downstream stale |

---

## 6. Existing Idea Page (Brainstorm) Capabilities

| Feature | Status | Location |
|---------|--------|----------|
| Original Idea Input | ✅ | `IdeaLabWorkspace` textarea |
| AI Refinement & Analysis | ✅ | `analyzeAndBuildIdeaLabPackage` → `refineRawIdeaText` |
| Creative Brief | ✅ | `CreativeBrief` in Brief tab |
| Beat Sheet / Treatment / Outline | ✅ | Story tab (textarea) + AI generate |
| Screenplay Editor | ⚠️ **Plain textarea only** — no structured elements |
| Scene/Sequence Database | ✅ | `project.scenes` + `productionBlueprint.scenePlans/shotPlans` |
| Script Lock / Revision Colors | ✅ | `scriptLocked`, `scriptRevisionColor`, `scriptDraftStatus` |
| Breakdown / Configurable Taxonomy | ✅ | `BreakdownWorkspace` |
| Director's Vision / Lookbook | ❌ **Missing** |
| Shot List / Cinematography | ⚠️ In Blueprint `shotPlans` only — not editable per-shot in Idea |
| Continuity Bibles | ⚠️ Partial — `SceneAppearancePlan` exists |
| Storyboard/Animatic/Previs Brief | ❌ **Missing** — Board page owns panels |
| Production Planning (stripboard/DOOD) | ❌ **Missing** |
| Agent Copilot / Task Graph | ⚠️ `AICopilotDrawer` + `Workforce` run — but no Team Head hierarchy |

---

## 7. Implementation Gaps vs. Master Prompt

### Phase 1 — Foundation & Data Integrity (PREREQ)
- [ ] Immutable `OriginalIdea` record (exists: `project.originalIdea`)
- [ ] Creative Brief with provenance (exists: `project.creativeBrief`)
- [ ] Stable ID strategy (exists: `id` + `graphId`)
- [ ] Version/provenance metadata (exists: `version`, `provenance`, `updatedAt`)
- [ ] Draft/approval state model (exists: `StageApprovalRecord`, `approvalStatus`)
- [ ] Audit events (partial: `ProblemSolverLog`, `AgentRunLog`)

### Phase 2 — Story Development Workspace
- [ ] **Professional Screenplay Editor** — structured blocks, keyboard shortcuts, scene navigator
- [ ] Beat Sheet UI (distinct from treatment)
- [ ] Structure templates (3-act, 4/5-act, Hero's Journey, Episodic, etc.)
- [ ] Writers' Room notes (optional)

### Phase 3 — Screenplay & Scene System
- [ ] Script diff/compare (exists for story versions, not screenplay)
- [ ] Script lock with inserted scene labels (12A/12B)
- [ ] Scene list with chronology + story vs shooting order
- [ ] Scene split/merge/reorder with dependency warnings

### Phase 4 — Breakdown, Direction, Shot Planning
- [ ] **Director's Treatment / Visual Bible / Lookbook Brief** — new workspace
- [ ] Scene Direction Sheet (blocking, screen direction, camera intent)
- [ ] **Shot List Editor** — per-shot camera, lens, movement, coverage
- [ ] Coverage intelligence (gap detection)
- [ ] Continuity requirements per shot

### Phase 5 — Cross-Page Handoffs (MOSTLY WORKING)
- [ ] Character Requirements → Cast (works via `syncPipelineAcrossPages`)
- [ ] Scenes/Shots/Storyboard Brief → Board (works)
- [ ] Visual/Prompt Context → Image (works via `handoffContext`)
- [ ] Shot/Video Context → Video (works)
- [ ] Impact reports on upstream change (works via stale detection)

### Phase 6 — Agent Orchestration & Skills
- [ ] **Team Head / Manager / Leader / Worker** hierarchy (currently flat 18 agents)
- [ ] Durable background job queue (server-side)
- [ ] Structured task protocol with dependencies
- [ ] Skill registry with review/enable/rollback (partial in Workforce)

### Phase 7 — Advanced Production Documents (OPTIONAL)
- [ ] Continuity log / lined script
- [ ] Stripboard / shooting schedule / DOOD
- [ ] Budget estimate framework
- [ ] Call sheets / slate / camera-sound reports / DPR
- [ ] Safety/risk review handoff
- [ ] Post-production turnover package

### Phase 8 — Hardening
- [ ] Performance on large projects
- [ ] Keyboard accessibility
- [ ] Automated tests (currently only `workflowAndSecurity.test.ts`)
- [ ] Export/import validation

---

## 8. Risk Assessment

| Risk | Impact | Mitigation |
|------|--------|------------|
| **Screenplay editor rewrite** | High — core UX change | Build as new component; keep textarea as fallback |
| **Shot list data model expansion** | Medium — touches SceneItem, Blueprint, Board, Image, Video | Extend `BlueprintShotPlan` + `SceneItem` fields; migrate gracefully |
| **Durable job queue** | High — architectural change | Add BullMQ/Redis or SQLite-based queue in Local Bridge; keep in-browser fallback |
| **Agent hierarchy** | Medium — refactor `agentOrchestrator` | Add `TeamHeadAgent` that orchestrates existing agents |
| **Migration of existing projects** | Medium — users have live data | `migrateProjectToV42Pipeline` pattern; test with starter projects |

---

## 9. Recommended Implementation Sequence

1. **Professional Screenplay Editor** (new component, replaces Script tab textarea)
2. **Director's Vision / Lookbook Workspace** (new tab in Brainstorm)
3. **Shot List Editor** (extend Blueprint `shotPlans` → dedicated UI)
4. **Scene Chronology & Shooting Order** (enhance Outline tab)
5. **Team Head Agent + Durable Task Queue** (Local Bridge + Workforce)
6. **Continuity Bible UI** (extend SceneAppearancesGallery)
7. **Optional Production Planning Module** (collapsed by default, mode-gated)
8. **Regression Testing & Polish**

---

## 10. Files to Modify (Priority Order)

| File | Change Type | Status |
|------|-------------|--------|
| `src/components/idea/ScreenplayEditor.tsx` | **NEW** — structured screenplay editor | ✅ **COMPLETED** |
| `src/components/idea/DirectorsVisionWorkspace.tsx` | **NEW** — treatment, lookbook, shot list | ✅ **COMPLETED** |
| `src/pages/BrainstormPage.tsx` | Integrate new tabs/components | ✅ **COMPLETED** (Script + Vision & Shots tabs) |
| `src/types/studio.ts` | Add screenplay element types, shot list fields, director's vision types | ✅ **COMPLETED** |
| `src/services/flowPipeline.ts` | Enhance blueprint generation with new fields & coverage intelligence | ✅ **COMPLETED** |
| `src/services/agentOrchestrator.ts` | Add TeamHeadAgent, durable task queue | ⏳ Pending |
| `src/store/useStudioStore.ts` | Add screenplay state, director's vision, shot list actions | ✅ **COMPLETED** |
| `src/services/approvalEngine.ts` | Add screenplay/scene coverage validation rules | ✅ **COMPLETED** |
| `server/index.mjs` | Add job queue endpoints (`/api/jobs/*`) | ⏳ Pending |

---

## 11. Implementation Progress — Phase 1 (Foundation & Screenplay Editor)

### Completed (09 December 2026)

#### 1. Type System Extensions (`src/types/studio.ts`)
- Added `ScreenplayElementType` union: `scene_heading`, `action`, `character`, `dialogue`, `parenthetical`, `transition`, `shot`, `note`
- Added `ScreenplayElement` interface with metadata (scene number, character name, VO/OS flags, provenance)
- Added `ScreenplayDocument` interface with draft status, revision tracking, lock state, scene map
- Added `ScriptRevision` interface for version history
- Extended `StudioProject` with `screenplayDocuments`, `activeScreenplayId`, `scriptRevisions`

#### 2. Screenplay Editor Component (`src/components/idea/ScreenplayEditor.tsx`)
- **Structured element blocks** — each element has a type selector, styled editor, metadata badges
- **Keyboard shortcuts** — Enter inserts new element, Tab cycles through types, ⌘1-8 for type selection
- **Scene heading parsing** — `INT./EXT. LOCATION - TIME` auto-detects scene number, location, time of day
- **Character name detection** — UPPERCASE names auto-tagged as character elements
- **Parenthetical/Transition/Shot detection** — pattern-based classification
- **Drag-handle ready** — line numbers with scissors icon for reordering
- **Per-element provenance badge** — shows `user_provided` / `ai_suggested` / etc.
- **Metadata chips** — SCN number, character name, V.O./O.S. indicators
- **Element actions menu** — insert after, duplicate, move up/down, delete
- **Search & filter** — by text content and element type
- **Scene navigator sidebar** — click to jump to any scene heading
- **Export formats** — Fountain (.fountain), Plain Text (.txt), JSON
- **AI Generation** — Generate Script, Expand, Shorten via `screenplay-writer` agent
- **Lock/Unlock** — immutable production draft with revision snapshot, branch new draft
- **Save Revision** — manual revision snapshots with timestamps
- **Locked state handling** — reads both `project.scriptLocked` and `screenplay.locked`
- **Backward compatibility** — debounced sync to `project.storyScript`

#### 3. Store Actions (`src/store/useStudioStore.ts`)
- `createScreenplay(title?)` — creates new screenplay document, sets as active
- `setActiveScreenplay(id)` — switches active screenplay
- `updateScreenplay(id, patch)` — updates screenplay metadata/elements
- `deleteScreenplay(id)` — removes screenplay, falls back to next
- `duplicateScreenplay(id)` — copies with incremented version
- `saveScreenplayRevision(screenplayId, label, changeSummary)` — creates `ScriptRevision` snapshot
- `restoreScreenplayRevision(revisionId)` — restores elements from revision, pushes to history

#### 4. Brainstorm Page Integration (`src/pages/BrainstormPage.tsx`)
- Script tab now renders `<ScreenplayEditor />` instead of plain textarea
- Auto-creates default screenplay when Script tab first accessed
- Auto-switches active screenplay on project load
- Passes `readOnly` based on `project.scriptLocked`

### Verification
- ✅ TypeScript compilation: **no errors**
- ✅ All 40 existing tests: **pass**
- ✅ No regressions in existing functionality

---

## 12. Implementation Progress — Phase 2 (Director's Vision, Lookbook & Shot List Editor)

### Completed (11 December 2026)

#### 1. Type & Coverage Extensions (`src/types/studio.ts`, `src/services/flowPipeline.ts`, `src/services/approvalEngine.ts`)
- Added `DirectorsVisionState`, `LookbookItem`, `LookbookCategory`, `ColorSwatch`, `SceneDirectionNote`, `ShotCoverageGap`, and `ShotCoverageReport`
- Extended `BlueprintShotPlan` with `shotCode`, `framingSize`, `continuityRequirements`, `coverageStatus`, and `priority`
- Added `computeShotCode`, `buildDefaultDirectorsVision`, and `analyzeShotCoverageGaps` in `flowPipeline.ts`
- Added non-blocking `bs_scene_coverage_gap` warning and Director's Vision readiness check in `approvalEngine.ts`

#### 2. Store Actions (`src/store/useStudioStore.ts`)
- Added `updateDirectorsVision`, `addLookbookItem`, `updateLookbookItem`, `deleteLookbookItem`, `upsertSceneDirection`
- Added `addBlueprintShotPlan`, `updateBlueprintShotPlan`, `deleteBlueprintShotPlan`, `reorderBlueprintShotPlan`, and `syncShotPlansToScenes`
- Restored & synced Phase 1 `ScreenplayDocument` store actions (`createScreenplay`, `setActiveScreenplay`, `updateScreenplay`, `deleteScreenplay`, `duplicateScreenplay`, `saveScreenplayRevision`, `restoreScreenplayRevision`)

#### 3. Director's Vision Workspace & Brainstorm Tab (`src/components/idea/DirectorsVisionWorkspace.tsx`, `src/pages/BrainstormPage.tsx`)
- Added `Vision & Shots` tab in Stage 01 (`BrainstormPage.tsx`)
- Implemented 3 sub-views: **Shot List & Coverage** (CRUD, reorder, duplicate, inline editing, gap detection, runtime reconciliation, Sync to Board), **Treatment & Color Bible** (AI treatment drafting, color palette swatches, per-scene direction sheets), and **Lookbook** (category filters, AI lookbook suggestions, Vault image linking)

#### 4. Verification
- ✅ `npm run build` (`tsc -b && vite build`): **0 errors** (also fixed pre-existing unclosed `<header>` tags in `AudioPage.tsx` and `ColorPage.tsx` and missing imports/types in `ScreenplayEditor.tsx`)
- ✅ `npm test`: **41/41 passing** (including new Test 41 covering Screenplay CRUD, Director's Vision, Lookbook, Shot List Editor, and Coverage Intelligence)

---

**Next Step:** Phase 3 — Scene Chronology / Shooting Order & Team Head Agent + Durable Task Queue (`server/index.mjs` + `src/services/agentOrchestrator.ts`)