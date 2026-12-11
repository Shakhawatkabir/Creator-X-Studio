import { validatePromptRequest } from './promptDoctor';
import {
  analyzeShotCoverageGaps,
  buildSceneAppearancesFromBlueprint,
  synthesizeBlueprintFromLegacyProject,
} from './flowPipeline';
import type {
  ColorGradeSettings,
  GenerationTaskItem,
  PreProdStageId,
  ProductionWarning,
  SignalColor,
  StageApprovalRecord,
  StageLifecycleState,
  StageValidationReport,
  StudioPageId,
  StudioProject,
} from '../types/studio';

export const PRE_PROD_STAGE_ORDER: PreProdStageId[] = [
  'brainstorm',
  'characters',
  'storyboard',
  'images',
  'video',
];

export const STAGE_LABELS: Record<PreProdStageId, string> = {
  brainstorm: '01 · Idea',
  characters: '02 · Cast',
  storyboard: '03 · Board',
  images: '04 · Image',
  video: '05 · Video',
};

const WORKSPACE_BY_STAGE: Record<PreProdStageId, StudioPageId> = {
  brainstorm: 'brainstorm',
  storyboard: 'storyboard',
  characters: 'characters',
  images: 'images',
  video: 'video',
};

export function isPreProdStage(page: StudioPageId): page is PreProdStageId {
  return (PRE_PROD_STAGE_ORDER as string[]).includes(page);
}

export function getNextPreProdStage(stage: PreProdStageId): PreProdStageId | null {
  const idx = PRE_PROD_STAGE_ORDER.indexOf(stage);
  if (idx === -1 || idx >= PRE_PROD_STAGE_ORDER.length - 1) return null;
  return PRE_PROD_STAGE_ORDER[idx + 1];
}

export function getPreviousPreProdStage(stage: PreProdStageId): PreProdStageId | null {
  const idx = PRE_PROD_STAGE_ORDER.indexOf(stage);
  if (idx <= 0) return null;
  return PRE_PROD_STAGE_ORDER[idx - 1];
}

export interface MissingImportantStep {
  stageId: PreProdStageId;
  label: string;
  stale: boolean;
  reason: string;
}

export interface StageLockStatus {
  locked: boolean;
  blockingStage?: PreProdStageId;
  reason?: string;
  missingSteps?: MissingImportantStep[];
}

/**
 * Returns upstream important steps that have not yet been approved (or became stale).
 * Used for non-blocking step indicators so the user never misses an important step
 * while every panel remains unlocked and freely accessible.
 */
export function getMissingImportantSteps(
  project: StudioProject,
  stage?: PreProdStageId
): MissingImportantStep[] {
  const limitIdx = stage ? PRE_PROD_STAGE_ORDER.indexOf(stage) : PRE_PROD_STAGE_ORDER.length;
  if (limitIdx <= 0) return [];

  const missing: MissingImportantStep[] = [];
  for (let i = 0; i < limitIdx; i += 1) {
    const prevStage = PRE_PROD_STAGE_ORDER[i];
    const rec = project.stageApprovals?.[prevStage];
    if (!rec?.approved || rec.stale) {
      missing.push({
        stageId: prevStage,
        label: STAGE_LABELS[prevStage],
        stale: Boolean(rec?.stale),
        reason: rec?.stale
          ? `${STAGE_LABELS[prevStage]} was updated after approval — re-approve when ready.`
          : `${STAGE_LABELS[prevStage]} is not completed/approved yet.`,
      });
    }
  }
  return missing;
}

/**
 * All panels/stages are unlocked so the user can freely jump anywhere.
 * Still reports any pending earlier important steps as advisory metadata (`missingSteps` / `blockingStage`).
 */
export function isStageLocked(project: StudioProject, stage: PreProdStageId): StageLockStatus {
  const missingSteps = getMissingImportantSteps(project, stage);
  if (missingSteps.length === 0) return { locked: false, missingSteps: [] };
  const first = missingSteps[0];
  return {
    locked: false,
    blockingStage: first.stageId,
    reason: first.reason,
    missingSteps,
  };
}

export const CURRENT_PIPELINE_SCHEMA_VERSION = 42;

/**
 * Safely migrates legacy pre-v4.2 projects (where Board preceded Cast) to the
 * deterministic IDEA -> CAST -> BOARD -> IMAGE -> VIDEO workflow.
 * - Preserves all characters, scenes, frames, videos, prompts, media IDs, and audio.
 * - Revalidates historical stageApprovals so upstream Cast gaps mark Board/Image/Video stale.
 * - Synthesizes a valid ProductionBlueprint if one does not yet exist.
 */
export function migrateProjectToV42Pipeline(project: StudioProject): StudioProject {
  if ((project.pipelineSchemaVersion ?? 0) >= CURRENT_PIPELINE_SCHEMA_VERSION && project.productionBlueprint) {
    return project;
  }

  const prevApprovals = { ...(project.stageApprovals ?? {}) };
  const nextApprovals: Partial<Record<PreProdStageId, StageApprovalRecord>> = {};
  let upstreamOk = true;

  for (const st of PRE_PROD_STAGE_ORDER) {
    const rec = prevApprovals[st];
    if (!rec) {
      upstreamOk = false;
      continue;
    }
    if (!upstreamOk && rec.approved) {
      nextApprovals[st] = {
        ...rec,
        approved: false,
        status: 'stale',
        stale: true,
        staleReason:
          rec.staleReason ||
          `Migrated to IDEA -> CAST -> BOARD order: verify ${STAGE_LABELS[PRE_PROD_STAGE_ORDER[PRE_PROD_STAGE_ORDER.indexOf(st) - 1]]} before re-approving ${STAGE_LABELS[st]}.`,
      };
      continue;
    }
    nextApprovals[st] = rec;
    if (!rec.approved || rec.stale) {
      upstreamOk = false;
    }
  }

  const blueprint = project.productionBlueprint ?? synthesizeBlueprintFromLegacyProject(project);
  const migratedScenes = project.scenes.map((sc, idx) => ({
    ...sc,
    order: typeof sc.order === 'number' && sc.order > 0 ? sc.order : idx + 1,
    sourceScenePlanId: sc.sourceScenePlanId ?? blueprint.scenePlans[idx]?.id ?? blueprint.scenePlans[0]?.id,
    sourceShotPlanId: sc.sourceShotPlanId ?? blueprint.shotPlans[idx]?.id ?? sc.id,
  }));

  const sceneAppearances =
    project.sceneAppearances && project.sceneAppearances.length > 0
      ? project.sceneAppearances
      : project.characters.length > 0 && migratedScenes.length > 0
        ? buildSceneAppearancesFromBlueprint(blueprint, project.characters, migratedScenes)
        : [];

  return {
    ...project,
    pipelineSchemaVersion: CURRENT_PIPELINE_SCHEMA_VERSION,
    originalIdea: project.originalIdea || project.ideaNotes || project.logline || '',
    stageApprovals: nextApprovals,
    productionBlueprint: blueprint,
    scenes: migratedScenes,
    sceneAppearances,
  };
}

