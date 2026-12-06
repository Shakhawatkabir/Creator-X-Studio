import { useMemo, useState } from 'react';
import {
  Activity,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  Cpu,
  DollarSign,
  GitBranch,
  Kanban,
  MessageSquare,
  Pause,
  Play,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Square,
  Wrench,
  X,
} from 'lucide-react';
import {
  useWorkforceStore,
  type WorkforceTaskStatus,
} from '../../store/useWorkforceStore';
import {
  WORKFORCE_AGENTS,
  type AutonomyMode,
  type SkillScope,
  type WorkforceSkill,
} from '../../services/workforceRegistry';

type ControlTab =
  | 'overview'
  | 'board'
  | 'network'
  | 'conversations'
  | 'timeline'
  | 'skills'
  | 'approvals'
  | 'cost'
  | 'settings';

const TABS: { id: ControlTab; label: string; icon: typeof Activity }[] = [
  { id: 'overview', label: 'Overview', icon: Activity },
  { id: 'board', label: 'Live Agent Board', icon: Kanban },
  { id: 'network', label: 'Agent Network', icon: GitBranch },
  { id: 'conversations', label: 'Conversations', icon: MessageSquare },
  { id: 'timeline', label: 'Run Timeline', icon: Clock },
  { id: 'skills', label: 'Skill Library (42+)', icon: Wrench },
  { id: 'approvals', label: 'Approvals Inbox', icon: ShieldCheck },
  { id: 'cost', label: 'Cost & Perf', icon: DollarSign },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const KANBAN_COLS: { id: WorkforceTaskStatus; label: string; accent: string }[] = [
  { id: 'queued', label: 'Queued', accent: 'border-zinc-500/40' },
  { id: 'working', label: 'Working', accent: 'border-[#F04B5B]/60' },
  { id: 'waiting', label: 'Waiting Approval', accent: 'border-amber-400/60' },
  { id: 'done', label: 'Done', accent: 'border-emerald-400/50' },
  { id: 'failed', label: 'Failed', accent: 'border-rose-500/60' },
];

export function AgentControlCenterModal() {
  const {
    panelOpen,
    setPanelOpen,
    autonomyMode,
    setAutonomyMode,
    budgetCapUsd,
    setBudgetCapUsd,
    maxConcurrency,
    setMaxConcurrency,
    runs,
    tasks,
    messages,
    approvals,
    events,
    skills,
    startProductionRun,
    pauseRun,
    resumeRun,
    cancelRun,
    approveGate,
    rejectGate,
    toggleSkillEnabled,
    proposeAndTestSkill,
  } = useWorkforceStore();

  const [tab, setTab] = useState<ControlTab>('overview');
  const [briefInput, setBriefInput] = useState('');
  const [startingRun, setStartingRun] = useState(false);

  // Skill Library filters & Proposal form
  const [skillQuery, setSkillQuery] = useState('');
  const [skillDept, setSkillDept] = useState<string>('all');
  const [creatingSkill, setCreatingSkill] = useState(false);
  const [skName, setSkName] = useState('');
  const [skDept, setSkDept] = useState<WorkforceSkill['department']>('image');
  const [skScope, setSkScope] = useState<SkillScope>('project');
  const [skDesc, setSkDesc] = useState('');
  const [skInstr, setSkInstr] = useState('');
  const [skPerms, setSkPerms] = useState('project:read, artifact:create');
  const [skEvalMsg, setSkEvalMsg] = useState<string | null>(null);

  const pendingApprovals = useMemo(
    () => approvals.filter((a) => a.status === 'pending'),
    [approvals]
  );
  const activeRuns = useMemo(
    () => runs.filter((r) => r.status === 'running' || r.status === 'awaiting_approval' || r.status === 'paused'),
    [runs]
  );
  const totalSpent = useMemo(
    () => runs.reduce((acc, r) => acc + r.spentUsd, 0),
    [runs]
  );

  const filteredSkills = useMemo(() => {
    const q = skillQuery.trim().toLowerCase();
    return skills.filter((sk) => {
      if (skillDept !== 'all' && sk.department !== skillDept) return false;
      if (!q) return true;
      return `${sk.name} ${sk.id} ${sk.description} ${sk.department}`.toLowerCase().includes(q);
    });
  }, [skills, skillQuery, skillDept]);

  if (!panelOpen) return null;

  const handleLaunchRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!briefInput.trim() || startingRun) return;
    setStartingRun(true);
    try {
      await startProductionRun(briefInput.trim(), autonomyMode);
      setBriefInput('');
      setTab('board');
    } finally {
      setStartingRun(false);
    }
  };

  const handleProposeSkill = (e: React.FormEvent) => {
    e.preventDefault();
    const res = proposeAndTestSkill({
      name: skName,
      department: skDept,
      description: skDesc,
      instructions: skInstr,
      scope: skScope,
      permissions: skPerms
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    });
    if (res.evalPassed) {
      setSkEvalMsg(`Sandbox passed (${res.score}%)! Skill "${res.skill.name}" registered (${res.skill.status}).`);
      setSkName('');
      setSkDesc('');
      setSkInstr('');
      setCreatingSkill(false);
    } else {
      setSkEvalMsg(`Sandbox failed (${res.score}%): ${res.issues.join(' ')}`);
    }
  };

  const completedTasks = tasks.filter((t) => t.status === 'done');
  const failedTasks = tasks.filter((t) => t.status === 'failed');
  const avgLatencyMs =
    completedTasks.length > 0
      ? Math.round(completedTasks.reduce((a, t) => a + t.latencyMs, 0) / completedTasks.length)
      : 0;

  return (
    <div
      onClick={() => setPanelOpen(false)}
      className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-2xl flex items-center justify-center p-3 sm:p-5 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[1380px] h-[88vh] max-h-[860px] lg-glass rounded-xl border border-white/[0.12] shadow-2xl flex flex-col overflow-hidden text-xs"
      >
        {/* Header */}
        <header className="h-14 bg-black/55 border-b border-white/[0.08] px-5 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#F04B5B]/20 border border-[#F04B5B]/45 flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4 text-[#F04B5B]" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white tracking-tight truncate">
                Agent Control Center — AI Production Workforce OS
              </div>
              <div className="text-[11px] text-zinc-400 truncate">
                {WORKFORCE_AGENTS.length} Roles · {skills.length} Skills · Mode:{' '}
                <span className="text-zinc-200 capitalize font-medium">{autonomyMode}</span> · Closing panel keeps background runs active
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {pendingApprovals.length > 0 && (
              <button
                type="button"
                onClick={() => setTab('approvals')}
                className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-amber-200 font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{pendingApprovals.length} Approval(s)</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              title="Hide Control Center (Background runs continue)"
              className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.1] flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Body: Left Nav + Main Tab Stage */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <aside className="w-52 shrink-0 bg-black/35 border-r border-white/[0.08] p-3 flex flex-col gap-1 overflow-y-auto">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              const badge =
                t.id === 'approvals' && pendingApprovals.length > 0
                  ? pendingApprovals.length
                  : t.id === 'board' && activeRuns.length > 0
                    ? activeRuns.length
                    : null;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-xs transition-all cursor-pointer text-left ${
                    active
                      ? 'bg-[#F04B5B]/16 text-white font-semibold border border-[#F04B5B]/45'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.06] border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#F04B5B]' : 'text-zinc-500'}`} />
                    <span className="truncate">{t.label}</span>
                  </span>
                  {badge !== null && (
                    <span className="px-1.5 py-0.5 rounded bg-[#F04B5B] text-white font-mono text-[10px]">
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </aside>

          <main className="flex-1 overflow-y-auto p-5 bg-white/[0.015] space-y-5">
            {/* 1. OVERVIEW */}
            {tab === 'overview' && (
              <>
                {/* Launch New Production Run */}
                <form
                  onSubmit={handleLaunchRun}
                  className="p-4 rounded-xl bg-black/45 border border-[#F04B5B]/35 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-white flex items-center gap-2 text-sm">
                      <Sparkles className="w-4 h-4 text-[#F04B5B]" />
                      Start Coordinated Production Run
                    </div>
                    <div className="flex items-center gap-1.5">
                      {(['guided', 'auto-pilot', 'manual'] as AutonomyMode[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setAutonomyMode(m)}
                          className={`px-2.5 py-1 rounded-md border text-[11px] capitalize cursor-pointer ${
                            autonomyMode === m
                              ? 'bg-[#F04B5B]/20 border-[#F04B5B]/55 text-white font-semibold'
                              : 'bg-white/[0.04] border-white/[0.08] text-zinc-400 hover:text-white'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      value={briefInput}
                      onChange={(e) => setBriefInput(e.target.value)}
                      placeholder="Describe your video brief (e.g. 'Create a 30s 16:9 animated short with 2 recurring characters, voiceover, music & subtitles — show QC before export')..."
                      className="flex-1 studio-input rounded-lg px-3.5 py-2.5 text-xs text-white"
                    />
                    <button
                      type="submit"
                      disabled={!briefInput.trim() || startingRun}
                      className="px-5 py-2.5 rounded-lg bg-[#F04B5B] hover:bg-[#e13c4d] disabled:opacity-45 text-white font-semibold inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
                    >
                      <Play className="w-4 h-4" />
                      <span>Dispatch Team</span>
                    </button>
                  </div>
                </form>

                {/* KPI Grid */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-xl bg-black/40 border border-white/[0.08]">
                    <div className="text-[11px] text-zinc-400">Active Runs</div>
                    <div className="text-xl font-bold text-white font-mono mt-1">{activeRuns.length}</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-black/40 border border-white/[0.08]">
                    <div className="text-[11px] text-zinc-400">Tasks Completed</div>
                    <div className="text-xl font-bold text-emerald-400 font-mono mt-1">
                      {completedTasks.length}/{tasks.length}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-black/40 border border-white/[0.08]">
                    <div className="text-[11px] text-zinc-400">Pending Approvals</div>
                    <div className="text-xl font-bold text-amber-300 font-mono mt-1">
                      {pendingApprovals.length}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-black/40 border border-white/[0.08]">
                    <div className="text-[11px] text-zinc-400">Tracked Spend / Cap</div>
                    <div className="text-xl font-bold text-white font-mono mt-1">
                      ${totalSpent.toFixed(2)} <span className="text-xs text-zinc-500">/ ${budgetCapUsd}</span>
                    </div>
                  </div>
                </div>

                {/* Recent Runs List with Pause / Resume / Cancel */}
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Production Runs
                  </div>
                  {runs.length === 0 ? (
                    <div className="p-6 rounded-xl border border-dashed border-white/[0.12] text-center text-zinc-400">
                      No production runs yet. Enter a brief above and click <b>Dispatch Team</b>.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {runs.map((r) => (
                        <div
                          key={r.runId}
                          className="p-3.5 rounded-xl bg-black/40 border border-white/[0.08] flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-white truncate">{r.projectTitle}</span>
                              <span className="px-2 py-0.5 rounded bg-white/[0.08] text-[10px] font-mono uppercase text-zinc-200">
                                {r.status}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-white/[0.04] text-[10px] capitalize text-zinc-400">
                                {r.autonomyMode}
                              </span>
                            </div>
                            <div className="text-[11px] text-zinc-400 truncate mt-0.5">{r.brief}</div>
                            <div className="text-[10px] text-zinc-500 font-mono mt-1">
                              Depts: {r.departmentsActive.join(' → ')} · Spend: ${r.spentUsd.toFixed(2)}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {r.status === 'running' && (
                              <button
                                type="button"
                                onClick={() => pauseRun(r.runId)}
                                className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Pause className="w-3.5 h-3.5" /> Pause
                              </button>
                            )}
                            {r.status === 'paused' && (
                              <button
                                type="button"
                                onClick={() => void resumeRun(r.runId)}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Play className="w-3.5 h-3.5" /> Resume
                              </button>
                            )}
                            {(r.status === 'running' || r.status === 'paused' || r.status === 'awaiting_approval') && (
                              <button
                                type="button"
                                onClick={() => cancelRun(r.runId)}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Square className="w-3.5 h-3.5" /> Cancel
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {/* 2. LIVE AGENT BOARD (KANBAN) */}
            {tab === 'board' && (
              <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3">
                {KANBAN_COLS.map((col) => {
                  const colTasks = tasks.filter((t) => t.status === col.id);
                  return (
                    <div
                      key={col.id}
                      className={`rounded-xl bg-black/40 border ${col.accent} p-3 flex flex-col gap-2 min-h-[320px]`}
                    >
                      <div className="flex items-center justify-between border-b border-white/[0.07] pb-2">
                        <span className="font-semibold text-zinc-100">{col.label}</span>
                        <span className="px-1.5 py-0.5 rounded bg-white/[0.08] font-mono text-[10px] text-zinc-300">
                          {colTasks.length}
                        </span>
                      </div>
                      <div className="space-y-2 flex-1 overflow-y-auto">
                        {colTasks.length === 0 ? (
                          <div className="text-[11px] text-zinc-500 text-center py-6">Empty</div>
                        ) : (
                          colTasks.map((tk) => (
                            <div
                              key={tk.taskId}
                              className="p-2.5 rounded-lg bg-white/[0.035] border border-white/[0.08] space-y-1.5"
                            >
                              <div className="font-semibold text-white text-[11.5px] leading-snug">
                                {tk.title}
                              </div>
                              <div className="text-[10.5px] text-[#FCA5A5]">{tk.ownerAgentName}</div>
                              {tk.summary && (
                                <p className="text-[10.5px] text-zinc-300 leading-snug">{tk.summary}</p>
                              )}
                              <div className="flex flex-wrap gap-1">
                                {tk.skillIds.slice(0, 2).map((sk) => (
                                  <span
                                    key={sk}
                                    className="px-1.5 py-0.5 rounded bg-black/50 border border-white/10 text-[9.5px] font-mono text-zinc-400"
                                  >
                                    {sk}
                                  </span>
                                ))}
                              </div>
                              {tk.latencyMs > 0 && (
                                <div className="text-[9.5px] font-mono text-zinc-500">
                                  {(tk.latencyMs / 1000).toFixed(1)}s · ${tk.costUsd.toFixed(2)}
                                </div>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 3. AGENT NETWORK (HIERARCHY) */}
            {tab === 'network' && (
              <div className="space-y-4">
                {(['team_head', 'orchestrator', 'manager', 'shared'] as const).map((tier) => {
                  const list = WORKFORCE_AGENTS.filter((a) => a.tier === tier);
                  const title =
                    tier === 'team_head'
                      ? 'Team Head — Executive Layer'
                      : tier === 'orchestrator'
                        ? 'Production Manager — Orchestration Layer'
                        : tier === 'manager'
                          ? '6 Department Managers'
                          : '6 Shared Infrastructure Specialists';
                  return (
                    <div key={tier} className="space-y-2">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        {title}
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                        {list.map((ag) => {
                          const workingTask = tasks.find(
                            (t) => t.ownerAgentId === ag.id && t.status === 'working'
                          );
                          return (
                            <div
                              key={ag.id}
                              className="p-3 rounded-xl bg-black/40 border border-white/[0.08] space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-white flex items-center gap-1.5">
                                  <Cpu className="w-3.5 h-3.5 text-[#F04B5B]" />
                                  {ag.name}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                                    workingTask
                                      ? 'bg-[#F04B5B]/20 text-[#FCA5A5]'
                                      : 'bg-emerald-500/15 text-emerald-300'
                                  }`}
                                >
                                  {workingTask ? 'WORKING' : 'READY'}
                                </span>
                              </div>
                              <div className="text-[10.5px] text-zinc-400">{ag.role}</div>
                              <p className="text-[11px] text-zinc-300 leading-snug">{ag.mission}</p>
                              <div className="text-[10px] text-zinc-500 font-mono truncate">
                                Model: {ag.modelPolicy}
                              </div>
                              <div className="text-[10px] text-zinc-500">
                                Permissions: {ag.permissionScope.join(', ')} · Skills: {ag.allowedSkills.length}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 4. AGENT CONVERSATIONS (STRUCTURED MESSAGE BUS) */}
            {tab === 'conversations' && (
              <div className="space-y-2.5">
                {messages.length === 0 ? (
                  <div className="p-6 rounded-xl border border-dashed border-white/[0.12] text-center text-zinc-400">
                    No structured inter-agent handoffs yet. Start a Production Run from Overview.
                  </div>
                ) : (
                  messages.map((m) => (
                    <div
                      key={m.messageId}
                      className="p-3.5 rounded-xl bg-black/45 border border-white/[0.08] space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-[#F04B5B]/20 text-[#FCA5A5] font-mono text-[10px] uppercase">
                            {m.type}
                          </span>
                          <span className="font-semibold text-white">{m.fromAgent}</span>
                          <span className="text-zinc-500">→</span>
                          <span className="font-semibold text-emerald-300">{m.toAgent}</span>
                        </div>
                        <span className="text-[10px] font-mono text-zinc-500">
                          {new Date(m.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                      <p className="text-zinc-200">{m.summary}</p>
                      <div className="text-[11px] text-zinc-400">
                        Required Action: <span className="text-zinc-200">{m.requiredAction}</span>
                      </div>
                      {m.artifactRefs.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {m.artifactRefs.map((ref) => (
                            <span
                              key={ref}
                              className="px-2 py-0.5 rounded bg-white/[0.06] border border-white/10 font-mono text-[10px] text-zinc-300"
                            >
                              {ref}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {/* 5. RUN TIMELINE */}
            {tab === 'timeline' && (
              <div className="space-y-2">
                {events.length === 0 ? (
                  <div className="p-6 rounded-xl border border-dashed border-white/[0.12] text-center text-zinc-400">
                    No run timeline events recorded yet.
                  </div>
                ) : (
                  events.map((ev) => (
                    <div
                      key={ev.id}
                      className="p-3 rounded-lg bg-black/40 border border-white/[0.07] flex items-start justify-between gap-3"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="px-1.5 py-0.5 rounded bg-white/[0.08] font-mono text-[9.5px] uppercase text-zinc-300">
                            {ev.eventType}
                          </span>
                          <span className="font-semibold text-white">{ev.title}</span>
                          <span className="text-zinc-500 text-[10.5px]">by {ev.actor}</span>
                        </div>
                        <div className="text-[11px] text-zinc-400">{ev.detail}</div>
                      </div>
                      <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                        {new Date(ev.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* 6. SKILL LIBRARY (42-SKILL CATALOGUE + DYNAMIC SKILL BUILDER) */}
            {tab === 'skills' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative w-60">
                      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                      <input
                        value={skillQuery}
                        onChange={(e) => setSkillQuery(e.target.value)}
                        placeholder="Search 42 skills..."
                        className="w-full studio-input rounded-lg pl-9 pr-3 py-1.5 text-xs text-white"
                      />
                    </div>
                    <select
                      value={skillDept}
                      onChange={(e) => setSkillDept(e.target.value)}
                      className="studio-input rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                    >
                      <option value="all">All Departments ({skills.length})</option>
                      <option value="image">Image (14)</option>
                      <option value="video">Video (11)</option>
                      <option value="story">Story (5)</option>
                      <option value="characters">Characters (7)</option>
                      <option value="audio">Audio (5)</option>
                      <option value="post_qc">Post-Production &amp; QC</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => setCreatingSkill((v) => !v)}
                    className="px-3.5 py-1.5 rounded-lg bg-[#F04B5B] hover:bg-[#e13c4d] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Propose &amp; Test New Skill
                  </button>
                </div>

                {skEvalMsg && (
                  <div className="p-3 rounded-lg bg-[#F04B5B]/15 border border-[#F04B5B]/40 text-zinc-100 flex items-center justify-between">
                    <span>{skEvalMsg}</span>
                    <button onClick={() => setSkEvalMsg(null)} className="text-zinc-400 hover:text-white cursor-pointer">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {creatingSkill && (
                  <form
                    onSubmit={handleProposeSkill}
                    className="p-4 rounded-xl bg-black/55 border border-[#F04B5B]/40 space-y-3"
                  >
                    <div className="font-semibold text-white">
                      Dynamic Skill Builder (Draft → Sandbox Eval → Publish/Approval)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        value={skName}
                        onChange={(e) => setSkName(e.target.value)}
                        placeholder="Skill name (e.g. Cinematic Reel Hook)"
                        className="studio-input rounded-lg px-3 py-1.5 text-white"
                      />
                      <select
                        value={skDept}
                        onChange={(e) => setSkDept(e.target.value as WorkforceSkill['department'])}
                        className="studio-input rounded-lg px-2.5 py-1.5 text-white"
                      >
                        <option value="story">Story</option>
                        <option value="characters">Characters</option>
                        <option value="image">Image</option>
                        <option value="video">Video</option>
                        <option value="audio">Audio</option>
                        <option value="post_qc">Post-Production &amp; QC</option>
                      </select>
                      <select
                        value={skScope}
                        onChange={(e) => setSkScope(e.target.value as SkillScope)}
                        className="studio-input rounded-lg px-2.5 py-1.5 text-white"
                      >
                        <option value="project">Project Scope</option>
                        <option value="team">Team Scope</option>
                        <option value="studio">Studio Scope</option>
                        <option value="private">Private Scope</option>
                      </select>
                    </div>
                    <input
                      value={skDesc}
                      onChange={(e) => setSkDesc(e.target.value)}
                      placeholder="Short description of what this skill produces..."
                      className="w-full studio-input rounded-lg px-3 py-1.5 text-white"
                    />
                    <textarea
                      rows={3}
                      value={skInstr}
                      onChange={(e) => setSkInstr(e.target.value)}
                      placeholder="SKILL.md workflow instructions, constraints, and quality rubric..."
                      className="w-full studio-input rounded-lg p-3 text-white"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <input
                        value={skPerms}
                        onChange={(e) => setSkPerms(e.target.value)}
                        placeholder="Permissions (comma-separated)"
                        className="flex-1 min-w-[220px] studio-input rounded-lg px-3 py-1.5 text-zinc-200 font-mono text-[11px]"
                      />
                      <button
                        type="submit"
                        className="px-4 py-1.5 rounded-lg bg-[#22C55E] hover:bg-[#16a34a] text-black font-bold cursor-pointer"
                      >
                        Run Sandbox Test &amp; Save
                      </button>
                    </div>
                  </form>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                  {filteredSkills.map((sk) => (
                    <div
                      key={sk.id}
                      className={`p-3 rounded-xl border space-y-1.5 transition-colors ${
                        sk.enabled
                          ? 'bg-black/40 border-white/[0.09]'
                          : 'bg-black/20 border-white/[0.04] opacity-60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate">
                            {sk.catalogueIndex ? `#${String(sk.catalogueIndex).padStart(2, '0')} ` : ''}
                            {sk.name}
                          </div>
                          <div className="text-[10px] font-mono text-zinc-400">
                            {sk.department} · v{sk.version} · {sk.scope} · used {sk.usageCount}×
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleSkillEnabled(sk.id)}
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer shrink-0 ${
                            sk.enabled
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                              : 'bg-white/[0.06] text-zinc-400 border border-white/10'
                          }`}
                        >
                          {sk.enabled ? 'Active' : 'Disabled'}
                        </button>
                      </div>
                      <p className="text-[11px] text-zinc-300 leading-snug">{sk.description}</p>
                      <div className="flex items-center justify-between text-[10px] text-zinc-500 pt-1">
                        <span>Status: {sk.status}</span>
                        <span>
                          {sk.providerStatus === 'ready'
                            ? 'Ready'
                            : sk.providerStatus === 'bridge_optional'
                              ? 'Bridge / Fallback'
                              : 'Config Required'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 7. APPROVALS INBOX */}
            {tab === 'approvals' && (
              <div className="space-y-2.5">
                {approvals.length === 0 ? (
                  <div className="p-6 rounded-xl border border-dashed border-white/[0.12] text-center text-zinc-400">
                    No approvals in inbox. Guided and Manual runs pause here for your sign-off.
                  </div>
                ) : (
                  approvals.map((ap) => (
                    <div
                      key={ap.id}
                      className="p-4 rounded-xl bg-black/45 border border-white/[0.1] flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 font-mono text-[10px] uppercase">
                            {ap.actionType.replace('_', ' ')}
                          </span>
                          <span className="font-semibold text-white">{ap.title}</span>
                          <span className="text-[10.5px] text-zinc-500">by {ap.requestedBy}</span>
                        </div>
                        <p className="text-zinc-300 text-[11.5px]">{ap.description}</p>
                      </div>

                      {ap.status === 'pending' ? (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => rejectGate(ap.id)}
                            className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 cursor-pointer"
                          >
                            Reject
                          </button>
                          <button
                            type="button"
                            onClick={() => void approveGate(ap.id)}
                            className="px-3.5 py-1.5 rounded-lg bg-[#22C55E] hover:bg-[#16a34a] text-black font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-4 h-4" /> Approve &amp; Resume
                          </button>
                        </div>
                      ) : (
                        <span
                          className={`px-2.5 py-1 rounded-md font-mono text-[10.5px] uppercase ${
                            ap.status === 'approved'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          {ap.status}
                        </span>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {/* 8. COST & PERFORMANCE */}
            {tab === 'cost' && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-black/40 border border-white/[0.08] space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-zinc-300 font-medium">Project Budget Guard</span>
                    <span className="font-mono text-white">
                      ${totalSpent.toFixed(3)} / ${budgetCapUsd.toFixed(2)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#22C55E] to-[#F04B5B]"
                      style={{ width: `${Math.min(100, (totalSpent / Math.max(0.1, budgetCapUsd)) * 100)}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-4 rounded-xl bg-black/40 border border-white/[0.08]">
                    <div className="text-zinc-400 text-[11px]">Task Success Rate</div>
                    <div className="text-xl font-bold text-emerald-400 font-mono mt-1">
                      {completedTasks.length + failedTasks.length > 0
                        ? `${Math.round((completedTasks.length / (completedTasks.length + failedTasks.length)) * 100)}%`
                        : '100%'}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-black/40 border border-white/[0.08]">
                    <div className="text-zinc-400 text-[11px]">Avg Task Latency</div>
                    <div className="text-xl font-bold text-white font-mono mt-1">
                      {(avgLatencyMs / 1000).toFixed(2)}s
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-black/40 border border-white/[0.08]">
                    <div className="text-zinc-400 text-[11px]">Total Production Runs</div>
                    <div className="text-xl font-bold text-white font-mono mt-1">{runs.length}</div>
                  </div>
                </div>
              </div>
            )}

            {/* 9. SETTINGS & POLICY */}
            {tab === 'settings' && (
              <div className="space-y-4 max-w-2xl">
                <div className="p-4 rounded-xl bg-black/40 border border-white/[0.08] space-y-3.5">
                  <div className="font-semibold text-white">Workforce Autonomy &amp; Guardrails</div>

                  <div className="grid grid-cols-12 items-center gap-3">
                    <span className="col-span-4 text-right text-zinc-400">Autonomy Mode</span>
                    <select
                      value={autonomyMode}
                      onChange={(e) => setAutonomyMode(e.target.value as AutonomyMode)}
                      className="col-span-6 studio-input rounded-lg px-3 py-1.5 text-white"
                    >
                      <option value="guided">Guided (Recommended — Approval at key gates)</option>
                      <option value="auto-pilot">Auto-pilot (Runs within budget &amp; policy)</option>
                      <option value="manual">Manual (Approve every major task)</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-12 items-center gap-3">
                    <span className="col-span-4 text-right text-zinc-400">Budget Cap (USD)</span>
                    <input
                      type="number"
                      step={0.5}
                      min={0.5}
                      max={500}
                      value={budgetCapUsd}
                      onChange={(e) => setBudgetCapUsd(Number(e.target.value))}
                      className="col-span-4 studio-input rounded-lg px-3 py-1.5 text-white font-mono"
                    />
                  </div>

                  <div className="grid grid-cols-12 items-center gap-3">
                    <span className="col-span-4 text-right text-zinc-400">Max Parallel Workers</span>
                    <input
                      type="number"
                      min={1}
                      max={8}
                      value={maxConcurrency}
                      onChange={(e) => setMaxConcurrency(Number(e.target.value))}
                      className="col-span-4 studio-input rounded-lg px-3 py-1.5 text-white font-mono"
                    />
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-emerald-500/8 border border-emerald-500/25 space-y-1.5 text-[11.5px] text-emerald-200">
                  <div className="font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Security &amp; Least-Privilege Controls Active
                  </div>
                  <p className="text-emerald-100/80">
                    • Agents cannot self-escalate to Team Head or grant broader permissions.
                    <br />• API keys remain strictly outside prompts and browser localStorage.
                    <br />• Custom skills with external network or code execution require explicit approval.
                  </p>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
