# Creator X Studio — System Architecture

## 1. High-Level Architecture
Creator X Studio is a **Dual-Mode (Web + Local Desktop Bridge)** AI-first video production studio modeled on **DaVinci Resolve Studio 21**.

```text
+-------------------------------------------------------------------------+
| MenuBar (Resolve 21 Desktop Menus + Help Search)                        |
+-------------------------------------------------------------------------+
| TopBar (Assets Toggle, Undo/Redo, Project Name, Live TC, Engine Mode)   |
+----------------+---------------------------------------+----------------+
| AssetLibrary   | Active Page Workspace (1..9)          | AI History     |
| (Resizable)    | (Internally Resizable Split Panes)    | (Resizable)    |
+----------------+---------------------------------------+----------------+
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
- **`project.mediaLibrary[]`**: Shared imported images, video, and audio available across all pages via `AssetLibraryBar`.
- **`uiPreferences`**: Startup Project Manager toggle, Neutral Gray Viewer background, Broadcast Safe Area guides, Subtitle regions, AI Bar visibility.

## 3. Dual-Mode AI Engine Layer
- **Web Free Mode (Vercel / Browser):** Pollinations Flux & Text, Web Speech TTS, Procedural Web Audio SFX Synth, HTML5 Canvas + MediaRecorder WebM Video Renderer (`src/utils/videoRenderer.ts`).
- **Local PC Mode (`server/index.mjs` on `:4310`):** Bridges local **Ollama**, **ComfyUI** (Flux, Wan 2.2, LTX-Video, HunyuanVideo), **Upscayl-NCNN Vulkan**, **LocalSoundsAPI** (Kokoro-82M, F5-TTS, ACE-Step, Stable Audio), and **FFmpeg**.
