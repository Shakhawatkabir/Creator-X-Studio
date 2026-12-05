# Creator X Studio — Complete Pages & Modules Map (v2.0 Pro)

| # | Page / Module | File(s) | Core Capabilities |
|---|---|---|---|
| **0** | **Project Manager** | `src/components/layout/ProjectManagerModal.tsx` | Resolve 21 startup screen, Local/Network/Cloud tabs, create/switch/duplicate/delete/import/export projects |
| **1** | **Brainstorm** | `src/pages/BrainstormPage.tsx`, `src/services/flowPipeline.ts` | Google Flow-style 1-click Auto-Build Full Pipeline (Script + Cast + Multi-Scene Storyboard + Audio) + AI Creative Director chat |
| **2** | **Storyboard** | `src/pages/StoryboardPage.tsx` | Multi-scene Grid, Director Split, and Shot List Table views; multi-select Batch Frame Generation; CSV & Prompt exports |
| **3** | **Characters** | `src/pages/CharacterPage.tsx` | Character Bible, consistency seeds, portrait generation/upload, Upscayl 4x, **4-Angle Consistency Turnaround Sheet** (Front/Side/3-4/Expressions), Scene linking |
| **4** | **Images** | `src/pages/ImageStudioPage.tsx` | Scene-by-scene Start (A) & End (B) frames, Cast prompt injection, local image upload, Upscayl 4x Before/After slider |
| **5** | **Video** | `src/pages/VideoStudioPage.tsx` | Scene motion animation (Start→End WebM clip generation with IndexedDB persistence, local MP4/WebM upload, Batch All + ComfyUI selector) |
| **6** | **Edit** | `src/pages/EditPage.tsx` + `src/components/edit/*` | Full DaVinci Resolve 21 NLE: Media Pool, Effects (Titles/Generators/Transitions/ST1 Auto-Captions), Index, Sound Library, Dual/Single Viewer, **Keyframe Animation (`◆`)**, **ST1 Subtitle Track** (Reels/Cinema styles), **Drag & Drop**, **Right-Click Context Menus** (`Alt+C`/`Alt+V` Copy/Paste Attributes), V2+V1+A1-A3 Direct-Manipulation Timeline with **Live Audio Waveforms** |
| **7** | **Color** | `src/pages/ColorPage.tsx`, `src/utils/lutCube.ts` | Gallery Stills, **Per-Clip vs Timeline Grading**, **Real `.cube` 3D LUT Import & Export**, **Interactive RGB Curves**, Wipe Compare, Serial Nodes, 4-Way Wheels, HSL Qualifier, RGB Parade Scopes, `Ctrl+D` Bypass |
| **8** | **Fairlight Audio** | `src/pages/AudioPage.tsx`, `src/utils/audioTools.ts` | **Live Mic VO Recording**, **Downloadable WAV TTS** (Kokoro / Built-in Windows SAPI), **Exportable WAV Procedural SFX Synth**, **1-Click Auto-Duck Music**, Live Waveform Strips & Real-Time VU Meters |
| **9** | **Deliver** | `src/pages/DeliverPage.tsx`, `src/utils/videoRenderer.ts`, `src/utils/exporters.ts` | **Audio-Muxed WebM Video Renderer** (video clips + transforms + keyframes + crop + per-clip grade + V2 + ST1 captions + Fairlight audio), **Local FFmpeg MP4/H.264/ProRes Transcode**, **DaVinci Resolve `.fcpxml`**, **CMX 3600 `.edl`**, **`.cube` 3D LUT**, plus 7 asset exporters |

## Shared Core Engines & Desktop/Local Bridge
- `src/utils/mediaDb.ts` — Persistent browser **IndexedDB Media Vault** (`creator-x-media-db`) with automatic boot hydration so large uploaded/recorded files survive refresh
- `src/utils/keyframes.ts` — Smooth Hermite keyframe interpolation for Transform & Audio Auto-Ducking
- `src/utils/lutCube.ts` — Adobe/DaVinci `.cube` 3D LUT generator (17³) & parser
- `src/utils/audioTools.ts` — PCM 16-bit WAV encoder, offline SFX synthesizer, waveform peak extractor, Auto-Duck keyframe builder
- `server/index.mjs` — Local AI Bridge (`:4310`): Ollama LLM + **ComfyUI API txt2img Workflow** + Upscayl-NCNN Vulkan + **Kokoro/Windows SAPI WAV TTS** + **FFmpeg MP4/H.265/ProRes Transcoder**
- `electron/main.cjs` & `Launch-Creator-X-Studio.bat` — Native Desktop App wrapper & 1-click Windows Launcher
