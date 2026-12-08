# Coding Standards

1. **Authoritative Stack:** React `^19.1.0`, TypeScript `~5.8.3`, Vite `^6.3.5`, Tailwind CSS `^4.1.6`, Zustand `^5.0.4`, Electron `^45.6.1`, `@openrouter/sdk` `^1.5.184`. Do not add new packages without verifying necessity against existing dependencies.
2. **Strict Type Safety:** All shared domain models belong in `src/types/studio.ts` (or dedicated service interfaces). Zero `tsc -b --force` errors allowed.
3. **Reuse Before Creating:** Check `src/services/` (`aiEngine.ts`, `aiStudioActions.ts`, `agentOrchestrator.ts`, `approvalEngine.ts`, `flowPipeline.ts`, `projectGraph.ts`, `promptInheritance.ts`, `promptDoctor.ts`, `stageAudioEngine.ts`, `upscaylEngine.ts`, `workforceRegistry.ts`) and `src/utils/` (`audioTools.ts`, `colorFilter.ts`, `exporters.ts`, `keyframes.ts`, `lutCube.ts`, `mediaDb.ts`, `projectBundle.ts`, `studioHelpers.ts`, `videoRenderer.ts`) before introducing new helpers.
4. **Honest Telemetry & Measurements:** Never invent consistency percentages, synthetic waveform/vectorscope curves, hardcoded loudness values, or simulated 100% progress. Compute metrics from real frames, audio buffers, store entities, or backend job telemetry — or display descriptive/unavailable states clearly.
5. **Windows PowerShell 5.1 Compatibility:** Use `;` and `$LASTEXITCODE` checks instead of `&&` or `||` when running verification commands.
