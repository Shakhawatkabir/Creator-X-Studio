import { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Cpu,
  Download,
  Loader2,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import {
  exportOrganizedProjectBundle,
  parseAndValidateProjectBundle,
} from '../../utils/projectBundle';
import type { PreProdStageId, StudioPageId } from '../../types/studio';

const STAGES: {
  id: PreProdStageId;
  num: string;
  label: string;
  nextPage: StudioPageId;
  nextLabel: string;
}[] = [
  { id: 'brainstorm', num: '01', label: 'Idea', nextPage: 'storyboard', nextLabel: 'Board' },
  { id: 'storyboard', num: '02', label: 'Board', nextPage: 'characters', nextLabel: 'Cast' },
  { id: 'characters', num: '03', label: 'Cast', nextPage: 'images', nextLabel: 'Image' },
  { id: 'images', num: '04', label: 'Image', nextPage: 'video', nextLabel: 'Video' },
  { id: 'video', num: '05', label: 'Video', nextPage: 'edit', nextLabel: 'Edit' },
];

export function ProductionStageBar() {
  const {
    activePage,
    project,
    engineSettings,
    agentRunLogs,
    setActivePage,
    setStageApproval,
    handoffToPage,
    importProjectJson,
    setSettingsOpen,
  } = useStudioStore();

  const [bundleMsg, setBundleMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const isFirstFive = STAGES.some((s) => s.id === activePage);
  const currentStage = STAGES.find((s) => s.id === activePage) ?? null;

  const readiness = useMemo<Record<PreProdStageId, { ready: boolean; hint: string }>>(() => {
    const hasIdea = Boolean(
      (project.ideaNotes.trim().length > 10 || project.storyScript.trim().length > 10) &&
        project.scenes.length > 0
    );
    const hasBoard = Boolean(
      project.scenes.length > 0 && project.scenes.every((s) => Boolean(s.title.trim()))
    );
    const hasCast = Boolean(
      project.characters.length > 0 &&
        project.characters.some((c) => Boolean(c.appearance.trim() || c.referenceImageUrl))
    );
    const readyFrames = project.scenes.filter(
      (s) => Boolean(s.startFrame.imageUrl || s.endFrame.imageUrl)
    ).length;
    const hasImages = readyFrames > 0;
    const readyClips = project.scenes.filter((s) => Boolean(s.videoUrl)).length;
    const hasVideo = readyClips > 0;

    return {
      brainstorm: {
        ready: hasIdea,
        hint: hasIdea ? `${project.scenes.length} scenes drafted` : 'Write idea & generate outline',
      },
      storyboard: {
        ready: hasBoard,
        hint: hasBoard ? `${project.scenes.length} shots blocked` : 'Add shots & camera moves',
      },
      characters: {
        ready: hasCast,
        hint: hasCast ? `${project.characters.length} cast ready` : 'Add character profile',
      },
      images: {
        ready: hasImages,
        hint: hasImages
          ? `${readyFrames}/${project.scenes.length} shots framed`
          : 'Generate keyframe images',
      },
      video: {
        ready: hasVideo,
        hint: hasVideo
          ? `${readyClips}/${project.scenes.length} motion clips ready`
          : 'Generate video clips',
      },
    };
  }, [project]);

  if (!isFirstFive || !currentStage) return null;

  const approvals = project.stageApprovals ?? {};
  const isCurrentApproved = Boolean(approvals[currentStage.id]?.approved);
  const isCurrentReady = readiness[currentStage.id].ready;
  const activeAgent = agentRunLogs.find((r) => r.status === 'running');
  const powerTier = engineSettings.agentPowerTier ?? 'balanced';

  const handleApproveAndNext = () => {
    setStageApproval(currentStage.id, true, readiness[currentStage.id].hint);
    handoffToPage(
      currentStage.nextPage,
      `Stage ${currentStage.num} (${currentStage.label}) approved — ${readiness[currentStage.id].hint}`
    );
  };

  const handleImportBundle = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const result = parseAndValidateProjectBundle(text);
      if (result.ok) {
        importProjectJson(result.project);
        setBundleMsg(`Imported "${result.project.title}"`);
      } else {
        setBundleMsg(result.error);
      }
      setTimeout(() => setBundleMsg(null), 3500);
    };
    reader.readAsText(file);
  };

  return (
    <div className="shrink-0 h-10 bg-[#14171D] border-b border-[#2A2F3A] px-3 flex items-center justify-between gap-3 select-none">
      {/* Left: 5-Stage Sequential Pipeline with Green Signals */}
      <div className="flex items-center gap-1 overflow-x-auto min-w-0">
        {STAGES.map((st, idx) => {
          const isActive = st.id === activePage;
          const approved = Boolean(approvals[st.id]?.approved);
          const ready = readiness[st.id].ready;
          return (
            <div key={st.id} className="flex items-center gap-1 shrink-0">
              <button
                onClick={() => setActivePage(st.id)}
                title={`${st.num} ${st.label}: ${
                  approved ? 'Approved' : ready ? 'Ready for approval' : readiness[st.id].hint
                }`}
                className={`h-7 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isActive
                    ? 'border-[#F04B5B] bg-[#22262F] text-[#F2F4F7]'
                    : approved
                    ? 'border-[#35B779]/40 bg-[#35B779]/10 text-[#35B779] hover:bg-[#35B779]/15'
                    : ready
                    ? 'border-[#35B779]/30 bg-[#1B2126] text-[#F2F4F7] hover:bg-[#222830]'
                    : 'border-[#2A2F3A] bg-[#191C21] text-[#A6ADB8] hover:text-[#F2F4F7]'
                }`}
              >
                {approved ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#35B779]" />
                ) : ready ? (
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#35B779] opacity-60" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#35B779]" />
                  </span>
                ) : (
                  <Circle className="w-3 h-3 text-[#A6ADB8]/50" />
                )}
                <span className="font-mono text-[10px] opacity-75">{st.num}</span>
                <span>{st.label}</span>
              </button>
              {idx < STAGES.length - 1 && (
                <ArrowRight className="w-3 h-3 text-[#30353E] shrink-0" />
              )}
            </div>
          );
        })}
      </div>

      {/* Right: Green Signal Approval Gate + Agent Power Pill + Bundle Export/Import */}
      <div className="flex items-center gap-2 shrink-0">
        {bundleMsg && (
          <span className="hidden xl:inline text-[11px] text-[#69A9E8] px-2 py-0.5 rounded bg-[#22262D] border border-[#30353E]">
            {bundleMsg}
          </span>
        )}

        {/* Live Agent Power / Activity Indicator */}
        <button
          onClick={() => setSettingsOpen(true)}
          title="Configure AI Agents & Power Tier (Eco / Balanced / Ultra)"
          className="hidden md:inline-flex h-7 px-2.5 rounded-md bg-[#1D2129] hover:bg-[#252A34] border border-[#30353E] text-[11px] text-[#A6ADB8] hover:text-[#F2F4F7] items-center gap-1.5 cursor-pointer"
        >
          {activeAgent ? (
            <>
              <Loader2 className="w-3 h-3 animate-spin text-[#F04B5B]" />
              <span className="text-[#F2F4F7] truncate max-w-[140px]">
                {activeAgent.agentName}
              </span>
            </>
          ) : (
            <>
              <Cpu className="w-3.5 h-3.5 text-[#69A9E8]" />
              <span className="capitalize">AI: {powerTier}</span>
            </>
          )}
        </button>

        {/* Organized Project Bundle Export / Import */}
        <input
          ref={fileRef}
          type="file"
          accept=".json,.cxproj.json"
          className="hidden"
          onChange={(e) => {
            handleImportBundle(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <button
          onClick={() => fileRef.current?.click()}
          title="Import Organized Project Bundle (.cxproj.json)"
          className="h-7 px-2 rounded-md bg-[#1D2129] hover:bg-[#252A34] border border-[#30353E] text-[#A6ADB8] hover:text-[#F2F4F7] inline-flex items-center gap-1 text-[11px] cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Import</span>
        </button>
        <button
          onClick={() => {
            exportOrganizedProjectBundle(project);
            setBundleMsg('Exported organized .cxproj.json bundle');
            setTimeout(() => setBundleMsg(null), 3000);
          }}
          title="Export Organized Project Bundle (.cxproj.json)"
          className="h-7 px-2 rounded-md bg-[#1D2129] hover:bg-[#252A34] border border-[#30353E] text-[#A6ADB8] hover:text-[#F2F4F7] inline-flex items-center gap-1 text-[11px] cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Bundle</span>
        </button>

        {/* User Approval Gate CTA */}
        {isCurrentApproved ? (
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setStageApproval(currentStage.id, false)}
              title="Click to unlock / edit approval"
              className="h-7 px-2.5 rounded-md bg-[#35B779]/15 border border-[#35B779]/40 text-[#35B779] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Approved</span>
            </button>
            <button
              onClick={() =>
                handoffToPage(
                  currentStage.nextPage,
                  `Continuing from approved Stage ${currentStage.num} (${currentStage.label})`
                )
              }
              className="h-7 px-2.5 rounded-md bg-[#F04B5B] hover:bg-[#DC3D4D] text-white text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Next: {currentStage.nextLabel}</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        ) : (
          <button
            onClick={handleApproveAndNext}
            title={
              isCurrentReady
                ? `Green Signal! Approve Stage ${currentStage.num} and proceed to ${currentStage.nextLabel}`
                : `${readiness[currentStage.id].hint} — or click to approve & continue anyway`
            }
            className={`h-7 px-3 rounded-md text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              isCurrentReady
                ? 'bg-[#35B779] hover:bg-[#2EA36B] text-[#0B120E]'
                : 'bg-[#22262D] hover:bg-[#2A2F38] border border-[#30353E] text-[#F2F4F7]'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>
              {isCurrentReady
                ? `Approve ${currentStage.label} → ${currentStage.nextLabel}`
                : `Approve & Next`}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
