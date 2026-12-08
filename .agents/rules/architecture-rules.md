# Architecture Rules

1. **Single Shared Project Graph (`src/store/useStudioStore.ts`):** All nine studios (`brainstorm`, `characters`, `storyboard`, `images`, `video`, `edit`, `color`, `audio`, `deliver`) read and write one persisted Zustand store (`creator-x-studio-v3`). Never isolate studio state in disconnected React local state (including Render Queue / Export History / custom presets).
2. **Unified 3-Column Global Shell (`src/App.tsx`):**
   - **Left:** Collapsible/resizable `SmartAssetVault` (`src/components/layout/SmartAssetVault.tsx`) backed by live project state and IndexedDB metadata.
   - **Center:** Active studio workspace (`src/pages/*`) without redundant duplicate global asset explorers or duplicate AI agent sidebars.
   - **Right:** Collapsible/resizable contextual `AICopilotDrawer` (`src/components/layout/AICopilotDrawer.tsx`) showing the active studio's specialist agent (`AI Idea Agent` through `AI Delivery Agent`), running tasks, approvals, and activity feed.
3. **Deterministic Graph & Dependency Propagation (`src/services/projectGraph.ts`):** Maintain stable `SCN-xx`, `SH-xx`, `CHAR-xx`, `CLIP-xx` graph IDs, Cast look versioning (`version` + `lookHistory`), and non-destructive downstream staleness flags (`getShotSyncStatus`, `outdatedStages`) with **Auto-Sync** and **Keep vN** pin controls.
4. **Provider & Engine Adapter Boundary:** Route LLM, image, video, audio, upscaling, and rendering through dedicated adapters (`src/services/aiEngine.ts`, `src/services/stageAudioEngine.ts`, `src/services/upscaylEngine.ts`, `src/utils/videoRenderer.ts`, `server/index.mjs`, `api/ai/*`) rather than embedding raw provider HTTP code inside UI components.
5. **Dual Agent Architecture Separation:** Keep Antigravity's build-time engineering subagents separate from Creator X Studio's runtime production Multi-Agent Workforce (`src/services/workforceRegistry.ts`, `src/store/useWorkforceStore.ts`, `src/services/agentOrchestrator.ts`).
