# UI Design System Rules

1. **Restrained Dark Graphite + Crimson Identity:**
   - Primary canvas/surfaces: `#08080A`, `#111113`, `#111115`, `#151518`, `#19191F`, `#1C1C1C` (`src/design/tokens.css`, `src/index.css`).
   - Hairline borders: `border-white/[0.06]` to `border-white/[0.12]` and `#292929`.
   - Primary accent: `#F04B5B` / `#EF4444` (crimson red) strictly for active selections, primary CTAs, focus rings, and critical states.
   - Semantic colors: Emerald (`#22C55E` / `#34D399`) strictly for verified completion/approval/sync; Amber (`#F59E0B`) for warnings/stale/review; Rose/Red (`#F87171` / `#EF4444`) for errors/destructive actions. Avoid decorative gradients or neon bloat.
2. **Professional Editing Ergonomics:** Support drag-and-drop, resizable panels (`ResizeHandle`), keyboard shortcuts (`1–9`, `Alt+1–9`, `Ctrl/Cmd+K`, `Ctrl/Cmd+Z`, `Space`), tooltips, search/filters, and honest loading/empty/error/retry states.
3. **Zero Dead or Fake Controls:** Every `<button>` in `.tsx` files must have a working `onClick` handler (enforced by Test 22 in `tests/workflowAndSecurity.test.ts`). Never ship placeholder buttons, synthetic math scopes, simulated trackers, or fake progress bars.
4. **Desktop & Electron Hygiene:** Never use `window.alert`, `window.confirm`, `window.prompt`, `href="#"`, root-relative `/...` asset paths (incompatible with Electron `file://`), or hardcoded Bengali Unicode (`\u0980-\u09FF`) inside `.tsx` UI source files.
