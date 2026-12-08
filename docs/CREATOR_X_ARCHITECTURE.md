# Creator X Studio — System Architecture & Dependency Map

## 1. Global Application Shell (`src/App.tsx`)

Creator X Studio uses one persistent three-column production shell across all nine studios (`brainstorm`, `characters`, `storyboard`, `images`, `video`, `edit`, `color`, `audio`, `deliver`), eliminating dashboard context-switching.

```text
+---------------------------------------------------------------------------------------------------+
| TopBar (`TopBar.tsx`): Menus (Creator X, File, Edit, Timeline, View, Color, Fairlight, Workspace) |
+---------------------------------------------------------------------------------------------------+
| GlobalSyncVersionBar (`GlobalSyncVersionBar.tsx`): Undo/Redo | Projects | Setup | Title | TC | Sync|
+---------------------------------------------------------------------------------------------------+
| HandoffBanner (`HandoffBanner.tsx`): Cross-Studio Arrival Context                                 |
+-----------------------+-----------------------------------------------+---------------------------+
| LEFT SIDEBAR          | CENTER WORKSPACE (`main`)                     | RIGHT SIDEBAR             |
| `SmartAssetVault`     | Active Studio (`src/pages/*.tsx` via lazy)    | `AICopilotDrawer`         |
| (220–360px,           |                                               | (260–420px,               |
|  collapsible)         | 01 Idea  -> 02 Cast -> 03 Board -> 04 Image   |  collapsible)             |
|                       | 05 Video -> 06 Edit -> 07 Color -> 08 Audio   | - Specialist Agent Header |
| 01_Ideas              | 09 Export                                     | - Agent Chat / Tasks /    |
| 02_Cast               |                                               |   Approvals / Activity    |
| 03_Storyboards        | [Target Architecture: Remove redundant page-  | - Quick Chips & Actions   |
| 04_Keyframes          |  internal asset/agent sidebars so only one    |                           |
| 05_Generated_Video    |  Vault and one AI Agent Panel exist on screen]|                           |
| 06_Audio_Tracks       |                                               |                           |
| 07_Final_Exports      |                                               |                           |
+-----------------------+-----------------------------------------------+---------------------------+
| Optional `AIChatBar` (hidden on `brainstorm` when `alwaysShowAiBar` is enabled)                   |
+---------------------------------------------------------------------------------------------------+
| BottomDock (`BottomDock.tsx`): Brand | 9 Studio Tabs w/ 3-LED Traffic Lights | AI | Agents | ⌘K |
+---------------------------------------------------------------------------------------------------+
```

### Target Architectural Consolidation (Shell Integrity)
- **Single Left Asset Explorer:** `SmartAssetVault` is the sole project asset explorer; page-internal `IdeaAssetExplorer` and redundant left media explorers in stages `01–05` should either mount focused stage selectors (e.g., Character Roster / Shot Strip) or delegate file/folder browsing to `SmartAssetVault`.
- **Single Right Agent Panel:** `AICopilotDrawer` is the sole contextual AI Agent Panel across all 9 pages (`AI Idea Agent` .. `AI Delivery Agent`), replacing duplicate per-page agent sidebars (`IdeaAgentSidebar`) and unifying `AIChatBar` directives with `useWorkforceStore`.

---

## 2. Shared Data & State Architecture

### 2.1 Primary Stores & Persistence Boundaries
| Store / Storage | File | Responsibility | Persistence Target |
|---|---|---|---|
| `useStudioStore` | `src/store/useStudioStore.ts` | Single source of truth for `projects[]`, active `project`, `selectedSceneId`, `selectedCharacterId`, `playheadSec`, 30-step `past`/`future` Undo/Redo, `generationTasks[]`, `aiControlStatus`, `agentRunLogs[]`, `engineSettings`, `systemPreferences`, `uiPreferences`, `saveState` | `localStorage` (`creator-x-studio-v3`, secrets stripped in `partialize`) |
| `useWorkforceStore` | `src/store/useWorkforceStore.ts` | Multi-agent `runs[]`, `tasks[]` (`WorkforceTaskEnvelope`), `messages[]` (`WorkforceMessage`), `approvals[]` (`WorkforceApprovalItem`), `events[]`, `skills[]` (42-skill catalogue + custom proposed skills), `autonomyMode`, `budgetCapUsd` | `localStorage` (`creatorx_workforce_os_v1`) |
| `mediaDb` | `src/utils/mediaDb.ts` | Binary `Blob` storage for images, rendered/uploaded videos, recorded/synthesized WAVs, and attachments, indexed by `mediaId` with ref-counted `ObjectURL` hydration (`useResolvedMediaUrl.ts`, `App.tsx`) | Browser IndexedDB (`creator-x-media-db` -> `media_blobs`) |

### 2.2 Master Project Graph & Dependency Mapping (`src/services/projectGraph.ts`)
- **Canonical Identifiers:**
  - Scene Plan: `SCN-01` .. `SCN-NN` (`sceneGraphId(project, shot)`)
  - Storyboard Shot: `SH-01` .. `SH-NN` (`shotGraphId(shot)`)
  - Cast Character: `CHAR-01` .. `CHAR-NN` (`characterGraphId(project, charId)`)
  - Video Clip: `CLIP-01` .. `CLIP-NN` (`clipGraphId(shot)`)
- **Non-Destructive Cross-Studio Dependencies:**

```text
+---------------+       +---------------+       +---------------+
|   01. IDEA    | ----> |   02. CAST    | ----> |   03. BOARD   |
| Production-   |       | Character-    |       | SceneItem     |
| Blueprint     |       | Profile       |       | (SH-xx)       |
| (SCN-xx,      |       | (CHAR-xx vN,  |       | characterIds, |
|  ShotPlans,   |       |  lookHistory, |       | visualPrompt, |
|  scriptLocked)|       |  wardrobe,    |       | camera/lens)  |
+---------------+       |  consistency) |       +---------------+
                        +-------+-------+               |
                                |                       v
                                |               +---------------+
                                +-------------> |  04. IMAGE    |
                                  version stamp | startFrame A  |
                                  & Outdated    | endFrame B    |
                                  detection     | frameVersions |
                                                +-------+-------+
                                                        |
                                                        v
+---------------+       +---------------+       +---------------+
|   07. COLOR   | <---- |   06. EDIT    | <---- |   05. VIDEO   |
| ColorGrade    |       | Timeline V1..n|       | CLIP-xx       |
| Nodes, Wheels |       | Overlays V2..n|       | videoUrl      |
| LUTs, Scopes  |       | Subtitles ST1 |       | videoVersions |
+-------+-------+       +---------------+       +---------------+
        |                                               |
        v                                               |
+---------------+       +---------------+               |
|   08. AUDIO   | <-------------------------------------+
| A1..An Tracks |
| Dialogue/VO/  |
| SFX/Music/DSP |
+-------+-------+
        |
        v
+---------------+
|  09. EXPORT   |
| Pre-Flight QC |
| RenderQueue   |
| ExportHistory |
| .cxstudio/.mp4|
+---------------+
```

---

## 3. Shared Components & Services Inventory

### 3.1 Cross-Studio UI Components (`src/components/`)
- `layout/TopBar.tsx`, `layout/GlobalSyncVersionBar.tsx`, `layout/BottomDock.tsx`, `layout/SmartAssetVault.tsx`, `layout/AICopilotDrawer.tsx`, `layout/CommandPaletteModal.tsx`, `layout/ProjectManagerModal.tsx`, `layout/ProjectSettingsModal.tsx`, `layout/SettingsModal.tsx`
- `ui/ResizeHandle.tsx`, `ui/CanvasViewport.tsx`, `ui/ShotSyncBadge.tsx`, `ui/MediaGalleryModal.tsx`, `ui/MediaLightboxModal.tsx`, `ui/GenerationErrorBanner.tsx`, `ui/HandoffBanner.tsx`, `ui/ProductionStageBar.tsx`, `ui/ErrorBoundary.tsx`, `ui/QuickOptionSelect.tsx`
- `workforce/AgentControlCenterModal.tsx`

### 3.2 Domain Services (`src/services/`) & Media Engines (`src/utils/`)
| Module | Role | Integration Boundary |
|---|---|---|
| `aiEngine.ts` | Unified LLM, Image, Video, Upscayl dispatch + `GenerationError` formatting + Pollinations 45s cooldown | Routes LLM via Local Bridge / `/api/ai/chat`; image/video via Bridge ComfyUI, HF, Pollinations, or Animatic fallback |
| `flowPipeline.ts` | Multilingual idea refiner (`refineRawIdeaText`), `ProductionBlueprint` generator (`generateFullFlowPipeline`), legacy migration | Consumed by Idea Lab, Workforce runs, and `approvalEngine.ts` |
| `approvalEngine.ts` | 11-state stage validation (`evaluateStageValidation`), non-blocking warnings, `evaluateAllDockTrafficLights`, v4.2 schema migrator | Drives `BottomDock` traffic LEDs and stage approval gates |
| `projectGraph.ts` | Deterministic graph IDs, character version stamps, `getShotSyncStatus` | Shared across `SmartAssetVault`, `CharacterPage`, `StoryboardPage`, `ImageStudioPage`, `VideoStudioPage`, `EditTimeline`, `DeliverPage`, `CommandPaletteModal` |
| `promptInheritance.ts` & `promptDoctor.ts` | Prompt merging across Idea + Cast + Environment + Shot, paired keyframe validation, 3-pass prompt repair | Used by Board, Cast, Image, Video |
| `agentOrchestrator.ts` & `skillRegistry.ts` | 19 `STUDIO_AGENTS`, 30 `STUDIO_SKILLS`, complexity routing (`eco`/`balanced`/`ultra`), Prompt Doctor / Master Problem Solver | Requires unification with `workforceRegistry.ts` (42 skills) & `useWorkforceStore.ts` |
| `stageAudioEngine.ts` & `audioTools.ts` | WAV TTS (Bridge Kokoro/SAPI or formant fallback), procedural SFX & underscore music, WebAudio Fairlight DSP chain, 48kHz WAV bounce | Used by Stage 05 Video & Sound, Stage 06 Edit, Stage 08 Audio, Stage 09 Deliver |
| `colorFilter.ts` & `lutCube.ts` | Unified CSS/Canvas filter equation & `.cube` 17³ LUT generator/parser | Shared across Edit, Color, Audio video monitor, Deliver |
| `videoRenderer.ts` | Multi-layer HTML5 Canvas + `AudioContext` + `MediaRecorder` WebM renderer (V1 video/frames, V2 overlays, ST1 subtitles, Burn-In, Fairlight audio muxing) | Used by Video (Animatic), Edit (Quick Export), Deliver |
| `exporters.ts` & `projectBundle.ts` & `zipArchive.ts` | `.cxstudio` 8-folder CRC-32 ZIP packaging, `.fcpxml`, `.edl`, `.cube`, `.srt`, `.csv`, `.md`, `.txt`, `.json` | Shared across TopBar, Command Palette, Idea, Cast, Board, Color, Deliver |

---

## 4. Backend & External Provider Architecture

```text
Browser / Electron Renderer (Zero VITE_* Secrets)
   │
   ├──► Vercel Serverless (`/api/ai/health`, `/api/ai/chat`)
   │       └─► @openrouter/sdk -> Gemini -> Groq -> Pollinations text fallback
   │
   └──► Local Node Bridge (`http://127.0.0.1:4310`, Bearer Session Token)
           ├─► Ollama (`OLLAMA_BASE_URL`, default 11434)
           ├─► OpenRouter SDK (`/api/ai/chat`, `/api/agent/run`)
           ├─► ComfyUI (`COMFYUI_BASE_URL`, default 8188): txt2img + img2img + Wan 2.1/LTX video
           ├─► Upscayl-NCNN (`upscayl-bin`): 2x/3x/4x Vulkan upscaling
           ├─► Local TTS: Kokoro (`127.0.0.1:8000`) / Windows SAPI WAV
           └─► FFmpeg CLI (`/api/render/transcode`): WebM -> MP4 (H.264/H.265) / MOV (ProRes 422 HQ)
```
