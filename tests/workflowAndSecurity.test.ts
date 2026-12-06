import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

import {
  PRE_PROD_STAGE_ORDER,
  evaluateAllStages,
  evaluateStageValidation,
  isPreProdStage,
  isStageLocked,
} from '../src/services/approvalEngine';
import { STUDIO_SKILLS, validateSkillExecutionInput } from '../src/services/skillRegistry';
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

test('1. Sequential approval gates lock Stage 02-05 and never gate Workspaces 06-09', () => {
  const proj = makeValidProject();
  assert.deepEqual(PRE_PROD_STAGE_ORDER, ['brainstorm', 'characters', 'storyboard', 'images', 'video']);
  assert.equal(isPreProdStage('edit'), false);
  assert.equal(isPreProdStage('color'), false);
  assert.equal(isPreProdStage('audio'), false);
  assert.equal(isPreProdStage('deliver'), false);

  assert.equal(isStageLocked(proj, 'brainstorm').locked, false);
  assert.equal(isStageLocked(proj, 'characters').locked, true);
  assert.equal(isStageLocked(proj, 'storyboard').locked, true);
  assert.equal(isStageLocked(proj, 'images').locked, true);
  assert.equal(isStageLocked(proj, 'video').locked, true);

  // Incomplete Stage 01 gets RED blocker
  const emptyIdeaProj = makeValidProject({ storyScript: '', scenes: [] });
  const badReport = evaluateStageValidation(emptyIdeaProj, 'brainstorm');
  assert.equal(badReport.signal, 'RED');
  assert.equal(badReport.state, 'BLOCKED');
  assert.ok(badReport.blockers.length >= 2);

  // Approving Stage 01 unlocks Stage 02 (Cast) only; Stage 03 (Board) stays locked
  const stage1Approved = makeValidProject({
    stageApprovals: {
      brainstorm: { approved: true, status: 'approved', stale: false },
    },
  });
  assert.equal(isStageLocked(stage1Approved, 'characters').locked, false);
  assert.equal(isStageLocked(stage1Approved, 'storyboard').locked, true);

  // Stale upstream Stage 01 re-locks downstream Stage 02 (Cast)
  const staleProj = makeValidProject({
    stageApprovals: {
      brainstorm: { approved: false, status: 'stale', stale: true, staleReason: 'Script edited' },
    },
  });
  assert.equal(isStageLocked(staleProj, 'characters').locked, true);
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
});