function makeWarning(
  projectId: string,
  stageId: PreProdStageId,
  partial: Omit<ProductionWarning, 'projectId' | 'stageId' | 'status' | 'targetPage'> & {
    targetPage?: StudioPageId;
  }
): ProductionWarning {
  return {
    ...partial,
    projectId,
    stageId,
    targetPage: partial.targetPage ?? WORKSPACE_BY_STAGE[stageId],
    status: 'open',
  };
}

/**
 * Computes deterministic, non-simulated validation & lifecycle state for a stage.
 */
export function evaluateStageValidation(
  project: StudioProject,
  stage: PreProdStageId,
  activeTasks: GenerationTaskItem[] = []
): StageValidationReport {
  const blockers: ProductionWarning[] = [];
  const warnings: ProductionWarning[] = [];
  const passedChecks: string[] = [];

  const lock = isStageLocked(project, stage);
  const approvalRec = project.stageApprovals?.[stage];

  // Check active queued/processing tasks for this workspace
  const stageTasks = activeTasks.filter((t) => t.workspace === stage);
  const isGenerating = stageTasks.some((t) => t.status === 'processing');
  const isQueued = stageTasks.some((t) => t.status === 'queued');
  const failedTasks = stageTasks.filter((t) => t.status === 'failed');

  for (const ft of failedTasks) {
    blockers.push(
      makeWarning(project.id, stage, {
        id: `task_fail_${ft.id}`,
        severity: 'critical',
        title: `Failed task: ${ft.label}`,
        description: ft.error || 'Background generation task failed.',
        possibleCause: 'API timeout, invalid prompt, rate limit, or unreachable local engine.',
        recommendedAction: 'Retry the task or open Master Problem Solver in Diagnostics.',
      })
    );
  }

  if (approvalRec?.stale) {
    warnings.push(
      makeWarning(project.id, stage, {
        id: `${stage}_stale`,
        severity: 'warning',
        title: 'Approved data marked STALE after upstream change',
        description:
          approvalRec.staleReason ||
          'An upstream creative brief, character, or frame changed after this stage was approved.',
        possibleCause: 'Upstream edits require checking downstream assets for drift.',
        recommendedAction: 'Review affected items and click APPROVE & CONTINUE to re-lock downstream stages.',
      })
    );
  }

  if (stage === 'brainstorm') {
    if (!project.title.trim() || !project.genre.trim()) {
      blockers.push(
        makeWarning(project.id, stage, {
          id: 'bs_meta',
          severity: 'critical',
          title: 'Missing project title or genre',
          description: 'Title and genre are required to anchor consistent visual & story prompts.',
          possibleCause: 'Project metadata was cleared.',
          recommendedAction: 'Enter a valid title and genre in the Creative Brief.',
        })
      );
    } else {
      passedChecks.push('Essential creative metadata (title & genre) configured');
    }

    if (project.ideaNotes.trim().length < 10) {
      blockers.push(
        makeWarning(project.id, stage, {
          id: 'bs_idea',
          severity: 'critical',
          title: 'Story concept / idea notes too sparse',
          description: 'Idea notes must be at least 10 characters so downstream stages have narrative direction.',
          possibleCause: 'Brief concept has not been drafted yet.',
          recommendedAction: 'Write your concept or generate Concept Variations.',
        })
      );
    } else {
      passedChecks.push('Creative concept notes validated');
    }

    if (project.logline.trim().length < 10) {
      blockers.push(
        makeWarning(project.id, stage, {
          id: 'bs_logline',
          severity: 'critical',
          title: 'Missing logline',
          description: 'A clear 1-sentence logline keeps script and shot planning focused.',
          possibleCause: 'Logline field is blank or too short.',
          recommendedAction: 'Generate or write a logline.',
        })
      );
    } else {
      passedChecks.push('Logline present');
    }

    if (project.storyScript.trim().length < 25) {
      blockers.push(
        makeWarning(project.id, stage, {
          id: 'bs_script',
          severity: 'critical',
          title: 'Screenplay / structured story missing',
          description: 'Complete screenplay or narrative treatment (25+ chars) is required before storyboarding.',
          possibleCause: 'Screenplay has not been generated yet.',
          recommendedAction: 'Generate Screenplay in Stage 01 Brainstorm.',
        })
      );
    } else {
      passedChecks.push('Screenplay & narrative treatment drafted');
    }

    if (project.scenes.length === 0) {
      blockers.push(
        makeWarning(project.id, stage, {
          id: 'bs_outline',
          severity: 'critical',
          title: 'No scene outline generated',
          description: 'At least 1 scene outline item must exist before entering Storyboard.',
          possibleCause: 'Scene breakdown has not run.',
          recommendedAction: 'Run Auto-Build Pipeline or add Scene 1.',
        })
      );
    } else {
      passedChecks.push(`Scene outline ready (${project.scenes.length} scene${project.scenes.length > 1 ? 's' : ''})`);
    }

    if (!project.creativeBrief?.audience || !project.creativeBrief?.styleRef) {
      warnings.push(
        makeWarning(project.id, stage, {
          id: 'bs_brief_optional',
          severity: 'warning',
          title: 'Creative Brief audience/style reference incomplete',
          description: 'Specifying target audience and visual style direction improves image consistency.',
          possibleCause: 'Creative Brief sidebar fields were left default/blank.',
          recommendedAction: 'Fill Target Audience & Style Direction in Stage 01.',
        })
      );
    } else {
      passedChecks.push('Creative Brief visual & audience parameters populated');
    }

    // Contradiction check: explicit vertical/landscape aspect conflict in script/notes
    const combinedText = `${project.ideaNotes} ${project.logline} ${project.storyScript}`;
    if (project.aspectRatio === '16:9' && /\bvertical\s+9:16\b|\btiktok\s+vertical\b/i.test(combinedText)) {
      warnings.push(
        makeWarning(project.id, stage, {
          id: 'bs_aspect_contradiction',
          severity: 'warning',
          title: 'Aspect ratio mismatch between Brief (16:9) and Notes (9:16 vertical)',
          description: 'Notes mention vertical 9:16 framing while project aspect ratio is set to 16:9.',
          possibleCause: 'Target platform was changed without updating project aspect ratio.',
          recommendedAction: 'Align Project Aspect Ratio with target platform before CAST.',
        })
      );
    }

    // Blueprint Scene vs Shot plan + runtime reconciliation check
    const bp = project.productionBlueprint;
    if (bp) {
      if (bp.scenePlans.length === 0 || bp.shotPlans.length === 0) {
        blockers.push(
          makeWarning(project.id, stage, {
            id: 'bs_blueprint_plans_missing',
            severity: 'critical',
            title: 'ProductionBlueprint missing structured ScenePlans or ShotPlans',
            description: 'Stage 01 IDEA must plan scenes, shots, and camera setups before CAST begins.',
            possibleCause: 'Blueprint sections were cleared or not generated yet.',
            recommendedAction: 'Click Build Blueprint in Stage 01 IDEA.',
          })
        );
      } else {
        passedChecks.push(
          `Structured blueprint ready (${bp.scenePlans.length} scenes · ${bp.shotPlans.length} shots · ${bp.technicalSettings.expectedEditorialCuts} cuts)`
        );
        const targetRt = bp.creativeDirection.targetDurationSec;
        const shotSum = bp.shotPlans.reduce((a, sh) => a + sh.durationSec, 0);
        if (Math.abs(shotSum - targetRt) > 5) {
          warnings.push(
            makeWarning(project.id, stage, {
              id: 'bs_runtime_drift',
              severity: 'warning',
              title: `Shot durations (${shotSum}s) differ from target runtime (${targetRt}s)`,
              description: 'Total shot durations should reconcile closely with target duration.',
              possibleCause: 'Individual shot durations were edited without updating runtime target.',
              recommendedAction: 'Reconcile durations in Shot & Camera Plan or update Target Duration.',
            })
          );
        } else {
          passedChecks.push(`Runtime reconciled (${shotSum}s / ${targetRt}s target)`);
        }

        const missingCam = bp.shotPlans.filter((sh) => !sh.cameraAngle?.trim() || !sh.shotType?.trim());
        if (missingCam.length > 0) {
          blockers.push(
            makeWarning(project.id, stage, {
              id: 'bs_camera_plan_gap',
              severity: 'critical',
              title: `${missingCam.length} shot(s) missing camera angle or shot type`,
              description: 'Every ShotPlan must define framing and camera angle for CAST & BOARD alignment.',
              possibleCause: 'Shot & Camera Plan table is incomplete.',
              recommendedAction: 'Specify camera angles inside Shot & Camera Plan tab.',
            })
          );
        } else {
          passedChecks.push('Camera & lens plan defined across all shots');
        }

        const coverageReport = analyzeShotCoverageGaps(bp);
        const uncoveredScenes = coverageReport.gaps.filter((g) => g.kind === 'no_shots');
        if (uncoveredScenes.length > 0) {
          warnings.push(
            makeWarning(project.id, stage, {
              id: 'bs_scene_coverage_gap',
              severity: 'warning',
              title: `${uncoveredScenes.length} scene(s) have zero shots planned`,
              description: uncoveredScenes.map((g) => g.message).join(' '),
              possibleCause: 'Shot list does not yet cover every scene in Scene Structure.',
              recommendedAction: 'Add coverage shots in Vision & Shots → Shot List Editor.',
            })
          );
        } else if (coverageReport.totalScenes > 0) {
          passedChecks.push(`All ${coverageReport.totalScenes} scene(s) have planned shot coverage`);
        }
      }
    }

    if (
      project.directorsVision?.treatment?.trim() ||
      (project.directorsVision?.lookbookItems?.length ?? 0) > 0
    ) {
      passedChecks.push(
        `Director's Vision documented (${project.directorsVision?.lookbookItems?.length ?? 0} lookbook refs)`
      );
    }

    const pendingChangeReqs = (project.blueprintChangeRequests ?? []).filter((r) => r.status === 'pending');
    if (pendingChangeReqs.length > 0) {
      warnings.push(
        makeWarning(project.id, stage, {
          id: 'bs_change_requests_pending',
          severity: 'warning',
          title: `${pendingChangeReqs.length} blueprint change request(s) from Cast awaiting review`,
          description: pendingChangeReqs[0].reason,
          possibleCause: 'CAST workspace requested a camera angle or scene adjustment.',
          recommendedAction: 'Review and accept/dismiss requests in Blueprint Inspector.',
        })
      );
    }
  } else if (stage === 'storyboard') {
    if (project.scenes.length === 0) {
      blockers.push(
        makeWarning(project.id, stage, {
          id: 'sb_no_scenes',
          severity: 'critical',
          title: 'Board has zero shots',
          description: 'Board requires at least one ordered scene shot plan from IDEA & CAST.',
          possibleCause: 'All scenes were deleted or Blueprint generation failed.',
          recommendedAction: 'Generate Board shots or add a shot.',
        })
      );
    } else {
      passedChecks.push(`${project.scenes.length} ordered storyboard shots present`);
    }

    const charIds = new Set(project.characters.map((c) => c.id));
    let hasOrphanChar = false;
    let missingCoreSceneFields = 0;
    let missingPromptDetails = 0;
    let missingAudioCues = 0;
    let staleShotCount = 0;

    project.scenes.forEach((sc, idx) => {
      if (sc.stale) staleShotCount += 1;
      if (sc.order !== idx + 1) {
        blockers.push(
          makeWarning(project.id, stage, {
            id: `sb_order_${sc.id}`,
            severity: 'critical',
            sceneId: sc.id,
            title: `Shot #${idx + 1} order mismatch`,
            description: `Shot "${sc.title}" reports order ${sc.order} instead of ${idx + 1}.`,
            possibleCause: 'Shot list was mutated outside reorder action.',
            recommendedAction: 'Reorder or save sequence in Board.',
          })
        );
      }

      if (!sc.title.trim() || (!sc.description.trim() && !sc.visualPrompt.trim()) || sc.durationSec <= 0) {
        missingCoreSceneFields += 1;
        blockers.push(
          makeWarning(project.id, stage, {
            id: `sb_missing_${sc.id}`,
            severity: 'critical',
            sceneId: sc.id,
            title: `Shot ${idx + 1} missing required production info`,
            description: `Shot "${sc.title || `#${idx + 1}`}" needs title, action description, and positive duration.`,
            possibleCause: 'Incomplete breakdown or cleared inspector fields.',
            recommendedAction: 'Fill Title, Action Description, and Duration in Inspector.',
          })
        );
      }

      if (sc.characterIds.some((cid) => !charIds.has(cid))) {
        hasOrphanChar = true;
        blockers.push(
          makeWarning(project.id, stage, {
            id: `sb_orphan_char_${sc.id}`,
            severity: 'critical',
            sceneId: sc.id,
            title: `Shot ${idx + 1} links removed character ID`,
            description: `Shot "${sc.title}" references a character no longer in CAST.`,
            possibleCause: 'Character was deleted after assignment.',
            recommendedAction: 'Unlink removed character or restore in CAST.',
          })
        );
      }

      if (!sc.cameraMove.trim() || !sc.lighting.trim()) {
        missingPromptDetails += 1;
      }

      if (!sc.voiceoverText.trim() && !sc.dialogue.trim() && !sc.sfxCues.trim() && !sc.musicMood.trim()) {
        missingAudioCues += 1;
      }
    });

    if (staleShotCount > 0) {
      warnings.push(
        makeWarning(project.id, stage, {
          id: 'sb_stale_shots',
          severity: 'warning',
          title: `${staleShotCount} shot(s) marked STALE after upstream CAST/IDEA edits`,
          description: 'Upstream character or blueprint edits may affect these shots; review & regenerate affected shots.',
          possibleCause: 'Cast appearance, character traits, or IDEA blueprint changed.',
          recommendedAction: 'Regenerate flagged stale shots or confirm unchanged shots.',
        })
      );
    }

    if (missingCoreSceneFields === 0 && project.scenes.length > 0 && !hasOrphanChar) {
      passedChecks.push('Shot sequence, camera plan alignment, and character links validated');
    }

    if (missingPromptDetails > 0) {
      warnings.push(
        makeWarning(project.id, stage, {
          id: 'sb_cam_light',
          severity: 'warning',
          title: `${missingPromptDetails} shot(s) missing camera move or lighting direction`,
          description: 'Explicit camera & lighting improve keyframe & video continuity.',
          possibleCause: 'Shot Inspector fields left blank.',
          recommendedAction: 'Specify Camera/Lighting in Shot Inspector.',
        })
      );
    }

    if (missingAudioCues > 0) {
      warnings.push(
        makeWarning(project.id, stage, {
          id: 'sb_audio_cues',
          severity: 'warning',
          title: `${missingAudioCues} shot(s) have no VO, dialogue, SFX, or music cues`,
          description: 'Stage 05 audio synthesis works best when shots list sound or dialogue intent.',
          possibleCause: 'Audio cues not planned yet.',
          recommendedAction: 'Add SFX/Music/VO cues in Shot Inspector or skip later in Stage 05.',
        })
      );
    }
  } else if (stage === 'characters') {
    const referencedCharIds = new Set(project.scenes.flatMap((s) => s.characterIds));
    const bpReqCount = project.productionBlueprint?.characterRequirements?.length ?? 0;
    if (project.characters.length === 0 && (referencedCharIds.size > 0 || bpReqCount > 0)) {
      blockers.push(
        makeWarning(project.id, stage, {
          id: 'ch_missing_cast',
          severity: 'critical',
          title: 'IDEA blueprint defines characters, but CAST bible is empty',
          description: 'Required cast members from IDEA must be defined and visually referenced before BOARD.',
          possibleCause: 'Characters have not been extracted from IDEA yet.',
          recommendedAction: 'Click Sync Cast from IDEA or add cast profiles manually.',
        })
      );
    } else if (project.characters.length === 0) {
      warnings.push(
        makeWarning(project.id, stage, {
          id: 'ch_empty_cast',
          severity: 'warning',
          title: 'No characters configured',
          description: 'If this project is purely scenic/product, you may approve; otherwise add your cast.',
          possibleCause: 'No character profiles created.',
          recommendedAction: 'Add character profiles or explicitly approve environment-only cast.',
        })
      );
    } else {
      for (const ch of project.characters) {
        const hasRefImg = Boolean(
          ch.referenceImageUrl ||
            ch.referenceMediaId ||
            ch.turnaround?.front ||
            ch.turnaround?.frontMediaId ||
            ch.turnaround?.fullBody ||
            ch.turnaround?.fullBodyMediaId
        );
        if (!ch.name.trim() || (!ch.appearance.trim() && !ch.visualPrompt.trim())) {
          blockers.push(
            makeWarning(project.id, stage, {
              id: `ch_incomplete_${ch.id}`,
              severity: 'critical',
              assetId: ch.id,
              title: `Cast member "${ch.name || 'Unnamed'}" missing identity traits`,
              description: 'Name and physical appearance / visual prompt are required before BOARD.',
              possibleCause: 'Character profile fields are blank.',
              recommendedAction: 'Complete Character Bible fields in Stage 02 CAST.',
            })
          );
        }

        if (referencedCharIds.has(ch.id) && !hasRefImg) {
          blockers.push(
            makeWarning(project.id, stage, {
              id: `ch_noref_${ch.id}`,
              severity: 'critical',
              assetId: ch.id,
              title: `Cast member "${ch.name}" lacks a visual reference image`,
              description: 'Characters assigned to scenes require a generated or uploaded main/front portrait.',
              possibleCause: 'Reference portrait has not been rendered yet.',
              recommendedAction: 'Generate Main Portrait or Front View in CAST.',
            })
          );
        } else if (hasRefImg && ch.approvalStatus !== 'approved') {
          warnings.push(
            makeWarning(project.id, stage, {
              id: `ch_unapproved_${ch.id}`,
              severity: 'warning',
              assetId: ch.id,
              title: `Cast member "${ch.name}" reference awaiting explicit approval`,
              description: 'Approve reference portrait to lock identity consistency before BOARD.',
              possibleCause: 'User has not marked portrait Approved.',
              recommendedAction: 'Inspect portrait in Full-Screen Viewer and mark Approved.',
            })
          );
        }

        if (ch.lockLevel === 'hard') {
          const promptCheck = validatePromptRequest({
            prompt: ch.visualPrompt,
            taskKind: 'character',
            characters: [ch],
          });
          for (const issue of promptCheck.issues) {
            if (issue.severity === 'error' || issue.code === 'HARD_LOCK_TRAIT_DRIFT') {
              warnings.push(
                makeWarning(project.id, stage, {
                  id: `ch_lock_${ch.id}_${issue.code}`,
                  severity: 'warning',
                  assetId: ch.id,
                  title: `Hard Lock check for ${ch.name}`,
                  description: issue.message,
                  possibleCause: 'Visual prompt drifted from Hard Lock fields.',
                  recommendedAction: issue.suggestion,
                })
              );
            }
          }
        }
      }

      // Scene-specific appearance & sequential weather/damage continuity validation
      const appearances = project.sceneAppearances ?? [];
      const scenesWithCast = project.scenes.filter((s) => s.characterIds.length > 0);
      if (scenesWithCast.length > 0 && appearances.length === 0) {
        warnings.push(
          makeWarning(project.id, stage, {
            id: 'ch_no_scene_appearances',
            severity: 'warning',
            title: 'Scene-specific wardrobe & appearance plans not generated',
            description: 'Generate per-scene appearances so wardrobe, hair, and weather states stay continuous in BOARD.',
            possibleCause: 'Scene Appearance matrix has not been initialized yet.',
            recommendedAction: 'Click Sync Appearances in CAST -> Scene Appearances tab.',
          })
        );
      } else if (appearances.length > 0) {
        passedChecks.push(`Scene-specific wardrobe & continuity configured (${appearances.length} entries)`);
        // Check sequential continuity carryover per character
        for (const ch of project.characters) {
          const charApps = project.scenes
            .map((sc) => ({ sc, app: appearances.find((a) => a.sceneId === sc.id && a.characterId === ch.id) }))
            .filter((x) => Boolean(x.app));
          for (let i = 1; i < charApps.length; i += 1) {
            const prev = charApps[i - 1];
            const curr = charApps[i];
            const prevWetOrDmg = /wet|rain|soaked|torn|blood|dust|mud|snow/i.test(prev.app?.weatherOrDamageState || '');
            const currClean = /clean|intact/i.test(curr.app?.weatherOrDamageState || '');
            const explained = /change|fresh|dry|clean clothes/i.test(`${curr.sc.description} ${curr.app?.continuityCarryOverNote || ''}`);
            if (prevWetOrDmg && currClean && !explained) {
              warnings.push(
                makeWarning(project.id, stage, {
                  id: `ch_cont_${ch.id}_${curr.sc.id}`,
                  severity: 'warning',
                  sceneId: curr.sc.id,
                  assetId: ch.id,
                  title: `Continuity alert: ${ch.name} weather/damage state reset in S${curr.sc.order}`,
                  description: `S${prev.sc.order} has "${prev.app?.weatherOrDamageState}", while S${curr.sc.order} resets to Clean without wardrobe change noted.`,
                  possibleCause: 'Scene state did not carry forward from previous scene.',
                  recommendedAction: 'Propagate state forward in Scene Appearances or document costume change.',
                })
              );
            }
          }
        }
      }

      if (blockers.length === 0) {
        passedChecks.push(`Character Bible, visual refs & IDEA alignment verified (${project.characters.length} cast)`);
      }
    }
  } else if (stage === 'images') {
    if (project.scenes.length === 0) {
      blockers.push(
        makeWarning(project.id, stage, {
          id: 'img_no_scenes',
          severity: 'critical',
          title: 'No scenes exist for keyframe rendering',
          description: 'Add at least one scene before generating keyframes.',
          possibleCause: 'Storyboard contains zero scenes.',
          recommendedAction: 'Return to Storyboard and add scenes.',
        })
      );
    }

    let missingStart = 0;
    let missingEnd = 0;
    let promptErrors = 0;
    let unapprovedFrames = 0;

    project.scenes.forEach((sc, idx) => {
      const hasStart = Boolean(sc.startFrame.imageUrl || sc.startFrame.mediaId);
      const hasEnd = Boolean(sc.endFrame.imageUrl || sc.endFrame.mediaId);

      if (sc.startFrame.status === 'error' || sc.endFrame.status === 'error') {
        blockers.push(
          makeWarning(project.id, stage, {
            id: `img_err_${sc.id}`,
            severity: 'critical',
            sceneId: sc.id,
            title: `Scene ${idx + 1} has failed image generation`,
            description: `One or more frames in "${sc.title}" reported an error.`,
            possibleCause: 'Provider timeout, NSFW/content filter, or invalid prompt.',
            recommendedAction: 'Run Prompt Doctor Auto-Fix and regenerate frame.',
          })
        );
      }

      if (!hasStart) {
        missingStart += 1;
        blockers.push(
          makeWarning(project.id, stage, {
            id: `img_missing_start_${sc.id}`,
            severity: 'critical',
            sceneId: sc.id,
            title: `Scene ${idx + 1} missing Start Frame A`,
            description: `Scene "${sc.title}" requires a generated or uploaded Start Frame A before Video stage.`,
            possibleCause: 'Keyframe has not been generated yet.',
            recommendedAction: 'Generate Start Frame A in Images workspace.',
          })
        );
      } else if (sc.approvalStatus !== 'approved') {
        unapprovedFrames += 1;
      }

      if (!hasEnd && !project.optionalSkips?.endFrame?.skipped) {
        missingEnd += 1;
      }

      const linkedChars = project.characters.filter((c) => sc.characterIds.includes(c.id));
      const pCheck = validatePromptRequest({
        prompt: sc.startFrame.prompt || sc.visualPrompt,
        taskKind: 'image',
        characters: linkedChars,
      });
      if (!pCheck.valid) {
        promptErrors += 1;
        warnings.push(
          makeWarning(project.id, stage, {
            id: `img_prompt_${sc.id}`,
            severity: 'warning',
            sceneId: sc.id,
            title: `Scene ${idx + 1} keyframe prompt issue`,
            description: pCheck.issues.map((i) => i.message).join(' '),
            possibleCause: 'Prompt needs structure or contradiction cleanup.',
            recommendedAction: 'Inspect frame prompt with Prompt Doctor Auto-Fix.',
          })
        );
      }
    });

    if (missingStart === 0 && project.scenes.length > 0 && promptErrors === 0) {
      passedChecks.push(`All ${project.scenes.length} scene Start Frame A keyframes present`);
    }
    if (missingEnd > 0) {
      warnings.push(
        makeWarning(project.id, stage, {
          id: 'img_missing_end',
          severity: 'warning',
          title: `${missingEnd} scene(s) do not have an End Frame B`,
          description: 'End Frame B enables first-to-last frame video interpolation. Optional for single-frame I2V.',
          possibleCause: 'Only Start Frame A was generated.',
          recommendedAction: 'Generate End Frame B or explicitly mark End Frame B optional.',
        })
      );
    }
    if (unapprovedFrames > 0) {
      warnings.push(
        makeWarning(project.id, stage, {
          id: 'img_unapproved',
          severity: 'warning',
          title: `${unapprovedFrames} scene keyframe(s) awaiting individual approval`,
          description: 'Approve scene frames after full-screen inspection so only vetted visuals enter Stage 05.',
          possibleCause: 'Scene frames have not been marked Approved individually.',
          recommendedAction: 'Inspect frames in fullscreen viewer and mark Approved.',
        })
      );
    }
  } else if (stage === 'video') {
    let missingVideos = 0;
    let totalVideoDur = 0;

    project.scenes.forEach((sc, idx) => {
      totalVideoDur += sc.durationSec;
      const hasVid = Boolean(sc.videoUrl || sc.videoMediaId);
      if (sc.videoStatus === 'error') {
        blockers.push(
          makeWarning(project.id, stage, {
            id: `vid_err_${sc.id}`,
            severity: 'critical',
            sceneId: sc.id,
            title: `Scene ${idx + 1} video generation failed`,
            description: `Clip generation failed on "${sc.title}".`,
            possibleCause: 'Video model offline, ComfyUI/bridge disconnected, or bad prompt.',
            recommendedAction: 'Check Local Bridge / AI video provider in Settings or use Offline Animatic Preview.',
          })
        );
      } else if (!hasVid) {
        missingVideos += 1;
        blockers.push(
          makeWarning(project.id, stage, {
            id: `vid_missing_${sc.id}`,
            severity: 'critical',
            sceneId: sc.id,
            title: `Scene ${idx + 1} missing generated video clip`,
            description: `"${sc.title}" needs an AI video clip (or explicit Animatic render) before finishing Stage 05.`,
            possibleCause: 'Video clip has not been rendered yet.',
            recommendedAction: 'Render clip in Stage 05 Video section.',
          })
        );
      }
    });

    if (missingVideos === 0 && project.scenes.length > 0) {
      passedChecks.push(`All ${project.scenes.length} scene video clips generated`);
    }

    // Check Voiceover, Music, and SFX when requested in scenes (unless explicitly skipped with reason)
    const needsVo = project.scenes.some((s) => Boolean(s.voiceoverText?.trim() || s.dialogue?.trim()));
    const needsMusic = project.scenes.some((s) => Boolean(s.musicMood?.trim()));
    const needsSfx = project.scenes.some((s) => Boolean(s.sfxCues?.trim()));

    const hasVoAudio = project.audioClips.some((a) => a.type === 'voiceover' && Boolean(a.audioUrl || a.audioMediaId));
    const hasMusicAudio = project.audioClips.some((a) => a.type === 'music' && Boolean(a.audioUrl || a.audioMediaId));
    const hasSfxAudio = project.audioClips.some((a) => a.type === 'sfx' && Boolean(a.audioUrl || a.audioMediaId));

    const voSkip = project.optionalSkips?.voiceover;
    const musSkip = project.optionalSkips?.music;
    const sfxSkip = project.optionalSkips?.sfx;

    if (needsVo && !hasVoAudio && !voSkip?.skipped) {
      blockers.push(
        makeWarning(project.id, stage, {
          id: 'vid_missing_vo',
          severity: 'critical',
          title: 'Requested Voiceover audio not generated',
          description: 'Scenes contain voiceover/dialogue scripts, but no playable VO audio has been generated yet.',
          possibleCause: 'Voiceover synthesis has not run.',
          recommendedAction: 'Generate Voiceover in Stage 05 or explicitly mark Voiceover as "Not Required" with a reason.',
        })
      );
    } else if (hasVoAudio || voSkip?.skipped) {
      passedChecks.push(voSkip?.skipped ? `Voiceover marked optional: ${voSkip.reason}` : 'Voiceover audio ready');
    }

    if (needsMusic && !hasMusicAudio && !musSkip?.skipped) {
      warnings.push(
        makeWarning(project.id, stage, {
          id: 'vid_missing_music',
          severity: 'warning',
          title: 'Scene music mood specified without rendered music track',
          description: 'Generate underscore audio in Music section or mark Music as Not Required.',
          possibleCause: 'Music synthesis not run.',
          recommendedAction: 'Generate Music track in Stage 05 -> Music.',
        })
      );
    } else if (hasMusicAudio || musSkip?.skipped) {
      passedChecks.push(musSkip?.skipped ? `Music marked optional: ${musSkip.reason}` : 'Music track ready');
    }

    if (needsSfx && !hasSfxAudio && !sfxSkip?.skipped) {
      warnings.push(
        makeWarning(project.id, stage, {
          id: 'vid_missing_sfx',
          severity: 'warning',
          title: 'Scene SFX cues defined without generated SFX audio',
          description: 'Synthesize scene SFX in Sound Effects tab or mark SFX optional.',
          possibleCause: 'Sound effect synthesis not run.',
          recommendedAction: 'Generate SFX in Stage 05 -> Sound Effects.',
        })
      );
    } else if (hasSfxAudio || sfxSkip?.skipped) {
      passedChecks.push(sfxSkip?.skipped ? `SFX marked optional: ${sfxSkip.reason}` : 'Sound Effects ready');
    }

    // AV sync check
    const maxAudioEnd = project.audioClips.reduce(
      (max, a) => (a.audioUrl || a.audioMediaId ? Math.max(max, a.startTimeSec + a.durationSec) : max),
      0
    );
    if (totalVideoDur > 0 && maxAudioEnd > totalVideoDur + 2.5) {
      warnings.push(
        makeWarning(project.id, stage, {
          id: 'vid_av_sync_overrun',
          severity: 'warning',
          title: 'Audio extends past total video duration',
          description: `Generated audio ends at ${maxAudioEnd.toFixed(1)}s while video timeline ends at ${totalVideoDur.toFixed(1)}s.`,
          possibleCause: 'Music or VO clip is longer than visual timeline.',
          recommendedAction: 'Check Continuity & Preview or trim in Fairlight Audio workspace.',
        })
      );
    }
  }

  // Surface upstream pending important steps as non-blocking advisory warnings (never hard-locked)
  if (lock.missingSteps && lock.missingSteps.length > 0) {
    const firstMissing = lock.missingSteps[0];
    warnings.push(
      makeWarning(project.id, stage, {
        id: `${stage}_upstream_pending_${firstMissing.stageId}`,
        severity: 'warning',
        title: `Earlier step pending: ${firstMissing.label}`,
        description: firstMissing.reason,
        possibleCause: 'You jumped ahead before completing or approving an earlier production step.',
        recommendedAction: `Visit ${firstMissing.label} when ready so no important production step is skipped.`,
        targetPage: firstMissing.stageId,
      })
    );
  }

  // Derive signal color & lifecycle state strictly from validation results
  let state: StageLifecycleState;
  let signal: SignalColor;

  if (isGenerating) {
    state = 'GENERATING';
    signal = 'AMBER';
  } else if (isQueued) {
    state = 'QUEUED';
    signal = 'AMBER';
  } else if (failedTasks.length > 0 && blockers.length === failedTasks.length) {
    state = 'FAILED';
    signal = 'RED';
  } else if (blockers.length > 0) {
    state = 'BLOCKED';
    signal = 'RED';
  } else if (approvalRec?.status === 'rejected') {
    state = 'REJECTED';
    signal = 'AMBER';
  } else if (approvalRec?.approved && !approvalRec.stale) {
    state = 'APPROVED';
    signal = 'APPROVED';
  } else if (warnings.length > 0) {
    state = 'NEEDS_REVIEW';
    signal = 'AMBER';
  } else {
    state = 'READY_FOR_APPROVAL';
    signal = 'GREEN';
  }

  const totalWeight = passedChecks.length + blockers.length * 2 + warnings.length;
  const score =
    totalWeight === 0
      ? 100
      : Math.max(
          0,
          Math.min(100, Math.round((passedChecks.length / totalWeight) * 100))
        );

  return {
    stageId: stage,
    state,
    signal,
    score,
    blockers,
    warnings,
    passedChecks,
    evaluatedAt: new Date().toISOString(),
  };
}

