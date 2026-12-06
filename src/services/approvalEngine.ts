import { validatePromptRequest } from './promptDoctor';
import type {
  GenerationTaskItem,
  PreProdStageId,
  ProductionWarning,
  SignalColor,
  StageLifecycleState,
  StageValidationReport,
  StudioPageId,
  StudioProject,
} from '../types/studio';

export const PRE_PROD_STAGE_ORDER: PreProdStageId[] = [
  'brainstorm',
  'storyboard',
  'characters',
  'images',
  'video',
];

export const STAGE_LABELS: Record<PreProdStageId, string> = {
  brainstorm: '01 · Brainstorm',
  storyboard: '02 · Storyboard',
  characters: '03 · Characters',
  images: '04 · Images',
  video: '05 · Video & Sound',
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

export interface StageLockStatus {
  locked: boolean;
  blockingStage?: PreProdStageId;
  reason?: string;
}

/**
 * Checks whether sequential approval gate locks a stage.
 * Stages 06-09 (edit, color, audio, deliver) are NEVER gated by this engine.
 */
export function isStageLocked(project: StudioProject, stage: PreProdStageId): StageLockStatus {
  const idx = PRE_PROD_STAGE_ORDER.indexOf(stage);
  if (idx <= 0) return { locked: false };

  for (let i = 0; i < idx; i += 1) {
    const prevStage = PRE_PROD_STAGE_ORDER[i];
    const rec = project.stageApprovals?.[prevStage];
    if (!rec?.approved || rec.stale) {
      return {
        locked: true,
        blockingStage: prevStage,
        reason: rec?.stale
          ? `${STAGE_LABELS[prevStage]} was modified after approval (marked STALE). Re-approve ${STAGE_LABELS[prevStage]} to continue.`
          : `Requires explicit user approval on ${STAGE_LABELS[prevStage]} ("APPROVE & CONTINUE") before unlocking ${STAGE_LABELS[stage]}.`,
      };
    }
  }

  return { locked: false };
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
          recommendedAction: 'Align Project Aspect Ratio with target platform before Storyboarding.',
        })
      );
    }
  } else if (stage === 'storyboard') {
    if (project.scenes.length === 0) {
      blockers.push(
        makeWarning(project.id, stage, {
          id: 'sb_no_scenes',
          severity: 'critical',
          title: 'Storyboard has zero scenes',
          description: 'Storyboard requires at least one ordered scene shot plan.',
          possibleCause: 'All scenes were deleted or Brainstorm outline failed.',
          recommendedAction: 'Generate Storyboard shots or add a scene.',
        })
      );
    } else {
      passedChecks.push(`${project.scenes.length} ordered storyboard scenes present`);
    }

    const charIds = new Set(project.characters.map((c) => c.id));
    let hasOrphanChar = false;
    let missingCoreSceneFields = 0;
    let missingPromptDetails = 0;
    let missingAudioCues = 0;

    project.scenes.forEach((sc, idx) => {
      if (sc.order !== idx + 1) {
        blockers.push(
          makeWarning(project.id, stage, {
            id: `sb_order_${sc.id}`,
            severity: 'critical',
            sceneId: sc.id,
            title: `Scene #${idx + 1} order mismatch`,
            description: `Scene "${sc.title}" reports order ${sc.order} instead of ${idx + 1}.`,
            possibleCause: 'Scene list was mutated outside reorder action.',
            recommendedAction: 'Reorder or save scene sequence in Storyboard.',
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
            title: `Scene ${idx + 1} missing required production info`,
            description: `Scene "${sc.title || `#${idx + 1}`}" needs title, visual action description, and positive duration.`,
            possibleCause: 'Incomplete AI breakdown or cleared inspector fields.',
            recommendedAction: 'Fill Scene Title, Action Description, and Duration in Inspector.',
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
            title: `Scene ${idx + 1} links deleted/unknown character ID`,
            description: `Scene "${sc.title}" references a character profile that no longer exists.`,
            possibleCause: 'Character was deleted after scene assignment.',
            recommendedAction: 'Unlink missing character tag or restore character.',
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

    if (missingCoreSceneFields === 0 && project.scenes.length > 0 && !hasOrphanChar) {
      passedChecks.push('Scene sequence, metadata, and character relationships validated');
    }

    if (missingPromptDetails > 0) {
      warnings.push(
        makeWarning(project.id, stage, {
          id: 'sb_cam_light',
          severity: 'warning',
          title: `${missingPromptDetails} scene(s) missing camera move or lighting direction`,
          description: 'Explicit camera & lighting improve keyframe & video continuity.',
          possibleCause: 'Shot Inspector fields left blank.',
          recommendedAction: 'Run AI Shot Polish or specify Camera/Lighting.',
        })
      );
    }

    if (missingAudioCues > 0) {
      warnings.push(
        makeWarning(project.id, stage, {
          id: 'sb_audio_cues',
          severity: 'warning',
          title: `${missingAudioCues} scene(s) have no VO, dialogue, SFX, or music cues`,
          description: 'Stage 05 audio synthesis works best when every scene lists sound or dialogue intent.',
          possibleCause: 'Audio cues not planned yet.',
          recommendedAction: 'Add SFX/Music/VO cues in Shot Inspector or skip later in Stage 05.',
        })
      );
    }
  } else if (stage === 'characters') {
    const referencedCharIds = new Set(project.scenes.flatMap((s) => s.characterIds));
    if (project.characters.length === 0 && referencedCharIds.size > 0) {
      blockers.push(
        makeWarning(project.id, stage, {
          id: 'ch_missing_cast',
          severity: 'critical',
          title: 'Storyboard references characters, but Character Bible is empty',
          description: 'Linked characters must be defined and visually referenced before generating Images.',
          possibleCause: 'Characters were not extracted from script.',
          recommendedAction: 'Click AI Extract Characters or add cast manually.',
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
            ch.turnaround?.frontMediaId
        );
        if (!ch.name.trim() || (!ch.appearance.trim() && !ch.visualPrompt.trim())) {
          blockers.push(
            makeWarning(project.id, stage, {
              id: `ch_incomplete_${ch.id}`,
              severity: 'critical',
              assetId: ch.id,
              title: `Character "${ch.name || 'Unnamed'}" missing identity traits`,
              description: 'Name and physical appearance / visual prompt are required for consistent rendering.',
              possibleCause: 'Character profile fields are blank.',
              recommendedAction: 'Complete Character Bible fields in Stage 03.',
            })
          );
        }

        if (referencedCharIds.has(ch.id) && !hasRefImg) {
          blockers.push(
            makeWarning(project.id, stage, {
              id: `ch_noref_${ch.id}`,
              severity: 'critical',
              assetId: ch.id,
              title: `Cast character "${ch.name}" lacks a visual reference image`,
              description: 'Characters assigned to scenes require a generated or uploaded main/front reference portrait.',
              possibleCause: 'Reference turnaround has not been rendered yet.',
              recommendedAction: 'Generate Main Portrait or Front Turnaround in Characters.',
            })
          );
        } else if (hasRefImg && ch.approvalStatus !== 'approved') {
          warnings.push(
            makeWarning(project.id, stage, {
              id: `ch_unapproved_${ch.id}`,
              severity: 'warning',
              assetId: ch.id,
              title: `Character "${ch.name}" reference not marked Approved`,
              description: 'Lock and approve reference image to enforce strict visual conditioning in Stage 04.',
              possibleCause: 'User has not clicked Approve & Lock Identity.',
              recommendedAction: 'Inspect portrait in Full-Screen Viewer and mark Approved.',
            })
          );
        }

        // Hard-Lock consistency check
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
      if (blockers.length === 0) {
        passedChecks.push(`Character Bible & visual references verified (${project.characters.length} profiles)`);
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

  // Derive signal color & lifecycle state strictly from validation results
  let state: StageLifecycleState;
  let signal: SignalColor;

  if (lock.locked) {
    state = 'LOCKED';
    signal = 'RED';
  } else if (isGenerating) {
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
  } else if (approvalRec?.approved && !approvalRec.stale && warnings.length === 0) {
    state = 'APPROVED';
    signal = 'APPROVED';
  } else if (approvalRec?.approved && !approvalRec.stale && warnings.length > 0) {
    // Previously approved with minor non-blocking advisory warnings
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
    storyboard: evaluateStageValidation(project, 'storyboard', activeTasks),
    characters: evaluateStageValidation(project, 'characters', activeTasks),
    images: evaluateStageValidation(project, 'images', activeTasks),
    video: evaluateStageValidation(project, 'video', activeTasks),
  };

  const allWarnings: ProductionWarning[] = PRE_PROD_STAGE_ORDER.flatMap((s) => [
    ...reports[s].blockers,
    ...reports[s].warnings,
  ]);

  return { reports, allWarnings };
}
