import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Cpu,
  ListTodo,
  Loader2,
  MessageSquare,
  Paperclip,
  Pause,
  Play,
  Power,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
  User,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { useWorkforceStore } from '../../store/useWorkforceStore';
import { getSpecialistForPage } from '../../services/agentOrchestrator';
import {
  AI_CONTROL_GROUPS,
  PAGE_AI_CHIPS,
  cancelActiveStudioCommand,
  runStudioAICommand,
} from '../../services/aiStudioActions';

type AgentTab = 'agent' | 'tasks' | 'activity';

export function AICopilotDrawer({
  open,
  width,
  onClose,
}: {
  open: boolean;
  width: number;
  onClose: () => void;
}) {
  const {
    activePage,
    project,
    selectedSceneId,
    selectedCharacterId,
    engineSettings,
    toggleAgentEnabled,
    aiControlStatus,
    generationTasks,
    clearCompletedTasks,
    clearChat,
    undo,
    past,
  } = useStudioStore();
  const {
    runs: wfRuns,
    tasks: wfTasks,
    messages: wfMessages,
    approvals: wfApprovals,
    events: wfEvents,
    startProductionRun,
    pauseRun,
    resumeRun,
    cancelRun,
    approveGate,
    rejectGate,
  } = useWorkforceStore();

  const [tab, setTab] = useState<AgentTab>('agent');
  const [activityQuery, setActivityQuery] = useState('');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const specialist = getSpecialistForPage(activePage);
  const agentEnabled = !(engineSettings.disabledAgents ?? []).includes(specialist.agentId);
  const agentTitle = specialist.title;
  const activeScene = project.scenes.find((s) => s.id === selectedSceneId) ?? project.scenes[0];
  const activeChar = project.characters.find((c) => c.id === selectedCharacterId) ?? project.characters[0];
  const activeRun = wfRuns.find(
    (r) =>
      r.projectId === project.id &&
      (r.status === 'running' || r.status === 'paused' || r.status === 'awaiting_approval')
  );
  const activeJobs = generationTasks.filter(
    (t) => t.status === 'processing' || t.status === 'queued'
  );
  const projectWfTasks = wfTasks.filter((t) => t.projectId === project.id);
  const pendingApprovals = wfApprovals.filter(
    (a) => a.projectId === project.id && a.status === 'pending'
  );
  const projectMessages = wfMessages.filter((m) => m.projectId === project.id);
  const projectEvents = wfEvents.filter((e) => e.projectId === project.id);
  const totalTaskCount = generationTasks.length + projectWfTasks.length;
  const totalActivityCount = projectMessages.length + projectEvents.length;

  const chips = PAGE_AI_CHIPS[activePage] ?? PAGE_AI_CHIPS.edit;
  const isBusy = loading || aiControlStatus.busy;

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || isBusy) return;
    if (!overrideText) setInput('');
    setLoading(true);
    try {
      await runStudioAICommand(text);
    } finally {
      setLoading(false);
    }
  };

  return (
    <aside
      style={{ width: `${width}px` }}
      className="shrink-0 bg-[#101012] border-l border-[#303036] flex flex-col h-full min-h-0 overflow-hidden z-20 min-w-[290px] max-w-[440px]"
    >
      {/* Header */}
      <div className="px-3 py-2.5 bg-[#151518] border-b border-[#303036] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#F04B5B]/15 border border-[#F04B5B]/35 flex items-center justify-center shrink-0">
            <Sparkles className="w-3.5 h-3.5 text-[#F04B5B]" />
          </div>
          <div className="min-w-0">
            <div className="text-[11.5px] font-semibold text-white leading-tight truncate">
              {agentTitle}
            </div>
            <div className="text-[10px] text-zinc-400 truncate flex items-center gap-1.5">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  !agentEnabled
                    ? 'bg-zinc-600'
                    : isBusy || activeJobs.length > 0
                      ? 'bg-[#F04B5B] animate-pulse'
                      : activeRun?.status === 'paused'
                        ? 'bg-amber-400'
                        : 'bg-emerald-400'
                }`}
              />
              <span>
                {!agentEnabled
                  ? 'Agent Off'
                  : isBusy
                    ? 'Running...'
                    : activeRun?.status === 'paused'
                      ? 'Workforce Paused'
                      : pendingApprovals.length > 0
                        ? `${pendingApprovals.length} awaiting approval`
                        : activeJobs.length > 0
                          ? `${activeJobs.length} background job${activeJobs.length > 1 ? 's' : ''}`
                          : 'Ready'}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => toggleAgentEnabled(specialist.agentId, !agentEnabled)}
            className={`h-7 px-1.5 rounded-md border text-[10px] font-medium inline-flex items-center gap-1 cursor-pointer ${
              agentEnabled
                ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/25'
                : 'bg-white/[0.04] border-white/10 text-zinc-400 hover:text-white'
            }`}
            title={agentEnabled ? `Turn ${agentTitle} Off` : `Turn ${agentTitle} On`}
          >
            <Power className="w-3 h-3" />
            <span>{agentEnabled ? 'On' : 'Off'}</span>
          </button>
          {past.length > 0 && (
            <button
              type="button"
              onClick={undo}
              className="w-7 h-7 rounded-md bg-white/[0.04] hover:bg-white/[0.09] flex items-center justify-center text-amber-300 hover:text-white cursor-pointer"
              title="Undo Last Studio Change"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={clearChat}
            className="w-7 h-7 rounded-md bg-white/[0.04] hover:bg-white/[0.09] flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
            title="Clear Chat History"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-md bg-white/[0.04] hover:bg-white/[0.09] flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
            title="Collapse AI Panel"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Mode Switcher: Chat | Tasks & Approvals | Agent Comms */}
      <div className="px-2 py-1.5 border-b border-white/[0.06] grid grid-cols-3 gap-1 shrink-0 text-[10px]">
        <button
          type="button"
          onClick={() => setTab('agent')}
          className={`h-7 rounded-md font-medium inline-flex items-center justify-center gap-1 cursor-pointer ${
            tab === 'agent'
              ? 'bg-[#F04B5B]/20 border border-[#F04B5B]/45 text-white'
              : 'bg-white/[0.03] text-zinc-400 hover:text-white'
          }`}
        >
          <MessageSquare className="w-3 h-3" />
          <span>Agent</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('tasks')}
          className={`h-7 rounded-md font-medium inline-flex items-center justify-center gap-1 cursor-pointer ${
            tab === 'tasks'
              ? 'bg-[#F04B5B]/20 border border-[#F04B5B]/45 text-white'
              : 'bg-white/[0.03] text-zinc-400 hover:text-white'
          }`}
        >
          <ListTodo className="w-3 h-3" />
          <span>Tasks ({totalTaskCount})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('activity')}
          className={`h-7 rounded-md font-medium inline-flex items-center justify-center gap-1 cursor-pointer ${
            tab === 'activity'
              ? 'bg-[#F04B5B]/20 border border-[#F04B5B]/45 text-white'
              : 'bg-white/[0.03] text-zinc-400 hover:text-white'
          }`}
        >
          <Activity className="w-3 h-3" />
          <span>Activity ({totalActivityCount})</span>
        </button>
      </div>

      {/* Active Studio Selection Context Strip */}
      <div className="px-3 py-1.5 border-b border-white/[0.05] bg-white/[0.02] flex items-center justify-between gap-2 text-[10px] text-zinc-400 shrink-0">
        <span className="truncate">
          Target:{' '}
          <strong className="text-zinc-200">
            {activeScene
              ? `SCN-${String(activeScene.order).padStart(2, '0')} · ${activeScene.shotType || activeScene.title}`
              : 'Project Scope'}
          </strong>
          {activeChar ? ` · Cast: ${activeChar.name}` : ''}
        </span>
        <span className="font-mono text-[9px] text-zinc-500 uppercase shrink-0">{specialist.department}</span>
      </div>

      {/* Background Agents Status & Reactive Waveform Card */}
      {tab === 'agent' && (
        <div className="px-3 pt-2.5 shrink-0 space-y-1.5">
          <div className="text-[10px] font-medium text-zinc-400">Background Agents</div>
          <div className="p-2.5 rounded-xl bg-[#16161B] border border-[#2C2C34] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-6 h-6 rounded-md bg-[#F04B5B]/15 border border-[#F04B5B]/35 flex items-center justify-center shrink-0">
                  <Sparkles className="w-3.5 h-3.5 text-[#F04B5B]" />
                </span>
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-white truncate">{agentTitle}</div>
                  <div className="text-[9.5px] text-zinc-400">
                    {!agentEnabled ? 'Paused' : isBusy ? 'Processing' : 'Active'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={agentEnabled}
                onClick={() => toggleAgentEnabled(specialist.agentId, !agentEnabled)}
                className={`relative w-8 h-4.5 rounded-full transition-colors cursor-pointer shrink-0 ${
                  agentEnabled ? 'bg-[#F04B5B]' : 'bg-zinc-700'
                }`}
                title={agentEnabled ? `Turn ${agentTitle} Off` : `Turn ${agentTitle} On`}
              >
                <span
                  className={`absolute top-0.5 w-3.5 h-3.5 rounded-full bg-white transition-transform ${
                    agentEnabled ? 'left-4' : 'left-0.5'
                  }`}
                />
              </button>
            </div>
            <div className="text-[10.5px] text-zinc-300 leading-snug">
              {aiControlStatus.currentStep ||
                (activePage === 'brainstorm'
                  ? `Project "${project.title}": ${project.characters.length} cast, ${project.scenes.length} shots mapped.`
                  : activePage === 'characters' && activeChar
                    ? `${activeChar.name} v${activeChar.version ?? 1} (${activeChar.lockLevel ?? 'hard'} lock) tracked across scenes.`
                    : activeScene
                      ? `Monitoring SH-${String(activeScene.order).padStart(2, '0')} (${activeScene.shotType}) continuity & assets.`
                      : 'Ready to assist across your active stage.')}
            </div>
            {/* Reactive telemetry waveform bar */}
            <div className="h-3 flex items-center gap-[2px] overflow-hidden opacity-85" aria-hidden="true">
              {[25, 55, 35, 80, 45, 95, 60, 30, 75, 50, 90, 40, 65, 35, 85, 50, 40, 70, 30, 60, 45, 80, 35, 50].map(
                (h, idx) => (
                  <span
                    key={idx}
                    style={{ height: `${isBusy ? Math.max(25, (h + 20) % 100) : Math.max(18, Math.round(h * 0.55))}%` }}
                    className={`flex-1 rounded-full transition-all ${
                      isBusy
                        ? 'bg-[#F04B5B] animate-pulse'
                        : agentEnabled
                          ? 'bg-zinc-500/70'
                          : 'bg-zinc-700/50'
                    }`}
                  />
                )
              )}
            </div>
            {activeJobs.length > 0 && (
              <div className="pt-1 border-t border-white/[0.06] flex items-center justify-between text-[10px] text-zinc-400">
                <span className="truncate">{activeJobs[0].label}</span>
                <span className="px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/10 font-mono text-[9px] text-zinc-300">
                  Queued
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Live Execution Visibility Box */}
      {(aiControlStatus.busy || aiControlStatus.executedActions.length > 0) && (
        <div className="px-3 py-2 border-b border-white/[0.06] bg-white/[0.03] space-y-1 text-[10.5px] shrink-0">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-white">
              {aiControlStatus.busy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F04B5B]" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 text-[#22C55E]" />
              )}
              <span>{aiControlStatus.busy ? 'Executing Task' : 'Last Actions'}</span>
            </span>
            <div className="flex items-center gap-1.5">
              {aiControlStatus.busy && (
                <button
                  type="button"
                  onClick={cancelActiveStudioCommand}
                  className="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-200 text-[9.5px] hover:bg-rose-500/35 cursor-pointer"
                >
                  Stop
                </button>
              )}
              <span className="inline-flex items-center gap-1 text-[10px] text-[#FCA5A5]">
                <Cpu className="w-3 h-3" />
                {aiControlStatus.activeAgent || agentTitle}
              </span>
            </div>
          </div>
          {aiControlStatus.currentStep && (
            <div className="text-zinc-300 truncate">{aiControlStatus.currentStep}</div>
          )}
          {aiControlStatus.executedActions.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {aiControlStatus.executedActions.map((act, i) => (
                <span
                  key={`${act}_${i}`}
                  className="px-1.5 py-0.5 rounded bg-[#22C55E]/15 border border-[#22C55E]/35 text-emerald-200 text-[10px]"
                >
                  ✓ {act}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'tasks' ? (
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-[11px]">
          <div className="p-2.5 rounded-lg bg-[#19191F] border border-white/[0.08] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-100">
                <Users className="w-3.5 h-3.5 text-[#F04B5B]" />
                <span>42-Skill Workforce Orchestrator</span>
              </span>
              {activeRun ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      activeRun.status === 'paused'
                        ? void resumeRun(activeRun.runId)
                        : pauseRun(activeRun.runId)
                    }
                    className="px-2 py-0.5 rounded bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200 text-[10px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    {activeRun.status === 'paused' ? (
                      <>
                        <Play className="w-3 h-3 text-emerald-300" /> Resume
                      </>
                    ) : (
                      <>
                        <Pause className="w-3 h-3 text-amber-300" /> Pause
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => cancelRun(activeRun.runId)}
                    className="px-2 py-0.5 rounded bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/35 text-rose-200 text-[10px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Square className="w-2.5 h-2.5" /> Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    void startProductionRun(
                      project.ideaNotes || project.logline || project.title || 'Film Production Brief'
                    )
                  }
                  className="px-2 py-0.5 rounded bg-[#F04B5B]/20 hover:bg-[#F04B5B]/35 border border-[#F04B5B]/45 text-white text-[10px] cursor-pointer"
                >
                  Dispatch Team
                </button>
              )}
            </div>
            {activeRun && (
              <div className="text-[10px] text-zinc-400">
                Run <span className="font-mono text-zinc-200">{activeRun.status.toUpperCase()}</span> ·{' '}
                {activeRun.departmentsActive.join(' → ')}
              </div>
            )}
          </div>

          {pendingApprovals.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300">
                Pending Approvals ({pendingApprovals.length})
              </div>
              {pendingApprovals.map((ap) => (
                <div
                  key={ap.id}
                  className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/35 space-y-1.5"
                >
                  <div className="font-semibold text-amber-100">{ap.title}</div>
                  <div className="text-[10.5px] text-zinc-300">{ap.description}</div>
                  <div className="flex items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => void approveGate(ap.id)}
                      className="flex-1 h-6 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10.5px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3 h-3" /> Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => rejectGate(ap.id)}
                      className="flex-1 h-6 rounded bg-white/[0.06] hover:bg-rose-500/20 border border-white/10 text-zinc-200 text-[10.5px] cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
              Background Jobs ({generationTasks.length})
            </span>
            {generationTasks.some((t) => t.status === 'completed' || t.status === 'failed') && (
              <button
                type="button"
                onClick={clearCompletedTasks}
                className="text-[10px] text-zinc-400 hover:text-white cursor-pointer"
              >
                Clear Done
              </button>
            )}
          </div>

          {generationTasks.length === 0 && projectWfTasks.length === 0 ? (
            <div className="p-4 rounded-lg bg-white/[0.03] border border-white/[0.06] text-center text-zinc-500">
              No active or queued agent jobs yet. Run a quick task below to begin.
            </div>
          ) : (
            <div className="space-y-1.5">
              {generationTasks.map((job) => (
                <div
                  key={job.id}
                  className="p-2 rounded-lg bg-[#19191F] border border-white/[0.06] space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-zinc-100 truncate">{job.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9.5px] font-mono shrink-0 ${
                        job.status === 'completed'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : job.status === 'failed'
                            ? 'bg-rose-500/15 text-rose-300'
                            : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {job.status}
                    </span>
                  </div>
                  <div className="text-[10px] text-zinc-400 truncate">
                    {job.model} · {job.workspace}
                  </div>
                  {job.error && (
                    <div className="text-[10px] text-rose-300 flex items-start gap-1">
                      <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                      <span>{job.error}</span>
                    </div>
                  )}
                </div>
              ))}
              {projectWfTasks.map((wt) => (
                <div
                  key={wt.taskId}
                  className="p-2 rounded-lg bg-[#19191F] border border-white/[0.06] space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-zinc-100 truncate">{wt.title}</span>
                    <span className="text-[9.5px] font-mono text-zinc-300">{wt.progressPct}%</span>
                  </div>
                  <div className="text-[10px] text-zinc-400 truncate">
                    {wt.ownerAgentName} · {wt.department} ({wt.status})
                  </div>
                  {wt.summary && <div className="text-[10px] text-zinc-300">{wt.summary}</div>}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : tab === 'activity' ? (
        <div className="flex-1 overflow-y-auto p-3 space-y-2 text-[11px]">
          <input
            value={activityQuery}
            onChange={(e) => setActivityQuery(e.target.value)}
            placeholder="Filter inter-agent handoffs & events..."
            className="w-full h-7 px-2.5 rounded-md bg-[#08080A] border border-white/[0.08] text-[11px] text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-[#F04B5B]"
          />
          {projectMessages.length === 0 && projectEvents.length === 0 ? (
            <div className="p-4 rounded-lg bg-white/[0.03] border border-white/[0.06] text-center text-zinc-500">
              No structured agent handoffs logged for this project yet.
            </div>
          ) : (
            <div className="space-y-1.5">
              {projectMessages
                .filter((m) =>
                  !activityQuery.trim() ||
                  `${m.fromAgent} ${m.toAgent} ${m.summary}`.toLowerCase().includes(activityQuery.trim().toLowerCase())
                )
                .slice(0, 30)
                .map((m) => (
                  <div
                    key={m.messageId}
                    className="p-2 rounded-lg bg-[#19191F] border border-white/[0.06] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-1 text-[10px]">
                      <span className="font-semibold text-[#FCA5A5] truncate">
                        {m.fromAgent} &rarr; {m.toAgent}
                      </span>
                      <span className="font-mono uppercase text-zinc-500 shrink-0">{m.type}</span>
                    </div>
                    <div className="text-zinc-200">{m.summary}</div>
                    {m.requiredAction && (
                      <div className="text-[10px] text-amber-300">Action: {m.requiredAction}</div>
                    )}
                  </div>
                ))}
              {projectEvents
                .filter((ev) =>
                  !activityQuery.trim() ||
                  `${ev.actor} ${ev.title} ${ev.detail}`.toLowerCase().includes(activityQuery.trim().toLowerCase())
                )
                .slice(0, 20)
                .map((ev) => (
                  <div
                    key={ev.id}
                    className="p-2 rounded-lg bg-white/[0.03] border border-white/[0.06] space-y-0.5"
                  >
                    <div className="flex items-center justify-between text-[10px] text-zinc-400">
                      <span className="font-medium text-zinc-200">{ev.actor}</span>
                      <span className="font-mono">{ev.eventType}</span>
                    </div>
                    <div className="text-zinc-300">{ev.title}</div>
                  </div>
                ))}
            </div>
          )}
        </div>
      ) : (
        /* Messages (Agent Chat) */
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
          {project.chatHistory.slice(-30).map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {msg.role !== 'user' && (
                <div className="w-7 h-7 rounded-md bg-white/[0.08] border border-white/15 flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-4 h-4 text-[#F04B5B]" />
                </div>
              )}
              <div
                className={`max-w-[85%] rounded-lg px-3.5 py-2.5 leading-relaxed whitespace-pre-wrap break-words ${
                  msg.role === 'user'
                    ? 'bg-white/[0.11] border border-white/18 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]'
                    : 'bg-white/[0.045] border border-white/[0.08] text-zinc-200'
                }`}
              >
                {msg.content}
              </div>
              {msg.role === 'user' && (
                <div className="w-7 h-7 rounded-md bg-[#F04B5B]/20 border border-[#F04B5B]/35 flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-4 h-4 text-[#FCA5A5]" />
                </div>
              )}
            </div>
          ))}
          {isBusy && (
            <div className="flex items-center gap-2 text-white/80 pl-9">
              <Loader2 className="w-4 h-4 animate-spin text-[#F04B5B]" /> {agentTitle} working...
            </div>
          )}
        </div>
      )}

      {/* Click-First Dropdown + Quick Chips + Input (always accessible at bottom of Agent Panel) */}
      <div className="p-3 border-t border-[#303036] bg-[#151518] space-y-2.5 shrink-0">
        <select
          aria-label="Run Quick AI Action from Drawer"
          value=""
          disabled={isBusy}
          onChange={(e) => {
            if (e.target.value) void handleSend(e.target.value);
          }}
          className="w-full h-8 px-2.5 rounded-[6px] studio-input text-xs text-[#F4F4F5] cursor-pointer"
        >
          <option value="">Select Quick AI Action...</option>
          {AI_CONTROL_GROUPS.map((grp) => (
            <optgroup key={grp.group} label={grp.group}>
              {grp.options.map((opt) => (
                <option key={opt.command} value={opt.command}>
                  {opt.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>

        <div className="flex flex-wrap gap-1.5">
          {chips.map((chip) => (
            <button
              type="button"
              key={chip}
              onClick={() => void handleSend(chip)}
              disabled={isBusy}
              className="btn-studio btn-secondary px-2 py-1 text-[11px]"
            >
              <Wand2 className="w-3 h-3 text-[#F04B5B]" />
              {chip}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              const tag = activeScene
                ? `[Ref: SCN-${String(activeScene.order).padStart(2, '0')} "${activeScene.title}"] `
                : activeChar
                  ? `[Ref: Cast "${activeChar.name}"] `
                  : `[Ref: "${project.title}"] `;
              setInput((prev) => (prev.includes(tag.trim()) ? prev : `${tag}${prev}`));
            }}
            title="Attach active Scene / Cast context to message"
            className="w-8 h-8 rounded-[6px] bg-[#1C1C20] hover:bg-[#25252B] border border-[#303036] flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer shrink-0"
          >
            <Paperclip className="w-3.5 h-3.5" />
          </button>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void handleSend()}
            placeholder={`Ask ${agentTitle}...`}
            className="flex-1 h-8 studio-input rounded-[6px] px-2.5 text-xs text-[#F4F4F5]"
          />
          <button
            type="button"
            onClick={() => void handleSend()}
            disabled={isBusy || !input.trim()}
            className="w-8 h-8 rounded-[6px] bg-[#F04B5B] hover:bg-[#E63850] border border-[#E63850] flex items-center justify-center text-white disabled:opacity-35 cursor-pointer shrink-0"
            title="Send message"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
