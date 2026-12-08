# Creator X Studio — End-to-End Data Flow & Dependency Contracts

## 1. Authoritative Pipeline Sequence

`01 IDEA -> 02 CAST -> 03 BOARD -> 04 IMAGE -> 05 VIDEO -> 06 EDIT -> 07 COLOR -> 08 AUDIO -> 09 EXPORT`

Users can jump backward to any studio at any time (`isStageLocked` returns `locked: false` with non-blocking `missingSteps` advisories in `src/services/approvalEngine.ts`). Downstream assets are **never silently deleted or overwritten** when upstream data changes.

---

## 2. Stage-by-Stage Input / Output Contracts

### 01 · Idea Studio (`BrainstormPage.tsx`) -> Central Store
- **Inputs:** User raw idea (`originalIdea`), uploaded documents/images/videos/audio (`ideaReferenceAttachments`, `ideaExtractor.ts`), template presets, `ProductionMode` (`ai` | `live-action` | `hybrid`).
- **Outputs Written to `StudioProject`:**
  - `originalIdea` (preserved untouched), `ideaNotes` (refined draft), `logline`, `genre`, `aspectRatio`, `fps`
  - `creativeBrief` (`CreativeBrief`)
  - `storyScript` + `scriptDraftStatus` + `scriptLocked` + `scriptRevisionLabel`
  - `storyVersions[]` (`StoryVersionItem`), `ideaBoard[]` (`IdeaBoardItem`), `ideaLab` (`IdeaLabWorkspaceState`)
  - `productionBlueprint` (`ProductionBlueprint`: `scenePlans[]`, `shotPlans[]`, `characterRequirements[]`, `environmentPlan[]`, `wardrobeDirection`, `audioPlan`, `technicalSettings`) + `blueprintVersions[]`
  - `breakdownCategories[]` & `productionElements[]`
  - Initial `characters[]`, `scenes[]`, `sceneAppearances[]` via `applyGeneratedPipeline` / `syncIdeaLabToPipeline`
- **Handoff to Cast (`02`):** Passes `characterRequirements[]`, `scenePlans[]`, `environmentPlan[]`, `wardrobeDirection`, and `creativeBrief.styleRef`.

### 02 · Cast Studio (`CharacterPage.tsx`) -> Central Store & Vault (`02_Cast`)
- **Inputs:** `productionBlueprint.characterRequirements[]`, `sceneAppearances[]`, user edits & uploaded portraits.
- **Outputs Written:**
  - `characters[]` (`CharacterProfile`: `CHAR-xx`, `version`, `lookHistory[]`, `seed`, `lockLevel`, `referenceImageUrl`/`referenceMediaId`, `turnaround` views, `outfitVariants[]`, `approvalStatus`)
  - `sceneAppearances[]` (`SceneAppearancePlan`: per-scene outfit, accessories, weather/damage continuity, props, blocking)
  - Optional `blueprintChangeRequests[]` back to Idea Studio (`Propose Camera Change`).
- **Upstream Mutation Rule (`useStudioStore.updateCharacter`):**
  - If an identity field changes (`name`, `role`, `age`, `appearance`, `outfit`, `visualPrompt`, `facialTraits`, `hairstyle`, `skinTone`, `bodyProportions`, `referenceImageUrl`, `referenceMediaId`) on a character already consumed by rendered shots:
    1. Snapshots prior look into `lookHistory[]` (`CharacterLookSnapshot`, max 20).
    2. Increments `character.version` (`v1 -> v2`).
    3. Marks unpinned referencing scenes `stale: true` (pinned shots in `pinnedCharacterVersions` remain unaffected).
- **Handoff to Board (`03`):** Approved character IDs, version stamps, primary/turnaround `mediaId`s, and `SceneAppearancePlan` outfits.

### 03 · Board Studio (`StoryboardPage.tsx`) -> Central Store & Vault (`03_Storyboards`)
- **Inputs:** `productionBlueprint.scenePlans[]`, `scenes[]`, `characters[]`, `sceneAppearances[]`.
- **Outputs Written:**
  - Ordered `scenes[]` (`SceneItem`: `SH-xx`, `sourceScenePlanId` -> `SCN-xx`, `shotType`, `cameraAngle`, `cameraMove`, `lensComposition`, `location`, `timeOfDay`, `lighting`, `props`, `durationSec`, `characterIds[]`, `dialogue`, `voiceoverText`, `sfxCues`, `musicMood`, `approvalStatus`).
  - Storyboard visual preview saved to `startFrame` + `frameVersions[]` + `mediaLibrary[]`.
- **Handoff to Image (`04`):** Selected or approved `SceneItem`s with inherited prompt context (`buildInheritedShotPrompt`).

