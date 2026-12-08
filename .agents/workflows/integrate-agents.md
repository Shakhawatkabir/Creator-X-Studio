# Workflow: Integrate Agents

1. Verify active agent definitions and skill mappings in `src/services/agentOrchestrator.ts`, `src/services/skillRegistry.ts`, `src/services/workforceRegistry.ts`, and `src/store/useWorkforceStore.ts`.
2. Unify studio command execution (`src/services/aiStudioActions.ts`) with the 4-level hierarchy (Director -> Manager -> Team Head -> Worker) and active `selectedSceneId` / `selectedCharacterId` / inspected asset context.
3. Wire `AICopilotDrawer.tsx` across all 9 pages with specialist identity, live task status, pause/cancel/on-off controls, structured approvals, and searchable activity history.
4. Enforce approval gates before overwriting approved Story, Cast, Keyframe, Video, Timeline, Color, Audio, or Export assets.
5. Verify via tests in `tests/workflowAndSecurity.test.ts` and browser inspection.
