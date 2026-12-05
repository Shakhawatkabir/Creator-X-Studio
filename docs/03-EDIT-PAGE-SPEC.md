# Edit Page — DaVinci Resolve 21 Engineering Specification

## 1. Modular File Breakdown (`src/components/edit/`)
To prevent regressions and keep code clean and maintainable, the Edit Page is modularized into 5 focused files:

1. **`src/pages/EditPage.tsx`** — Main layout orchestrator, J/K/L multi-speed shuttle engine (`-4x,-2x,-1x,0,1x,2x,4x`), frame-stepping (`←`/`→`), edit-point jumping (`↑`/`↓`), `Ctrl+\` split at playhead, `Shift+Z` Zoom-to-Fit, Viewer Compositor (V1 + V2 Overlays + Transform + Crop + Composite Mode + Color Grade + Safe Area + On-Screen Transform Overlay).
2. **`src/components/edit/EditLeftPanel.tsx`** — Tabbed left browser:
   - **Media Pool**: Bins (`Master`, `Smart Bins`), scene thumbnails, Insert (`F9`) / Overwrite (`F10`) into timeline.
   - **Effects**: `Titles` (Center Title, Lower Third, Cinematic Intro), `Generators` (Solid Color, Gradient Backdrop — matching Resolve's `Generator - Solid Color`!), and `Video Transitions` (Hard Cut, Cross Dissolve, Dip to Black, Whip Pan).
   - **Index (Timeline Index — `Shift+3`)**: Chronological Edit Index table (`#`, Clip Name, Track, Start TC, End TC, Duration), Track Manager tab, and Markers tab.
   - **Sound Library**: Audio clips & quick add.
3. **`src/components/edit/EditInspector.tsx`** — Contextual Right Inspector:
   - When a **V1 Scene Clip** is selected: `Video` (`Transform` [Zoom X/Y linked, Pos X/Y, Rotation, Flip H/V], `Cropping` [L/R/T/B], `Composite` [Mode, Opacity], `Speed Change`), `Audio`, `Effects`, `Transition`, `Metadata`, `File`.
   - When a **V2 Overlay / Title / Generator** is selected: Dedicated `Title / Generator` Inspector (Text, Subtitle, Color Swatch, Background Color, Font Size, Position X/Y, Opacity, Composite Mode, Duration, Delete) — matching DaVinci Resolve's `Generator - Solid Color` inspector!
4. **`src/components/edit/EditTimeline.tsx`** — Multi-Track NLE Timeline (`V2`, `V1`, `A1`, `A2`, `A3`):
   - **Track Headers**: Per-track `Lock`, `Visibility (Eye)` for V1/V2, `Solo (S)` & `Mute (M)` + `2.0` badge for A1/A2/A3.
   - **Interactive Clip Manipulation**:
     - **Selection Mode (`A`)**: Click to select, drag right edge of V1/V2/Audio clips to trim duration, drag body of V2/Audio clips horizontally to move `startTimeSec` with optional magnetic snapping (`N`)!
     - **Trim Edit / Roll Mode (`T`)**: Dragging the shared edge between Clip N and Clip N+1 performs a **Roll Edit** (adjusts both adjacent clips while preserving total timeline length!).
     - **Blade Edit Mode (`B`)**: Clicking anywhere on a V1 clip slices it at that **exact clicked timestamp** (`leftSec` + `rightSec`)!
   - **Ruler**: Click/drag scrubbing, shaded `In/Out` range bar, clickable cyan Markers (`M`), red Resolve Playhead, magnetic snap indicator line.
5. **`src/components/edit/EditMixerPanel.tsx`** — Dockable Right-Side Live Audio Mixer (`Shift+5` / `Mixer` header toggle) displaying vertical faders & VU meters for `A1`, `A2`, `A3`, and `M1 Master` directly inside the Edit Page.

## 2. Cross-Page Contracts (Zero-Regression Guarantees)
- Editing a V1 clip's duration, order, transform, crop, or colorTag writes directly to `useStudioStore` → immediately reflected in **Storyboard**, **Color**, **Asset Library**, and **Deliver**.
- Adding/editing a V2 Overlay/Title/Generator writes to `project.overlayClips[]` → rendered live in **Edit** AND burned into **Deliver** `.webm` video exports.
- Marking `IN (I)` / `OUT (O)` and Markers `(M)` syncs directly to **Deliver**.
