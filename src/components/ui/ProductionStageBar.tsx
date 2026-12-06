import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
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

  const readiness = useMemo<
    Record<PreProdStageId, { ready: boolean; warning?: string; hint: string }>
  >(() => {
    const hasIdeaText = project.ideaNotes.trim().length > 10 || project.storyScript.trim().length > 10;
    const hasScenes = project.scenes.length > 0;
    const hasIdea = hasIdeaText && hasScenes;

    const missingSceneDesc = project.scenes.filter((s) => !s.description.trim()).length;
    const hasBoard = hasScenes && missingSceneDesc === 0;

    const hasChars = project.characters.length > 0;
    const charsWithDetails = project.characters.filter(
      (c) => Boolean(c.appearance.trim() || c.referenceImageUrl)
    ).length;
    const hasCast = hasChars && charsWithDetails > 0;

    const readyFrames = project.scenes.filter((s) =>
      Boolean(s.startFrame.imageUrl || s.endFrame.imageUrl)
    ).length;
    const hasImages = hasScenes && readyFrames === project.scenes.length;

    const readyClips = project.scenes.filter((s) => Boolean(s.videoUrl)).length;
    const staleClips = project.scenes.filter((s) => {
      const latestVer = s.videoVersions?.[0];
      if (!latestVer) return false;
      const curStart =
        s.startFrame.upscaledMediaId ||
        s.startFrame.mediaId ||
        s.startFrame.upscaledUrl ||
        s.startFrame.imageUrl ||
        '';
      const prevStart = latestVer.sourceStartMediaId || latestVer.sourceStartUrl || '';
      const startDiff = Boolean(prevStart && curStart && prevStart !== curStart);

      const curEnd =
        s.endFrame.upscaledMediaId ||
        s.endFrame.mediaId ||
        s.endFrame.upscaledUrl ||
        s.endFrame.imageUrl ||
        '';
      const prevEnd = latestVer.sourceEndMediaId || latestVer.sourceEndUrl || '';
      const endDiff = Boolean(prevEnd && prevEnd !== curEnd);
      return startDiff || endDiff;
    }).length;
    const hasVideo = hasScenes && readyClips > 0 && staleClips === 0;

    return {
      brainstorm: {
        ready: hasIdea,
        warning: !hasIdeaText
          ? 'আইডিয়া বা স্ক্রিপ্ট এখনো লেখা হয়নি'
          : !hasScenes
          ? 'কমপক্ষে ১টি সিন তৈরি করুন'
          : undefined,
        hint: hasIdea ? `${project.scenes.length} scenes ready` : 'Write idea & outline',
      },
      storyboard: {
        ready: hasBoard,
        warning: !hasScenes
          ? 'স্টোরিবোর্ডে কোনো শট নেই'
          : missingSceneDesc > 0
          ? `${missingSceneDesc}টি শটে ডেসক্রিপশন বাকি`
          : undefined,
        hint: hasBoard ? `${project.scenes.length} shots ready` : 'Complete shot details',
      },
      characters: {
        ready: hasCast,
        warning: !hasChars
          ? 'কোনো ক্যারেক্টার যোগ করা হয়নি'
          : charsWithDetails === 0
          ? 'ক্যারেক্টারের বিবরণ বা ছবি বাকি'
          : undefined,
        hint: hasCast ? `${project.characters.length} cast ready` : 'Add character profile',
      },
      images: {
        ready: hasImages,
        warning:
          readyFrames < project.scenes.length
            ? `${project.scenes.length - readyFrames}টি শটের ইমেজ জেনারেট বাকি`
            : undefined,
        hint: `${readyFrames}/${project.scenes.length} frames ready`,
      },
      video: {
        ready: hasVideo,
        warning:
          staleClips > 0
            ? `${staleClips}টি ক্লিপের সোর্স ফ্রেম বদলেছে — রিজেনারেট করুন`
            : readyClips === 0
            ? 'এখনো কোনো ভিডিও ক্লিপ তৈরি হয়নি'
            : undefined,
        hint: `${readyClips}/${project.scenes.length} clips ready`,
      },
    };
  }, [project]);

  if (!isFirstFive || !currentStage) return null;

  const approvals = project.stageApprovals ?? {};
  const isCurrentApproved = Boolean(approvals[currentStage.id]?.approved);
  const currentInfo = readiness[currentStage.id];
  const activeAgent = agentRunLogs.find((r) => r.status === 'running');
  const powerTier = engineSettings.agentPowerTier ?? 'balanced';

  const handleApproveAndNext = () => {
    setStageApproval(currentStage.id, true, currentInfo.hint);
    handoffToPage(
      currentStage.nextPage,
      `Stage ${currentStage.num} (${currentStage.label}) approved — ${currentInfo.hint}`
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
    <div className="shrink-0 min-h-11 bg-[#14171E]/85 backdrop-blur-xl border-b border-white/[0.08] px-3.5 py-1.5 flex flex-wrap items-center justify-between gap-2.5 select-none">
      {/* Left: Apple Frosted-Glass 5-Stage Bar with Red / Green Signals */}
      <div className="flex items-center gap-1 overflow-x-auto min-w-0">
        {STAGES.map((st, idx) => {
          const isActive = st.id === activePage;
          const approved = Boolean(approvals[st.id]?.approved);
          const info = readiness[st.id];
          const hasWarning = !approved && Boolean(info.warning);

          return (
            <div key={st.id} className="flex items-center gap-1 shrink-0">
              <button
                onClick={() => setActivePage(st.id)}
                title={`${st.num} ${st.label}: ${
                  approved ? 'Approved ✓' : info.warning ? info.warning : info.hint
                }`}
                className={`h-7 px-3 rounded-full border text-[11px] font-medium inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                  isActive
                    ? 'border-white/25 bg-white/12 text-white shadow-sm'
                    : approved
                    ? 'border-[#30D158]/35 bg-[#30D158]/10 text-[#30D158] hover:bg-[#30D158]/15'
                    : hasWarning
                    ? 'border-[#FF453A]/35 bg-[#FF453A]/10 text-white/85 hover:bg-[#FF453A]/15'
                    : 'border-white/10 bg-white/[0.04] text-white/75 hover:text-white'
                }`}
              >
                {/* Signal Lamp: Green (Approved/Ready) vs Red (Warning/Incomplete) */}
                {approved ? (
                  <span className="w-2 h-2 rounded-full bg-[#30D158] shadow-[0_0_8px_#30D158]" />
                ) : info.ready ? (
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#30D158] opacity-70" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-[#30D158]" />
                  </span>
                ) : (
                  <span className="w-2 h-2 rounded-full bg-[#FF453A] shadow-[0_0_8px_#FF453A]" />
                )}
                <span className="font-mono text-[10px] opacity-65">{st.num}</span>
                <span>{st.label}</span>
              </button>
              {idx < STAGES.length - 1 && (
                <ArrowRight className="w-3 h-3 text-white/20 shrink-0" />
              )}
            </div>
          );
        })}

        {/* Current Page Warning Pill (when Red Signal is active) */}
        {!isCurrentApproved && currentInfo.warning && (
          <span className="hidden lg:inline-flex items-center gap-1.5 ml-2 px-2.5 py-1 rounded-full bg-[#FF453A]/15 border border-[#FF453A]/35 text-[11px] text-[#FF6961] shrink-0">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{currentInfo.warning}</span>
          </span>
        )}
      </div>

      {/* Right: Agent Power Pill + Organized Bundle + Approval CTA */}
      <div className="flex items-center gap-2 shrink-0">
        {bundleMsg && (
          <span className="hidden xl:inline text-[11px] text-[#64B5FF] px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10">
            {bundleMsg}
          </span>
        )}

        <button
          onClick={() => setSettingsOpen(true)}
          title="AI Agents & Power Level (Eco / Balanced / Ultra)"
          className="hidden md:inline-flex h-7 px-2.5 rounded-full bg-white/[0.06] hover:bg-white/10 border border-white/10 text-[11px] text-white/80 items-center gap-1.5 cursor-pointer"
        >
          {activeAgent ? (
            <>
              <Loader2 className="w-3 h-3 animate-spin text-[#0A84FF]" />
              <span className="truncate max-w-[130px]">{activeAgent.agentName}</span>
            </>
          ) : (
            <>
              <Cpu className="w-3.5 h-3.5 text-[#64B5FF]" />
              <span className="capitalize">{powerTier}</span>
            </>
          )}
        </button>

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
          title="Import Project Bundle (.cxproj.json)"
          className="h-7 px-2.5 rounded-full bg-white/[0.06] hover:bg-white/10 border border-white/10 text-white/80 inline-flex items-center gap-1 text-[11px] cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Import</span>
        </button>
        <button
          onClick={() => {
            exportOrganizedProjectBundle(project);
            setBundleMsg('Exported .cxproj.json');
            setTimeout(() => setBundleMsg(null), 3000);
          }}
          title="Export Organized Project Bundle (.cxproj.json)"
          className="h-7 px-2.5 rounded-full bg-white/[0.06] hover:bg-white/10 border border-white/10 text-white/80 inline-flex items-center gap-1 text-[11px] cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Export</span>
        </button>

        {/* User Approval Gate */}
        {isCurrentApproved ? (
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setStageApproval(currentStage.id, false)}
              title="Click to unlock / revise"
              className="h-7 px-2.5 rounded-full bg-[#30D158]/15 border border-[#30D158]/40 text-[#30D158] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Approved</span>
            </button>
            <button
              onClick={() =>
                handoffToPage(
                  currentStage.nextPage,
                  `Stage ${currentStage.num} (${currentStage.label}) approved`
                )
              }
              className="h-7 px-3 rounded-full bg-white text-black hover:bg-white/90 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Next: {currentStage.nextLabel}</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        ) : (
          <button
            onClick={handleApproveAndNext}
            title={
              currentInfo.ready
                ? `Green Signal! Approve ${currentStage.label} & go to ${currentStage.nextLabel}`
                : `${currentInfo.warning ?? 'Incomplete'} — click to approve anyway`
            }
            className={`h-7 px-3.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
              currentInfo.ready
                ? 'bg-[#30D158] hover:bg-[#28BD4D] text-black shadow-[0_0_16px_rgba(48,209,88,0.28)]'
                : 'bg-white/10 hover:bg-white/15 border border-white/15 text-white'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>
              {currentInfo.ready
                ? `Approve → ${currentStage.nextLabel}`
                : `Approve & Next`}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
