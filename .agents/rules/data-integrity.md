# Data Integrity Rules

1. **Non-Destructive Versioning Everywhere:**
   - Preserve `storyVersions`, `blueprintVersions`, `referenceVersions`, `lookHistory`, `frameVersions`, `videoVersions`, `versions` (audio), and `pipelineSnapshots`.
   - Never overwrite `project.originalIdea` during AI refinement (`refineRawIdeaText`).
   - Never overwrite an existing master export without explicit user confirmation.
2. **Upstream-to-Downstream Dependency Tracking:**
   - Editing consumed entities (`CharacterProfile` look, `SceneItem` prompt/keyframes, `ProductionBlueprint`) increments versions and flags affected downstream entities/stages as `stale` or `outdated` (`projectGraph.ts`, `approvalEngine.ts`, `syncMeta`) without erasing approved downstream outputs.
   - Respect `pinnedCharacterVersions` so locked shots keep their chosen look (`Keep vN`) until explicitly synced (`resyncShotCharacters`).
3. **Script Lock & Approval Gates:**
   - When `project.scriptLocked` is `true`, block in-place screenplay mutation and require explicit draft branching (`unlockProjectScriptAsNewDraft()`).
   - Significant AI actions (story replacement, cast identity change, keyframe/video clip replacement, destructive timeline edits, color/mix overwrites) must flow through structured approvals rather than silent mutation.
4. **Honest Persistence Status:** Display `Synced` only when persistence actually succeeded (`saveState === 'saved'`), and surface `Saving...` or `Error` with retry and backup export recovery (`App.tsx`). Use time-based seconds (`startTimeSec`, `durationSec`, `trimStartSec`, `trimEndSec`) rather than pixel coordinates as timeline source of truth.
