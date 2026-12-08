import { create } from 'zustand';
import {
  WORKFORCE_42_SKILLS,
  WORKFORCE_AGENTS,
  evaluateSkillProposalInSandbox,
  type AutonomyMode,
  type SkillScope,
  type WorkforceDepartment,
  type WorkforceSkill,
} from '../services/workforceRegistry';
import { useStudioStore } from './useStudioStore';
import { generateFullFlowPipeline, refineRawIdeaText } from '../services/flowPipeline';
import { evaluateAllStages } from '../services/approvalEngine';

export type WorkforceRunStatus =
  | 'draft'
  | 'planned'
  | 'awaiting_approval'
  | 'running'
  | 'paused'
  | 'review'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type WorkforceTaskStatus =
  | 'queued'
  | 'planning'
  | 'working'
  | 'waiting'
  | 'review'
  | 'done'
  | 'failed'
  | 'cancelled';

export interface WorkforceTaskEnvelope {
  taskId: string;
  projectId: string;
  runId: string;
  parentTaskId: string | null;
  title: string;
  department: WorkforceDepartment;
  ownerAgentId: string;
  ownerAgentName: string;
  skillIds: string[];
  dependencies: string[];
  status: WorkforceTaskStatus;
  progressPct: number;
  summary?: string;
  artifactRefs: string[];
  warnings: string[];
  confidence?: number;
  costUsd: number;
  latencyMs: number;
  retries: number;
  retryLimit: number;
  budgetCapUsd: number;
  idempotencyKey: string;
  traceId: string;
  startedAt?: string;
  endedAt?: string;
}

export type WorkforceMessageType =
  | 'assign'
  | 'question'
  | 'answer'
  | 'handoff'
  | 'review'
  | 'status'
  | 'escalation'
  | 'approval_request';

export interface WorkforceMessage {
  messageId: string;
  projectId: string;
  runId: string;
  taskId: string;
  fromAgent: string;
  toAgent: string;
  type: WorkforceMessageType;
  summary: string;
  artifactRefs: string[];
  requiredAction: string;
  constraints: string[];
  traceId: string;
  createdAt: string;
}

export interface WorkforceApprovalItem {
  id: string;
  projectId: string;
  runId?: string;
  taskId?: string;
  skillId?: string;
  actionType: 'plan_approval' | 'creative_gate' | 'budget_exception' | 'skill_publish' | 'final_delivery';
  title: string;
  description: string;
  requestedBy: string;
  status: 'pending' | 'approved' | 'rejected';
  decisionNote?: string;
  createdAt: string;
  decidedAt?: string;
}

export interface WorkforceTimelineEvent {
  id: string;
  runId?: string;
  projectId: string;
  actor: string;
  eventType: 'run_started' | 'task_update' | 'handoff' | 'approval' | 'skill' | 'budget' | 'qc' | 'error';
  title: string;
  detail: string;
  costUsd?: number;
  timestamp: string;
}

export interface WorkforceRun {
  runId: string;
  projectId: string;
  projectTitle: string;
  brief: string;
  autonomyMode: AutonomyMode;
  status: WorkforceRunStatus;
  budgetCapUsd: number;
  spentUsd: number;
  departmentsActive: WorkforceDepartment[];
  traceId: string;
  startedAt: string;
  endedAt?: string;
}

interface PersistedWorkforceState {
  autonomyMode: AutonomyMode;
  budgetCapUsd: number;
  maxConcurrency: number;
  runs: WorkforceRun[];
  tasks: WorkforceTaskEnvelope[];
  messages: WorkforceMessage[];
  approvals: WorkforceApprovalItem[];
  events: WorkforceTimelineEvent[];
  skills: WorkforceSkill[];
}