export function evaluateAllStages(
  project: StudioProject,
  activeTasks: GenerationTaskItem[] = []
): {
  reports: Record<PreProdStageId, StageValidationReport>;
  allWarnings: ProductionWarning[];
} {
  const reports = {
    brainstorm: evaluateStageValidation(project, 'brainstorm', activeTasks),
    characters: evaluateStageValidation(project, 'characters', activeTasks),
    storyboard: evaluateStageValidation(project, 'storyboard', activeTasks),
    images: evaluateStageValidation(project, 'images', activeTasks),
    video: evaluateStageValidation(project, 'video', activeTasks),
  };

  const allWarnings: ProductionWarning[] = PRE_PROD_STAGE_ORDER.flatMap((s) => [
    ...reports[s].blockers,
    ...reports[s].warnings,
  ]);

  return { reports, allWarnings };
}

export type TrafficLightColor = 'red' | 'yellow' | 'green';

export interface TrafficLightReport {
  pageId: StudioPageId;
  color: TrafficLightColor;
  statusLabel: string;
  reason: string;
}

const ALL_STUDIO_PAGES: StudioPageId[] = [
  'brainstorm',
  'characters',
  'storyboard',
  'images',
  'video',
  'edit',
  'color',
  'audio',
  'deliver',
];

function isNonDefaultColorGrade(grade?: ColorGradeSettings): boolean {
  if (!grade) return false;
  return (
    grade.preset !== 'Neutral' ||
    grade.exposure !== 0 ||
    grade.contrast !== 8 ||
    grade.saturation !== 5 ||
    grade.temperature !== 0 ||
    grade.tint !== 0 ||
    Boolean(grade.customLutName)
  );
}

