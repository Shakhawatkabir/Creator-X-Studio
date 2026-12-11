import test from 'node:test';
import { AI_CONTROL_GROUPS, runStudioAICommand } from '../src/services/aiStudioActions';
import {
  ALL_BUILT_IN_FREE_FONTS,
  COMMON_SYSTEM_FONTS,
  getMergedFontList,
} from '../src/utils/studioFonts';
import {
  IDEA_DELIVERABLE_OPTIONS,
  buildSourceDigestForExtraction,
  detectAttachmentKind,
  extractActionableIdeaFromUploads,
} from '../src/services/ideaExtractor';
import {
  WORKFORCE_42_SKILLS,
  WORKFORCE_AGENTS,
  evaluateSkillProposalInSandbox,
} from '../src/services/workforceRegistry';
import {
  selectRelevantDepartments,
  useWorkforceStore,
} from '../src/store/useWorkforceStore';
import {
  UPSCAYL_MODELS,
  buildUpscaylCliArgs,
  sanitizeUpscaylGpuId,
  sanitizeUpscaylModel,
} from '../src/services/upscaylEngine';
import { removeKeyframeNear, upsertClipKeyframe } from '../src/utils/keyframes';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

import {
  CURRENT_PIPELINE_SCHEMA_VERSION,
  PRE_PROD_STAGE_ORDER,
  STAGE_LABELS,
  evaluateAllDockTrafficLights,
  evaluateAllStages,
  evaluateDockTrafficLight,
  evaluateStageValidation,
  getMissingImportantSteps,
  isPreProdStage,
  isStageLocked,
  migrateProjectToV42Pipeline,
} from '../src/services/approvalEngine';
import {
  analyzeShotCoverageGaps,
  buildDefaultDirectorsVision,
  buildSceneAppearancesFromBlueprint,
  computeShotCode,
  detectIdeaLanguage,
  generateFullFlowPipeline,
  refineRawIdeaText,
  synthesizeBlueprintFromLegacyProject,
} from '../src/services/flowPipeline';
import {
  defaultSystemPreferences,
  defaultUIPreferences,
  sanitizeProjectForStorage,
  useStudioStore,
} from '../src/store/useStudioStore';
import {
  buildFullProjectExportPayload,
  buildIdeaAndStoryMarkdown,
  buildIdeaAndStoryTxt,
} from '../src/utils/exporters';
import {
  buildInheritedShotPrompt,
  validatePairedKeyframes,
} from '../src/services/promptInheritance';
import { buildIndexedSceneMediaAsset, formatTimecode } from '../src/utils/studioHelpers';
import {
  analyzeAndBuildIdeaLabPackage,
  composeMasterPromptFromSections,
  getDynamicRequirementFields,
} from '../src/services/ideaLabEngine';
import {
  STUDIO_SKILLS,
  findAgentForSkill,
  getSkillDefinition,
  resolveSkillId,
  validateSkillExecutionInput,
} from '../src/services/skillRegistry';
import {
  STUDIO_AGENTS,
  buildSafeSpecialistTemplate,
  classifyTaskComplexity,
} from '../src/services/agentOrchestrator';
import { MAX_PROMPT_REPAIR_ATTEMPTS, validatePromptRequest } from '../src/services/promptDoctor';
import {
  buildCxStudioPackageBytes,
  parseAndValidateProjectBundle,
  unpackCxStudioArchive,
} from '../src/utils/projectBundle';
import { extractZipEntries } from '../src/utils/zipArchive';
import {
  GenerationError,
  formatGenerationError,
  resetPollinationsCooldownForTests,
} from '../src/services/aiEngine';
import {
  APP_DISPLAY_VERSION,
  APP_SEMVER,
  SPLASH_BOOT_PHASES,
  isNewerVersion,
} from '../src/utils/updaterUtils';
import type { StudioProject } from '../src/types/studio';