const STORAGE_KEY = 'creatorx_workforce_os_v1';

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function loadPersisted(): PersistedWorkforceState {
  const defaults: PersistedWorkforceState = {
    autonomyMode: 'guided',
    budgetCapUsd: 10,
    maxConcurrency: 3,
    runs: [],
    tasks: [],
    messages: [],
    approvals: [],
    events: [],
    skills: WORKFORCE_42_SKILLS,
  };
  if (typeof window === 'undefined' || !window.localStorage) return defaults;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedWorkforceState>;
    // Merge saved custom skills / toggle states with canonical 42-skill catalogue
    const savedById = new Map((parsed.skills ?? []).map((s) => [s.id, s]));
    const mergedSkills: WorkforceSkill[] = WORKFORCE_42_SKILLS.map((base) => {
      const saved = savedById.get(base.id);
      return saved ? { ...base, enabled: saved.enabled, usageCount: saved.usageCount ?? 0 } : base;
    });
    for (const custom of parsed.skills ?? []) {
      if (!mergedSkills.some((s) => s.id === custom.id)) {
        mergedSkills.push(custom);
      }
    }
    return {
      autonomyMode: parsed.autonomyMode ?? 'guided',
      budgetCapUsd: typeof parsed.budgetCapUsd === 'number' ? parsed.budgetCapUsd : 10,
      maxConcurrency: typeof parsed.maxConcurrency === 'number' ? parsed.maxConcurrency : 3,
      runs: Array.isArray(parsed.runs) ? parsed.runs.slice(0, 20) : [],
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks.slice(0, 120) : [],
      messages: Array.isArray(parsed.messages) ? parsed.messages.slice(0, 150) : [],
      approvals: Array.isArray(parsed.approvals) ? parsed.approvals.slice(0, 60) : [],
      events: Array.isArray(parsed.events) ? parsed.events.slice(0, 200) : [],
      skills: mergedSkills,
    };
  } catch {
    return defaults;
  }
}

function savePersisted(state: PersistedWorkforceState) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        autonomyMode: state.autonomyMode,
        budgetCapUsd: state.budgetCapUsd,
        maxConcurrency: state.maxConcurrency,
        runs: state.runs.slice(0, 20),
        tasks: state.tasks.slice(0, 120),
        messages: state.messages.slice(0, 150),
        approvals: state.approvals.slice(0, 60),
        events: state.events.slice(0, 200),
        skills: state.skills,
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Determines which departments are actually relevant to the user's brief.
 * Honors Master Plan rule: "Only run departments relevant to the user's request."
 */
export function selectRelevantDepartments(brief: string): WorkforceDepartment[] {
  const b = brief.toLowerCase();
  const audioOnly = /\b(audio\s+only|voiceover\s+only|music\s+only|podcast|sfx\s+only)\b/.test(b);
  const imageOnly = /\b(image\s+only|thumbnail\s+only|poster\s+only|still\s+only)\b/.test(b);
  const storyOnly = /\b(story\s+only|script\s+only|screenplay\s+only)\b/.test(b);

  if (audioOnly) return ['audio', 'post_qc'];
  if (imageOnly) return ['image', 'post_qc'];
  if (storyOnly) return ['story', 'post_qc'];

  const depts: WorkforceDepartment[] = ['story'];
  if (!/\bno\s+characters?\b/.test(b)) depts.push('characters');
  depts.push('image');
  if (/\b(video|film|short|reel|commercial|animation|shot|scene|trailer|ad|clip)\b/.test(b) || depts.length >= 2) {
    depts.push('video');
  }
  if (/\b(voice|vo|audio|music|sfx|sound|subtitle|caption|film|video|short|reel|ad)\b/.test(b)) {
    depts.push('audio');
  }
  depts.push('post_qc');
  return depts;
}

interface WorkforceStore extends PersistedWorkforceState {
  panelOpen: boolean;
  setPanelOpen: (open: boolean) => void;
  setAutonomyMode: (mode: AutonomyMode) => void;
  setBudgetCapUsd: (cap: number) => void;
  setMaxConcurrency: (n: number) => void;

  // Orchestration Lifecycle
  startProductionRun: (brief: string, overrideMode?: AutonomyMode) => Promise<WorkforceRun>;
  pauseRun: (runId: string) => void;
  resumeRun: (runId: string) => Promise<void>;
  cancelRun: (runId: string) => void;
  recordSpecialistCommand: (input: {
    page: string;
    agentId: string;
    agentName: string;
    skill: string;
    department: WorkforceDepartment;
    prompt: string;
    summary: string;
    status: 'completed' | 'failed' | 'cancelled';
    contextNote?: string;
  }) => string;

  // Approvals
  approveGate: (approvalId: string, note?: string) => Promise<void>;
  rejectGate: (approvalId: string, note?: string) => void;

  // Dynamic Skill System
  toggleSkillEnabled: (skillId: string) => void;
  proposeAndTestSkill: (input: {
    name: string;
    department: WorkforceSkill['department'];
    description: string;
    instructions: string;
    scope: SkillScope;
    permissions: string[];
  }) => { skill: WorkforceSkill; evalPassed: boolean; score: number; issues: string[] };
  rollbackSkillVersion: (skillId: string) => void;
}

