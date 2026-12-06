# Creator X Studio — System Architecture

## 1. High-Level Architecture
Creator X Studio is a **Dual-Mode (Web + Local Desktop Bridge)** AI-first video production studio modeled on **DaVinci Resolve Studio 21**.

```text
+-------------------------------------------------------------------------+
| Unified TopBar (Resolve 21 Menus + Undo/Redo + Live TC + Engine + AI)   |
+--------------------------------------------------------+----------------+
| Active Page Workspace (1..9)                           | AI History     |
| (Internally Resizable Split Panes + Edit Media Pool)   | (Resizable)    |
+--------------------------------------------------------+----------------+
| Always-On Universal AI Chat Bar (Page-Aware Commands + Voice Mic)       |
+-------------------------------------------------------------------------+
| BottomDock (Home Projects | 1..9 Workflow Pages | Engines Settings)     |
+-------------------------------------------------------------------------+
```

## 2. Single Source of Truth (`src/store/useStudioStore.ts`)
All cross-page state lives in ONE persisted Zustand store (`creator-x-studio-v3`) with a 30-step Undo/Redo history stack (`past[]`, `future[]`):
- **`projects[]` & `project`**: Multi-project database with instant switching.
- **`selectedSceneId`, `selectedCharacterId`, `playheadSec`**: Shared timeline & selection context across Edit, Color, Video, Images, Audio, Deliver, and Global Asset Library.
- **`project.scenes[]` (V1 Track)**: Ordered storyboard/video clips including Start/End frames, AI video URL, per-clip `transform` (zoomX/Y, posX/Y, rotation, flipH/V, opacity), `crop` (left/right/top/bottom), `compositeMode`, `speed`, `transition`, `colorTag`, `flagged`.
- **`project.overlayClips[]` (V2 Track)**: Titles, Lower-Thirds, Solid Color Generators, and Text Overlays rendered live in Edit Viewer and burned into Deliver WebM exports.
- **`project.audioClips[]` (A1/A2/A3 Tracks)**: Voiceover, Music, and SFX clips with `startTimeSec`, `durationSec`, `volume`, `muted`, `solo`.
- **`project.trackStates`**: Per-track Mute (`M`), Solo (`S`), Lock, and Visibility (`V2`, `V1`, `A1`, `A2`, `A3`).
- **`project.colorGrade` & `project.colorStills[]`**: Synced Lift/Gamma/Gain/Offset wheels, HSL Qualifier, Serial Nodes (`primary`, `lut`, `vignette`), and `bypass` consumed via `src/utils/colorFilter.ts`.
- **`project.markers[]`, `project.markInSec`, `project.markOutSec`**: Shared timeline markers and In/Out render range synced from Edit → Deliver.
- **`project.mediaLibrary[]`**: Shared imported images, video, and audio persisted in IndexedDB.
- **`uiPreferences`**: Startup Project Manager toggle, Neutral Gray Viewer background, Broadcast Safe Area guides, Subtitle regions, AI Bar visibility.

## 3. Dual-Mode AI & Production Architecture (v4.0)
- **Web Mode / Vercel Serverless (`api/ai/chat.mjs`, `api/ai/health.mjs`):** Zero client-side `VITE_*` secrets. AI reasoning/generation requests go through `/api/ai/chat` (and Local Bridge fallback/Vite proxy `/api/ai` in local development).
- **Hardened Local AI Bridge (`server/index.mjs` on `127.0.0.1:4310`):** Loopback-bound, exact-origin CORS allowlist, timing-safe `Bearer BRIDGE_SESSION_TOKEN` authentication, model allowlist, DNS-checked SSRF guard, ComfyUI/Ollama/FFmpeg/Upscayl/Windows SAPI TTS orchestration.
- **Sequential Approval State Machine (`src/services/approvalEngine.ts`):** 11 lifecycle states (`LOCKED | READY | QUEUED | GENERATING | VALIDATING | BLOCKED | NEEDS_REVIEW | READY_FOR_APPROVAL | APPROVED | REJECTED | FAILED`) across Workspaces 01–05 (`Brainstorm → Storyboard → Characters → Images → Video & Sound`) with explicit `APPROVE & CONTINUE` gating, upstream `STALE` invalidation, and `optionalSkips` recording. Workspaces 06–09 (`Edit`, `Color`, `Fairlight Audio`, `Deliver`) remain unrestricted.
- **18-Agent & 30-Skill System (`src/services/agentOrchestrator.ts`, `src/services/skillRegistry.ts`):** Specialist agent registry with complexity-based power scaling (`eco` / `balanced` / `ultra`), concurrency semaphore, in-flight idempotency, Prompt Doctor (`src/services/promptDoctor.ts`), and Master Problem Solver least-privilege specialist creation.
- **Native Portable `.cxstudio` ZIP Packaging (`src/utils/zipArchive.ts`, `src/utils/projectBundle.ts`):** 8-folder project hierarchy (`CreatorX_Project/01_BRAINSTORM/` through `08_PROJECT_HISTORY/`) packing binary IndexedDB PNG/WebM/WAV assets alongside CRC-32 verified manifests (zero credentials exported).