/**
 * Evaluates a live 3-state traffic light ('red' | 'yellow' | 'green') for every dock tab
 * based on upstream dependencies, active tasks, and completion of stage deliverables.
 */
export function evaluateDockTrafficLight(
  project: StudioProject,
  pageId: StudioPageId,
  activeTasks: GenerationTaskItem[] = []
): TrafficLightReport {
  if (isPreProdStage(pageId)) {
    const report = evaluateStageValidation(project, pageId, activeTasks);
    const rec = project.stageApprovals?.[pageId];
    const hasActiveTask = activeTasks.some(
      (t) =>
        t.workspace === pageId &&
        (t.status === 'processing' || t.status === 'queued')
    );

    if (report.signal === 'APPROVED') {
      return {
        pageId,
        color: 'green',
        statusLabel: 'Approved',
        reason: 'Stage approved and ready.',
      };
    }
    if (report.signal === 'GREEN') {
      return {
        pageId,
        color: 'green',
        statusLabel: 'Ready',
        reason: 'All checks passed — ready for approval.',
      };
    }
    if (hasActiveTask) {
      return {
        pageId,
        color: 'yellow',
        statusLabel: 'In Progress',
        reason: 'Active task running in this workspace.',
      };
    }
    if (rec?.stale) {
      return {
        pageId,
        color: 'yellow',
        statusLabel: 'Stale · Review',
        reason: rec.staleReason || 'Upstream stage changed — re-approve when ready.',
      };
    }
    if (
      pageId === 'characters' &&
      project.characters.length === 0 &&
      !project.ideaNotes.trim() &&
      !project.storyScript.trim() &&
      !project.logline.trim()
    ) {
      return {
        pageId,
        color: 'red',
        statusLabel: 'Not Started',
        reason: 'Start with Idea or add cast members.',
      };
    }
    if ((pageId === 'images' || pageId === 'video') && project.scenes.length === 0) {
      return {
        pageId,
        color: 'red',
        statusLabel: 'Waiting for Scenes',
        reason: 'Create storyboard scenes before generating visuals or video.',
      };
    }
    if (report.signal === 'AMBER') {
      return {
        pageId,
        color: 'yellow',
        statusLabel: 'Needs Review',
        reason: report.warnings[0]?.title || 'Complete pending review items.',
      };
    }
    return {
      pageId,
      color: 'red',
      statusLabel: 'Blocked',
      reason: report.blockers[0]?.title || 'Required step not started yet.',
    };
  }

  const hasAnyVisual = project.scenes.some((s) =>
    Boolean(s.videoUrl || s.startFrame.imageUrl)
  );
  const allHaveVisual =
    project.scenes.length > 0 &&
    project.scenes.every((s) => Boolean(s.videoUrl || s.startFrame.imageUrl));

  switch (pageId) {
    case 'edit': {
      if (project.scenes.length === 0) {
        return {
          pageId,
          color: 'red',
          statusLabel: 'Not Started',
          reason: 'Add scenes in Board before assembling timeline.',
        };
      }
      const anyVideoOrApproved =
        project.scenes.some((s) => Boolean(s.videoUrl)) ||
        Boolean(project.stageApprovals?.video?.approved);
      if (allHaveVisual && anyVideoOrApproved) {
        return {
          pageId,
          color: 'green',
          statusLabel: 'Ready',
          reason: 'Timeline assembled with ready scene visuals.',
        };
      }
      return {
        pageId,
        color: 'yellow',
        statusLabel: 'In Progress',
        reason: 'Generate remaining frames or video clips to complete timeline.',
      };
    }

    case 'color': {
      if (project.scenes.length === 0 || !hasAnyVisual) {
        return {
          pageId,
          color: 'red',
          statusLabel: 'Waiting for Media',
          reason: 'Generate shot frames or videos before color grading.',
        };
      }
      const isGraded =
        isNonDefaultColorGrade(project.colorGrade) ||
        project.scenes.some((s) => isNonDefaultColorGrade(s.colorGrade)) ||
        (project.customLuts?.length ?? 0) > 0;
      if (isGraded) {
        return {
          pageId,
          color: 'green',
          statusLabel: 'Graded',
          reason: 'Color grade or custom LUT applied.',
        };
      }
      return {
        pageId,
        color: 'yellow',
        statusLabel: 'Ready to Grade',
        reason: 'Visuals available — apply a color look or LUT.',
      };
    }

    case 'audio': {
      if (project.scenes.length === 0 && project.audioClips.length === 0) {
        return {
          pageId,
          color: 'red',
          statusLabel: 'Not Started',
          reason: 'Create scenes or add voiceover, music, or SFX tracks.',
        };
      }
      if (project.audioClips.length > 0) {
        return {
          pageId,
          color: 'green',
          statusLabel: 'Mixed',
          reason: `${project.audioClips.length} audio clip(s) arranged in Fairlight.`,
        };
      }
      return {
        pageId,
        color: 'yellow',
        statusLabel: 'Needs Audio',
        reason: 'Add voiceover, music, or SFX tracks.',
      };
    }

    case 'deliver':
    default: {
      if (project.scenes.length === 0 || !hasAnyVisual) {
        return {
          pageId,
          color: 'red',
          statusLabel: 'Not Ready',
          reason: 'Need scene visuals or video clips before export.',
        };
      }
      const allHaveVideo =
        project.scenes.length > 0 && project.scenes.every((s) => Boolean(s.videoUrl));
      const noMissingPreProd = getMissingImportantSteps(project).length === 0;
      if (allHaveVisual && (noMissingPreProd || (allHaveVideo && project.audioClips.length > 0))) {
        return {
          pageId,
          color: 'green',
          statusLabel: 'Ready to Export',
          reason: 'All scenes and production steps verified for export.',
        };
      }
      return {
        pageId,
        color: 'yellow',
        statusLabel: 'Partial / Pre-Export',
        reason: 'Complete remaining clips, audio, or pre-production approvals.',
      };
    }
  }
}

export function evaluateAllDockTrafficLights(
  project: StudioProject,
  activeTasks: GenerationTaskItem[] = []
): Record<StudioPageId, TrafficLightReport> {
  const result = {} as Record<StudioPageId, TrafficLightReport>;
  for (const pageId of ALL_STUDIO_PAGES) {
    result[pageId] = evaluateDockTrafficLight(project, pageId, activeTasks);
  }
  return result;
}
