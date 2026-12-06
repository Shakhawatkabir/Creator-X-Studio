import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Download,
  Loader2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  ThumbsDown,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { evaluateAllStages, isStageLocked } from '../../services/approvalEngine';
import { diagnoseAndSolveFailure } from '../../services/agentOrchestrator';
import {
  exportNativeCxStudioPackage,
  importNativeCxStudioOrJsonFile,
} from '../../utils/projectBundle';
import type { PreProdStageId, StudioPageId } from '../../types/studio';

const STAGES: {
  id: PreProdStageId;
  num: string;
  label: string;
  nextPage: StudioPageId;
  nextLabel: string;
}[] = [
    { id: 'brainstorm', num: '01', label: 'Idea', nextPage: 'characters', nextLabel: 'Cast' },
    { id: 'characters', num: '02', label: 'Cast', nextPage: 'storyboard', nextLabel: 'Board' },
    { id: 'storyboard', num: '03', label: 'Board', nextPage: 'images', nextLabel: 'Image' },
    { id: 'images', num: '04', label: 'Image', nextPage: 'video', nextLabel: 'Video' },
    { id: 'video', num: '05', label: 'Video', nextPage: 'edit', nextLabel: 'Edit' },
  ];

export function ProductionStageBar() {
  const {
    activePage,
    project,
    projects,
    engineSettings,
    agentRunLogs,
    generationTasks,
    setActivePage,
    setSelectedSceneId,
    setStageApproval,
    rejectStageApproval,
    handoffToPage,
    importProjectJson,
    setSettingsOpen,
  } = useStudioStore();

  const [bundleMsg, setBundleMsg] = useState<string | null>(null);
  const [lockNotice, setLockNotice] = useState<{ label: string; reason: string; blockingStage?: PreProdStageId } | null>(null);
  const [diagOpen, setDiagOpen] = useState(false);
  const [solvingDiag, setSolvingDiag] = useState(false);
  const [solverNote, setSolverNote] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const isFirstFive = STAGES.some((s) => s.id === activePage);
  const currentStage = STAGES.find((s) => s.id === activePage) ?? null;

  const { reports, allWarnings } = useMemo(
    () => evaluateAllStages(project, generationTasks),
    [project, generationTasks]
  );

  if (!isFirstFive || !currentStage) return null;

  const currentReport = reports[currentStage.id];
  const currentApproval = project.stageApprovals?.[currentStage.id];
  const isCurrentApproved = currentReport.signal === 'APPROVED';
  const hasRedBlocker = currentReport.signal === 'RED' || currentReport.state === 'LOCKED' || currentReport.state === 'BLOCKED';
  const activeAgent = agentRunLogs.find((r) => r.status === 'running');
  const powerTier = engineSettings.agentPowerTier ?? 'balanced';

  const criticalCount = allWarnings.filter((w) => w.severity === 'critical').length;
  const warningCount = allWarnings.filter((w) => w.severity === 'warning').length;

  const handleStageSelect = (stId: PreProdStageId) => {
    const lock = isStageLocked(project, stId);
    if (lock.locked) {
      setLockNotice({
        label: STAGES.find((s) => s.id === stId)?.label || stId,
        reason: lock.reason || 'Complete and approve previous stage first.',
        blockingStage: lock.blockingStage,
      });
      setTimeout(() => setLockNotice(null), 5000);
      return;
    }
    setLockNotice(null);
    setActivePage(stId);
  };

  const handleApproveAndNext = () => {
    if (hasRedBlocker) {
      setDiagOpen(true);
      return;
    }
    const snapshot = `scenes:${project.scenes.length}|chars:${project.characters.length}|t:${Date.now()}`;
    setStageApproval(
      currentStage.id,
      true,
      `Validated (${currentReport.score}% · ${currentReport.passedChecks.length} checks passed)`,
      snapshot
    );
    handoffToPage(
      currentStage.nextPage,
      `Stage ${currentStage.num} (${currentStage.label}) approved — unlocking ${currentStage.nextLabel}`
    );
  };

  const handleRejectStage = () => {
    const reason = currentReport.warnings[0]?.title || 'Director requested revisions before sign-off.';
    rejectStageApproval(currentStage.id, reason);
  };

  const handleExportPackage = async () => {
    try {
      setBundleMsg('Packing .cxstudio...');
      const { filename, mediaCount } = await exportNativeCxStudioPackage(project, agentRunLogs);
      setBundleMsg(`Exported ${filename} (${mediaCount} media files)`);
    } catch (err) {
      setBundleMsg(err instanceof Error ? err.message : 'Export failed');
    }
    setTimeout(() => setBundleMsg(null), 4000);
  };

  const handleImportPackage = async (file?: File) => {
    if (!file) return;
    setBundleMsg('Importing package...');
    const res = await importNativeCxStudioOrJsonFile(
      file,
      projects.map((p) => p.id)
    );
    if (res.ok) {
      importProjectJson(res.project);
      setBundleMsg(
        `Imported "${res.project.title}"${res.restoredMediaCount > 0 ? ` (${res.restoredMediaCount} binary media assets)` : ''}`
      );
    } else {
      setBundleMsg(res.error);
    }
    setTimeout(() => setBundleMsg(null), 4500);
  };

  const handleRunProblemSolver = async () => {
    if (solvingDiag || allWarnings.length === 0) return;
    setSolvingDiag(true);
    setSolverNote(null);
    try {
      const top = allWarnings[0];
      const diag = await diagnoseAndSolveFailure({
        issueSummary: `${top.stageId.toUpperCase()}: ${top.title}`,
        errorMessage: top.description,
        settings: engineSettings,
        autoSpawnSpecialistIfNeeded: true,
      });
      setSolverNote(`Master Problem Solver → ${diag.resolution}`);
    } finally {
      setSolvingDiag(false);
    }
  };

  return (
    <div className="relative shrink-0 lg-glass-soft border-b border-white/[0.08] px-4 py-2 flex flex-wrap items-center justify-between gap-2 select-none z-30">
      {/* Left: 5-Stage Sequential Pipeline with Lock + Signal State */}
      <div className="flex items-center gap-1 overflow-x-auto min-w-0">
        {STAGES.map((st, idx) => {
          const isActive = st.id === activePage;
          const report = reports[st.id];
          const lock = isStageLocked(project, st.id);
          const stale = Boolean(project.stageApprovals?.[st.id]?.stale);

          return (
            <div key={st.id} className="flex items-center gap-1 shrink-0">
              <button
                onClick={() => handleStageSelect(st.id)}
                title={
                  lock.locked
                    ? `LOCKED: ${lock.reason}`
                    : `${st.num} ${st.label} [${report.state}] · Score ${report.score}%`
                }
                className={`h-8 px-3 rounded-lg border text-[12px] font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${lock.locked
                    ? 'border-white/5 bg-white/[0.02] text-white/35 cursor-not-allowed'
                    : isActive
                      ? 'lg-glass-pill-active text-white cursor-pointer'
                      : report.signal === 'APPROVED'
                        ? 'border-[#34D399]/30 bg-[#34D399]/8 text-[#6EE7B7] hover:bg-[#34D399]/14 hover:border-[#34D399]/45 cursor-pointer'
                        : report.signal === 'RED'
                          ? 'border-[#F87171]/30 bg-[#F87171]/8 text-rose-100/90 hover:bg-[#F87171]/14 hover:border-[#F87171]/45 cursor-pointer'
                          : report.signal === 'AMBER'
                            ? 'border-amber-400/30 bg-amber-400/8 text-amber-200 hover:bg-amber-400/14 hover:border-amber-400/45 cursor-pointer'
                            : 'border-white/12 bg-white/[0.05] text-[#6EE7B7] hover:bg-white/[0.09] cursor-pointer'
                  }`}
              >
                {lock.locked ? (
                  <Lock className="w-3.5 h-3.5 text-white/40 shrink-0" />
                ) : report.signal === 'APPROVED' ? (
                  <span className="w-2 h-2 rounded-full bg-[#34D399] shadow-[0_0_8px_#34D399] shrink-0" />
                ) : report.signal === 'GREEN' ? (
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#34D399] opacity-70" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-[#34D399]" />
                  </span>
                ) : report.signal === 'AMBER' ? (
                  <span className="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.75)] shrink-0" />
                ) : (
                  <span className="w-2 h-2 rounded-full bg-[#F87171] shadow-[0_0_8px_#F87171] shrink-0" />
                )}
                <span className="font-mono text-[10.5px] opacity-65">{st.num}</span>
                <span>{st.label}</span>
                {stale && (
                  <span className="text-[9.5px] font-mono px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300">
                    STALE
                  </span>
                )}
              </button>
              {idx < STAGES.length - 1 && (
                <ArrowRight className="w-3.5 h-3.5 text-white/25 shrink-0" />
              )}
            </div>
          );
        })}

        {/* Current Stage Blocker / Warning Pill — clickable to open Diagnostics */}
        {currentReport.blockers.length > 0 ? (
          <button
            onClick={() => setDiagOpen((v) => !v)}
            className="hidden lg:inline-flex items-center gap-1.5 ml-1.5 h-8 px-3 rounded-lg bg-[#F87171]/15 hover:bg-[#F87171]/25 border border-[#F87171]/40 text-[11.5px] text-[#FCA5A5] shrink-0 cursor-pointer"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="truncate max-w-[230px]">{currentReport.blockers[0].title}</span>
          </button>
        ) : currentReport.warnings.length > 0 ? (
          <button
            onClick={() => setDiagOpen((v) => !v)}
            className="hidden lg:inline-flex items-center gap-1.5 ml-1.5 h-8 px-3 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-[11.5px] text-amber-300 shrink-0 cursor-pointer"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="truncate max-w-[220px]">{currentReport.warnings[0].title}</span>
          </button>
        ) : null}
      </div>

      {/* Right: Diagnostics + Agent Power + .cxstudio Export/Import + Explicit Approval Gate */}
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {bundleMsg && (
          <span className="hidden xl:inline text-[11px] text-[#FCA5A5] px-2.5 py-1 rounded-md bg-white/5 border border-white/10">
            {bundleMsg}
          </span>
        )}

        <button
          onClick={() => setDiagOpen((v) => !v)}
          title="Centralized Production Diagnostics & Warnings"
          className={`h-8 px-3 rounded-lg border text-[11.5px] inline-flex items-center gap-1.5 cursor-pointer ${criticalCount > 0
              ? 'bg-[#F87171]/15 border-[#F87171]/40 text-[#FCA5A5]'
              : warningCount > 0
                ? 'bg-amber-500/15 border-amber-400/35 text-amber-300'
                : 'bg-white/[0.06] border-white/10 text-emerald-300'
            }`}
        >
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span className="font-mono text-[10.5px]">
            {criticalCount > 0
              ? `${criticalCount} Red`
              : warningCount > 0
                ? `${warningCount} Warn`
                : 'Healthy'}
          </span>
        </button>

        <button
          onClick={() => setSettingsOpen(true)}
          title="18 Agents · 30 Skills · Power Tier Settings"
          className="hidden md:inline-flex h-8 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-[11.5px] text-zinc-200 items-center gap-1.5 cursor-pointer"
        >
          {activeAgent ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-[#F04B5B] shrink-0" />
              <span className="truncate max-w-[120px]">{activeAgent.agentName}</span>
            </>
          ) : (
            <>
              <Cpu className="w-4 h-4 text-[#FCA5A5] shrink-0" />
              <span className="capitalize">{powerTier}</span>
            </>
          )}
        </button>

        <input
          ref={fileRef}
          type="file"
          accept=".cxstudio,.zip,.json,.cxproj.json"
          className="hidden"
          onChange={(e) => {
            void handleImportPackage(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <button
          onClick={() => fileRef.current?.click()}
          title="Import .cxstudio ZIP Package or .cxproj.json"
          className="h-8 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-zinc-200 hover:text-white inline-flex items-center gap-1.5 text-[11.5px] cursor-pointer"
        >
          <Upload className="w-4 h-4 shrink-0" />
          <span className="hidden xl:inline">Import</span>
        </button>
        <button
          onClick={() => void handleExportPackage()}
          title="Export Portable Native .cxstudio Package (with binary PNG/WebM/WAV media)"
          className="h-8 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-zinc-200 hover:text-white inline-flex items-center gap-1.5 text-[11.5px] cursor-pointer"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span className="hidden xl:inline">.cxstudio</span>
        </button>

        {/* Explicit User Approval / Reject Gate */}
        {isCurrentApproved ? (
          <div className="flex items-center gap-1.5">
            <button
              onClick={handleRejectStage}
              title="Revoke approval / request changes (marks downstream stages stale)"
              className="h-8 px-3 rounded-lg bg-[#34D399]/15 border border-[#34D399]/40 text-[#34D399] text-[11.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Approved</span>
            </button>
            <button
              onClick={() =>
                handoffToPage(
                  currentStage.nextPage,
                  `Stage ${currentStage.num} (${currentStage.label}) approved`
                )
              }
              className="h-8 px-3.5 rounded-lg bg-gradient-to-b from-[#F04B5B] to-[#DC2626] text-white text-[11.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_8px_20px_-8px_rgba(239,68,68,0.85)] hover:brightness-110"
            >
              <span>Next: {currentStage.nextLabel}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            {currentApproval?.status !== 'rejected' && (
              <button
                onClick={handleRejectStage}
                title="Reject / Request Changes on this stage"
                className="h-8 px-3 rounded-lg bg-[#F87171]/10 hover:bg-[#F87171]/20 border border-[#F87171]/30 text-[#FCA5A5] text-[11.5px] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ThumbsDown className="w-4 h-4 shrink-0" />
                <span className="hidden lg:inline">Reject</span>
              </button>
            )}
            <button
              onClick={handleApproveAndNext}
              title={
                hasRedBlocker
                  ? `Blocked (${currentReport.blockers.length} critical issue${currentReport.blockers.length > 1 ? 's' : ''}) — click to inspect Diagnostics`
                  : `Approve ${currentStage.label} & unlock ${currentStage.nextLabel}`
              }
              className={`h-8 px-3.5 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${hasRedBlocker
                  ? 'bg-[#F87171]/20 border border-[#F87171]/45 text-[#FCA5A5] hover:bg-[#F87171]/30'
                  : currentReport.signal === 'GREEN'
                    ? 'bg-gradient-to-b from-[#22C55E] to-[#16A34A] text-black font-bold shadow-[inset_0_1px_0_rgba(255,255,255,0.38),0_8px_22px_-8px_rgba(34,197,94,0.8)] hover:brightness-110'
                    : 'bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/45 text-amber-200'
                }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {hasRedBlocker
                  ? `Fix ${currentReport.blockers.length} Blocker(s)`
                  : `APPROVE & CONTINUE`}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Stage Locked Popover Banner */}
      {lockNotice && (
        <div className="absolute top-14 left-4 z-50 max-w-md p-3.5 rounded-xl bg-[#171717]/95 backdrop-blur-2xl border border-[#F87171]/40 shadow-2xl text-xs space-y-2">
          <div className="flex items-center justify-between gap-2 text-[#FCA5A5] font-semibold">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="w-4 h-4" />
              {lockNotice.label} is Locked
            </span>
            <button onClick={() => setLockNotice(null)} className="text-white/60 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-white/80 text-[11.5px]">{lockNotice.reason}</p>
          {lockNotice.blockingStage && (
            <button
              onClick={() => {
                setActivePage(lockNotice.blockingStage!);
                setLockNotice(null);
              }}
              className="h-7 px-3 rounded-lg bg-white text-black font-medium text-[11px] cursor-pointer"
            >
              Open Blocking Stage
            </button>
          )}
        </div>
      )}

      {/* Centralized Production Diagnostics & Warnings Drawer */}
      {diagOpen && (
        <div className="absolute top-14 right-4 z-50 w-[min(92vw,520px)] max-h-[70vh] overflow-y-auto p-4 rounded-xl bg-[#171717]/96 backdrop-blur-2xl border border-white/12 shadow-2xl space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-white">
                Production Diagnostics · {currentStage.label} ({currentReport.state})
              </h3>
              <p className="text-[11px] text-white/60">
                {criticalCount} critical blocker(s), {warningCount} advisory warning(s) across Stages 01–05
              </p>
            </div>
            <button
              onClick={() => setDiagOpen(false)}
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {allWarnings.length > 0 && (
            <button
              onClick={() => void handleRunProblemSolver()}
              disabled={solvingDiag}
              className="w-full h-9 px-3 rounded-lg bg-[#F04B5B]/20 hover:bg-[#F04B5B]/30 border border-[#F04B5B]/40 text-[#FCA5A5] text-[12px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {solvingDiag ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wrench className="w-4 h-4" />}
              <span>{solvingDiag ? 'Master Problem Solver Diagnosing...' : 'Diagnose Root Cause (Master Problem Solver)'}</span>
            </button>
          )}

          {solverNote && (
            <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/35 text-[11px] text-emerald-200">
              {solverNote}
            </div>
          )}

          {allWarnings.length === 0 ? (
            <div className="p-3 rounded-lg bg-[#34D399]/10 border border-[#34D399]/30 text-xs text-[#34D399]">
              All validation checks passed across Stages 01–05! Zero open warnings.
            </div>
          ) : (
            <div className="space-y-2">
              {allWarnings.map((w) => {
                const locked = isStageLocked(project, w.stageId).locked;
                return (
                  <div
                    key={w.id}
                    className={`p-2.5 rounded-lg border text-[11px] space-y-1 ${w.severity === 'critical'
                        ? 'bg-[#F87171]/10 border-[#F87171]/35 text-rose-100'
                        : 'bg-amber-500/10 border-amber-400/30 text-amber-100'
                      }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">
                        [{w.stageId.toUpperCase()}] {w.title}
                      </span>
                      {w.targetPage && !locked && (
                        <button
                          onClick={() => {
                            if (w.sceneId) setSelectedSceneId(w.sceneId);
                            setActivePage(w.targetPage!);
                            setDiagOpen(false);
                          }}
                          className="px-2.5 py-1 rounded-md bg-white/15 hover:bg-white/25 text-white text-[10.5px] shrink-0 cursor-pointer"
                        >
                          Open &amp; Fix
                        </button>
                      )}
                    </div>
                    <p className="text-white/80">{w.description}</p>
                    <p className="text-white/60 text-[10.5px]">Fix: {w.recommendedAction}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