### 04 · Image Studio (`ImageStudioPage.tsx`) -> Central Store & Vault (`04_Keyframes`)
- **Inputs:** `SceneItem` prompt + `characters[]` references (`upscaledMediaId || referenceMediaId || turnaround`) + scene `environmentRefMediaId`.
- **Outputs Written:**
  - `startFrame` (`imageUrl`, `mediaId`, `upscaledUrl`, `upscaledMediaId`)
  - `endFrame` (generated conditioned on `startFrame` with `role: 'start_frame'`)
  - `frameVersions[]` (non-destructive history up to 20 items)
  - `keyframesSignedOff` boolean
  - Stamps `characterVersionsUsed` via `characterVersionStamp(shot, characters)` on render.
- **Handoff to Video (`05`):** Approved paired `startFrame` + `endFrame`, `durationSec`, `cameraMove`, `characterVersionsUsed`.

### 05 · Video Studio (`VideoStudioPage.tsx`) -> Central Store & Vault (`05_Generated_Video`)
- **Inputs:** Paired `startFrame` + `endFrame` (`mediaId` resolved to data URL), motion prompt, `durationSec`, `fps`, `aspectRatio`.
- **Outputs Written:**
  - `videoUrl`, `videoMediaId`, `videoGenerationKind` (`'ai' | 'animatic'`)
  - `videoVersions[]` (up to 12 takes, recording `sourceStartUrl`/`sourceStartMediaId`, `sourceEndUrl`/`sourceEndMediaId`, `model`, `seed`, `durationSec`, `approved`)
  - Stage 05 `audioClips[]` (Voiceover, Music, SFX) and `optionalSkips` records.
- **Handoff to Edit (`06`):** Approved clips and metadata feed `V1` and `A1..An` automatically.

### 06 · Edit Studio (`EditPage.tsx` + `EditTimeline.tsx`) -> Central Store
- **Inputs:** `scenes[]` (`V1`), `overlayClips[]` (`V2..Vn`), `subtitles[]` (`ST1`), `audioClips[]` (`A1..An`), `markers[]`, `markInSec`/`markOutSec`, `trackStates`.
- **Time-Based Source of Truth:** All clips use numeric seconds (`durationSec`, `trimStartSec`, `trimEndSec`, `startTimeSec`), never DOM pixel coordinates.
- **Handoff to Color (`07`):** Timeline sequence order, `selectedSceneId`, `effects[]`, `keyframes[]`, `transform`, `crop`, `transition`.

### 07 · Color Studio (`ColorPage.tsx`) -> Central Store
- **Inputs:** `project.colorGrade` (timeline default) and per-clip `scene.colorGrade`, `colorStills[]`, `customLuts[]`.
- **Outputs Written:** Non-destructive `ColorGradeSettings` (`lift`, `gamma`, `gain`, `offset`, `wheelMode`, `curves`, `hueCurves`, `hsl*`, `powerWindow`, `nodeGraph[]`, `customLutName`, `bypass`).
- **Live Consumption (`colorFilter.ts`):** `EditPage`, `ColorPage`, `AudioPage` mini video sync monitor, `DeliverPage` preview, and `videoRenderer.ts` canvas export all consume `getEffectiveColorGrade` + `buildColorGradeFilter`.

### 08 · Audio Studio (`AudioPage.tsx`) -> Central Store & Vault (`06_Audio_Tracks`)
- **Inputs:** Stage 05 `audioClips[]`, recorded mic takes, uploaded MP3/WAV, synthesized SFX/music beds, `scenes[].voiceoverText`.
- **Outputs Written:** `audioClips[]` (`AudioClipItem`: `audioMediaId`, `waveformPeaks[]`, `volumeKeyframes[]`, `startTimeSec`, `durationSec`, `volume`, `fadeInSec`, `fadeOutSec`, `eq`, `dynamics`, `fairlightFx`, `versions[]`).
- **Handoff to Export (`09`):** `renderMasterAudioToWavBlob` & `prepareAudioBuffers` render active non-muted/soloed Fairlight tracks through the WebAudio DSP chain.

### 09 · Export Studio (`DeliverPage.tsx`) -> Deliverables & Vault (`07_Final_Exports`)
- **Inputs:** Selected render range (`Entire Timeline`, `In/Out Range`, `Selected Scene Only`), `scenes[]`, `overlayClips[]`, `subtitles[]`, `colorGrade`, `audioClips[]`, `burnIn`.
- **Current Output Flow:**
  - `videoRenderer.ts` renders WebM (`VP8/VP9` + muxed Fairlight audio) or `renderMasterAudioToWavBlob` renders 48kHz WAV.
  - When `localBridgeOnline` is true and format is `MP4` or `QuickTime`, `POST /api/render/transcode` runs local `ffmpeg`.
  - Metadata/interchange exporters generate `.cxstudio` ZIP, `.fcpxml`, `.edl`, `.cube`, `.srt`, `.csv`, `.md`, `.txt`, `.json`.
- **Planned Persistence Extension (Phase 12):** Persist `RenderJob[]`, `ExportPreset[]`, and `ExportAsset[]` inside `StudioProject` and surface exported master artifacts in `SmartAssetVault` -> `07_Final_Exports/{Drafts,Approved,Final}`.
