# Change Log & Zero-Regression Safety Checklist

## Safety Rules Before Any Update / Push
1. **Never break `useStudioStore` contracts**: All new fields added to `SceneItem`, `ColorGradeSettings`, or `StudioProject` MUST be optional (`?`) or have safe defaults so previously saved localStorage projects never crash on reload.
2. **Keep pages modular**: Large workspaces (especially Edit Page) must split sub-panels into `src/components/<page>/` instead of growing monolithic single files.
3. **Shared visual logic stays in `src/utils/`**: Color grading CSS/Canvas formulas live only in `src/utils/colorFilter.ts`, and video encoding lives only in `src/utils/videoRenderer.ts` so Edit, Color, Video, and Deliver never drift out of sync.
4. **Always run full verification before pushing**:
   - `npx.cmd tsc -b --force` (0 TypeScript errors)
   - `npm.cmd run build` (clean Vite production bundle for Vercel)

## Version History
- **v0.1**: Initial 9-page DaVinci Resolve-style scaffold + Local Bridge (`server/index.mjs`).
- **v0.2**: AI Flow Auto-Pipeline (`flowPipeline.ts`) + Multi-Scene Storyboard views.
- **v0.3**: DaVinci Resolve 21 Project Manager startup screen + Multi-project persistence + Vercel SPA config.
- **v0.4**: Real browser WebM Video Renderer (`videoRenderer.ts`) + Always-On Universal AI Chat Bar + Draggable `ResizeHandle` split panes + Machined Resolve 21 UI kit.
- **v0.5**: Global Resizable Asset Library Bar + 30-step Undo/Redo + Cross-page Resolve sync (In/Out, Markers, Nodes, Color Tags, Wipe Compare) + Desktop MenuBar + Project Settings (`Shift+9`) + System/User Preferences (`Ctrl+,`).
- **v0.6 (Current)**: Pro-grade modular DaVinci Resolve 21 Edit Page (`V2` Overlays/Titles/Generators, Drag-Edge Trim & Roll Edit, Exact-Position Blade Cut, `J/K/L` Multi-Speed Shuttle, Frame-Step, `Up/Down` Edit-Point Jump, `Shift+Z` Zoom-to-Fit, Timeline Index, Inline Mixer, Full Transform/Crop/Composite/Speed Inspector, On-Screen Transform Overlay) + `docs/` Architecture Archive.