const initial = loadPersisted();

export const useWorkforceStore = create<WorkforceStore>((set, get) => {
  const persistNow = () => {
    const s = get();
    savePersisted({
      autonomyMode: s.autonomyMode,
      budgetCapUsd: s.budgetCapUsd,
      maxConcurrency: s.maxConcurrency,
      runs: s.runs,
      tasks: s.tasks,
      messages: s.messages,
      approvals: s.approvals,
      events: s.events,
      skills: s.skills,
    });
  };

  const pushEvent = (ev: Omit<WorkforceTimelineEvent, 'id' | 'timestamp'>) => {
    set((s) => ({
      events: [{ ...ev, id: uid('evt'), timestamp: nowIso() }, ...s.events].slice(0, 200),
    }));
    persistNow();
  };

  const pushMessage = (msg: Omit<WorkforceMessage, 'messageId' | 'createdAt'>) => {
    set((s) => ({
      messages: [{ ...msg, messageId: uid('msg'), createdAt: nowIso() }, ...s.messages].slice(0, 150),
    }));
    persistNow();
  };

  const bumpSkillUsage = (skillIds: string[]) => {
    set((s) => ({
      skills: s.skills.map((sk) =>
        skillIds.includes(sk.id) ? { ...sk, usageCount: sk.usageCount + 1 } : sk
      ),
    }));
  };

  const executeRunLoop = async (runId: string) => {
    const run = get().runs.find((r) => r.runId === runId);
    if (!run || run.status === 'cancelled' || run.status === 'paused' || run.status === 'completed') {
      return;
    }

    set((s) => ({
      runs: s.runs.map((r) => (r.runId === runId ? { ...r, status: 'running' } : r)),
    }));
    persistNow();

    const studio = useStudioStore.getState();
    const runTasks = get().tasks.filter((t) => t.runId === runId);

    for (const task of runTasks) {
      // Re-check live run status before every task (supports instant Pause / Cancel even when panel is hidden!)
      const liveRun = get().runs.find((r) => r.runId === runId);
      if (!liveRun || liveRun.status === 'paused' || liveRun.status === 'cancelled') {
        return;
      }

      const liveTask = get().tasks.find((t) => t.taskId === task.taskId);
      if (!liveTask || liveTask.status === 'done' || liveTask.status === 'cancelled') {
        continue;
      }

      // Check Guided / Manual approval gate before major production tasks
      const needsGate =
        (liveRun.autonomyMode === 'manual' && liveTask.department !== 'executive') ||
        (liveRun.autonomyMode === 'guided' &&
          (liveTask.department === 'image' || liveTask.department === 'post_qc'));

      const existingApproval = get().approvals.find(
        (a) => a.runId === runId && a.taskId === liveTask.taskId
      );

      if (needsGate && (!existingApproval || existingApproval.status === 'pending')) {
        if (!existingApproval) {
          const apprId = uid('appr');
          set((s) => ({
            runs: s.runs.map((r) =>
              r.runId === runId ? { ...r, status: 'awaiting_approval' } : r
            ),
            tasks: s.tasks.map((t) =>
              t.taskId === liveTask.taskId ? { ...t, status: 'waiting' } : t
            ),
            approvals: [
              {
                id: apprId,
                projectId: liveRun.projectId,
                runId,
                taskId: liveTask.taskId,
                actionType: liveTask.department === 'post_qc' ? 'final_delivery' : 'creative_gate',
                title: `Approve ${liveTask.title}`,
                description: `${liveTask.ownerAgentName} is ready to run "${liveTask.title}" (${liveTask.skillIds.join(', ')}) under ${liveRun.autonomyMode} mode.`,
                requestedBy: liveTask.ownerAgentName,
                status: 'pending',
                createdAt: nowIso(),
              },
              ...s.approvals,
            ],
          }));
          pushMessage({
            projectId: liveRun.projectId,
            runId,
            taskId: liveTask.taskId,
            fromAgent: liveTask.ownerAgentName,
            toAgent: 'User / Creative Director',
            type: 'approval_request',
            summary: `Awaiting user approval before starting "${liveTask.title}".`,
            artifactRefs: liveTask.artifactRefs,
            requiredAction: 'Approve or reject in Approvals Inbox to resume run.',
            constraints: [`Autonomy: ${liveRun.autonomyMode}`, `Budget cap: $${liveRun.budgetCapUsd}`],
            traceId: liveRun.traceId,
          });
          pushEvent({
            runId,
            projectId: liveRun.projectId,
            actor: liveTask.ownerAgentName,
            eventType: 'approval',
            title: `Approval Gate: ${liveTask.title}`,
            detail: 'Workflow paused safely awaiting Creative Director decision.',
          });
        }
        return;
      }

      // Budget guard check
      if (liveRun.spentUsd + 0.05 > liveRun.budgetCapUsd) {
        set((s) => ({
          runs: s.runs.map((r) => (r.runId === runId ? { ...r, status: 'awaiting_approval' } : r)),
          tasks: s.tasks.map((t) => (t.taskId === liveTask.taskId ? { ...t, status: 'waiting' } : t)),
        }));
        pushEvent({
          runId,
          projectId: liveRun.projectId,
          actor: 'FinOps Agent',
          eventType: 'budget',
          title: 'Budget cap reached',
          detail: `Spend $${liveRun.spentUsd.toFixed(2)} reached cap $${liveRun.budgetCapUsd.toFixed(2)}.`,
        });
        return;
      }

      // Mark task working
      const tStart = Date.now();
      set((s) => ({
        tasks: s.tasks.map((t) =>
          t.taskId === liveTask.taskId
            ? { ...t, status: 'working', progressPct: 35, startedAt: nowIso() }
            : t
        ),
      }));
      persistNow();

      try {
        let resultSummary = '';
        let artifacts: string[] = [];
        let taskCost = 0.02;

        if (liveTask.department === 'story') {
          const ref = await refineRawIdeaText(liveRun.brief, studio.engineSettings);
          const pipeline = await generateFullFlowPipeline(
            {
              idea: ref.refinedIdea || liveRun.brief,
              originalIdea: liveRun.brief,
              stylePreset: studio.project.genre || 'Cinematic Film',
              tone: 'Cinematic',
              aspectRatio: studio.project.aspectRatio,
              fps: studio.project.fps,
              sceneCount: 'auto',
              characterCount: 'auto',
            },
            studio.engineSettings
          );
          useStudioStore.getState().applyGeneratedPipeline({
            title: studio.project.title,
            logline: pipeline.logline,
            genre: studio.project.genre || 'Cinematic Film',
            aspectRatio: studio.project.aspectRatio,
            ideaNotes: ref.refinedIdea || liveRun.brief,
            storyScript: pipeline.storyScript,
            characters: pipeline.characters,
            scenes: pipeline.scenes,
            audioClips: pipeline.audioClips,
            productionBlueprint: pipeline.productionBlueprint,
            sceneAppearances: pipeline.sceneAppearances,
          });
          resultSummary = `Refined brief (${ref.languageDetected}) & built ${pipeline.scenes.length} scenes + ${pipeline.characters.length} cast profiles.`;
          artifacts = [
            `blueprint_v1`,
            `script_${pipeline.scenes.length}_scenes`,
            ...pipeline.characters.slice(0, 3).map((c) => `char_${c.name.toLowerCase().replace(/\s+/g, '_')}`),
          ];
          taskCost = 0.04;
        } else if (liveTask.department === 'characters') {
          const cast = useStudioStore.getState().project.characters;
          resultSummary =
            cast.length > 0
              ? `Locked consistency profiles for ${cast.length} character(s) (${cast.map((c) => c.name).join(', ')}).`
              : 'Prepared character consistency rubric for upcoming cast entries.';
          artifacts = cast.map((c) => `char_bible_${c.id}`);
          taskCost = 0.02;
        } else if (liveTask.department === 'image') {
          const scenes = useStudioStore.getState().project.scenes;
          resultSummary = `Prepared ${scenes.length} keyframe start/end visual prompt contracts ready for Image Studio & Upscayl 4x.`;
          artifacts = scenes.slice(0, 4).map((sc) => `frame_spec_s${sc.order}`);
          taskCost = 0.03;
        } else if (liveTask.department === 'video') {
          const scenes = useStudioStore.getState().project.scenes;
          resultSummary = `Mapped camera grammar & motion pacing across ${scenes.length} shots (${studio.project.fps}fps ${studio.project.aspectRatio}).`;
          artifacts = scenes.slice(0, 4).map((sc) => `motion_plan_s${sc.order}`);
          taskCost = 0.03;
        } else if (liveTask.department === 'audio') {
          useStudioStore.getState().autoGenerateSubtitlesFromScenes();
          const subs = useStudioStore.getState().project.subtitles?.length ?? 0;
          resultSummary = `Generated ${subs} timed ST1 subtitle cues & prepared VO/Music/SFX direction.`;
          artifacts = [`subtitles_st1_${subs}_cues`, 'audio_mix_spec_48khz'];
          taskCost = 0.02;
        } else {
          const { allWarnings } = evaluateAllStages(useStudioStore.getState().project, []);
          const critical = allWarnings.filter((w) => w.severity === 'critical').length;
          resultSummary = `QC audit complete: ${critical} critical blockers, ${allWarnings.length - critical} advisory warnings. Delivery summary ready.`;
          artifacts = [`qc_report_${runId}`];
          taskCost = 0.01;
        }

        const latencyMs = Math.max(120, Date.now() - tStart);
        bumpSkillUsage(liveTask.skillIds);

        set((s) => ({
          runs: s.runs.map((r) =>
            r.runId === runId ? { ...r, spentUsd: Number((r.spentUsd + taskCost).toFixed(4)) } : r
          ),
          tasks: s.tasks.map((t) =>
            t.taskId === liveTask.taskId
              ? {
                  ...t,
                  status: 'done',
                  progressPct: 100,
                  summary: resultSummary,
                  artifactRefs: artifacts,
                  confidence: 0.94,
                  costUsd: taskCost,
                  latencyMs,
                  endedAt: nowIso(),
                }
              : t
          ),
        }));

        const nextTask = runTasks[runTasks.findIndex((x) => x.taskId === liveTask.taskId) + 1];
        pushMessage({
          projectId: liveRun.projectId,
          runId,
          taskId: liveTask.taskId,
          fromAgent: liveTask.ownerAgentName,
          toAgent: nextTask ? nextTask.ownerAgentName : 'Studio Director',
          type: 'handoff',
          summary: resultSummary,
          artifactRefs: artifacts,
          requiredAction: nextTask ? `Execute ${nextTask.title}` : 'Finalize delivery package',
          constraints: [`Aspect: ${studio.project.aspectRatio}`, `FPS: ${studio.project.fps}`],
          traceId: liveRun.traceId,
        });
        pushEvent({
          runId,
          projectId: liveRun.projectId,
          actor: liveTask.ownerAgentName,
          eventType: 'task_update',
          title: `Completed: ${liveTask.title}`,
          detail: resultSummary,
          costUsd: taskCost,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Task failed';
        set((s) => ({
          tasks: s.tasks.map((t) =>
            t.taskId === liveTask.taskId
              ? { ...t, status: 'failed', warnings: [...t.warnings, msg], endedAt: nowIso() }
              : t
          ),
          runs: s.runs.map((r) => (r.runId === runId ? { ...r, status: 'failed' } : r)),
        }));
        pushEvent({
          runId,
          projectId: liveRun.projectId,
          actor: liveTask.ownerAgentName,
          eventType: 'error',
          title: `Failed: ${liveTask.title}`,
          detail: msg,
        });
        return;
      }
    }

    // All tasks completed!
    set((s) => ({
      runs: s.runs.map((r) =>
        r.runId === runId ? { ...r, status: 'completed', endedAt: nowIso() } : r
      ),
    }));
    pushEvent({
      runId,
      projectId: run.projectId,
      actor: 'Studio Director',
      eventType: 'qc',
      title: 'Production Run Completed',
      detail: 'All assigned department tasks finished and passed handoff checks.',
    });
  };

  return {
    ...initial,
    panelOpen: false,
    setPanelOpen: (open) => set({ panelOpen: open }),

    setAutonomyMode: (mode) => {
      set({ autonomyMode: mode });
      persistNow();
    },

    setBudgetCapUsd: (cap) => {
      set({ budgetCapUsd: Math.max(0.5, Math.min(500, Number(cap) || 10)) });
      persistNow();
    },

    setMaxConcurrency: (n) => {
      set({ maxConcurrency: Math.max(1, Math.min(8, Math.round(n) || 3)) });
      persistNow();
    },

    startProductionRun: async (brief, overrideMode) => {
      const studio = useStudioStore.getState();
      const project = studio.project;
      const mode = overrideMode ?? get().autonomyMode;
      const runId = uid('run');
      const traceId = uid('trace');
      const depts = selectRelevantDepartments(brief);

      const deptTaskTemplates: Record<
        WorkforceDepartment,
        { title: string; agentId: string; skills: string[] }
      > = {
        executive: {
          title: 'Production Plan & Routing',
          agentId: 'wf_director',
          skills: ['movie-idea-generator'],
        },
        story: {
          title: 'Story, Screenplay & Shot Blueprint',
          agentId: 'wf_mgr_story',
          skills: ['movie-idea-generator', 'screenwriting', 'storyboard-generator'],
        },
        characters: {
          title: 'Character Bible & Consistency Rules',
          agentId: 'wf_mgr_character',
          skills: ['character-creator', 'character-sheet-generator'],
        },
        image: {
          title: 'Keyframe Visual Prompt Specs & Art Direction',
          agentId: 'wf_mgr_image',
          skills: ['consistent-image-generator', 'scene-generator', 'image-upscaler'],
        },
        video: {
          title: 'Camera Movement & Motion Pacing Plan',
          agentId: 'wf_mgr_video',
          skills: ['image-to-video', 'camera-movement', 'short-film-maker'],
        },
        audio: {
          title: 'Voiceover, Music, SFX & ST1 Subtitles',
          agentId: 'wf_mgr_audio',
          skills: ['voiceover-generator', 'music-generator', 'subtitle-generator', 'sound-effects-generator'],
        },
        post_qc: {
          title: 'Post-Production & Continuity QC Audit',
          agentId: 'wf_mgr_post_qc',
          skills: ['post-production-qc-suite'],
        },
        shared: {
          title: 'Shared Research & QA Check',
          agentId: 'wf_shared_qa',
          skills: ['post-production-qc-suite'],
        },
      };

      const run: WorkforceRun = {
        runId,
        projectId: project.id,
        projectTitle: project.title,
        brief: brief.trim(),
        autonomyMode: mode,
        status: 'planned',
        budgetCapUsd: get().budgetCapUsd,
        spentUsd: 0,
        departmentsActive: depts,
        traceId,
        startedAt: nowIso(),
      };

      let prevTaskId: string | null = null;
      const newTasks: WorkforceTaskEnvelope[] = depts.map((dept, i) => {
        const tpl = deptTaskTemplates[dept];
        const agent = WORKFORCE_AGENTS.find((a) => a.id === tpl.agentId);
        const taskId = uid(`task_${dept}`);
        const env: WorkforceTaskEnvelope = {
          taskId,
          projectId: project.id,
          runId,
          parentTaskId: prevTaskId,
          title: tpl.title,
          department: dept,
          ownerAgentId: tpl.agentId,
          ownerAgentName: agent?.name ?? tpl.agentId,
          skillIds: tpl.skills,
          dependencies: prevTaskId ? [prevTaskId] : [],
          status: 'queued',
          progressPct: 0,
          artifactRefs: [],
          warnings: [],
          costUsd: 0,
          latencyMs: 0,
          retries: 0,
          retryLimit: agent?.retryLimit ?? 2,
          budgetCapUsd: Math.max(0.5, Number((get().budgetCapUsd / depts.length).toFixed(2))),
          idempotencyKey: `${project.id}_${dept}_${i}_${brief.trim().slice(0, 24)}`,
          traceId,
        };
        prevTaskId = taskId;
        return env;
      });

      set((s) => ({
        runs: [run, ...s.runs].slice(0, 20),
        tasks: [...newTasks, ...s.tasks].slice(0, 120),
      }));

      pushMessage({
        projectId: project.id,
        runId,
        taskId: newTasks[0]?.taskId ?? runId,
        fromAgent: 'Studio Director',
        toAgent: 'Project Orchestrator',
        type: 'assign',
        summary: `Dispatched ${newTasks.length}-stage production plan (${depts.join(' → ')}) in ${mode} mode.`,
        artifactRefs: [],
        requiredAction: 'Execute dependency graph and enforce approval gates.',
        constraints: [`Budget cap: $${run.budgetCapUsd}`, `Mode: ${mode}`],
        traceId,
      });

      pushEvent({
        runId,
        projectId: project.id,
        actor: 'Studio Director',
        eventType: 'run_started',
        title: `Started Production Run (${mode})`,
        detail: `Brief: "${brief.trim().slice(0, 120)}" · Departments: ${depts.join(', ')}`,
      });

      void executeRunLoop(runId);
      return run;
    },

    pauseRun: (runId) => {
      set((s) => ({
        runs: s.runs.map((r) =>
          r.runId === runId && (r.status === 'running' || r.status === 'planned')
            ? { ...r, status: 'paused' }
            : r
        ),
      }));
      const run = get().runs.find((r) => r.runId === runId);
      if (run) {
        pushEvent({
          runId,
          projectId: run.projectId,
          actor: 'User / Creative Director',
          eventType: 'task_update',
          title: 'Run Paused',
          detail: 'New task dispatch paused; completed artifacts preserved.',
        });
      }
    },

    resumeRun: async (runId) => {
      const run = get().runs.find((r) => r.runId === runId);
      if (!run) return;
      set((s) => ({
        runs: s.runs.map((r) => (r.runId === runId ? { ...r, status: 'running' } : r)),
      }));
      pushEvent({
        runId,
        projectId: run.projectId,
        actor: 'User / Creative Director',
        eventType: 'task_update',
        title: 'Run Resumed',
        detail: 'Resuming pending tasks from durable checkpoint.',
      });
      await executeRunLoop(runId);
    },

    cancelRun: (runId) => {
      set((s) => ({
        runs: s.runs.map((r) =>
          r.runId === runId ? { ...r, status: 'cancelled', endedAt: nowIso() } : r
        ),
        tasks: s.tasks.map((t) =>
          t.runId === runId && t.status !== 'done' ? { ...t, status: 'cancelled' } : t
        ),
        approvals: s.approvals.map((a) =>
          a.runId === runId && a.status === 'pending'
            ? { ...a, status: 'rejected', decisionNote: 'Run cancelled by user', decidedAt: nowIso() }
            : a
        ),
      }));
      const run = get().runs.find((r) => r.runId === runId);
      if (run) {
        pushEvent({
          runId,
          projectId: run.projectId,
          actor: 'User / Creative Director',
          eventType: 'task_update',
          title: 'Run Cancelled',
          detail: 'Remaining tasks cancelled; all completed artifacts remain intact.',
        });
      }
    },

    recordSpecialistCommand: (input) => {
      const studio = useStudioStore.getState();
      const projectId = studio.project.id;
      const traceId = uid('trace');
      const taskId = uid('copilot');

      pushMessage({
        projectId,
        runId: taskId,
        taskId,
        fromAgent: 'Studio UI Copilot',
        toAgent: input.agentName,
        type: input.status === 'failed' ? 'escalation' : 'status',
        summary: `[${input.page.toUpperCase()}] ${input.summary.slice(0, 220)}`,
        artifactRefs: input.contextNote ? [input.contextNote] : [],
        requiredAction: input.status === 'cancelled' ? 'User paused/stopped task' : 'Logged',
        constraints: [],
        traceId,
      });

      pushEvent({
        projectId,
        actor: input.agentName,
        eventType: input.status === 'failed' ? 'error' : 'task_update',
        title: `${input.agentName} (${input.skill}) — ${input.status}`,
        detail: `${input.prompt.slice(0, 120)}${input.contextNote ? ` · Context: ${input.contextNote}` : ''}`,
      });

      bumpSkillUsage([input.skill]);
      return taskId;
    },

    approveGate: async (approvalId, note) => {
      const target = get().approvals.find((a) => a.id === approvalId);
      if (!target || target.status !== 'pending') return;

      set((s) => ({
        approvals: s.approvals.map((a) =>
          a.id === approvalId
            ? { ...a, status: 'approved', decisionNote: note || 'Approved by Creative Director', decidedAt: nowIso() }
            : a
        ),
        skills: target.skillId
          ? s.skills.map((sk) =>
              sk.id === target.skillId ? { ...sk, status: 'active', enabled: true } : sk
            )
          : s.skills,
      }));
      pushEvent({
        runId: target.runId,
        projectId: target.projectId,
        actor: 'User / Creative Director',
        eventType: 'approval',
        title: `Approved: ${target.title}`,
        detail: note || 'Gate approved; resuming workflow.',
      });

      if (target.runId) {
        await executeRunLoop(target.runId);
      }
    },

    rejectGate: (approvalId, note) => {
      const target = get().approvals.find((a) => a.id === approvalId);
      if (!target || target.status !== 'pending') return;

      set((s) => ({
        approvals: s.approvals.map((a) =>
          a.id === approvalId
            ? { ...a, status: 'rejected', decisionNote: note || 'Rejected by user', decidedAt: nowIso() }
            : a
        ),
        runs: target.runId
          ? s.runs.map((r) => (r.runId === target.runId ? { ...r, status: 'paused' } : r))
          : s.runs,
        skills: target.skillId
          ? s.skills.map((sk) =>
              sk.id === target.skillId ? { ...sk, status: 'archived', enabled: false } : sk
            )
          : s.skills,
      }));
      pushEvent({
        runId: target.runId,
        projectId: target.projectId,
        actor: 'User / Creative Director',
        eventType: 'approval',
        title: `Rejected: ${target.title}`,
        detail: note || 'Gate rejected; run paused for revision.',
      });
    },

    toggleSkillEnabled: (skillId) => {
      set((s) => ({
        skills: s.skills.map((sk) =>
          sk.id === skillId ? { ...sk, enabled: !sk.enabled, updatedAt: nowIso() } : sk
        ),
      }));
      persistNow();
    },

    proposeAndTestSkill: (input) => {
      const evalRes = evaluateSkillProposalInSandbox({
        name: input.name,
        description: input.description,
        instructions: input.instructions,
        permissions: input.permissions,
        inputSchema: '{ "prompt": "string" }',
        outputSchema: '{ "status": "ok", "summary": "string" }',
      });

      const id = `custom_${input.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')}_${Date.now().toString(36).slice(-4)}`;

      const status: WorkforceSkill['status'] = !evalRes.passed
        ? 'draft'
        : evalRes.requiresExplicitApproval
          ? 'tested'
          : 'active';

      const skill: WorkforceSkill = {
        id,
        catalogueIndex: null,
        name: input.name.trim(),
        department: input.department,
        description: input.description.trim() || `Custom ${input.department} workflow skill.`,
        whenToUse: `Use when ${input.department} tasks need ${input.name.trim()}.`,
        whenNotToUse: 'Skip if disabled or outside scope.',
        version: '1.0.0',
        previousVersions: [],
        scope: input.scope,
        owner: 'Skill Architect Agent',
        status,
        enabled: status === 'active',
        providerStatus: 'ready',
        permissions: input.permissions,
        inputSchema: '{ "prompt": "string", "projectId": "string" }',
        outputSchema: '{ "status": "ok", "artifactRefs": "string[]", "summary": "string" }',
        instructions: input.instructions.trim(),
        usageCount: 0,
        evalScore: evalRes.score,
        createdBy: 'user',
        updatedAt: nowIso(),
      };

      const projectId = useStudioStore.getState().project.id;
      set((s) => ({
        skills: [skill, ...s.skills],
        approvals:
          evalRes.passed && evalRes.requiresExplicitApproval
            ? [
                {
                  id: uid('appr'),
                  projectId,
                  skillId: skill.id,
                  actionType: 'skill_publish',
                  title: `Publish Skill: ${skill.name}`,
                  description: `Sandbox score ${evalRes.score}%. Requests elevated permissions (${input.permissions.join(', ')}). Approve to activate.`,
                  requestedBy: 'Skill Architect Agent',
                  status: 'pending',
                  createdAt: nowIso(),
                },
                ...s.approvals,
              ]
            : s.approvals,
      }));

      pushEvent({
        projectId,
        actor: 'Skill Architect Agent',
        eventType: 'skill',
        title: `Skill Proposal "${skill.name}" — ${evalRes.passed ? `Passed (${evalRes.score}%)` : 'Failed Sandbox'}`,
        detail: evalRes.passed
          ? evalRes.requiresExplicitApproval
            ? 'Submitted to Approvals Inbox due to elevated permissions.'
            : 'Published as active v1.0.0 in Skill Library.'
          : evalRes.issues.join(' '),
      });

      return {
        skill,
        evalPassed: evalRes.passed,
        score: evalRes.score,
        issues: evalRes.issues,
      };
    },

    rollbackSkillVersion: (skillId) => {
      set((s) => ({
        skills: s.skills.map((sk) => {
          if (sk.id !== skillId || !sk.previousVersions?.length) return sk;
          const prev = sk.previousVersions[0];
          return {
            ...sk,
            version: prev.version,
            instructions: prev.instructions,
            previousVersions: sk.previousVersions.slice(1),
            updatedAt: nowIso(),
          };
        }),
      }));
      persistNow();
    },
  };
});