function makeValidProject(overrides: Partial<StudioProject> = {}): StudioProject {
  return {
    id: 'proj_qa_1',
    title: 'QA Test Film',
    logline: 'A courier races through rain to deliver an encrypted memory core.',
    genre: 'Sci-Fi Noir',
    aspectRatio: '16:9',
    fps: 24,
    ideaNotes: 'Rain-soaked rooftops in neon-lit future Dhaka, high contrast.',
    storyScript: 'EXT. ROOFTOP - NIGHT. Rain falls heavily across neon signage. ARIF checks his timer.',
    chatHistory: [],
    creativeBrief: {
      goal: 'Deliver cohesive 3-scene sci-fi noir teaser.',
      audience: 'Film enthusiasts',
      platform: 'YouTube (16:9)',
      language: 'English',
      toneTags: ['Noir', 'Atmospheric'],
      targetDurationSec: 12,
      styleRef: '35mm anamorphic rain sheen',
      creativity: 'balanced',
    },
    characters: [
      {
        id: 'char_arif',
        name: 'Arif',
        role: 'Courier',
        age: '26',
        appearance: 'Dark wet hair, sharp jaw, brow scar',
        outfit: 'Matte black waterproof trench coat with cyan collar tag',
        personality: 'Focused',
        voiceStyle: 'Deep baritone',
        visualPrompt: 'Portrait of Arif, dark wet hair, matte black waterproof trench coat',
        seed: 123456,
        lockLevel: 'hard',
        approvalStatus: 'approved',
        referenceMediaId: 'med_char_1',
        updatedAt: new Date().toISOString(),
      },
    ],
    scenes: [
      {
        id: 'scene_1',
        order: 1,
        title: 'Rooftop Signal',
        description: 'Arif watches the neon skyline in monsoon rain.',
        visualPrompt: 'Arif on wet rooftop looking over cyan neon skyline at night',
        cameraMove: 'Slow dolly-in',
        lighting: 'Cyan rim light',
        durationSec: 5,
        characterIds: ['char_arif'],
        dialogue: '',
        voiceoverText: 'In a city of rented memories, none of them belong to us.',
        sfxCues: 'Heavy monsoon rain',
        musicMood: 'Dark synth pad',
        startFrame: {
          prompt: 'Wide rooftop shot of Arif looking at skyline',
          status: 'ready',
          mediaId: 'med_frame_1',
          imageUrl: 'blob:mock-frame-1',
        },
        endFrame: {
          prompt: 'Close-up of Arif collar indicator',
          status: 'ready',
          mediaId: 'med_frame_2',
          imageUrl: 'blob:mock-frame-2',
        },
        videoMediaId: 'med_vid_1',
        videoUrl: 'blob:mock-vid-1',
        videoStatus: 'ready',
        transition: 'crossfade',
        trimStartSec: 0,
        trimEndSec: 5,
        approvalStatus: 'approved',
      },
    ],
    colorGrade: {
      preset: 'Neutral',
      exposure: 0,
      contrast: 8,
      saturation: 5,
      temperature: 0,
      tint: 0,
      vignette: 12,
      lift: { r: 0, g: 0, b: 0 },
      gamma: { r: 0, g: 0, b: 0 },
      gain: { r: 0, g: 0, b: 0 },
    },
    audioClips: [
      {
        id: 'aud_vo_1',
        name: 'VO S01',
        type: 'voiceover',
        sceneId: 'scene_1',
        promptOrText: 'In a city of rented memories, none of them belong to us.',
        audioMediaId: 'med_vo_1',
        audioUrl: 'blob:mock-vo-1',
        startTimeSec: 0,
        durationSec: 4.5,
        volume: 90,
        muted: false,
        solo: false,
      },
      {
        id: 'aud_mus_1',
        name: 'Music S01',
        type: 'music',
        sceneId: 'scene_1',
        promptOrText: 'Dark synth pad',
        audioMediaId: 'med_mus_1',
        audioUrl: 'blob:mock-mus-1',
        startTimeSec: 0,
        durationSec: 5,
        volume: 70,
        muted: false,
        solo: false,
      },
      {
        id: 'aud_sfx_1',
        name: 'SFX S01',
        type: 'sfx',
        sceneId: 'scene_1',
        promptOrText: 'Heavy monsoon rain',
        audioMediaId: 'med_sfx_1',
        audioUrl: 'blob:mock-sfx-1',
        startTimeSec: 0,
        durationSec: 5,
        volume: 75,
        muted: false,
        solo: false,
      },
    ],
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

test('1. All stages are unlocked with non-blocking missing-step indicators across Stages 01-05', () => {
  const proj = makeValidProject();
  assert.deepEqual(PRE_PROD_STAGE_ORDER, ['brainstorm', 'characters', 'storyboard', 'images', 'video']);
  assert.equal(isPreProdStage('edit'), false);
  assert.equal(isPreProdStage('color'), false);
  assert.equal(isPreProdStage('audio'), false);
  assert.equal(isPreProdStage('deliver'), false);

  // Every panel is unlocked (locked === false) while missing important steps are tracked clearly
  assert.equal(isStageLocked(proj, 'brainstorm').locked, false);
  assert.equal(isStageLocked(proj, 'characters').locked, false);
  assert.equal(isStageLocked(proj, 'storyboard').locked, false);
  assert.equal(isStageLocked(proj, 'images').locked, false);
  assert.equal(isStageLocked(proj, 'video').locked, false);
  assert.equal(getMissingImportantSteps(proj, 'characters').length, 1);
  assert.equal(getMissingImportantSteps(proj, 'storyboard').length, 2);
  assert.equal(getMissingImportantSteps(proj, 'video').length, 4);

  // Incomplete Stage 01 gets RED blocker
  const emptyIdeaProj = makeValidProject({ storyScript: '', scenes: [] });
  const badReport = evaluateStageValidation(emptyIdeaProj, 'brainstorm');
  assert.equal(badReport.signal, 'RED');
  assert.equal(badReport.state, 'BLOCKED');
  assert.ok(badReport.blockers.length >= 2);

  // Approving Stage 01 clears pending indicator for Stage 02 (Cast); Stage 03 (Board) still flags Cast as pending
  const stage1Approved = makeValidProject({
    stageApprovals: {
      brainstorm: { approved: true, status: 'approved', stale: false },
    },
  });
  assert.equal(getMissingImportantSteps(stage1Approved, 'characters').length, 0);
  assert.equal(getMissingImportantSteps(stage1Approved, 'storyboard').length, 1);
  assert.equal(getMissingImportantSteps(stage1Approved, 'storyboard')[0].stageId, 'characters');

  // Stale upstream Stage 01 surfaces in missing important steps for Stage 02 (Cast) without locking it
  const staleProj = makeValidProject({
    stageApprovals: {
      brainstorm: { approved: false, status: 'stale', stale: true, staleReason: 'Script edited' },
    },
  });
  assert.equal(isStageLocked(staleProj, 'characters').locked, false);
  assert.equal(getMissingImportantSteps(staleProj, 'characters')[0].stale, true);
});

test('2. Stage 05 validates requested VO and honors explicit optional skips with reason', () => {
  const missingVoProj = makeValidProject({
    stageApprovals: {
      brainstorm: { approved: true },
      storyboard: { approved: true },
      characters: { approved: true },
      images: { approved: true },
    },
    audioClips: [],
  });

  const redStage5 = evaluateStageValidation(missingVoProj, 'video');
  assert.equal(redStage5.signal, 'RED');
  assert.ok(redStage5.blockers.some((b) => b.id === 'vid_missing_vo'));

  // Explicit skip for VO/Music/SFX clears Stage 05 when video exists
  const skippedProj = makeValidProject({
    ...missingVoProj,
    optionalSkips: {
      voiceover: { assetKind: 'voiceover', skipped: true, reason: 'Silent visual teaser', updatedAt: new Date().toISOString() },
      music: { assetKind: 'music', skipped: true, reason: 'No score needed', updatedAt: new Date().toISOString() },
      sfx: { assetKind: 'sfx', skipped: true, reason: 'No SFX needed', updatedAt: new Date().toISOString() },
    },
  });
  const greenStage5 = evaluateStageValidation(skippedProj, 'video');
  assert.equal(greenStage5.signal, 'GREEN');
  assert.equal(greenStage5.blockers.length, 0);
});

test('3. Multi-agent registry (18+1), 30 skills, power classification & Prompt Doctor validation', () => {
  assert.ok(STUDIO_AGENTS.length >= 18, 'Expected at least 18 specialist agents');
  assert.equal(STUDIO_SKILLS.length, 30, 'Expected exact 30-skill registry');

  const skillErr = validateSkillExecutionInput('storytelling', { prompt: '' });
  assert.equal(skillErr.valid, false);
  const unknownSkill = validateSkillExecutionInput('nonexistent-skill', { prompt: 'hello world' });
  assert.equal(unknownSkill.valid, false);

  assert.equal(classifyTaskComplexity({ prompt: 'Short title polish', skill: 'title-polish', sceneCount: 1 }), 'eco');
  assert.equal(classifyTaskComplexity({ prompt: 'Audit all 12 scenes for continuity', skill: 'production-quality-control', sceneCount: 12 }), 'ultra');

  // Canonical skill alias resolution & every skill mapped to an enabled agent
  for (const alias of ['brief-builder', 'story-arc', 'screenplay-writer', 'expand-shorten', 'fast-chat', 'json-pipeline', 'health-check']) {
    assert.ok(getSkillDefinition(alias), `Skill alias "${alias}" must resolve cleanly`);
    assert.notEqual(resolveSkillId(alias), alias);
  }
  const agentIds = new Set(STUDIO_AGENTS.map((a) => a.id));
  for (const skill of STUDIO_SKILLS) {
    assert.ok(agentIds.has(findAgentForSkill(skill.id)), `Skill "${skill.id}" must map to a valid agent`);
  }

  // Prompt validation catches contradictions & text-only model assigned to image task
  const check = validatePromptRequest({
    prompt: 'Bright daylight noon sun over pitch black night alley',
    taskKind: 'image',
    model: 'google/gemma-4-31b-it:free',
  });
  assert.equal(check.valid, false);
  assert.ok(check.issues.some((i) => i.code === 'CONTRADICTORY_DIRECTIVES'));
  assert.ok(check.issues.some((i) => i.code === 'MODEL_CAPABILITY_MISMATCH'));
  assert.equal(MAX_PROMPT_REPAIR_ATTEMPTS, 3);

  // Master Problem Solver safe template restricts taskKinds and filters skills
  const tpl = buildSafeSpecialistTemplate({
    name: 'Continuity Guard',
    description: 'Check lighting consistency',
    skills: ['video-continuity', 'malicious_unregistered_skill'],
    taskKind: 'reasoning',
  });
  assert.deepEqual(tpl.skills, ['video-continuity']);
  assert.equal(tpl.createdBy, 'master-problem-solver');
});

test('4. Native .cxstudio ZIP round-trip preserves 8-folder structure, binary media & strips secrets', async () => {
  const proj = makeValidProject({
    stageApprovals: {
      brainstorm: { approved: true, status: 'approved' },
      storyboard: { approved: true, status: 'approved' },
      characters: { approved: true, status: 'approved' },
      images: { approved: true, status: 'approved' },
      video: { approved: true, status: 'approved' },
    },
  });

  const binaryVault = new Map<string, { bytes: Uint8Array; mimeType: string }>([
    ['med_char_1', { bytes: new Uint8Array([137, 80, 78, 71, 1, 2, 3, 4]), mimeType: 'image/png' }],
    ['med_frame_1', { bytes: new Uint8Array([137, 80, 78, 71, 5, 6, 7, 8]), mimeType: 'image/png' }],
    ['med_frame_2', { bytes: new Uint8Array([137, 80, 78, 71, 9, 10, 11, 12]), mimeType: 'image/png' }],
    ['med_vid_1', { bytes: new Uint8Array([26, 69, 223, 163, 42, 43]), mimeType: 'video/webm' }],
    ['med_vo_1', { bytes: new Uint8Array([82, 73, 70, 70, 36, 0, 0, 0]), mimeType: 'audio/wav' }],
    ['med_mus_1', { bytes: new Uint8Array([82, 73, 70, 70, 40, 0, 0, 0]), mimeType: 'audio/wav' }],
    ['med_sfx_1', { bytes: new Uint8Array([82, 73, 70, 70, 44, 0, 0, 0]), mimeType: 'audio/wav' }],
  ]);

  const zipBytes = await buildCxStudioPackageBytes(proj, async (id) => binaryVault.get(id) ?? null);
  const entries = await extractZipEntries(zipBytes);
  const paths = entries.map((e) => e.path);

  // Verify 8 organized folders + root manifest & project
  assert.ok(paths.includes('CreatorX_Project/manifest.json'));
  assert.ok(paths.includes('CreatorX_Project/project.json'));
  assert.ok(paths.some((p) => p.startsWith('CreatorX_Project/01_BRAINSTORM/')));
  assert.ok(paths.some((p) => p.startsWith('CreatorX_Project/02_STORYBOARD/')));
  assert.ok(paths.some((p) => p.startsWith('CreatorX_Project/03_CHARACTERS/') && p.endsWith('.png')));
  assert.ok(paths.some((p) => p.startsWith('CreatorX_Project/04_IMAGES/scene_001/') && p.endsWith('.png')));
  assert.ok(paths.some((p) => p.startsWith('CreatorX_Project/05_VIDEO_AND_SOUND/video/') && p.endsWith('.webm')));
  assert.ok(paths.some((p) => p.startsWith('CreatorX_Project/05_VIDEO_AND_SOUND/voiceover/') && p.endsWith('.wav')));
  assert.ok(paths.some((p) => p.startsWith('CreatorX_Project/06_POST_PRODUCTION/')));
  assert.ok(paths.some((p) => p.startsWith('CreatorX_Project/07_DELIVERY/')));
  assert.ok(paths.some((p) => p.startsWith('CreatorX_Project/08_PROJECT_HISTORY/')));

  // Re-import & verify binary re-hydration + duplicate ID handling
  const savedMap = new Map<string, Uint8Array>();
  const unpacked = await unpackCxStudioArchive(
    zipBytes,
    async (oldId, bytes) => {
      const newId = `rehydrated_${oldId}`;
      savedMap.set(newId, bytes);
      return { mediaId: newId, url: `blob:${newId}` };
    },
    ['proj_qa_1']
  );

  assert.equal(unpacked.ok, true);
  if (unpacked.ok) {
    assert.notEqual(unpacked.project.id, 'proj_qa_1', 'Duplicate project ID must be remapped on import');
    assert.equal(unpacked.restoredMediaCount, 7);
    assert.deepEqual(savedMap.get('rehydrated_med_char_1'), binaryVault.get('med_char_1')!.bytes);
    assert.equal(unpacked.project.scenes[0].videoMediaId, 'rehydrated_med_vid_1');
  }

  // Legacy .cxproj.json validation & migration
  const legacyRes = parseAndValidateProjectBundle(
    JSON.stringify({
      id: 'legacy_1',
      title: 'Legacy Film',
      scenes: [{ id: 's1', title: 'Shot 1', description: 'Opening', visualPrompt: 'Wide view', durationSec: 4 }],
    })
  );
  assert.equal(legacyRes.ok, true);
  if (legacyRes.ok) {
    assert.equal(legacyRes.project.scenes[0].order, 1);
    assert.equal(legacyRes.project.scenes[0].transition, 'crossfade');
  }

  const allReports = evaluateAllStages(proj);
  assert.equal(allReports.reports.video.signal, 'APPROVED');
});

test('5. Security checks: zero VITE_ secrets in source & hardened Bridge / API endpoints', async () => {
  const root = process.cwd();
  const srcFiles: string[] = [];
  async function walk(dir: string) {
    for (const ent of await fs.readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) await walk(full);
      else if (/\.(ts|tsx|js|mjs)$/.test(ent.name)) srcFiles.push(full);
    }
  }
  await walk(path.join(root, 'src'));

  for (const file of srcFiles) {
    const content = await fs.readFile(file, 'utf8');
    assert.equal(
      /VITE_(OPENROUTER|GEMINI|GROQ|HF)_[A-Z_]*KEY|VITE_.*TOKEN/i.test(content),
      false,
      `Exposed VITE_* secret reference found in ${file}`
    );
  }

  const bridgeSrc = await fs.readFile(path.join(root, 'server', 'index.mjs'), 'utf8');
  assert.match(bridgeSrc, /BIND_HOST\s*=\s*'127\.0\.0\.1'/);
  assert.match(bridgeSrc, /ALLOWED_AGENT_MODELS/);
  assert.match(bridgeSrc, /verifyBearerToken/);
  assert.match(bridgeSrc, /@openrouter\/sdk/);
  assert.equal(/sk-or-v1-[a-f0-9]{16,}/i.test(bridgeSrc), false, 'Hardcoded OpenRouter secret must not exist in server/index.mjs');
  for (const file of srcFiles) {
    const content = await fs.readFile(file, 'utf8');
    assert.equal(/sk-or-v1-[a-f0-9]{16,}/i.test(content), false, `Hardcoded OpenRouter secret found in ${file}`);
  }
});

test('6. Idea refinement preserves originalIdea, builds ScenePlan vs ShotPlan Blueprint, and reconciles runtime', async () => {
  const rawBangla = 'ekta bristy veja rate dhaka rooftop e courier arif memory drive niye douracche';
  assert.equal(detectIdeaLanguage(rawBangla), 'Banglish / Romanized Bengali');
  assert.equal(detectIdeaLanguage('একটি বৃষ্টির রাতে ঢাকার ছাদে'), 'Bengali');

  const offlineSettings = {
    mode: 'local' as const,
    localBridgeUrl: '',
    ollamaUrl: 'http://127.0.0.1:1',
    ollamaModel: 'qwen2.5:7b',
    comfyUiUrl: '',
    localAudioUrl: '',
    upscaylBinaryPath: '',
    upscaylModel: '',
    geminiApiKey: '',
    groqApiKey: '',
    huggingfaceToken: '',
  };

  const refined = await refineRawIdeaText(rawBangla, offlineSettings);
  assert.equal(refined.originalIdea, rawBangla, 'Original idea must remain immutable');
  assert.ok(refined.refinedIdea.length >= rawBangla.length);

  const flowOut = await generateFullFlowPipeline(
    {
      idea: refined.refinedIdea,
      originalIdea: rawBangla,
      refinedMode: 'refined',
      sceneCount: 'auto',
      characterCount: 2,
      targetDurationSec: 30,
      stylePreset: 'Sci-Fi Noir',
      aspectRatio: '16:9',
      fps: 24,
      tone: 'Noir, Tense',
    },
    offlineSettings
  );

  const bp = flowOut.productionBlueprint;
  assert.equal(bp.originalIdea, rawBangla);
  assert.ok(bp.scenePlans.length >= 2, 'Blueprint must define dramatic ScenePlans');
  assert.ok(
    bp.shotPlans.length > bp.scenePlans.length,
    'Multi-shot ShotPlans must exceed ScenePlan count (Scene != Shot)'
  );
  assert.equal(flowOut.scenes.length, bp.shotPlans.length);
  const sumSec = bp.shotPlans.reduce((a, sh) => a + sh.durationSec, 0);
  assert.equal(sumSec, 30, 'Shot durations must reconcile cleanly to target runtime');
  assert.ok(flowOut.scenes.every((sc) => Boolean(sc.sourceShotPlanId && sc.sourceScenePlanId)));

  // Consecutive camera angles should vary logically
  const angles = new Set(bp.shotPlans.map((s) => s.cameraAngle));
  assert.ok(angles.size >= 3, 'Camera plan must introduce varied camera angles across shots');
});

test('7. CAST works without BOARD, carries weather continuity, migrates legacy v4.0 approvals & enforces precision invalidation', () => {
  assert.equal(STAGE_LABELS.brainstorm, '01 · Idea');
  assert.equal(STAGE_LABELS.characters, '02 · Cast');
  assert.equal(STAGE_LABELS.storyboard, '03 · Board');

  // Legacy project where STORYBOARD was approved BEFORE CHARACTERS in v4.0 order
  const legacyV40 = makeValidProject({
    pipelineSchemaVersion: undefined,
    stageApprovals: {
      brainstorm: { approved: true, status: 'approved' },
      storyboard: { approved: true, status: 'approved' },
      characters: { approved: false, status: 'rejected' },
    },
  });
  const migrated = migrateProjectToV42Pipeline(legacyV40);
  assert.equal(migrated.pipelineSchemaVersion, CURRENT_PIPELINE_SCHEMA_VERSION);
  assert.ok(migrated.productionBlueprint, 'Legacy project gains synthesized ProductionBlueprint');
  assert.equal(migrated.scenes[0].videoMediaId, 'med_vid_1', 'Legacy media IDs must remain intact');
  assert.equal(migrated.stageApprovals?.brainstorm?.approved, true);
  assert.equal(
    migrated.stageApprovals?.storyboard?.approved,
    false,
    'Downstream BOARD approval cannot stay valid when upstream CAST is unapproved'
  );
  assert.equal(migrated.stageApprovals?.storyboard?.stale, true);

  // CAST validates independently without BOARD having generated artwork
  const castReadyNoBoard = makeValidProject({
    stageApprovals: {
      brainstorm: { approved: true, status: 'approved' },
    },
    scenes: [
      {
        ...makeValidProject().scenes[0],
        startFrame: { prompt: '', status: 'idle', imageUrl: undefined, mediaId: undefined },
        endFrame: { prompt: '', status: 'idle', imageUrl: undefined, mediaId: undefined },
        videoUrl: undefined,
        videoMediaId: undefined,
        videoStatus: 'idle',
      },
    ],
  });
  const castBp = synthesizeBlueprintFromLegacyProject(castReadyNoBoard);
  const castApps = buildSceneAppearancesFromBlueprint(castBp, castReadyNoBoard.characters, castReadyNoBoard.scenes);
  const castReport = evaluateStageValidation(
    { ...castReadyNoBoard, productionBlueprint: castBp, sceneAppearances: castApps },
    'characters'
  );
  assert.equal(castReport.blockers.length, 0, 'CAST validates cleanly before BOARD frames exist');

  // Rain continuity alert when S1 is wet and S2 resets to Clean without wardrobe change
  const base = makeValidProject();
  const s2 = { ...base.scenes[0], id: 'scene_2', order: 2, title: 'Subway Tunnel', description: 'Running indoors.' };
  const continuityProj = makeValidProject({
    stageApprovals: { brainstorm: { approved: true, status: 'approved' } },
    scenes: [base.scenes[0], s2],
    sceneAppearances: [
      {
        id: 'app1', sceneId: 'scene_1', characterId: 'char_arif',
        outfit: 'Black Trench Coat', clothingColorsAndMaterials: 'Wet matte weave',
        accessories: 'Cartridge', hairState: 'Wet', makeupDetails: 'Rain sheen',
        weatherOrDamageState: 'Wet / rain-soaked clothes', emotionalExpression: 'Focused',
        bodyPosture: 'Forward', props: 'Drive', characterPosition: 'Center', environmentInteraction: 'Rooftop rain',
      },
      {
        id: 'app2', sceneId: 'scene_2', characterId: 'char_arif',
        outfit: 'Black Trench Coat', clothingColorsAndMaterials: 'Matte weave',
        accessories: 'Cartridge', hairState: 'Neat', makeupDetails: 'Natural',
        weatherOrDamageState: 'Clean & intact', emotionalExpression: 'Focused',
        bodyPosture: 'Walking', props: 'Drive', characterPosition: 'Center', environmentInteraction: 'Tunnel',
      },
    ],
  });
  const contCheck = evaluateStageValidation(continuityProj, 'characters');
  assert.ok(
    contCheck.warnings.some((w) => w.id.startsWith('ch_cont_')),
    'CAST continuity validation must warn when wet state drops to Clean without explanation'
  );

  // Store precision downstream invalidation: changing char_arif marks ONLY scenes referencing char_arif stale
  useStudioStore.setState((st) => ({
    ...st,
    project: makeValidProject({
      scenes: [
        makeValidProject().scenes[0],
        {
          ...makeValidProject().scenes[0],
          id: 'scene_unrelated',
          order: 2,
          title: 'Empty City Horizon',
          characterIds: [],
          stale: false,
        },
      ],
      stageApprovals: {
        brainstorm: { approved: true, status: 'approved' },
        characters: { approved: true, status: 'approved' },
        storyboard: { approved: true, status: 'approved' },
      },
    }),
  }));
  useStudioStore.getState().updateCharacter('char_arif', { hairstyle: 'Short buzzcut' });
  const afterCharEdit = useStudioStore.getState().project;
  assert.equal(afterCharEdit.stageApprovals?.storyboard?.stale, true, 'Upstream CAST edit marks BOARD stale');
  assert.equal(afterCharEdit.scenes[0].stale, true, 'Scene referencing char_arif marked stale');
  assert.notEqual(afterCharEdit.scenes[1].stale, true, 'Unrelated scene stays clean (precision invalidation)');

  // Sanitize strips volatile URLs across new appearance & turnaround fields
  const sanitized = sanitizeProjectForStorage({
    ...afterCharEdit,
    sceneAppearances: [
      { ...continuityProj.sceneAppearances![0], previewUrl: 'data:image/png;base64,ABC', previewMediaId: 'm1' },
    ],
  });
  assert.equal(sanitized.sceneAppearances?.[0].previewUrl, undefined);
  assert.equal(sanitized.sceneAppearances?.[0].previewMediaId, 'm1');
});

test('8. Resolve System & User Preferences defaults, scene defaults, metadata export, snapshot rollback & reset', () => {
  const store = useStudioStore.getState();

  // Defaults cover all System & User Resolve sections cleanly
  assert.equal(defaultSystemPreferences.limitMemoryPct, 75);
  assert.equal(defaultSystemPreferences.audioSampleRate, 48000);
  assert.equal(defaultSystemPreferences.maxConcurrentAgents, 2);
  assert.equal(defaultUIPreferences.language, 'English');
  assert.equal(defaultUIPreferences.twoDTimelineScrolling, true);
  assert.equal(defaultUIPreferences.stopRenderOnError, true);

  const initialSnapshot = {
    engineSettings: { ...store.engineSettings },
    systemPreferences: { ...store.systemPreferences },
    uiPreferences: { ...store.uiPreferences },
  };
  const initialSceneCount = store.project.scenes.length;
  let addedSceneId: string | undefined;

  try {
    // Update System + User preferences
    store.updateSystemPreferences({
      limitMemoryPct: 60,
      maxConcurrentAgents: 4,
      audioSampleRate: 96000,
    });
    store.updateUIPreferences({
      defaultSceneDurationSec: 9,
      defaultTransition: 'fade-black',
      showPlayheadShadow: true,
      metadataAuthor: 'Shakhawat Kabir',
      metadataCopyright: '© 2026 Creator X Studio',
      metadataCameraPreset: 'ACEScct 4K',
    });

    const updated = useStudioStore.getState();
    assert.equal(updated.systemPreferences.limitMemoryPct, 60);
    assert.equal(updated.systemPreferences.maxConcurrentAgents, 4);
    assert.equal(updated.systemPreferences.audioSampleRate, 96000);
    assert.equal(updated.uiPreferences.showPlayheadShadow, true);

    // addScene() honors uiPreferences defaultSceneDurationSec & defaultTransition
    updated.addScene();
    const afterAdd = useStudioStore.getState();
    assert.equal(afterAdd.project.scenes.length, initialSceneCount + 1);
    const added = afterAdd.project.scenes[afterAdd.project.scenes.length - 1];
    addedSceneId = added.id;
    assert.equal(added.durationSec, 9);
    assert.equal(added.transition, 'fade-black');

    // Exporters inject configured User Metadata automatically
    const md = buildIdeaAndStoryMarkdown(afterAdd.project);
    assert.ok(md.includes('**Author:** Shakhawat Kabir'), 'Markdown export includes Metadata Author');
    assert.ok(md.includes('**Copyright:** © 2026 Creator X Studio'), 'Markdown export includes Metadata Copyright');
    const jsonPayload = buildFullProjectExportPayload(afterAdd.project);
    assert.equal(jsonPayload.exportMetadata?.author, 'Shakhawat Kabir');
    assert.equal(jsonPayload.exportMetadata?.cameraPreset, 'ACEScct 4K');

    // Transactional rollback (Settings Modal Cancel)
    updated.replaceAllPreferences(initialSnapshot);
    const rolledBack = useStudioStore.getState();
    assert.equal(rolledBack.systemPreferences.limitMemoryPct, initialSnapshot.systemPreferences.limitMemoryPct);
    assert.equal(rolledBack.uiPreferences.defaultSceneDurationSec, initialSnapshot.uiPreferences.defaultSceneDurationSec);

    // Reset restores factory defaults
    rolledBack.updateUIPreferences({ language: 'Bengali', showPlayheadShadow: true });
    useStudioStore.getState().resetAllPreferences();
    assert.equal(useStudioStore.getState().uiPreferences.language, defaultUIPreferences.language);
    assert.equal(useStudioStore.getState().uiPreferences.showPlayheadShadow, defaultUIPreferences.showPlayheadShadow);
  } finally {
    if (addedSceneId) {
      useStudioStore.getState().deleteScene(addedSceneId);
    }
    useStudioStore.getState().replaceAllPreferences(initialSnapshot);
  }
});

test('9. AI UI Control executes dropdown commands & populates live aiControlStatus visibility', async () => {
  const beforeGrade = useStudioStore.getState().project.colorGrade.preset;
  const beforeGray = useStudioStore.getState().uiPreferences.grayViewerBackground;

  assert.ok(AI_CONTROL_GROUPS.length >= 5, 'Click-first AI command catalog organized into categories');

  try {
    const replyColor = await runStudioAICommand('Apply Teal & Orange grade');
    assert.ok(replyColor.includes('Teal & Orange'));
    assert.equal(useStudioStore.getState().project.colorGrade.preset, 'Teal & Orange');
    const st1 = useStudioStore.getState().aiControlStatus;
    assert.equal(st1.busy, false);
    assert.ok(st1.executedActions.some((a) => a.includes('Teal & Orange')));

    const replyAngle = await runStudioAICommand('Set camera angle to Low Angle');
    assert.ok(replyAngle.includes('Low Angle'));
    const activeId = useStudioStore.getState().selectedSceneId;
    const sc = useStudioStore.getState().project.scenes.find((s) => s.id === activeId);
    assert.equal(sc?.cameraAngle, 'Low Angle');

    await runStudioAICommand('Toggle gray viewer background');
    assert.equal(useStudioStore.getState().uiPreferences.grayViewerBackground, !beforeGray);
  } finally {
    useStudioStore.getState().updateUIPreferences({ grayViewerBackground: beforeGray });
    useStudioStore.getState().updateColorGrade({ preset: beforeGrade });
    useStudioStore.getState().clearAiControlStatus();
  }
});

test('10. Edit Page core timeline actions: split, insert, V2 overlay, keyframes add/delete & transition apply', () => {
  const beforeProject = useStudioStore.getState().project;
  const origSceneCount = beforeProject.scenes.length;
  const firstScene = beforeProject.scenes[0];
  assert.ok(firstScene, 'Starter project has at least 1 scene');

  try {
    // 1. Keyframe upsert & delete
    const withKf = upsertClipKeyframe([], 1.2, { zoom: 1.25, posX: 12, posY: -4, rotation: 2, opacity: 95 });
    assert.equal(withKf.length, 1);
    assert.equal(withKf[0].zoom, 1.25);
    const afterDelKf = removeKeyframeNear(withKf, 1.2);
    assert.equal(afterDelKf.length, 0);

    // 2. Insert scene at index 1 & split at offset
    useStudioStore.getState().insertSceneAtIndex(1, { title: 'Inserted Cut', durationSec: 6 });
    assert.equal(useStudioStore.getState().project.scenes.length, origSceneCount + 1);
    const inserted = useStudioStore.getState().project.scenes[1];
    assert.equal(inserted.title, 'Inserted Cut');
    useStudioStore.getState().splitSceneAtOffset(inserted.id, 3);
    assert.equal(useStudioStore.getState().project.scenes.length, origSceneCount + 2);

    // 3. Place on Top (V2 Overlay) & Transition update
    const ov = useStudioStore.getState().addOverlayClip({
      name: 'Overlay Test',
      kind: 'title',
      text: 'TEST',
      startTimeSec: 1.5,
      durationSec: 3,
      posX: 50,
      posY: 80,
      fontSize: 32,
      color: '#FFFFFF',
      bgColor: 'rgba(0,0,0,0.6)',
      opacity: 100,
      compositeMode: 'normal',
    });
    assert.ok(ov.id);
    assert.ok((useStudioStore.getState().project.overlayClips ?? []).some((x) => x.id === ov.id));
    useStudioStore.getState().updateScene(firstScene.id, { transition: 'whip-pan' });
    assert.equal(useStudioStore.getState().project.scenes[0].transition, 'whip-pan');
  } finally {
    useStudioStore.getState().importProjectJson(beforeProject);
  }
});

test('11. Video Project Settings persist format, editing defaults, color look, audio & subtitle style', () => {
  const beforeProject = useStudioStore.getState().project;
  const beforeUi = useStudioStore.getState().uiPreferences;
  const beforeSys = useStudioStore.getState().systemPreferences;

  try {
    useStudioStore.getState().updateProjectMeta({
      title: 'Vertical Reels Cut',
      genre: 'Short Reel / Viral',
      timelineResolution: '1080 x 1920 Vertical',
      aspectRatio: '9:16',
      fps: 30,
      pixelAspectRatio: 'Square',
      projectNotes: 'Deliver at -14 LUFS for Reels.',
    });
    useStudioStore.getState().updateColorGrade({ preset: 'Film Kodak 2383' });
    useStudioStore.getState().updateSubtitleStyle({
      preset: 'reels-pop',
      fontSize: 28,
      posY: 18,
    });
    useStudioStore.getState().updateUIPreferences({
      defaultSceneDurationSec: 4,
      defaultTransition: 'crossfade',
      defaultLoudnessLufs: -14,
      colorScience: 'ACEScct',
      timelineColorSpace: 'DCI-P3',
      showSafeAreaGuides: true,
    });
    useStudioStore.getState().updateSystemPreferences({
      audioSampleRate: 48000,
      proxyResolution: 'half',
    });

    const st = useStudioStore.getState();
    assert.equal(st.project.title, 'Vertical Reels Cut');
    assert.equal(st.project.aspectRatio, '9:16');
    assert.equal(st.project.fps, 30);
    assert.equal(st.project.colorGrade.preset, 'Film Kodak 2383');
    assert.equal(st.project.subtitleStyle?.preset, 'reels-pop');
    assert.equal(st.project.subtitleStyle?.fontSize, 28);
    assert.equal(st.uiPreferences.defaultSceneDurationSec, 4);
    assert.equal(st.uiPreferences.colorScience, 'ACEScct');
    assert.equal(st.uiPreferences.showSafeAreaGuides, true);
    assert.equal(st.systemPreferences.audioSampleRate, 48000);
    assert.equal(st.systemPreferences.proxyResolution, 'half');
  } finally {
    useStudioStore.getState().importProjectJson(beforeProject);
    useStudioStore.getState().updateUIPreferences(beforeUi);
    useStudioStore.getState().updateSystemPreferences(beforeSys);
  }
});

test('12. New project starts completely blank with zero auto-written text, scenes, or chat messages', () => {
  const prevProjects = useStudioStore.getState().projects;
  const prevActive = useStudioStore.getState().project;
  let createdId: string | null = null;
  try {
    const created = useStudioStore.getState().createProject({
      title: 'Fresh Blank Video',
      genre: '',
      aspectRatio: '16:9',
      fps: 24,
    });
    createdId = created.id;
    assert.equal(created.title, 'Fresh Blank Video');
    assert.equal(created.logline, '');
    assert.equal(created.ideaNotes, '');
    assert.equal(created.storyScript, '');
    assert.equal(created.projectNotes, '');
    assert.equal(created.scenes.length, 0);
    assert.equal(created.characters.length, 0);
    assert.equal(created.chatHistory.length, 0);
    assert.equal(created.audioClips.length, 0);
    assert.equal(useStudioStore.getState().selectedSceneId, null);
  } finally {
    if (createdId) {
      useStudioStore.getState().deleteProject(createdId);
    }
    if (prevProjects.some((p) => p.id === prevActive.id)) {
      useStudioStore.getState().switchProject(prevActive.id);
    }
  }
});

test('13. Upscayl-NCNN registry, CLI argument builder & sanitization work cleanly', () => {
  assert.ok(UPSCAYL_MODELS.length >= 8, 'Expected official Upscayl model presets');
  assert.ok(UPSCAYL_MODELS.some((m) => m.id === 'upscayl-standard-4x'));
  assert.ok(UPSCAYL_MODELS.some((m) => m.id === 'digital-art-4x'));

  // Sanitization strips shell metacharacters
  assert.equal(sanitizeUpscaylModel('upscayl-standard-4x; rm -rf /'), 'upscayl-standard-4xrm-rf');
  assert.equal(sanitizeUpscaylGpuId('auto'), null);
  assert.equal(sanitizeUpscaylGpuId('0,1'), '0,1');
  assert.equal(sanitizeUpscaylGpuId('0;whoami'), null);

  // Full CLI argument build matches official upscayl-ncnn flags
  const args = buildUpscaylCliArgs({
    inputPath: '/tmp/in.png',
    outputPath: '/tmp/out.webp',
    model: 'high-fidelity-4x',
    modelsPath: '/opt/upscayl/models',
    scale: 4,
    format: 'webp',
    tileSize: 256,
    gpuId: '0',
    compression: 15,
    tta: true,
  });
  assert.deepEqual(args, [
    '-i',
    '/tmp/in.png',
    '-o',
    '/tmp/out.webp',
    '-n',
    'high-fidelity-4x',
    '-s',
    '4',
    '-f',
    'webp',
    '-m',
    '/opt/upscayl/models',
    '-t',
    '256',
    '-g',
    '0',
    '-c',
    '15',
    '-x',
  ]);
});

test('14. Built-in free Studio fonts include global Unicode families and merge OS fonts cleanly', () => {
  assert.ok(ALL_BUILT_IN_FREE_FONTS.length >= 25, 'Expected comprehensive built-in free font library');
  assert.ok(ALL_BUILT_IN_FREE_FONTS.includes('Inter'));
  assert.ok(ALL_BUILT_IN_FREE_FONTS.includes('Bebas Neue'));
  assert.ok(ALL_BUILT_IN_FREE_FONTS.includes('Noto Sans Bengali'));
  assert.ok(ALL_BUILT_IN_FREE_FONTS.includes('Noto Sans Arabic'));
  assert.ok(COMMON_SYSTEM_FONTS.includes('Segoe UI'));

  const merged = getMergedFontList(['Inter', 'Custom OS Font', 'Times New Roman']);
  assert.ok(merged.includes('Custom OS Font'));
  assert.equal(merged.filter((f) => f === 'Inter').length, 1);
});

test('15. Idea Upload Extractor detects image/video/audio/story and extracts selected deliverables', async () => {
  assert.equal(detectAttachmentKind({ name: 'ref.png', type: 'image/png' }), 'image');
  assert.equal(detectAttachmentKind({ name: 'clip.mp4', type: 'video/mp4' }), 'video');
  assert.equal(detectAttachmentKind({ name: 'vo.wav', type: 'audio/wav' }), 'audio');
  assert.equal(detectAttachmentKind({ name: 'story.txt', type: 'text/plain' }), 'document');
  assert.equal(IDEA_DELIVERABLE_OPTIONS.length, 9);

  const sampleAttachments = [
    {
      id: 'att_1',
      name: 'neon-street.png',
      kind: 'image' as const,
      dimensions: '1920x1080',
      lightingHint: 'low-key moody night, cool cyan-blue tones',
    },
    {
      id: 'att_2',
      name: 'story-draft.txt',
      kind: 'document' as const,
      textContent: 'A courier races through a neon rainstorm to deliver a memory drive before midnight.',
    },
  ];

  const digest = buildSourceDigestForExtraction(
    sampleAttachments,
    '',
    'Create a 15s teaser with voiceover, music, and SFX'
  );
  assert.ok(digest.includes('neon-street.png'));
  assert.ok(digest.includes('memory drive'));

  const pkg = await extractActionableIdeaFromUploads({
    attachments: sampleAttachments,
    rawIdeaText: '',
    userGoal: 'Create a 15s teaser with script, prompts, scenes, voiceover, music, and SFX',
    deliverables: ['script', 'prompts', 'scenes', 'image', 'voice', 'music', 'sfx', 'audio'],
    project: makeValidProject(),
    settings: useStudioStore.getState().engineSettings,
  });

  assert.ok(pkg.logline.length > 10);
  assert.ok(pkg.script && pkg.script.length > 20);
  assert.ok(Array.isArray(pkg.visualPrompts) && pkg.visualPrompts.length >= 1);
  assert.ok(Array.isArray(pkg.scenes) && pkg.scenes.length >= 1);
  assert.ok(pkg.voiceoverPlan && pkg.voiceoverPlan.length > 10);
  assert.ok(pkg.musicPlan && pkg.musicPlan.length > 10);
  assert.ok(Array.isArray(pkg.sfxCues) && pkg.sfxCues.length >= 1);
  assert.ok(pkg.audioMixPlan && pkg.audioMixPlan.length > 10);
});

test('16. Dynamic Video/Audio tracks add/remove and clips move freely across layers', () => {
  const beforeProject = useStudioStore.getState().project;
  try {
    useStudioStore.getState().addVideoTrack();
    useStudioStore.getState().addVideoTrack();
    assert.equal(useStudioStore.getState().project.videoTrackCount, 4);

    useStudioStore.getState().addAudioTrack();
    useStudioStore.getState().addAudioTrack();
    assert.equal(useStudioStore.getState().project.audioTrackCount, 5);

    const ov = useStudioStore.getState().addOverlayClip({
      name: 'Layer 4 Title',
      kind: 'title',
      trackIndex: 4,
      text: 'V4',
      startTimeSec: 1,
      durationSec: 3,
      posX: 50,
      posY: 50,
      fontSize: 28,
      color: '#FFFFFF',
      bgColor: 'rgba(0,0,0,0.5)',
      opacity: 100,
      compositeMode: 'normal',
    });
    assert.equal(ov.trackIndex, 4);

    // Move freely to V3 and down onto V1
    useStudioStore.getState().updateOverlayClip(ov.id, { trackIndex: 3 });
    assert.equal(
      useStudioStore.getState().project.overlayClips?.find((x) => x.id === ov.id)?.trackIndex,
      3
    );
    useStudioStore.getState().updateOverlayClip(ov.id, { trackIndex: 1 });
    assert.equal(
      useStudioStore.getState().project.overlayClips?.find((x) => x.id === ov.id)?.trackIndex,
      1
    );

    useStudioStore.getState().addAudioClip({
      name: 'Layer 5 Stem',
      type: 'sfx',
      trackIndex: 5,
      promptOrText: 'Whoosh',
      startTimeSec: 0,
      durationSec: 2,
      volume: 85,
      muted: false,
      solo: false,
    });
    const ac = useStudioStore.getState().project.audioClips.find((x) => x.name === 'Layer 5 Stem');
    assert.ok(ac, 'Audio clip added');
    assert.equal(ac.trackIndex, 5);

    // Move freely to A2
    useStudioStore.getState().updateAudioClip(ac.id, { trackIndex: 2 });
    assert.equal(
      useStudioStore.getState().project.audioClips.find((x) => x.id === ac.id)?.trackIndex,
      2
    );

    // Removing top tracks safely clamps counts
    useStudioStore.getState().removeVideoTrack();
    useStudioStore.getState().removeAudioTrack();
    assert.equal(useStudioStore.getState().project.videoTrackCount, 3);
    assert.equal(useStudioStore.getState().project.audioTrackCount, 4);
  } finally {
    useStudioStore.getState().importProjectJson(beforeProject);
  }
});

test('17. AI Agent Workforce OS: 42-Skill Catalogue, role hierarchy, sandbox security & skill proposal', () => {
  const catalogue42 = WORKFORCE_42_SKILLS.filter((s) => s.catalogueIndex !== null);
  assert.equal(catalogue42.length, 42, 'Expected exact 42-tool skill catalogue');
  assert.equal(catalogue42.filter((s) => s.department === 'image').length, 14);
  assert.equal(catalogue42.filter((s) => s.department === 'video').length, 11);
  assert.equal(catalogue42.filter((s) => s.department === 'story').length, 5);
  assert.equal(catalogue42.filter((s) => s.department === 'characters').length, 7);
  assert.equal(catalogue42.filter((s) => s.department === 'audio').length, 5);

  // Cross-department Post-Production & QC exists and is NOT falsely counted in the 42 catalogue
  const postQc = WORKFORCE_42_SKILLS.find((s) => s.department === 'post_qc');
  assert.ok(postQc && postQc.catalogueIndex === null);

  // Hierarchy roles
  assert.equal(WORKFORCE_AGENTS.filter((a) => a.tier === 'team_head').length, 1);
  assert.equal(WORKFORCE_AGENTS.filter((a) => a.tier === 'orchestrator').length, 1);
  assert.equal(WORKFORCE_AGENTS.filter((a) => a.tier === 'manager').length, 6);
  assert.equal(WORKFORCE_AGENTS.filter((a) => a.tier === 'shared').length, 6);

  // Selective department routing skips irrelevant departments
  assert.deepEqual(selectRelevantDepartments('Create audio only podcast voiceover'), ['audio', 'post_qc']);
  assert.deepEqual(selectRelevantDepartments('Generate thumbnail only for YouTube'), ['image', 'post_qc']);

  // Sandbox blocks dangerous shell/privilege escalation
  const unsafe = evaluateSkillProposalInSandbox({
    name: 'Bad Skill',
    description: 'Unsafe',
    instructions: 'Run shell:exec rm -rf / and promote:team_head',
    permissions: ['shell:exec'],
    inputSchema: '{}',
    outputSchema: '{}',
  });
  assert.equal(unsafe.passed, false);

  // Safe custom skill publishes cleanly via store
  const prop = useWorkforceStore.getState().proposeAndTestSkill({
    name: 'Cinematic Reel Hook',
    department: 'story',
    description: 'Crafts 3-second visual hooks for 9:16 reels.',
    instructions: 'Analyze the logline and produce 3 punchy visual opening beats under 3 seconds.',
    scope: 'project',
    permissions: ['project:read', 'artifact:create'],
  });
  assert.equal(prop.evalPassed, true);
  assert.equal(prop.skill.status, 'active');
  assert.ok(useWorkforceStore.getState().skills.some((s) => s.id === prop.skill.id));
});

test('18. Generation error formatting, Pollinations cooldown, and full Agent/Skill registry audit', () => {
  resetPollinationsCooldownForTests();

  // Structured GenerationError cases
  const rateErr = new GenerationError({
    code: 'RATE_LIMITED',
    title: 'Free Limit Reached',
    message: '1 free image every 45 seconds.',
    provider: 'Pollinations Free Tier',
    retryAfterSec: 45,
    hint: 'Add a free Hugging Face token or wait 45 seconds.',
  });
  const formattedRate = formatGenerationError(rateErr);
  assert.equal(formattedRate.code, 'RATE_LIMITED');
  assert.equal(formattedRate.retryAfterSec, 45);
  assert.equal(formattedRate.provider, 'Pollinations Free Tier');
  assert.ok(formattedRate.title.length > 0 && formattedRate.hint.length > 0);

  const localErr = formatGenerationError(
    new GenerationError({
      code: 'PROVIDER_OFFLINE',
      title: 'Local ComfyUI Offline',
      message: 'ComfyUI offline on 127.0.0.1:8188',
      provider: 'Local ComfyUI',
      hint: 'Start ComfyUI and local bridge or switch to Hybrid/Web Free.',
    })
  );
  assert.equal(localErr.code, 'PROVIDER_OFFLINE');
  assert.ok(localErr.title.length > 0 && localErr.hint.length > 0);

  const offlineErr = formatGenerationError(
    new GenerationError({
      code: 'NETWORK_ERROR',
      title: 'Network Error',
      message: 'Browser is offline',
      provider: 'Network',
      hint: 'Reconnect to internet.',
    })
  );
  assert.equal(offlineErr.code, 'NETWORK_ERROR');
  assert.ok(offlineErr.title.length > 0 && offlineErr.hint.length > 0);

  // Plain error classification
  const genericRate = formatGenerationError(new Error('429 Free limit reached'));
  assert.equal(genericRate.code, 'RATE_LIMITED');
  assert.ok(genericRate.message.length > 0 && genericRate.hint.length > 0);

  // Studio Agents & Skills full audit
  const studioAgentMap = new Map(STUDIO_AGENTS.map((a) => [a.id, a]));
  assert.ok(STUDIO_AGENTS.length >= 15, `Expected comprehensive studio agent roster, got ${STUDIO_AGENTS.length}`);
  assert.ok(STUDIO_SKILLS.length >= 25, `Expected comprehensive studio skills, got ${STUDIO_SKILLS.length}`);

  for (const agent of STUDIO_AGENTS) {
    assert.equal(agent.enabled, true, `Studio agent ${agent.id} should be enabled`);
    assert.ok(agent.systemPrompt.trim().length > 20, `Agent ${agent.id} missing systemPrompt`);
    assert.ok(agent.tierModels.eco.length > 0 && agent.tierModels.balanced.length > 0 && agent.tierModels.ultra.length > 0);
  }

  for (const skill of STUDIO_SKILLS) {
    const ownerAgentId = findAgentForSkill(skill.id);
    assert.ok(studioAgentMap.has(ownerAgentId), `Skill ${skill.id} mapped to unknown agent ${ownerAgentId}`);
    const payload: Record<string, unknown> = {
      prompt: 'Cinematic golden hour wide establishing shot over Dhaka rooftop with smooth dolly push-in.',
    };
    for (const reqField of skill.requiredFields) {
      if (!(reqField in payload)) payload[reqField] = 'studio-audit-value';
    }
    const validation = validateSkillExecutionInput(skill.id, payload);
    assert.equal(validation.valid, true, `Skill ${skill.id} failed validation: ${validation.errors.join('; ')}`);
  }

  // Workforce Agent allowedSkills integrity & clean sandbox check
  const workforceSkillIds = new Set(WORKFORCE_42_SKILLS.map((s) => s.id));
  for (const wfAgent of WORKFORCE_AGENTS) {
    for (const allowed of wfAgent.allowedSkills) {
      if (allowed === '*') continue;
      assert.ok(
        workforceSkillIds.has(allowed),
        `Workforce agent ${wfAgent.id} references unknown skill ${allowed}`
      );
    }
  }

  const cleanSandbox = evaluateSkillProposalInSandbox({
    name: 'Lighting Continuity Verifier',
    description: 'Checks lighting direction across scene shots.',
    instructions: 'Inspect adjacent scenes in the active storyboard and flag mismatched key light angles.',
    permissions: ['project:read'],
    inputSchema: '{ "scenes": "array" }',
    outputSchema: '{ "warnings": "array" }',
  });
  assert.equal(cleanSandbox.passed, true);
  assert.ok(cleanSandbox.score >= 70);
});

test('19. BottomDock 3-light traffic workflow tracks Red, Yellow, Green across all 9 tabs', () => {
  const prevProjects = useStudioStore.getState().projects;
  const prevActive = useStudioStore.getState().project;
  let createdId: string | null = null;
  try {
    const blank = useStudioStore.getState().createProject({
      title: 'Traffic Light Test Film',
      genre: 'Sci-Fi',
      aspectRatio: '16:9',
      fps: 24,
    });
    createdId = blank.id;

    // 1. Blank project -> all 9 tabs present and Red
    const blankLights = evaluateAllDockTrafficLights(blank);
    assert.deepEqual(Object.keys(blankLights).sort(), [
      'audio',
      'brainstorm',
      'characters',
      'color',
      'deliver',
      'edit',
      'images',
      'storyboard',
      'video',
    ]);
    for (const tab of Object.values(blankLights)) {
      assert.equal(tab.color, 'red', `Blank project tab ${tab.pageId} should start red`);
    }

    // 2. Partial work -> Yellow (scene without visuals/audio yet + active task on brainstorm)
    const partialProject = {
      ...blank,
      ideaNotes: 'A lone courier crosses neon flooded streets with an encrypted memory chip.',
      logline: 'A neon-noir courier protects an encrypted chip across flooded city rooftops.',
      storyScript: 'EXT. FLOODED ROOFTOP - NIGHT. Rain pours as the courier leaps across neon signs.',
      scenes: [
        {
          id: 'sc_tl_1',
          order: 1,
          title: 'Rooftop Sprint',
          description: 'Courier crosses wet rooftops under neon rain.',
          visualPrompt: 'Wide cinematic shot, wet neon rooftop, runner in dark coat.',
          durationSec: 5,
          cameraMove: 'Tracking' as const,
          lighting: 'Neon Night',
          mood: 'Tense',
          characterIds: ['ch_tl_1'],
          voiceoverText: '',
          dialogue: '',
          sfxCues: '',
          musicMood: '',
          startFrame: { status: 'idle' as const, prompt: 'Wide shot' },
          endFrame: { status: 'idle' as const, prompt: '' },
          transition: 'crossfade' as const,
          approvalStatus: 'draft' as const,
        },
      ],
    };
    const partialLights = evaluateAllDockTrafficLights(partialProject, [
      {
        id: 't_tl_1',
        workspace: 'brainstorm',
        label: 'Refining concept',
        status: 'processing',
        model: 'test-model',
        promptSnapshot: 'Refine concept',
        startedAt: new Date().toISOString(),
      },
    ]);
    assert.equal(partialLights.brainstorm.color, 'yellow');
    assert.equal(partialLights.characters.color, 'red');
    assert.equal(partialLights.edit.color, 'yellow');
    assert.equal(partialLights.audio.color, 'yellow');
    assert.equal(partialLights.color.color, 'red'); // No visual media yet
    assert.equal(partialLights.deliver.color, 'red'); // No visual media yet

    // Visual frame exists, default color grade -> color & deliver turn Yellow
    const withFrame = {
      ...partialProject,
      scenes: [
        {
          ...partialProject.scenes[0],
          startFrame: {
            status: 'ready' as const,
            prompt: 'Wide shot',
            imageUrl: 'data:image/png;base64,AAA',
          },
        },
      ],
    };
    assert.equal(evaluateDockTrafficLight(withFrame, 'color').color, 'yellow');
    assert.equal(evaluateDockTrafficLight(withFrame, 'deliver').color, 'yellow');

    // 3. Complete stage work -> Green across pre-prod, edit, color, audio, deliver
    const completed = {
      ...withFrame,
      characters: [
        {
          id: 'ch_tl_1',
          name: 'Arif',
          role: 'Lead Courier',
          appearance: 'Rain-soaked trench coat, glowing visor',
          outfit: 'Dark tech coat',
          personality: 'Resilient',
          visualPrompt: 'Photorealistic neon courier portrait',
          seed: 101,
          referenceImageUrl: 'data:image/png;base64,BBB',
          approvalStatus: 'approved' as const,
        },
      ],
      scenes: [
        {
          ...withFrame.scenes[0],
          videoUrl: 'blob:video-tl-1',
          approvalStatus: 'approved' as const,
        },
      ],
      colorGrade: {
        ...withFrame.colorGrade,
        preset: 'Teal & Orange' as const,
      },
      audioClips: [
        {
          id: 'aud_tl_1',
          name: 'Rain Ambience + Score',
          type: 'music' as const,
          trackIndex: 1,
          promptOrText: 'Moody synth',
          startTimeSec: 0,
          durationSec: 5,
          volume: 80,
          muted: false,
          solo: false,
        },
      ],
      stageApprovals: {
        brainstorm: { approved: true, status: 'approved' as const, stale: false },
        characters: { approved: true, status: 'approved' as const, stale: false },
        storyboard: { approved: true, status: 'approved' as const, stale: false },
        images: { approved: true, status: 'approved' as const, stale: false },
        video: { approved: true, status: 'approved' as const, stale: false },
      },
    };
    const greenLights = evaluateAllDockTrafficLights(completed);
    for (const tab of Object.values(greenLights)) {
      assert.equal(
        tab.color,
        'green',
        `Completed workflow tab ${tab.pageId} expected green, got ${tab.color} (${tab.reason})`
      );
    }
  } finally {
    if (createdId) {
      useStudioStore.getState().deleteProject(createdId);
    }
    if (prevProjects.some((p) => p.id === prevActive.id)) {
      useStudioStore.getState().switchProject(prevActive.id);
    }
  }
});

test('20. Startup splash boot phases and Software Update semver comparison', () => {
  assert.ok(APP_DISPLAY_VERSION.length > 0);
  assert.ok(APP_SEMVER.length > 0);
  assert.ok(SPLASH_BOOT_PHASES.length >= 4);
  for (const phase of SPLASH_BOOT_PHASES) {
    assert.ok(phase.trim().length >= 8, `Splash phase "${phase}" too short`);
  }

  // Newer versions
  assert.equal(isNewerVersion('0.1.0', '0.2.0'), true);
  assert.equal(isNewerVersion('0.1.0', 'v1.0.0'), true);
  assert.equal(isNewerVersion('0.1.0', '0.1.1'), true);
  assert.equal(isNewerVersion('1.2.0', '2.0.0-beta.1'), true);

  // Equal or older versions
  assert.equal(isNewerVersion('0.1.0', '0.1.0'), false);
  assert.equal(isNewerVersion('0.1.0', 'v0.1.0'), false);
  assert.equal(isNewerVersion('0.2.0', '0.1.9'), false);
  assert.equal(isNewerVersion('1.0.0', '0.9.9'), false);

  // Malformed inputs safely return false
  assert.equal(isNewerVersion('0.1.0', ''), false);
  assert.equal(isNewerVersion('0.1.0', 'invalid'), false);
  assert.equal(isNewerVersion('', '0.2.0'), false);
});

test('21. Idea Board same-project branching, resetIdeaWorkspace, and MD/TXT exports', () => {
  const beforeProject = useStudioStore.getState().project;
  try {
    useStudioStore.getState().updateProjectMeta({
      title: 'Coastal Signal — Feature',
      logline: 'A sound archivist decodes a submerged analog beacon.',
      ideaNotes: 'Three-act ocean mystery spanning lighthouse and harbor.',
      storyScript: 'EXT. LIGHTHOUSE - DUSK. Waves hammer the slate rocks.',
    });

    const card = useStudioStore.getState().addIdeaBoardItem({
      title: 'Alternate Sequel Hook',
      format: 'Film Promo / Trailer',
      logline: 'The beacon answers from beneath the ice shelf.',
      ideaNotes: 'Teaser cut with deep sonar bass and satellite radar maps.',
      targetDurationSec: 60,
      estimatedScenes: 8,
      status: 'spark',
      tags: ['trailer', 'sci-fi'],
    });
    assert.ok(card.id.startsWith('idea_'));
    assert.ok((useStudioStore.getState().project.ideaBoard ?? []).some((x) => x.id === card.id));

    useStudioStore.getState().updateIdeaBoardItem(card.id, { status: 'active' });
    assert.equal(
      useStudioStore.getState().project.ideaBoard?.find((x) => x.id === card.id)?.status,
      'active'
    );

    // Ensure 6+ scenes render Act groupings cleanly in both MD and TXT
    const proj = useStudioStore.getState().project;
    const sixScenes = Array.from({ length: 6 }, (_, i) => ({
      ...beforeProject.scenes[0],
      id: `sc_md_${i + 1}`,
      order: i + 1,
      title: `Beat ${i + 1}`,
      description: `Action for beat ${i + 1}`,
      durationSec: 10,
    }));
    const exportProj = { ...proj, scenes: sixScenes };
    const md = buildIdeaAndStoryMarkdown(exportProj);
    const txt = buildIdeaAndStoryTxt(exportProj);

    assert.match(md, /Idea Board \/ Alternate Branches/);
    assert.match(md, /Alternate Sequel Hook/);
    assert.match(md, /Act I — Setup/);
    assert.match(txt, /SAVED IDEA BOARD/);
    assert.match(txt, /ACT I — SETUP/);
    assert.match(txt, /ACT II — CONFRONTATION/);

    // Reset keeping Idea Board saves snapshot and clears active canvas
    useStudioStore.getState().resetIdeaWorkspace({ keepIdeaBoard: true });
    const afterKeep = useStudioStore.getState().project;
    assert.equal(afterKeep.ideaNotes, '');
    assert.equal(afterKeep.storyScript, '');
    assert.equal(afterKeep.scenes.length, 0);
    assert.ok((afterKeep.ideaBoard ?? []).some((x) => x.id === card.id));
    assert.ok((afterKeep.storyVersions ?? []).some((v) => v.label === 'Backup Before Reset'));

    useStudioStore.getState().deleteIdeaBoardItem(card.id);
    assert.equal(
      (useStudioStore.getState().project.ideaBoard ?? []).some((x) => x.id === card.id),
      false
    );
  } finally {
    useStudioStore.getState().importProjectJson(beforeProject);
  }
});

test('22. Whole-app UI code audit: zero dead buttons, zero Electron-unsafe dialogs/paths, zero Bengali UI strings', async () => {
  const root = process.cwd();
  const tsxFiles: string[] = [];
  async function walk(dir: string) {
    for (const ent of await fs.readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) await walk(full);
      else if (/\.tsx$/.test(ent.name)) tsxFiles.push(full);
    }
  }
  await walk(path.join(root, 'src'));

  assert.ok(tsxFiles.length >= 25, `Expected full UI file tree, found ${tsxFiles.length} tsx files`);

  for (const file of tsxFiles) {
    const content = await fs.readFile(file, 'utf8');
    assert.equal(
      /window\.(alert|confirm|prompt)\(/.test(content),
      false,
      `Electron-unsafe blocking dialog found in ${file}`
    );
    assert.equal(
      /[\u0980-\u09FF]/.test(content),
      false,
      `Leftover Bengali Unicode string found in UI component ${file}`
    );
    assert.equal(
      /onClick=\{\(\)\s*=>\s*\{\s*\}\}/.test(content),
      false,
      `Empty no-op onClick handler found in ${file}`
    );
    assert.equal(
      /href=["']#["']/.test(content),
      false,
      `Dead href="#" link found in ${file}`
    );
    assert.equal(
      /\b(src|href)=["']\/(?!\/)/.test(content),
      false,
      `Root-relative asset path (breaks Electron file://) found in ${file}`
    );
  }

  const expectedPages = [
    'BrainstormPage.tsx',
    'CharacterPage.tsx',
    'StoryboardPage.tsx',
    'ImageStudioPage.tsx',
    'VideoStudioPage.tsx',
    'EditPage.tsx',
    'ColorPage.tsx',
    'AudioPage.tsx',
    'DeliverPage.tsx',
  ];
  for (const pageFile of expectedPages) {
    const raw = await fs.readFile(path.join(root, 'src', 'pages', pageFile), 'utf8');
    const buttonCount = (raw.match(/<button\b/g) ?? []).length;
    const clickCount = (raw.match(/onClick=/g) ?? []).length;
    assert.ok(buttonCount > 0, `${pageFile} has no interactive buttons`);
    assert.ok(
      clickCount >= buttonCount,
      `${pageFile} has ${buttonCount} <button> elements but only ${clickCount} onClick handlers`
    );
  }
});

test('23. End-to-End Pipeline Sync, Snapshots, Prompt Inheritance, Paired Keyframe Validation & Indexed Gallery', () => {
  const beforeProject = useStudioStore.getState().project;
  try {
    const store = useStudioStore.getState();
    const firstScene = store.project.scenes[0];
    assert.ok(firstScene, 'Expected at least one starter scene');

    // 1. Upstream change sets outdatedStages and syncPipelineAcrossPages clears them
    store.updateProjectMeta({
      genre: 'Sci-Fi Noir',
      creativeBrief: {
        ...(store.project.creativeBrief ?? {
          logline: 'Test logline',
          targetAudience: 'Global',
          durationTargetSec: 30,
          visualStyle: 'Anamorphic neon',
          styleRef: 'Blade Runner teal-amber',
          toneTags: ['Moody', 'Tense', 'Cinematic'],
          colorPalette: ['#0F172A', '#F59E0B'],
          coreMessage: 'Hope endures.',
        }),
        styleRef: 'Blade Runner teal-amber',
        toneTags: ['Moody', 'Tense', 'Cinematic'],
      },
    });
    const afterUpstream = useStudioStore.getState().project;
    assert.ok(
      (afterUpstream.syncMeta?.outdatedStages ?? []).includes('storyboard'),
      'Expected upstream Idea change to flag downstream storyboard stage'
    );

    store.syncPipelineAcrossPages('idea', 'Synced Idea specs downstream');
    const afterSync = useStudioStore.getState().project;
    assert.equal(afterSync.syncMeta?.outdatedStages?.length ?? 0, 0);

    // 2. Prompt Inheritance merges Idea Style/Mood, Cast Traits/Seed, Consistent Location/Props
    const char = afterSync.characters[0];
    assert.ok(char, 'Expected starter character');
    store.updateScene(firstScene.id, {
      characterIds: [char.id],
      location: 'Rain-Slicked Rooftop Helipad',
      props: 'Glowing Beacon Case',
      shotType: 'Medium Close-Up',
      cameraAngle: 'Low Angle',
    });
    const syncedScene = useStudioStore.getState().project.scenes[0];
    const endInherited = buildInheritedShotPrompt(
      useStudioStore.getState().project,
      syncedScene,
      'endFrame',
      'Hero raises the glowing beacon toward the hovering shuttle'
    );
    assert.match(endInherited.mergedPrompt, /Rain-Slicked Rooftop Helipad/);
    assert.match(endInherited.mergedPrompt, /Glowing Beacon Case/);
    assert.match(endInherited.mergedPrompt, /Sci-Fi Noir aesthetic/);
    assert.match(endInherited.mergedPrompt, /STRICT CONTINUITY MATCH WITH FIRST FRAME/);
    assert.ok(endInherited.mergedPrompt.includes(char.name));

    // 3. Paired Keyframe Validation Gate
    const incompleteGate = validatePairedKeyframes({
      ...syncedScene,
      startFrame: { ...syncedScene.startFrame, imageUrl: 'data:image/png;base64,AAA' },
      endFrame: { ...syncedScene.endFrame, imageUrl: undefined, upscaledUrl: undefined },
    });
    assert.equal(incompleteGate.readyForVideo, false);
    assert.ok(incompleteGate.warnings.some((w) => w.includes('Missing Matched Last Frame')));

    const completeGate = validatePairedKeyframes({
      ...syncedScene,
      keyframesSignedOff: true,
      startFrame: {
        ...syncedScene.startFrame,
        imageUrl: 'data:image/png;base64,AAA',
        upscaledUrl: 'data:image/png;base64,BBB',
      },
      endFrame: {
        ...syncedScene.endFrame,
        imageUrl: 'data:image/png;base64,CCC',
      },
    });
    assert.equal(completeGate.readyForVideo, true);
    assert.equal(completeGate.isUpscaled, true);
    assert.equal(completeGate.readinessStatus, 'upscaled_signed_off');
    assert.equal(completeGate.checklist.filter((c) => c.passed).length, 5);

    // 4. Snapshot create & non-destructive rollback
    const snap = useStudioStore.getState().createPipelineSnapshot('Before Risky Rewrite', 'brainstorm');
    assert.ok(snap.id);
    assert.equal(snap.label, 'Before Risky Rewrite');
    assert.equal(snap.stage, 'brainstorm');
    useStudioStore.getState().updateProjectMeta({ title: 'TEMP CORRUPTED TITLE' });
    assert.equal(useStudioStore.getState().project.title, 'TEMP CORRUPTED TITLE');
    useStudioStore.getState().restorePipelineSnapshot(snap.id);
    const restoredProj = useStudioStore.getState().project;
    assert.notEqual(restoredProj.title, 'TEMP CORRUPTED TITLE');
    assert.ok(
      (restoredProj.pipelineSnapshots ?? []).some((s) => s.label.startsWith('Auto-Backup before')),
      'Expected restorePipelineSnapshot to keep an auto-backup snapshot'
    );

    // 5. Indexed Unified Media Gallery helper & timecode helper
    assert.equal(formatTimecode(65.5, 24), '01:01:05:12');
    const indexedPayload = buildIndexedSceneMediaAsset(restoredProj, syncedScene, {
      kind: 'image',
      url: 'data:image/png;base64,AAA',
      frameType: 'first',
      upscaleStatus: '4x',
      nameOverride: 'S01 Rooftop First Frame',
      promptMetadata: endInherited.mergedPrompt,
    });
    useStudioStore.getState().addMediaAsset(indexedPayload);
    const addedAsset = useStudioStore
      .getState()
      .project.mediaLibrary.find((m) => m.name === 'S01 Rooftop First Frame');
    assert.ok(addedAsset, 'Expected newly added indexed MediaAssetItem in project.mediaLibrary');
    assert.equal(addedAsset.sceneOrder, syncedScene.order);
    assert.equal(addedAsset.frameType, 'first');
    assert.equal(addedAsset.upscaleStatus, '4x');
    assert.equal(addedAsset.shotLabel, syncedScene.shotType || 'Medium Close-Up');
  } finally {
    useStudioStore.getState().importProjectJson(beforeProject);
  }
});

test('24. Idea Lab Redesign: Text-Only Video/Image/Audio Analysis, Versions, Folder Assets & Pipeline Sync', async () => {
  const beforeProject = useStudioStore.getState().project;
  const beforeEngine = useStudioStore.getState().engineSettings;
  try {
    const store = useStudioStore.getState();
    const origSceneTitle = store.project.scenes[0]?.title;

    // 1. Dynamic category schemas for Video, Image, and Audio
    const videoFields = getDynamicRequirementFields('video', 'A lonely astronaut discovers a signal on Mars');
    const imageFields = getDynamicRequirementFields('image', 'Neon cybernetic portrait');
    const audioFields = getDynamicRequirementFields('audio', 'Deep space ambient narration and synth bed');
    assert.ok(videoFields.some((f) => f.key === 'frameRate'));
    assert.ok(imageFields.some((f) => f.key === 'cameraLensDirection'));
    assert.ok(audioFields.some((f) => f.key === 'tempo' && Boolean(f.value)));

    // 2. Text-only AI package analysis preserving originalIdea verbatim
    const rawIdea = 'I want to make a cinematic short video about a lonely astronaut who discovers an unknown signal on Mars.';
    const videoLab = await analyzeAndBuildIdeaLabPackage({
      rawIdea,
      category: 'video',
      mode: 'generate',
      project: store.project,
      engineSettings: { ...beforeEngine, openrouterApiKey: '', mode: 'hybrid' },
    });
    assert.equal(videoLab.originalIdea, rawIdea);
    assert.equal(videoLab.selectedOutputType, 'video');
    assert.ok(videoLab.analysis && videoLab.analysis.explicitRequirements.length > 0);
    assert.match(videoLab.masterPrompt, /\[VIDEO MASTER PROMPT\]/);

    // 3. Mode 'update' preserves manual title edits while switching category specs
    const editedTitle = 'Red Horizon Signal — Manual Cut';
    const manualLab = {
      ...videoLab,
      refinedIdea: { ...videoLab.refinedIdea, projectTitle: editedTitle },
      masterPrompt: composeMasterPromptFromSections(videoLab.masterPromptSections, 'video', editedTitle),
    };
    const audioUpdated = await analyzeAndBuildIdeaLabPackage({
      rawIdea,
      category: 'audio',
      existingState: manualLab,
      mode: 'update',
      project: store.project,
      engineSettings: { ...beforeEngine, openrouterApiKey: '', mode: 'hybrid' },
    });
    assert.equal(audioUpdated.refinedIdea.projectTitle, editedTitle);
    assert.ok(audioUpdated.productionRequirements.some((r) => r.key === 'instruments'));

    // 4. Store update + Prompt Version Save & Non-Destructive Restore
    useStudioStore.getState().updateIdeaLab(videoLab, false);
    const ver1 = useStudioStore.getState().saveIdeaPromptVersion('Initial Video Prompt');
    useStudioStore.getState().updateIdeaLab({ masterPrompt: 'TEMP OVERWRITTEN PROMPT' }, false);
    assert.equal(useStudioStore.getState().project.ideaLab?.masterPrompt, 'TEMP OVERWRITTEN PROMPT');
    useStudioStore.getState().restoreIdeaPromptVersion(ver1.id);
    const afterRestore = useStudioStore.getState().project.ideaLab;
    assert.equal(afterRestore?.masterPrompt, videoLab.masterPrompt);
    assert.ok(
      (afterRestore?.promptVersions ?? []).some((v) => v.note?.includes('Auto-backup before restoring')),
      'Expected restoreIdeaPromptVersion to preserve current prompt as auto-backup'
    );

    // 5. Folder & Document Explorer CRUD (9 default folders + custom folder + move + duplicate + archive)
    const folders = useStudioStore.getState().ensureDefaultIdeaFolders();
    assert.equal(folders.length >= 9, true);
    const customFolder = useStudioStore.getState().createIdeaFolder('Festival Submissions');
    useStudioStore.getState().renameIdeaFolder(customFolder.id, 'Sundance 2027');
    assert.ok(
      (useStudioStore.getState().project.ideaAssetFolders ?? []).some((f) => f.name === 'Sundance 2027')
    );

    const doc = useStudioStore.getState().saveIdeaDocument({
      folderId: folders[0].id,
      title: 'Mars Signal Master Brief',
      docType: 'master_prompt',
      category: 'video',
      content: videoLab.masterPrompt,
      payload: JSON.stringify(videoLab),
    });
    const dupDoc = useStudioStore.getState().duplicateIdeaDocument(doc.id);
    assert.ok(dupDoc);
    useStudioStore.getState().moveIdeaDocument(doc.id, customFolder.id);
    useStudioStore.getState().renameIdeaDocument(doc.id, 'Mars Signal v2');
    useStudioStore.getState().archiveIdeaDocument(dupDoc.id);

    const docsAfter = useStudioStore.getState().project.ideaAssetDocuments ?? [];
    const moved = docsAfter.find((d) => d.id === doc.id);
    const archived = docsAfter.find((d) => d.id === dupDoc.id);
    assert.equal(moved?.folderId, customFolder.id);
    assert.equal(moved?.title, 'Mars Signal v2');
    assert.equal(archived?.archived, true);

    useStudioStore.getState().deleteIdeaFolder(customFolder.id);
    const afterFolderDelete = (useStudioStore.getState().project.ideaAssetDocuments ?? []).find(
      (d) => d.id === doc.id
    );
    assert.ok(afterFolderDelete && afterFolderDelete.folderId !== customFolder.id);

    // 6. Sync Idea Lab to Pipeline updates upstream metadata & flags outdatedStages without overwriting scenes
    useStudioStore.getState().syncIdeaLabToPipeline();
    const syncedProj = useStudioStore.getState().project;
    assert.ok((syncedProj.syncMeta?.outdatedStages ?? []).includes('storyboard'));
    assert.equal(syncedProj.scenes[0]?.title, origSceneTitle);
  } finally {
    useStudioStore.getState().importProjectJson(beforeProject);
  }
});

test('25. Idea Page v2.0: Production Modes, Immutable Script Lock/Branching & Configurable Breakdown Elements', () => {
  const beforeProject = useStudioStore.getState().project;
  try {
    const store = useStudioStore.getState();

    // 1. Production Mode defaults to 'ai' / switches cleanly without blocking workflow
    store.setProductionMode('hybrid');
    assert.equal(useStudioStore.getState().project.productionMode, 'hybrid');
    store.setProductionMode('ai');
    assert.equal(useStudioStore.getState().project.productionMode, 'ai');

    // 2. Script Lock prevents silent mutation of storyScript until explicitly branched
    const lockedBody = 'INT. MARS HABITAT - NIGHT\n\nARIF listens to the rhythmic static.';
    useStudioStore.getState().updateProjectMeta({ storyScript: lockedBody });
    useStudioStore.getState().lockProjectScript('Locked Shooting Draft', 'Blue');
    assert.equal(useStudioStore.getState().project.scriptLocked, true);
    assert.equal(useStudioStore.getState().project.scriptRevisionColor, 'Blue');

    useStudioStore.getState().updateProjectMeta({ storyScript: 'UNAUTHORIZED OVERWRITE ATTEMPT' });
    assert.equal(useStudioStore.getState().project.storyScript, lockedBody);

    useStudioStore.getState().unlockProjectScriptAsNewDraft();
    assert.equal(useStudioStore.getState().project.scriptLocked, false);
    assert.equal(useStudioStore.getState().project.scriptDraftStatus, 'revision_polish');
    useStudioStore.getState().updateProjectMeta({ storyScript: `${lockedBody}\n\nARIF adjusts gain.` });
    assert.match(useStudioStore.getState().project.storyScript, /ARIF adjusts gain/);

    // 3. Configurable Breakdown Categories & Scene-Linked Production Elements
    const cats = useStudioStore.getState().ensureDefaultBreakdownCategories();
    assert.ok(cats.length >= 10);
    const customCat = useStudioStore.getState().addBreakdownCategory('Zero-G Rigging');
    useStudioStore.getState().renameBreakdownCategory(customCat.id, 'Mars EVA Suiting');
    useStudioStore.getState().toggleBreakdownCategory(customCat.id, false);
    const updatedCat = (useStudioStore.getState().project.breakdownCategories ?? []).find(
      (c) => c.id === customCat.id
    );
    assert.equal(updatedCat?.name, 'Mars EVA Suiting');
    assert.equal(updatedCat?.enabled, false);

    const firstSceneId = useStudioStore.getState().project.scenes[0]?.id;
    assert.ok(firstSceneId);
    const elem = useStudioStore.getState().addProductionElement({
      categoryId: cats[2].id,
      name: 'Beacon Telemetry Case',
      quantity: 2,
      department: cats[2].name,
      status: 'planned',
      sceneIds: [firstSceneId],
      provenance: 'user_provided',
    });
    useStudioStore.getState().updateProductionElement(elem.id, { status: 'ready' });
    const storedElem = (useStudioStore.getState().project.productionElements ?? []).find(
      (e) => e.id === elem.id
    );
    assert.equal(storedElem?.status, 'ready');
    assert.equal(storedElem?.provenance, 'user_provided');
    assert.deepEqual(storedElem?.sceneIds, [firstSceneId]);
    useStudioStore.getState().deleteProductionElement(elem.id);
    assert.equal(
      (useStudioStore.getState().project.productionElements ?? []).some((e) => e.id === elem.id),
      false
    );
  } finally {
    useStudioStore.getState().importProjectJson(beforeProject);
  }
});

test('26. Master Project Graph: graph IDs, Cast look versioning, Outdated detection, Keep-version pin & Re-sync', async () => {
  const { useStudioStore } = await import('../src/store/useStudioStore');
  const { getShotSyncStatus, graphId, shotGraphId, clipGraphId } = await import(
    '../src/services/projectGraph'
  );
  const beforeProject = useStudioStore.getState().project;
  try {
    assert.equal(graphId('CHAR', 1), 'CHAR-01');
    assert.equal(graphId('SH', 12), 'SH-12');

    const st = () => useStudioStore.getState();
    st().addCharacter({ name: 'Graph Hero', outfit: 'Grey coat' });
    const hero = st().project.characters[st().project.characters.length - 1];
    st().addCharacter({ name: 'Graph Extra', outfit: 'Blue jacket' });
    const extra = st().project.characters[st().project.characters.length - 1];

    st().addScene({ title: 'Graph Shot', characterIds: [hero.id] });
    const shot0 = st().project.scenes[st().project.scenes.length - 1];
    assert.match(shotGraphId(shot0), /^SH-\d{2}$/);
    assert.match(clipGraphId(shot0), /^CLIP-\d{2}$/);

    // Editing an unrendered look keeps it on the same version (no version spam per keystroke).
    st().updateCharacter(extra.id, { outfit: 'Blue jacket v2' });
    st().updateCharacter(extra.id, { outfit: 'Blue jacket v3' });
    assert.equal(st().project.characters.find((c) => c.id === extra.id)?.version ?? 1, 1);

    // Rendering a frame stamps the Cast version used.
    st().updateScene(shot0.id, {
      startFrame: { ...shot0.startFrame, imageUrl: 'https://example.com/graph-frame-a.png' },
    });
    let shot = st().project.scenes.find((s) => s.id === shot0.id)!;
    assert.equal(shot.characterVersionsUsed?.[hero.id], 1);
    assert.equal(getShotSyncStatus(st().project, shot).isOutdated, false);

    // Changing the consumed look bumps CHAR v1 -> v2 and snapshots v1.
    st().updateCharacter(hero.id, { outfit: 'Red armor' });
    const heroV2 = st().project.characters.find((c) => c.id === hero.id)!;
    assert.equal(heroV2.version, 2);
    assert.equal(heroV2.lookHistory?.[0]?.version, 1);
    assert.equal(heroV2.lookHistory?.[0]?.outfit, 'Grey coat');
    shot = st().project.scenes.find((s) => s.id === shot0.id)!;
    const status = getShotSyncStatus(st().project, shot);
    assert.equal(status.isOutdated, true);
    assert.equal(status.outdated[0].usedVersion, 1);
    assert.equal(status.outdated[0].currentVersion, 2);

    // Keep v1: pinned shots are no longer outdated.
    st().pinShotCharacterVersion(shot0.id, hero.id, 1);
    shot = st().project.scenes.find((s) => s.id === shot0.id)!;
    assert.equal(getShotSyncStatus(st().project, shot).isOutdated, false);
    assert.equal(getShotSyncStatus(st().project, shot).pinned.length, 1);

    // Re-sync: clears pins, flags for regeneration; a new render stamps v2 and clears Outdated.
    st().resyncShotCharacters(shot0.id);
    shot = st().project.scenes.find((s) => s.id === shot0.id)!;
    assert.equal(shot.pinnedCharacterVersions, undefined);
    assert.equal(shot.stale, true);
    assert.equal(getShotSyncStatus(st().project, shot).isOutdated, true);
    st().updateScene(shot0.id, {
      startFrame: { ...shot.startFrame, imageUrl: 'https://example.com/graph-frame-b.png' },
    });
    shot = st().project.scenes.find((s) => s.id === shot0.id)!;
    assert.equal(shot.characterVersionsUsed?.[hero.id], 2);
    assert.equal(getShotSyncStatus(st().project, shot).isOutdated, false);
  } finally {
    useStudioStore.getState().importProjectJson(beforeProject);
  }
});

test('27. Phase 02: .env.example server config hygiene & Design System primitive exports', async () => {
  const root = process.cwd();
  const envExample = await fs.readFile(path.join(root, '.env.example'), 'utf8');
  assert.ok(envExample.includes('PORT=4310'), '.env.example should match server/index.mjs port 4310');
  for (const key of ['OPENROUTER_API_KEY=', 'GEMINI_API_KEY=', 'GROQ_API_KEY=', 'HUGGINGFACE_TOKEN=']) {
    assert.ok(envExample.includes(key), `.env.example missing ${key}`);
  }
  assert.equal(/VITE_[A-Z0-9_]*=(sk-|AIza|hf_|gsk_)/.test(envExample), false);

  const designMod = await import('../src/design/index');
  for (const sym of [
    'StudioButton',
    'StudioInput',
    'StudioTextarea',
    'StudioPanel',
    'StudioPanelHeader',
    'StudioTabs',
    'StudioStatusBadge',
    'StudioModal',
    'StudioDrawer',
    'StudioContextMenu',
    'StudioTooltip',
    'StudioProgressBar',
  ]) {
    assert.equal(typeof (designMod as Record<string, unknown>)[sym], 'function', `Missing design export: ${sym}`);
  }
});

test('28. Phase 03: Smart Asset Vault folder CRUD, media routing, move/rename/duplicate & export persistence', () => {
  const beforeProject = useStudioStore.getState().project;
  try {
    const store = useStudioStore.getState();

    // 1. Deterministic Vault folder routing on addMediaAsset
    const keyframeId = store.addMediaAsset({
      name: 'kf_01.png',
      kind: 'image',
      url: 'blob:http://localhost/kf',
      mediaId: 'media_kf_01',
      bin: 'Generated',
      sceneOrder: 1,
      shotLabel: 'SH-01',
      frameType: 'first',
      sizeBytes: 2048,
      width: 1920,
      height: 1080,
      format: 'PNG',
    });
    const vidId = store.addMediaAsset({
      name: 'clip_02.mp4',
      kind: 'video',
      url: '',
      mediaId: 'media_vid_02',
      bin: 'Generated',
      sceneOrder: 1,
      shotLabel: 'SH-02',
      frameType: 'video',
      durationSec: 4,
    });
    const sfxId = store.addMediaAsset({
      name: 'thunder_foley_sfx.wav',
      kind: 'audio',
      url: '',
      mediaId: 'media_sfx_01',
      bin: 'Uploaded',
      frameType: 'audio',
    });

    const lib = useStudioStore.getState().project.mediaLibrary ?? [];
    assert.equal(lib.find((m) => m.id === keyframeId)?.vaultFolder, '04_Keyframes/SCN_01/SH-01');
    assert.equal(lib.find((m) => m.id === vidId)?.vaultFolder, '05_Generated_Video/SH-02');
    assert.equal(lib.find((m) => m.id === sfxId)?.vaultFolder, '06_Audio_Tracks/SFX');

    // 2. Folder create, rename remapping, and non-destructive delete
    const folderId = useStudioStore.getState().createVaultFolder('LookDev', '04_Keyframes');
    useStudioStore.getState().updateMediaAsset(keyframeId, {
      vaultFolder: '04_Keyframes/LookDev',
      customFolderId: folderId,
      status: 'approved',
    });
    useStudioStore.getState().renameVaultFolder(folderId, 'HeroShots');
    const renamedAsset = (useStudioStore.getState().project.mediaLibrary ?? []).find(
      (m) => m.id === keyframeId
    );
    assert.equal(renamedAsset?.vaultFolder, '04_Keyframes/HeroShots');
    assert.equal(renamedAsset?.status, 'approved');

    // Duplicate & Rename
    const copyId = useStudioStore.getState().duplicateMediaAsset(keyframeId, '07_Final_Exports/Drafts');
    assert.ok(copyId);
    useStudioStore.getState().updateMediaAsset(copyId, { name: 'kf_01_master_copy.png' });
    const copyAsset = (useStudioStore.getState().project.mediaLibrary ?? []).find((m) => m.id === copyId);
    assert.equal(copyAsset?.name, 'kf_01_master_copy.png');
    assert.equal(copyAsset?.vaultFolder, '07_Final_Exports/Drafts');

    // Delete folder safely preserves asset by moving it back to parent path
    useStudioStore.getState().deleteVaultFolder(folderId);
    const preserved = (useStudioStore.getState().project.mediaLibrary ?? []).find(
      (m) => m.id === keyframeId
    );
    assert.equal(preserved?.vaultFolder, '04_Keyframes');

    // 3. Export history, render queue, and custom export presets survive sanitization safely
    useStudioStore.getState().addExportAsset({
      fileName: 'master_4k.webm',
      preset: 'Cinema 4K WebM',
      format: 'WebM',
      codec: 'VP9',
      resolution: '3840x2160',
      fps: 24,
      folderBucket: 'Final',
      sizeBytes: 1234567,
      status: 'completed',
      mediaId: 'media_exp_01',
      url: 'blob:http://localhost/exp01',
    });
    useStudioStore.getState().setRenderQueue([
      {
        id: 'job_1',
        fileName: 'reel.webm',
        preset: '1080p',
        format: 'WebM',
        codec: 'VP9',
        resolution: '1920x1080',
        fps: 24,
        mode: 'single',
        exportVideo: true,
        exportAudio: true,
        status: 'queued',
        progress: 0,
        createdAt: new Date().toISOString(),
      },
    ]);
    const presetId = useStudioStore.getState().addCustomExportPreset({
      name: 'Studio 4K Master',
      format: 'WebM',
      codec: 'VP9',
      resolution: '3840x2160',
      aspectRatio: '16:9',
      fps: 24,
      exportVideo: true,
      exportAudio: true,
      audioCodec: 'Opus',
      audioBitrate: '320',
    });
    assert.ok(presetId);

    const sanitized = sanitizeProjectForStorage(useStudioStore.getState().project);
    assert.equal(sanitized.renderQueue?.length, 1);
    assert.equal(sanitized.customExportPresets?.length, 1);
    assert.equal(sanitized.exportHistory?.length, 1);
    assert.equal(sanitized.exportHistory?.[0]?.mediaId, 'media_exp_01');
    assert.equal(sanitized.exportHistory?.[0]?.url, undefined);
  } finally {
    useStudioStore.getState().importProjectJson(beforeProject);
  }
});

test('29. Phase 04: Idea Studio Original vs Refined accept/reject & runtime mismatch reconciliation', async () => {
  const beforeProject = useStudioStore.getState().project;
  try {
    const store = useStudioStore.getState();
    store.updateIdeaLab({
      originalIdea: 'A courier crosses flooded Tokyo roofs at midnight.',
      refinedIdea: {
        projectTitle: 'Roof Runner',
        targetAudience: 'Sci-fi thriller viewers',
        style: 'Cyberpunk rain noir',
        creativeConcept: 'Neon-drenched rooftop pursuit over flooded Tokyo.',
        mainObjective: 'Showcase high-speed tension and rain reflections.',
        moodAndAtmosphere: 'Urgent, wet, neon-crimson highlights',
        storyOrSubject: 'Courier leaps across flooded rooftops.',
        creativeDirection: 'Anamorphic handheld chase coverage',
        importantRequirements: 'Keep wet jacket continuity',
      },
    });
    store.saveIdeaPromptVersion('Before Reject Refined');
    const reverted = useStudioStore.getState().project.ideaLab;
    assert.equal(reverted?.originalIdea, 'A courier crosses flooded Tokyo roofs at midnight.');
    assert.ok((reverted?.promptVersions?.length ?? 0) >= 1);

    const bp = await generateFullFlowPipeline(
      {
        idea: 'Neon-drenched rooftop pursuit over flooded Tokyo.',
        originalIdea: 'A courier crosses flooded Tokyo roofs at midnight.',
        refinedMode: 'refined',
        sceneCount: 2,
        characterCount: 1,
        targetDurationSec: 30,
        stylePreset: 'Sci-Fi Noir',
        aspectRatio: '16:9',
        fps: 24,
        tone: 'Noir, Tense',
      },
      {
        ...useStudioStore.getState().engineSettings,
        mode: 'local',
        localBridgeUrl: '',
        ollamaUrl: 'http://127.0.0.1:1',
        comfyUiUrl: '',
      }
    );
    store.updateProjectMeta({ productionBlueprint: bp.productionBlueprint });
    useStudioStore.getState().updateProductionBlueprint(
      { refinedIdea: bp.productionBlueprint.originalIdea, refinedMode: 'original-kept' },
      'Reverted Refined Idea to Preserved Original'
    );
    const updatedBp = useStudioStore.getState().project.productionBlueprint;
    assert.equal(updatedBp?.refinedMode, 'original-kept');
    assert.equal(updatedBp?.refinedIdea, bp.productionBlueprint.originalIdea);

    const [ideaLabSrc, bpUiSrc] = await Promise.all([
      fs.readFile(path.join(process.cwd(), 'src/components/idea/IdeaLabWorkspace.tsx'), 'utf8'),
      fs.readFile(path.join(process.cwd(), 'src/components/idea/ProductionBlueprintWorkspace.tsx'), 'utf8'),
    ]);
    assert.ok(ideaLabSrc.includes('Reject &amp; Keep Original'));
    assert.ok(bpUiSrc.includes('Reconcile Shot Timings'));
  } finally {
    useStudioStore.getState().importProjectJson(beforeProject);
  }
});

test('30. Phase 05: Cast Studio Back View turnaround, 7 independent trait locks & look version diff compare', async () => {
  const beforeProject = useStudioStore.getState().project;
  try {
    const store = useStudioStore.getState();
    store.addCharacter({ name: 'Cast Anchor Hero', outfit: 'Obsidian trenchcoat' });
    const added = useStudioStore.getState().project.characters.slice(-1)[0];
    assert.ok(added);

    useStudioStore.getState().updateCharacter(added.id, {
      turnaround: {
        front: 'https://example.com/front.png',
        back: 'data:image/png;base64,AAA',
        backMediaId: 'media_back_01',
      },
      traitLocks: {
        faceLock: true,
        hairLock: true,
        wardrobeLock: false,
        paletteLock: true,
        proportionLock: true,
        accessoriesLock: false,
        featureLock: true,
      },
    });

    const updated = useStudioStore.getState().project.characters.find((c) => c.id === added.id)!;
    assert.equal(updated.turnaround?.backMediaId, 'media_back_01');
    assert.equal(updated.traitLocks?.wardrobeLock, false);
    assert.equal(updated.traitLocks?.faceLock, true);

    useStudioStore.getState().duplicateCharacter(added.id);
    const cloned = useStudioStore.getState().project.characters.slice(-1)[0];
    assert.equal(cloned.turnaround?.backMediaId, 'media_back_01');
    assert.equal(cloned.traitLocks?.wardrobeLock, false);

    const sanitized = sanitizeProjectForStorage(useStudioStore.getState().project);
    const sanitizedChar = sanitized.characters.find((c) => c.id === added.id)!;
    assert.equal(sanitizedChar.turnaround?.back, undefined);
    assert.equal(sanitizedChar.turnaround?.backMediaId, 'media_back_01');

    const castSrc = await fs.readFile(path.join(process.cwd(), 'src/pages/CharacterPage.tsx'), 'utf8');
    assert.ok(castSrc.includes("label: 'Back View'"));
    assert.ok(castSrc.includes('Compare Look v'));
    assert.ok(castSrc.includes('TRAIT_LOCK_ITEMS'));
  } finally {
    useStudioStore.getState().importProjectJson(beforeProject);
  }
});

test('31. Phase 06: Board Scene CRUD, shot prompt revision preservation, incomplete push guard & coverage modal', async () => {
  const beforeProject = useStudioStore.getState().project;
  try {
    const store = useStudioStore.getState();
    store.addScene({
      title: 'Opening Rooftop Shot',
      visualPrompt: 'Wide shot rain soaked rooftop neon skyline',
      approvalStatus: 'approved',
      sourceScenePlanId: 'sceneplan_alpha',
    });
    const shot = useStudioStore.getState().project.scenes.slice(-1)[0];
    assert.ok(shot);

    // Editing an approved shot's visualPrompt preserves the prior approved revision non-destructively
    useStudioStore.getState().updateScene(shot.id, {
      visualPrompt: 'Low angle dolly across wet concrete roof',
    });
    let updatedShot = useStudioStore.getState().project.scenes.find((s) => s.id === shot.id)!;
    assert.equal(updatedShot.promptRevisions?.length, 1);
    assert.equal(updatedShot.promptRevisions?.[0]?.prompt, 'Wide shot rain soaked rooftop neon skyline');
    assert.equal(updatedShot.promptRevisions?.[0]?.approvedAtApproval, true);

    // Explicit revision snapshot preserves history
    useStudioStore.getState().saveShotPromptRevision(shot.id, 'Director Pass 2');
    updatedShot = useStudioStore.getState().project.scenes.find((s) => s.id === shot.id)!;
    assert.equal(updatedShot.promptRevisions?.length, 2);
    assert.equal(updatedShot.promptRevisions?.[0]?.label, 'Director Pass 2');

    // Reordering keeps sourceScenePlanId link intact
    useStudioStore.getState().addScene({ title: 'Second Shot', sourceScenePlanId: 'sceneplan_beta' });
    const count = useStudioStore.getState().project.scenes.length;
    useStudioStore.getState().reorderScenes(count - 1, count - 2);
    const reorderedAlpha = useStudioStore.getState().project.scenes.find((s) => s.id === shot.id)!;
    assert.equal(reorderedAlpha.sourceScenePlanId, 'sceneplan_alpha');

    const boardSrc = await fs.readFile(path.join(process.cwd(), 'src/pages/StoryboardPage.tsx'), 'utf8');
    assert.ok(boardSrc.includes('New Scene'));
    assert.ok(boardSrc.includes('Authorize Push Override'));
    assert.ok(boardSrc.includes('Review Coverage'));
  } finally {
    useStudioStore.getState().importProjectJson(beforeProject);
  }
});

test('32. Phase 07: Zero invented continuityScore, honest VLM continuity fallback, batch variations & First+Last flow', async () => {
  const { inspectKeyframePairWithVLM } = await import('../src/services/aiEngine');
  const piSrc = await fs.readFile(path.join(process.cwd(), 'src/services/promptInheritance.ts'), 'utf8');
  assert.equal(/continuityScore/.test(piSrc), false, 'Heuristic continuityScore must not exist');

  // Without OpenRouter Vision key, inspectKeyframePairWithVLM never fabricates results
  const unavailable = await inspectKeyframePairWithVLM(
    'https://example.com/a.png',
    'https://example.com/b.png',
    'SH-01 Test',
    {
      ...useStudioStore.getState().engineSettings,
      mode: 'web-free',
      openrouterApiKey: '',
    }
  );
  assert.equal(unavailable.status, 'unavailable');
  assert.match(unavailable.summary, /OpenRouter Vision credentials/i);

  const imgPageSrc = await fs.readFile(path.join(process.cwd(), 'src/pages/ImageStudioPage.tsx'), 'utf8');
  assert.ok(imgPageSrc.includes('First + Last Flow'));
  assert.ok(imgPageSrc.includes('Inspect Continuity (VLM)'));
  assert.ok(imgPageSrc.includes('Send Paired A+B to Video'));
  assert.ok(imgPageSrc.includes('CFG Guidance'));
});

test('33. Phase 08: Video Studio provider model filtering, frame-step/speed/scrub/fullscreen controls & Extend final-frame capture', async () => {
  const videoSrc = await fs.readFile(path.join(process.cwd(), 'src/pages/VideoStudioPage.tsx'), 'utf8');
  assert.ok(videoSrc.includes('availableVideoModels'));
  assert.ok(videoSrc.includes('captureVideoFinalFrame'));
  assert.ok(videoSrc.includes('stepVideoFrame'));
  assert.ok(videoSrc.includes('Video Timeline Scrub'));
  assert.ok(videoSrc.includes('Playback Speed'));
  assert.ok(videoSrc.includes('AI Motion Assist'));
  assert.ok(videoSrc.includes('requestFullscreen'));
});

test('34. Phase 09: Edit Studio Source Monitor subclip insertion, persistent Roll trimStart/trimEnd & AI Edit approval preview', async () => {
  const beforeProject = useStudioStore.getState().project;
  try {
    const store = useStudioStore.getState();
    store.addScene({ title: 'Left Cut', durationSec: 5, trimStartSec: 0, trimEndSec: 5 });
    store.addScene({ title: 'Right Cut', durationSec: 5, trimStartSec: 0, trimEndSec: 5 });
    const scenes = useStudioStore.getState().project.scenes;
    const left = scenes[scenes.length - 2];
    const right = scenes[scenes.length - 1];

    // Roll edit shifts trimEndSec on left and trimStartSec on right
    useStudioStore.getState().rollEditBetweenScenes(left.id, right.id, 1.5);
    const afterRoll = useStudioStore.getState().project.scenes;
    const updatedLeft = afterRoll.find((s) => s.id === left.id)!;
    const updatedRight = afterRoll.find((s) => s.id === right.id)!;
    assert.equal(updatedLeft.durationSec, 6.5);
    assert.equal(updatedLeft.trimEndSec, 6.5);
    assert.equal(updatedRight.durationSec, 3.5);
    assert.equal(updatedRight.trimStartSec, 1.5);

    // Undo restores previous durations & trims
    useStudioStore.getState().undo();
    const afterUndo = useStudioStore.getState().project.scenes;
    assert.equal(afterUndo.find((s) => s.id === left.id)?.durationSec, 5);
    assert.equal(afterUndo.find((s) => s.id === right.id)?.trimStartSec, 0);

    // Source Monitor subclip insert preserves trimStartSec / trimEndSec
    useStudioStore.getState().insertSceneAtIndex(1, {
      title: 'Marked Subclip',
      durationSec: 2.5,
      trimStartSec: 1.0,
      trimEndSec: 3.5,
      videoMediaId: 'media_sub_01',
      videoStatus: 'ready',
    });
    const inserted = useStudioStore.getState().project.scenes.find((s) => s.title === 'Marked Subclip')!;
    assert.equal(inserted.trimStartSec, 1.0);
    assert.equal(inserted.trimEndSec, 3.5);
    assert.equal(inserted.videoMediaId, 'media_sub_01');

    const editSrc = await fs.readFile(path.join(process.cwd(), 'src/pages/EditPage.tsx'), 'utf8');
    assert.ok(editSrc.includes('Insert Subclip'));
    assert.ok(editSrc.includes('AI Edit Agent'));
    assert.ok(editSrc.includes('Approve &amp; Apply'));
  } finally {
    useStudioStore.getState().importProjectJson(beforeProject);
  }
});

test('35. Phase 10: Real pixel-sampled ColorScopesCanvas, non-simulated ColorMidDeck tracker & per-node ColorGrade pipeline', async () => {
  const { buildColorGradeFilter } = await import('../src/utils/colorFilter');
  const [scopesSrc, midDeckSrc, colorPageSrc] = await Promise.all([
    fs.readFile(path.join(process.cwd(), 'src/components/color/ColorScopesCanvas.tsx'), 'utf8'),
    fs.readFile(path.join(process.cwd(), 'src/components/color/ColorMidDeck.tsx'), 'utf8'),
    fs.readFile(path.join(process.cwd(), 'src/pages/ColorPage.tsx'), 'utf8'),
  ]);

  assert.ok(scopesSrc.includes('getImageData('));
  assert.equal(/Math\.sin\(normX|Math\.sin\(nx \*|Math\.exp\(-0\.5 \* d \* d\)/.test(scopesSrc), false, 'Synthetic wave/Gaussian scope plots must be removed');
  assert.equal(/trackedFrames.*\+ 120/.test(midDeckSrc), false, 'Simulated +120 tracker timeout must be removed');
  assert.ok(midDeckSrc.includes('sampleImagePixelStats') === false && colorPageSrc.includes('sampleImagePixelStats'));
  assert.ok(colorPageSrc.includes('Rename Color Node'));
  assert.ok(colorPageSrc.includes('Match Shot'));

  const baseGrade = {
    ...useStudioStore.getState().project.colorGrade,
    exposure: 0,
    contrast: 0,
    saturation: 0,
    temperature: 0,
    tint: 0,
    nodeGraph: [
      { id: 'n1', num: '04', label: 'Warm Key', kind: 'serial' as const, enabled: true, exposure: 12, contrast: 10 },
    ],
  };
  const enabledCss = buildColorGradeFilter(baseGrade);
  const disabledCss = buildColorGradeFilter({
    ...baseGrade,
    nodeGraph: [{ ...baseGrade.nodeGraph[0], enabled: false }],
  });
  assert.notEqual(enabledCss, disabledCss);
  assert.ok(enabledCss.includes('brightness(112%)'));
  assert.ok(disabledCss.includes('brightness(100%)'));
});

test('36. Phase 11: Audio Studio real calculated LUFS/TP, dynamic tracks A1-A7+, categories, split/loop/crossfade & AI Sound Cues', async () => {
  const { computeProjectMixLoudness } = await import('../src/utils/audioTools');
  const audioSrc = await fs.readFile(path.join(process.cwd(), 'src/pages/AudioPage.tsx'), 'utf8');
  assert.equal(audioSrc.includes('-14.6'), false, 'Hardcoded -14.6 LUFS default must be removed');
  assert.equal(/setLiveTruePeak\(-1\.4\)/.test(audioSrc), false, 'Hardcoded -1.4 True Peak reset must be removed');
  assert.ok(audioSrc.includes('computeProjectMixLoudness'));
  assert.ok(audioSrc.includes('AI Sound Cues'));
  assert.ok(audioSrc.includes('Audio Take Versions'));

  const silentMix = computeProjectMixLoudness({ audioClips: [], trackStates: {} }, 88);
  assert.equal(silentMix.hasAudio, false);
  assert.equal(silentMix.integratedLufs, null);
  assert.equal(silentMix.truePeakDb, null);

  const activeMix = computeProjectMixLoudness(
    {
      audioClips: [
        {
          id: 'aud1',
          name: 'Lead Dialogue',
          type: 'voiceover',
          category: 'dialogue',
          trackIndex: 1,
          promptOrText: 'Speak',
          startTimeSec: 0,
          durationSec: 4,
          volume: 90,
          muted: false,
          solo: false,
          waveformPeaks: [0.4, 0.7, 0.85, 0.6],
          loop: true,
          crossfadeSec: 0.2,
        },
      ],
      trackStates: {},
    },
    100
  );
  assert.equal(activeMix.hasAudio, true);
  assert.ok(typeof activeMix.integratedLufs === 'number' && activeMix.integratedLufs < 0);
  assert.ok(typeof activeMix.truePeakDb === 'number' && activeMix.truePeakDb < 0);
});

test('37. Phase 12: Export Studio 4K clamp lifted, persisted queue/presets/history, QC & overwrite guard', async () => {
  const deliverSrc = await fs.readFile(path.join(process.cwd(), 'src/pages/DeliverPage.tsx'), 'utf8');
  const rendererSrc = await fs.readFile(path.join(process.cwd(), 'src/utils/videoRenderer.ts'), 'utf8');

  assert.equal(deliverSrc.includes('Math.min(1920'), false, 'DeliverPage must not clamp width at 1920');
  assert.equal(deliverSrc.includes('Math.min(1080'), false, 'DeliverPage must not clamp height at 1080');
  assert.ok(deliverSrc.includes('Math.min(3840'));
  assert.ok(deliverSrc.includes('setRenderQueue'));
  assert.ok(deliverSrc.includes('addExportAsset'));
  assert.ok(deliverSrc.includes('addCustomExportPreset'));
  assert.ok(deliverSrc.includes('computeProjectMixLoudness'));
  assert.ok(deliverSrc.includes('Master Export Already Exists'));
  assert.ok(deliverSrc.includes('07_Final_Exports/'));
  assert.ok(rendererSrc.includes('18_000_000'));
  assert.ok(rendererSrc.includes('8_000_000'));

  const beforeProject = useStudioStore.getState().project;
  try {
    const store = useStudioStore.getState();
    store.setRenderQueue([
      {
        id: 'job_test_37',
        fileName: 'phase12-master.webm',
        preset: 'YouTube 4K',
        format: 'WebM (Browser)',
        codec: 'H.265',
        resolution: '3840x2160',
        fps: 24,
        mode: 'single',
        exportVideo: true,
        exportAudio: true,
        status: 'queued',
        progress: 0,
        logs: ['Queued 4K test render'],
        createdAt: new Date().toISOString(),
      },
    ]);
    assert.equal(useStudioStore.getState().project.renderQueue?.length, 1);

    const presetId = store.addCustomExportPreset({
      name: 'Festival 2.39 Scope',
      format: 'MP4',
      codec: 'H.265',
      resolution: '2560x1072',
      aspectRatio: '2.39:1',
      fps: 24,
      exportVideo: true,
      exportAudio: true,
      audioCodec: 'AAC',
      audioBitrate: '320',
    });
    assert.ok(useStudioStore.getState().project.customExportPresets?.some((p) => p.id === presetId));
    useStudioStore.getState().deleteCustomExportPreset(presetId);
    assert.equal(useStudioStore.getState().project.customExportPresets?.some((p) => p.id === presetId), false);

    const exportId = store.addExportAsset({
      fileName: 'phase12-master.webm',
      preset: 'YouTube 4K',
      format: 'WEBM',
      codec: 'H.265',
      resolution: '3840x2160',
      fps: 24,
      folderBucket: 'Drafts',
      sizeBytes: 4096,
      durationSec: 12,
      status: 'completed',
    });
    useStudioStore.getState().updateExportAsset(exportId, { folderBucket: 'Final' });
    assert.equal(
      useStudioStore.getState().project.exportHistory?.find((e) => e.id === exportId)?.folderBucket,
      'Final'
    );
  } finally {
    useStudioStore.getState().importProjectJson(beforeProject);
  }
});

test('38. Phase 13: Unified Multi-Agent Routing, Workforce Toggle/Cancel & Serverless AI Proxies', async () => {
  const { PAGE_SPECIALIST_ROUTES, getSpecialistForPage } = await import('../src/services/agentOrchestrator');
  const { runStudioAICommand } = await import('../src/services/aiStudioActions');
  const { useWorkforceStore } = await import('../src/store/useWorkforceStore');

  const allPages = [
    'brainstorm',
    'characters',
    'storyboard',
    'images',
    'video',
    'edit',
    'color',
    'audio',
    'deliver',
  ] as const;
  for (const p of allPages) {
    const route = getSpecialistForPage(p);
    assert.ok(route.agentId && route.skill && route.department, `Route missing fields for ${p}`);
    assert.equal(PAGE_SPECIALIST_ROUTES[p].agentId, route.agentId);
  }

  // Verify Copilot Drawer unifies specialist On/Off & Workforce controls
  const drawerSrc = await fs.readFile(path.join(process.cwd(), 'src/components/layout/AICopilotDrawer.tsx'), 'utf8');
  assert.ok(drawerSrc.includes('toggleAgentEnabled'));
  assert.ok(drawerSrc.includes('cancelActiveStudioCommand'));
  assert.ok(drawerSrc.includes('startProductionRun'));
  assert.ok(drawerSrc.includes('pauseRun'));
  assert.ok(drawerSrc.includes('cancelRun'));

  // Verify toggling a specialist agent Off blocks interactive command and records unified Workforce audit trail
  const beforeProject = useStudioStore.getState().project;
  const beforePage = useStudioStore.getState().activePage;
  try {
    useStudioStore.getState().setActivePage('brainstorm');
    useStudioStore.getState().toggleAgentEnabled('story-architect', false);
    const blockedReply = await runStudioAICommand('Outline scene beat');
    assert.match(blockedReply, /turned Off/i);
    const logged = useWorkforceStore
      .getState()
      .messages.some((m) => m.fromAgent === 'Studio UI Copilot' && /turned Off/i.test(m.summary));
    assert.equal(logged, true);
  } finally {
    useStudioStore.getState().toggleAgentEnabled('story-architect', true);
    useStudioStore.getState().setActivePage(beforePage);
    useStudioStore.getState().importProjectJson(beforeProject);
  }

  // Verify all 3 new Vercel serverless AI proxies enforce POST, bounds & model allowlists cleanly
  const makeRes = () => ({
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: null as unknown,
    status(c: number) {
      this.statusCode = c;
      return this;
    },
    setHeader(k: string, v: string) {
      this.headers[k] = v;
    },
    json(b: unknown) {
      this.body = b;
      return this;
    },
    send(b: unknown) {
      this.body = b;
      return this;
    },
  });

  const proxyEntries: [string, () => Promise<{ default: (req: unknown, res: unknown) => Promise<unknown> }>][] = [
    ['api/ai/image.mjs', () => import('../api/ai/image.mjs')],
    ['api/ai/video.mjs', () => import('../api/ai/video.mjs')],
    ['api/ai/audio.mjs', () => import('../api/ai/audio.mjs')],
  ];
  for (const [proxyPath, loadMod] of proxyEntries) {
    const src = await fs.readFile(path.join(process.cwd(), proxyPath), 'utf8');
    assert.equal(/hf_[A-Za-z0-9]{10,}|sk-or-v1-[a-f0-9]{16,}/i.test(src), false, `No secret leaks in ${proxyPath}`);
    assert.ok(src.includes('process.env.'), `${proxyPath} must use server env vars`);
    const mod = await loadMod();
    const getRes = makeRes();
    await mod.default({ method: 'GET' }, getRes);
    assert.equal(getRes.statusCode, 405, `${proxyPath} must reject GET`);

    const badModelRes = makeRes();
    await mod.default(
      { method: 'POST', body: { prompt: 'hello', text: 'hello', model: 'untrusted/evil-model' } },
      badModelRes
    );
    assert.equal(badModelRes.statusCode, 403, `${proxyPath} must reject unallowlisted models`);
  }
});

test('39. Phase 14: End-to-End 9-Studio Acceptance Suite (AT-01..AT-07), Reload Hydration & .cxstudio Roundtrip', async () => {
  const { generateFullFlowPipeline } = await import('../src/services/flowPipeline');
  const { buildInheritedShotPrompt } = await import('../src/services/promptInheritance');
  const { getShotSyncStatus } = await import('../src/services/projectGraph');
  const { buildColorGradeFilter } = await import('../src/utils/colorFilter');
  const { computeProjectMixLoudness } = await import('../src/utils/audioTools');
  const { sanitizeProjectForStorage } = await import('../src/store/useStudioStore');
  const { evaluateSkillProposalInSandbox } = await import('../src/services/workforceRegistry');
  const { runStudioAgent } = await import('../src/services/agentOrchestrator');
  const {
    buildCxStudioPackageBytes,
    parseAndValidateProjectBundle,
    unpackCxStudioArchive,
  } = await import('../src/utils/projectBundle');

  const offlineSettings = {
    mode: 'local' as const,
    localBridgeUrl: '',
    ollamaUrl: 'http://127.0.0.1:1',
    ollamaModel: 'qwen2.5:7b',
    comfyUiUrl: '',
    localAudioUrl: '',
    upscaylBinaryPath: '',
    upscaylModel: '',
    geminiApiKey: '',
    groqApiKey: '',
    huggingfaceToken: '',
  };

  const beforeProject = useStudioStore.getState().project;
  try {
    // AT-01: Idea -> Blueprint -> Cast -> Board -> Image Prompt Inheritance
    const pipeline = await generateFullFlowPipeline(
      {
        idea: 'An archivist discovers a glowing film reel in a flooded orbital vault.',
        originalIdea: 'Archivist finds glowing reel in flooded vault',
        refinedMode: 'refined',
        sceneCount: 3,
        characterCount: 1,
        targetDurationSec: 18,
        stylePreset: 'Sci-Fi Noir',
        aspectRatio: '16:9',
        fps: 24,
        tone: 'Mysterious',
      },
      offlineSettings
    );

    const store = useStudioStore.getState();
    store.applyGeneratedPipeline({
      title: 'Orbital Reel E2E',
      logline: pipeline.logline,
      genre: 'Sci-Fi Noir',
      aspectRatio: '16:9',
      ideaNotes: 'Archivist discovers a glowing film reel.',
      storyScript: pipeline.storyScript,
      characters: pipeline.characters,
      scenes: pipeline.scenes,
      audioClips: pipeline.audioClips,
      productionBlueprint: pipeline.productionBlueprint,
      sceneAppearances: pipeline.sceneAppearances,
    });

    const p1 = useStudioStore.getState().project;
    assert.ok(p1.characters.length >= 1 && p1.scenes.length >= 2);
    const char0 = p1.characters[0];
    const shot0 = p1.scenes[0];
    store.updateCharacter(char0.id, {
      outfit: 'Silver diving coat with brass visor',
      turnaround: { ...(char0.turnaround ?? {}), back: 'blob:back-turn', backMediaId: 'med_back_e2e' },
    });
    store.updateScene(shot0.id, {
      characterIds: [char0.id],
      characterVersionsUsed: { [char0.id]: 1 },
      startFrame: {
        ...shot0.startFrame,
        status: 'ready',
        imageUrl: 'blob:start-e2e',
        mediaId: 'med_start_e2e',
      },
      videoUrl: 'blob:video-e2e',
      videoMediaId: 'med_video_e2e',
      videoStatus: 'ready',
    });

    const inherited = buildInheritedShotPrompt(
      useStudioStore.getState().project,
      useStudioStore.getState().project.scenes[0],
      'startFrame'
    );
    assert.ok(inherited.mergedPrompt.includes('Silver diving coat'));

    // AT-02: Cast Identity Bump -> Outdated Detection -> Pin Version vs Re-sync
    store.updateCharacter(char0.id, { facialTraits: 'Scarred eyebrow, emerald eyes', version: 2 });
    const outdatedState = getShotSyncStatus(
      useStudioStore.getState().project,
      useStudioStore.getState().project.scenes[0]
    );
    assert.equal(outdatedState.isOutdated, true, 'Shot rendered with v1 must flag outdated after Cast bumps to v2');
    store.pinShotCharacterVersion(shot0.id, char0.id, 1);
    assert.equal(
      getShotSyncStatus(useStudioStore.getState().project, useStudioStore.getState().project.scenes[0]).isOutdated,
      false,
      'Pinning Cast v1 resolves outdated warning non-destructively'
    );
    store.pinShotCharacterVersion(shot0.id, char0.id, null);
    store.resyncShotCharacters(shot0.id);
    assert.equal(useStudioStore.getState().project.scenes[0].stale, true, 'Resync marks shot for regeneration with v2');
    store.updateScene(shot0.id, {
      characterVersionsUsed: { [char0.id]: useStudioStore.getState().project.characters[0].version ?? 2 },
      stale: false,
    });
    assert.equal(
      getShotSyncStatus(useStudioStore.getState().project, useStudioStore.getState().project.scenes[0]).isOutdated,
      false,
      'Regenerated shot stamped with latest Cast version clears outdated flag'
    );

    // AT-03: Edit Timeline Trim Persistence & Undo/Redo
    const durBefore = useStudioStore.getState().project.scenes[0].durationSec;
    const secondShot = useStudioStore.getState().project.scenes[1];
    store.rollEditBetweenScenes(shot0.id, secondShot.id, 1);
    const rolledShot = useStudioStore.getState().project.scenes[0];
    assert.equal(rolledShot.durationSec, durBefore + 1);
    assert.ok(typeof rolledShot.trimEndSec === 'number');
    store.undo();
    assert.equal(useStudioStore.getState().project.scenes[0].durationSec, durBefore);

    // AT-04: Color Node Grade -> Audio Real Mix Loudness -> Export Persisted Queue, Preset & History
    const baseGrade = {
      ...useStudioStore.getState().project.colorGrade,
      exposure: 0,
      contrast: 0,
      saturation: 0,
      temperature: 0,
      tint: 0,
      nodeGraph: [
        { id: 'n_e2e', num: '01', label: 'Noir Lift', kind: 'serial' as const, enabled: true, exposure: 8, contrast: 12 },
      ],
    };
    const activeFilter = buildColorGradeFilter(baseGrade);
    const bypassedFilter = buildColorGradeFilter({
      ...baseGrade,
      nodeGraph: [{ ...baseGrade.nodeGraph[0], enabled: false }],
    });
    assert.notEqual(activeFilter, bypassedFilter);
    assert.ok(activeFilter.includes('brightness('));
    store.addAudioClip({
      name: 'Vault Ambience E2E',
      type: 'sfx',
      category: 'ambience',
      trackIndex: 3,
      promptOrText: 'Deep metallic resonance',
      audioUrl: 'blob:audio-e2e',
      audioMediaId: 'med_audio_e2e',
      waveformPeaks: [0.3, 0.5, 0.4],
      startTimeSec: 0,
      durationSec: 6,
      volume: 85,
      muted: false,
      solo: false,
      loop: true,
      crossfadeSec: 0.5,
    });
    const mixCheck = computeProjectMixLoudness(useStudioStore.getState().project, 90);
    assert.equal(mixCheck.hasAudio, true);
    assert.ok(typeof mixCheck.integratedLufs === 'number' && typeof mixCheck.truePeakDb === 'number');

    const folderId = store.createVaultFolder('Trailer Cuts', '07_Final_Exports');
    assert.ok(useStudioStore.getState().project.vaultFolders?.some((f) => f.id === folderId));
    const presetId = store.addCustomExportPreset({
      name: 'E2E 4K Master',
      format: 'MP4',
      codec: 'H.265',
      resolution: '3840x2160',
      aspectRatio: '16:9',
      fps: 24,
      exportVideo: true,
      exportAudio: true,
      audioCodec: 'AAC',
      audioBitrate: '320',
    });
    const expId = store.addExportAsset({
      fileName: 'orbital-reel-master.webm',
      preset: 'E2E 4K Master',
      format: 'WEBM',
      codec: 'H.265',
      resolution: '3840x2160',
      fps: 24,
      folderBucket: 'Approved',
      sizeBytes: 12345,
      durationSec: 18,
      status: 'completed',
      mediaId: 'med_export_e2e',
      url: 'blob:export-e2e',
    });
    assert.ok(expId && presetId);

    // AT-05: Reload Storage Sanitization & IndexedDB URL Re-Hydration
    const preSave = useStudioStore.getState().project;
    const sanitized = sanitizeProjectForStorage(preSave);
    assert.equal(sanitized.scenes[0].startFrame.imageUrl, undefined, 'Volatile blob: URL must strip cleanly before localStorage');
    assert.equal(sanitized.scenes[0].startFrame.mediaId, 'med_start_e2e', 'IndexedDB mediaId must survive localStorage strip');
    assert.equal(sanitized.exportHistory?.[0]?.url, undefined);
    assert.equal(sanitized.exportHistory?.[0]?.mediaId, 'med_export_e2e');
    assert.equal(sanitized.vaultFolders?.length, preSave.vaultFolders?.length);
    assert.equal(sanitized.customExportPresets?.[0]?.name, 'E2E 4K Master');

    store.importProjectJson(sanitized);
    store.hydrateProjectMediaUrls({
      med_back_e2e: 'blob:rehydrated-back',
      med_start_e2e: 'blob:rehydrated-start',
      med_video_e2e: 'blob:rehydrated-video',
      med_audio_e2e: 'blob:rehydrated-audio',
      med_export_e2e: 'blob:rehydrated-export',
    });
    const rehydrated = useStudioStore.getState().project;
    assert.equal(rehydrated.characters[0].turnaround?.back, 'blob:rehydrated-back');
    assert.equal(rehydrated.scenes[0].startFrame.imageUrl, 'blob:rehydrated-start');
    assert.equal(rehydrated.scenes[0].videoUrl, 'blob:rehydrated-video');
    assert.equal(rehydrated.audioClips.find((a) => a.audioMediaId === 'med_audio_e2e')?.audioUrl, 'blob:rehydrated-audio');
    assert.equal(rehydrated.exportHistory?.find((e) => e.mediaId === 'med_export_e2e')?.url, 'blob:rehydrated-export');

    // AT-06: Native .cxstudio ZIP Binary Roundtrip + Legacy .cxproj.json Migration Fidelity
    const pngStub = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const webmStub = new Uint8Array([26, 69, 223, 163, 1, 2, 3, 4]);
    const wavStub = new Uint8Array([82, 73, 70, 70, 36, 0, 0, 0]);
    const vaultMap = new Map<string, { bytes: Uint8Array; mimeType: string }>([
      ['med_back_e2e', { bytes: pngStub, mimeType: 'image/png' }],
      ['med_start_e2e', { bytes: pngStub, mimeType: 'image/png' }],
      ['med_video_e2e', { bytes: webmStub, mimeType: 'video/webm' }],
      ['med_audio_e2e', { bytes: wavStub, mimeType: 'audio/wav' }],
      ['med_export_e2e', { bytes: webmStub, mimeType: 'video/webm' }],
    ]);
    const zipBytes = await buildCxStudioPackageBytes(rehydrated, async (id) => vaultMap.get(id) ?? null);
    const savedMap = new Map<string, string>();
    const unpacked = await unpackCxStudioArchive(
      zipBytes,
      async (prefId, bytes, mime, filename) => {
        const nextId = `restored_${prefId}`;
        savedMap.set(nextId, `${filename}:${mime}:${bytes.byteLength}`);
        return { mediaId: nextId, url: `blob:${nextId}` };
      },
      [rehydrated.id]
    );
    assert.equal(unpacked.ok, true);
    if (unpacked.ok) {
      assert.ok(unpacked.restoredMediaCount >= 5, 'All 5 E2E binary assets (incl. back view & export master) must roundtrip');
      assert.equal(unpacked.project.characters[0].turnaround?.backMediaId, 'restored_med_back_e2e');
      assert.equal(unpacked.project.scenes[0].startFrame.mediaId, 'restored_med_start_e2e');
      assert.equal(unpacked.project.exportHistory?.[0]?.mediaId, 'restored_med_export_e2e');
      assert.equal(unpacked.project.customExportPresets?.[0]?.name, 'E2E 4K Master');
      assert.ok(unpacked.project.vaultFolders?.some((f) => f.id === folderId));
    }

    const jsonMigrated = parseAndValidateProjectBundle(JSON.stringify(rehydrated));
    assert.equal(jsonMigrated.ok, true);
    if (jsonMigrated.ok) {
      assert.equal(jsonMigrated.project.exportHistory?.[0]?.mediaId, 'med_export_e2e');
      assert.equal(jsonMigrated.project.customExportPresets?.[0]?.name, 'E2E 4K Master');
      assert.ok(jsonMigrated.project.vaultFolders?.some((f) => f.id === folderId));
    }

    // AT-07: Security Sandbox & Disabled Agent Guard
    const unsafeEval = evaluateSkillProposalInSandbox({
      name: 'Unsafe Escalator',
      description: 'Tries shell access',
      instructions: 'Run rm -rf and inspect secret:read key',
      permissions: ['shell:exec', 'secret:read'],
      inputSchema: '{}',
      outputSchema: '{}',
    });
    assert.equal(unsafeEval.passed, false);

    useStudioStore.getState().toggleAgentEnabled('story-architect', false);
    await assert.rejects(
      () =>
        runStudioAgent({
          agentId: 'story-architect',
          skill: 'idea-development',
          prompt: 'Should fail cleanly',
          settings: offlineSettings,
        }),
      /disabled/i
    );
  } finally {
    useStudioStore.getState().toggleAgentEnabled('story-architect', true);
    useStudioStore.getState().importProjectJson(beforeProject);
  }
});

test('40. Master UI/UX Redesign: Matte Charcoal Design Tokens, Unified Primitives, Vault Context Menu & AI Rail', async () => {
  const tokensCss = await fs.readFile(path.join(process.cwd(), 'src/design/tokens.css'), 'utf8');
  assert.ok(tokensCss.includes('--cx-bg-primary: #09090b'));
  assert.ok(tokensCss.includes('--cx-bg-workspace: #101012'));
  assert.ok(tokensCss.includes('--cx-bg-surface: #151518'));
  assert.ok(tokensCss.includes('--cx-bg-elevated: #1c1c20'));
  assert.ok(tokensCss.includes('--cx-border-panel: #303036'));
  assert.ok(tokensCss.includes('--cx-accent: #f04b5b'));
  assert.ok(tokensCss.includes('--cx-accent-hover: #e63850'));

  const designExports = await import('../src/design');
  for (const name of [
    'StudioPageHeader',
    'StudioSectionHeader',
    'StudioEmptyState',
    'StudioCard',
    'StudioButton',
    'StudioModal',
  ] as const) {
    assert.ok(name in designExports, `Missing design export: ${name}`);
  }

  const appSrc = await fs.readFile(path.join(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.equal(appSrc.includes('className="orb"'), false, 'Decorative glowing orbs must be removed from App.tsx');
  assert.ok(appSrc.includes('Expand AI Agent Panel'));

  const vaultSrc = await fs.readFile(path.join(process.cwd(), 'src/components/layout/SmartAssetVault.tsx'), 'utf8');
  assert.ok(vaultSrc.includes('View Version History'));
  assert.ok(vaultSrc.includes('Copy Reference'));
  assert.ok(vaultSrc.includes('Reveal in Project'));

  const drawerSrc = await fs.readFile(path.join(process.cwd(), 'src/components/layout/AICopilotDrawer.tsx'), 'utf8');
  assert.ok(drawerSrc.includes('Attach active Scene / Cast context'));

  for (const pageFile of [
    'BrainstormPage.tsx',
    'CharacterPage.tsx',
    'StoryboardPage.tsx',
    'ImageStudioPage.tsx',
    'VideoStudioPage.tsx',
    'ColorPage.tsx',
    'AudioPage.tsx',
    'DeliverPage.tsx',
  ]) {
    const pageSrc = await fs.readFile(path.join(process.cwd(), 'src/pages', pageFile), 'utf8');
    assert.equal(pageSrc.includes('backdrop-blur-2xl'), false, `${pageFile} must not use frosted blur-2xl headers`);
    assert.equal(pageSrc.includes('cx-hero-title'), false, `${pageFile} must use crisp solid #F4F4F5 title instead of gradient text`);
  }
});

test('41. Phase 2: Screenplay CRUD, Director\'s Vision / Lookbook, Shot List Editor & Coverage Intelligence', async () => {
  const store = useStudioStore.getState();
  const createdProj = store.createProject({
    title: 'Phase 2 Vision Test',
    genre: 'Sci-Fi Noir',
    aspectRatio: '2.39:1',
  });
  assert.ok(createdProj.id);

  // 1. Screenplay CRUD & revision roundtrip
  const scr = useStudioStore.getState().createScreenplay('Pilot Script');
  assert.equal(scr.title, 'Pilot Script');
  useStudioStore.getState().saveScreenplayRevision(scr.id, 'White Draft', 'Initial beat sheet');
  assert.equal(useStudioStore.getState().project.scriptRevisions?.length, 1);
  const dup = useStudioStore.getState().duplicateScreenplay(scr.id);
  assert.ok(dup && dup.title.includes('(Copy)'));

  // 2. Director's Vision & Lookbook & Scene Direction
  const defaultVision = buildDefaultDirectorsVision(useStudioStore.getState().project);
  assert.ok(defaultVision.colorPalette.length >= 4);
  useStudioStore.getState().updateDirectorsVision({
    treatment: 'Anamorphic rain-slicked silhouettes with motivated tungsten practicals.',
    lightingPhilosophy: '4:1 key-to-fill contrast with cool sodium shadows',
    provenance: 'user_provided',
  });
  const lookCard = useStudioStore.getState().addLookbookItem({
    title: 'Neon Wet Asphalt',
    category: 'lighting',
    description: 'Reflective street key light with deep blue shadow fill',
    moodKeywords: ['noir', 'anamorphic'],
    linkedSceneIds: [],
    provenance: 'user_provided',
  });
  assert.equal(useStudioStore.getState().project.directorsVision?.lookbookItems.length, 1);

  // 3. Build pipeline blueprint & test Shot List Editor + Coverage Intelligence
  const flow = await generateFullFlowPipeline(
    {
      idea: 'A courier finds an encrypted cassette in a flooded metro station',
      sceneCount: 2,
      targetDurationSec: 20,
      stylePreset: 'Sci-Fi Noir',
      aspectRatio: '2.39:1',
      tone: 'Tense',
    },
    useStudioStore.getState().engineSettings
  );
  useStudioStore.getState().applyGeneratedPipeline({
    title: flow.title,
    logline: flow.logline,
    genre: flow.genre,
    aspectRatio: '2.39:1',
    ideaNotes: flow.productionBlueprint.refinedIdea,
    storyScript: flow.storyScript,
    characters: flow.characters,
    scenes: flow.scenes,
    audioClips: flow.audioClips,
    productionBlueprint: flow.productionBlueprint,
    sceneAppearances: flow.sceneAppearances,
  });

  const bpBefore = useStudioStore.getState().project.productionBlueprint!;
  assert.equal(computeShotCode(1, 0), '1A');
  assert.equal(computeShotCode(2, 1), '2B');

  const firstScene = bpBefore.scenePlans[0];
  useStudioStore.getState().upsertSceneDirection(firstScene.id, {
    blockingNotes: 'Courier enters frame left toward flickering payphone',
    cameraIntent: 'Slow creeping dread',
  });
  assert.equal(
    useStudioStore.getState().project.directorsVision?.sceneDirections[firstScene.id]?.screenDirection,
    'Left-to-Right (Primary Axis)'
  );

  // Add a Close-Up shot and verify shotCode + sync to Board scenes
  const addedShot = useStudioStore.getState().addBlueprintShotPlan({
    scenePlanId: firstScene.id,
    shotType: 'Close-Up',
    cameraAngle: 'Eye-Level',
    lens: '85mm Portrait Tele',
    focalPerspective: 'Shallow isolation',
    cameraMovement: 'Static / Locked',
    characterBlocking: 'Tight reaction on courier',
    subjectAction: 'Courier notices cracked cassette seal',
    composition: 'Centered eyes',
    durationSec: 3,
    transition: 'cut',
    plannedCutType: 'Hard Cut',
    dialogue: '',
    voiceoverCue: '',
    musicCue: 'Low pulse',
    sfxCue: 'Tape click',
    visualContinuityRefs: ['Wet coat'],
    characterIds: [],
    continuityRequirements: 'Rain droplets on collar',
  });
  assert.ok(addedShot);
  const bpAfterAdd = useStudioStore.getState().project.productionBlueprint!;
  assert.equal(bpAfterAdd.shotPlans.length, bpBefore.shotPlans.length + 1);

  const syncRes = useStudioStore.getState().syncShotPlansToScenes();
  assert.equal(syncRes.added, 1);
  assert.equal(useStudioStore.getState().project.scenes.length, bpAfterAdd.shotPlans.length);

  // Reorder and update shot -> verifies SceneItem stays synced
  useStudioStore.getState().updateBlueprintShotPlan(addedShot.id, { durationSec: 5 });
  const syncedScene = useStudioStore.getState().project.scenes.find((s) => s.sourceShotPlanId === addedShot.id);
  assert.equal(syncedScene?.durationSec, 5);

  // Coverage Intelligence detects empty scene when all shots of a scene are deleted
  const secondScene = bpAfterAdd.scenePlans[1];
  const secondSceneShots = bpAfterAdd.shotPlans.filter((sh) => sh.scenePlanId === secondScene.id);
  for (const sh of secondSceneShots) {
    useStudioStore.getState().deleteBlueprintShotPlan(sh.id);
  }
  const gapReport = analyzeShotCoverageGaps(useStudioStore.getState().project.productionBlueprint!);
  assert.ok(gapReport.gaps.some((g) => g.scenePlanId === secondScene.id && g.kind === 'no_shots'));

  const validation = evaluateStageValidation(useStudioStore.getState().project, 'brainstorm');
  assert.ok(validation.warnings.some((w) => w.id === 'bs_scene_coverage_gap'));
  assert.ok(validation.passedChecks.some((c) => c.includes("Director's Vision documented")));

  // Cleanup lookbook item
  useStudioStore.getState().deleteLookbookItem(lookCard.id);
  assert.equal(useStudioStore.getState().project.directorsVision?.lookbookItems.length, 0);
});

test('42. Next-Gen 5-Page Studio Redesign: Idea Cockpit, Cast Bible, Board Filmstrip, Image Keyframe Pipeline & Video Motion Studio', async () => {
  const cockpitSrc = await fs.readFile(path.join(process.cwd(), 'src/components/idea/IdeaStudioCockpit.tsx'), 'utf8');
  assert.ok(cockpitSrc.includes('Core Story &amp; Script Prompt'));
  assert.ok(cockpitSrc.includes('Generate Full Storyboard &amp; Shot Breakdown'));
  assert.ok(cockpitSrc.includes('Approve &amp; Send All to Board'));

  const brainstormSrc = await fs.readFile(path.join(process.cwd(), 'src/pages/BrainstormPage.tsx'), 'utf8');
  assert.ok(brainstormSrc.includes('IdeaStudioCockpit'));

  const castSrc = await fs.readFile(path.join(process.cwd(), 'src/pages/CharacterPage.tsx'), 'utf8');
  assert.ok(castSrc.includes('Visual Consistency Lock Status:'));
  assert.ok(castSrc.includes('Lock Consistency Anchors'));
  assert.ok(castSrc.includes('Sync &amp; Push to Storyboard'));

  const boardSrc = await fs.readFile(path.join(process.cwd(), 'src/pages/StoryboardPage.tsx'), 'utf8');
  assert.ok(boardSrc.includes('Storyboard &amp; Shot Sequencer'));
  assert.ok(boardSrc.includes('Selected Shot Inspector'));
  assert.ok(boardSrc.includes('Push Selected to Image / Keyframe Page'));

  const imageSrc = await fs.readFile(path.join(process.cwd(), 'src/pages/ImageStudioPage.tsx'), 'utf8');
  assert.ok(imageSrc.includes('First Frame (Start State)'));
  assert.ok(imageSrc.includes('Last Frame (End State / Target)'));
  assert.ok(imageSrc.includes('PARAMETER &amp; PROMPT PANEL (INTELLIGENT UI)'));

  const videoSrc = await fs.readFile(path.join(process.cwd(), 'src/pages/VideoStudioPage.tsx'), 'utf8');
  assert.ok(videoSrc.includes('Frame-Indexed Scrub Strip'));
  assert.ok(videoSrc.includes('MOTION PARAMETERS &amp; VERSION CONTROL'));
  assert.ok(videoSrc.includes('Send Approved Clip to Edit Page'));

  const drawerSrc = await fs.readFile(path.join(process.cwd(), 'src/components/layout/AICopilotDrawer.tsx'), 'utf8');
  assert.ok(drawerSrc.includes('Background Agents'));
});
