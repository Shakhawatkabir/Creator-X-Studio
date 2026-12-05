# Creator X Studio — Complete Pages & Modules Map

| # | Page / Module | File(s) | Core Capabilities |
|---|---|---|---|
| **0** | **Project Manager** | `src/components/layout/ProjectManagerModal.tsx` | Resolve 21 startup screen, Local/Network/Cloud tabs, create/switch/duplicate/delete/import/export projects |
| **1** | **Brainstorm** | `src/pages/BrainstormPage.tsx`, `src/services/flowPipeline.ts` | Google Flow-style 1-click Auto-Build Full Pipeline (Script + Cast + Multi-Scene Storyboard + Audio) + AI Creative Director chat |
| **2** | **Storyboard** | `src/pages/StoryboardPage.tsx` | Multi-scene Grid, Director Split, and Shot List Table views; multi-select Batch Frame Generation; CSV & Prompt exports |
| **3** | **Characters** | `src/pages/CharacterPage.tsx` | Character Bible, consistency seeds, portrait generation/upload, Upscayl 4x, Scene linking |
| **4** | **Images** | `src/pages/ImageStudioPage.tsx` | Scene-by-scene Start (A) & End (B) frames, Cast prompt injection, local image upload, Upscayl 4x Before/After slider |
| **5** | **Video** | `src/pages/VideoStudioPage.tsx` | Scene motion animation (Start→End WebM clip generation with native HTML5 player & individual clip download + Local ComfyUI selector) |
| **6** | **Edit** | `src/pages/EditPage.tsx` + `src/components/edit/*` | Full DaVinci Resolve 21 NLE: Media Pool, Effects (Titles/Generators/Transitions), Edit Index, Sound Library, Dual/Single Viewer, Transform/Crop/Composite/Speed Inspector, Inline Mixer, V2+V1+A1-A3 Drag/Trim/Roll/Blade Timeline |
| **7** | **Color** | `src/pages/ColorPage.tsx` | Gallery Stills, LUTs, Split-Screen Wipe Compare, Serial Node Graph, 4-Way Color Wheels (Lift/Gamma/Gain/Offset), HSL Qualifier, RGB Parade Scopes (`0–1023`), `Ctrl+D` Bypass |
| **8** | **Fairlight Audio** | `src/pages/AudioPage.tsx` | Voiceover TTS audition, Live Web Audio Procedural SFX Synth Library, AI Music generator, Vertical Mixing Console (`A1..An + M1 Master`) |
| **9** | **Deliver** | `src/pages/DeliverPage.tsx`, `src/utils/videoRenderer.ts` | Resolve 21 Render Settings (Video/Audio/File/AI Assets), Render Queue, real browser `.webm` rendering (Single / Individual / In-Out Range) + 7 individual asset exporters |

## Global Chrome & Shared Services
- `src/components/layout/MenuBar.tsx` — Resolve 21 Top Menu Bar + live Help command search
- `src/components/layout/TopBar.tsx` — Global Assets toggle, Undo/Redo, Synced Timecode, Engine switcher
- `src/components/layout/AssetLibraryBar.tsx` — Resizable Global Media Pool across all pages
- `src/components/layout/AIChatBar.tsx` + `AICopilotDrawer.tsx` + `src/services/aiStudioActions.ts` — Universal page-aware AI chat + live studio action execution
- `src/components/layout/ProjectSettingsModal.tsx` (`Shift+9`) & `SettingsModal.tsx` (`Ctrl+,` System/User Preferences + GPU detection)
- `src/components/ui/ResizeHandle.tsx` — Universal draggable split-pane divider (double-click to reset)
