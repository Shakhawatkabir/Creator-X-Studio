import { useEffect, useMemo, useRef, useState, type SVGProps } from 'react';
import {
  Bot,
  Command,
  Download,
  Loader2,
  Sparkles,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { useWorkforceStore } from '../../store/useWorkforceStore';
import { BrandWordmark } from '../ui/AppLogo';
import { evaluateAllDockTrafficLights } from '../../services/approvalEngine';
import {
  checkLocalComfyUpdate,
  fetchLocalSetupJobs,
  startBackgroundComfyUpdate,
  type LocalSetupJob,
} from '../../services/localSetupClient';
import { exportFullProjectJson } from '../../utils/exporters';
import { parseProjectJsonFile } from '../../utils/studioHelpers';
import type { StudioPageId } from '../../types/studio';

type IconProps = SVGProps<SVGSVGElement>;

/* ── Bespoke Studio-Grade 24px Page Icons ─────────────────────────────────── */

function IdeaIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M9 18h6" />
      <path d="M10 21h4" />
      <path d="M12 3a6 6 0 0 0-3.8 10.6c.7.6 1.2 1.4 1.3 2.4h5c.1-1 .6-1.8 1.3-2.4A6 6 0 0 0 12 3Z" fill="currentColor" fillOpacity={0.14} />
      <path d="M12 7v3m0 0-1.5 1.5M12 10l1.5 1.5" />
    </svg>
  );
}

function BoardIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect x="2.5" y="4" width="8.5" height="6.5" rx="1.2" fill="currentColor" fillOpacity={0.14} />
      <rect x="13" y="4" width="8.5" height="6.5" rx="1.2" />
      <rect x="2.5" y="13.5" width="8.5" height="6.5" rx="1.2" />
      <rect x="13" y="13.5" width="8.5" height="6.5" rx="1.2" fill="currentColor" fillOpacity={0.14} />
      <path d="M5 12h14" strokeOpacity={0.4} />
    </svg>
  );
}

function CastIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2" strokeOpacity={0.65} />
      <circle cx="12" cy="9.5" r="3" fill="currentColor" fillOpacity={0.16} />
      <path d="M7.5 17.5c.8-2.4 2.5-3.5 4.5-3.5s3.7 1.1 4.5 3.5" />
    </svg>
  );
}

function ImageStudioIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect x="3" y="4" width="18" height="16" rx="2" fill="currentColor" fillOpacity={0.1} />
      <circle cx="8.5" cy="9.5" r="1.6" fill="currentColor" />
      <path d="M21 15.5 15.8 10.8a1.2 1.2 0 0 0-1.7.1L9.5 16l-2-2a1 1 0 0 0-1.4 0L3 17" />
    </svg>
  );
}

function VideoMotionIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect x="3" y="4.5" width="18" height="15" rx="2" fill="currentColor" fillOpacity={0.1} />
      <path d="M3 8.5h18" />
      <path d="M7.5 4.5 6 8.5M12.5 4.5 11 8.5M17.5 4.5 16 8.5" />
      <path d="M10.5 11.7 15.2 14l-4.7 2.3v-4.6Z" fill="currentColor" />
    </svg>
  );
}

function EditTimelineIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M12 3v18" strokeOpacity={0.75} />
      <path d="M10 3h4l-2 2.5L10 3Z" fill="currentColor" />
      <rect x="3" y="7.5" width="7" height="3.5" rx="0.8" fill="currentColor" fillOpacity={0.18} />
      <rect x="14" y="7.5" width="7" height="3.5" rx="0.8" />
      <rect x="5" y="13.5" width="14" height="3.5" rx="0.8" fill="currentColor" fillOpacity={0.14} />
    </svg>
  );
}

function ColorWheelsIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="12" cy="8.5" r="4.5" fill="currentColor" fillOpacity={0.14} />
      <circle cx="8.5" cy="14.8" r="4.5" fill="currentColor" fillOpacity={0.1} />
      <circle cx="15.5" cy="14.8" r="4.5" fill="currentColor" fillOpacity={0.1} />
    </svg>
  );
}

function AudioMixIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M9 17.5V6.5l10-2v11" />
      <circle cx="6.5" cy="17.5" r="2.5" fill="currentColor" fillOpacity={0.18} />
      <circle cx="16.5" cy="15.5" r="2.5" fill="currentColor" fillOpacity={0.18} />
      <path d="M9 10.5l10-2" strokeOpacity={0.55} />
    </svg>
  );
}

function ExportDeliverIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M12 3c3.2 2.2 4.8 5.4 4.8 9.2L15 15H9l-1.8-2.8C7.2 8.4 8.8 5.2 12 3Z" fill="currentColor" fillOpacity={0.15} />
      <circle cx="12" cy="9.5" r="1.4" fill="currentColor" />
      <path d="M9 15l-2.5 2.5M15 15l2.5 2.5" />
      <path d="M10.5 18.5 12 21l1.5-2.5" />
    </svg>
  );
}

function HomeProjectsIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M3.5 10.5 12 3.5l8.5 7" />
      <path d="M5.5 9.5V19a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9.5" fill="currentColor" fillOpacity={0.12} />
      <path d="M9.5 20v-5.5h5V20" />
    </svg>
  );
}

function StudioSetupIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="12" cy="12" r="3.2" fill="currentColor" fillOpacity={0.15} />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  );
}

const DOCK_PAGES: {
  id: StudioPageId;
  step: number;
  label: string;
  fullTitle: string;
  icon: React.ComponentType<IconProps>;
}[] = [
    { id: 'brainstorm', step: 1, label: 'Idea', fullTitle: '01 Idea & Production Plan', icon: IdeaIcon },
    { id: 'characters', step: 2, label: 'Cast', fullTitle: '02 Cast, Outfits & Env Kit', icon: CastIcon },
    { id: 'storyboard', step: 3, label: 'Board', fullTitle: '03 Storyboard & Shots', icon: BoardIcon },
    { id: 'images', step: 4, label: 'Image', fullTitle: '04 Image Studio', icon: ImageStudioIcon },
    { id: 'video', step: 5, label: 'Video', fullTitle: '05 Video & Sound', icon: VideoMotionIcon },
    { id: 'edit', step: 6, label: 'Edit', fullTitle: 'Edit Timeline', icon: EditTimelineIcon },
    { id: 'color', step: 7, label: 'Color', fullTitle: 'Color Grading', icon: ColorWheelsIcon },
    { id: 'audio', step: 8, label: 'Audio', fullTitle: 'Fairlight Audio', icon: AudioMixIcon },
    { id: 'deliver', step: 9, label: 'Export', fullTitle: 'Deliver & Render', icon: ExportDeliverIcon },
  ];

export interface BottomDockProps {
  aiChatOpen: boolean;
  onToggleAiChat: () => void;
  onOpenProjects: () => void;
  onOpenCommand: () => void;
  onNotify: (msg: string) => void;
}

export function BottomDock({
  aiChatOpen,
  onToggleAiChat,
  onOpenProjects,
  onOpenCommand,
  onNotify,
}: BottomDockProps) {
  const {
    activePage,
    setActivePage,
    setSettingsOpen,
    project,
    generationTasks,
    engineSettings,
    localBridgeOnline,
    importProjectJson,
  } = useStudioStore();
  const { setPanelOpen: setWorkforceOpen, runs: wfRuns, approvals: wfApprovals } = useWorkforceStore();
  const activeWfCount = wfRuns.filter((r) => r.status === 'running' || r.status === 'awaiting_approval').length;
  const pendingWfApprovals = wfApprovals.filter((a) => a.status === 'pending').length;

  const [localJobs, setLocalJobs] = useState<LocalSetupJob[]>([]);
  const autoCheckedRef = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!localBridgeOnline) {
      setLocalJobs([]);
      return;
    }
    const bridgeUrl = engineSettings.localBridgeUrl || 'http://localhost:4310';
    let cancelled = false;
    const pollJobs = async () => {
      try {
        const jobs = await fetchLocalSetupJobs(bridgeUrl);
        if (!cancelled) {
          setLocalJobs(jobs.filter((j) => j.status === 'running' || j.status === 'queued'));
        }
      } catch {
        // ignore if bridge restarted
      }
    };
    void pollJobs();
    const timer = window.setInterval(() => {
      void pollJobs();
    }, 3500);

    if (
      !autoCheckedRef.current &&
      (engineSettings.autoUpdateLocalEngines ?? true) &&
      (engineSettings.backgroundDownloadsEnabled ?? true)
    ) {
      autoCheckedRef.current = true;
      void checkLocalComfyUpdate(bridgeUrl, engineSettings.comfyUiDir)
        .then((info) => {
          if (!cancelled && info?.updateAvailable) {
            return startBackgroundComfyUpdate(
              bridgeUrl,
              engineSettings.comfyUiDir,
              engineSettings.cpuTextEncoderSafeguard ?? true
            );
          }
          return undefined;
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [
    localBridgeOnline,
    engineSettings.localBridgeUrl,
    engineSettings.comfyUiDir,
    engineSettings.autoUpdateLocalEngines,
    engineSettings.backgroundDownloadsEnabled,
    engineSettings.cpuTextEncoderSafeguard,
  ]);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseProjectJsonFile(file);
      if (parsed) {
        importProjectJson(parsed);
        onNotify(`Imported project "${parsed.title}".`);
      } else {
        onNotify('Invalid project JSON file.');
      }
    } finally {
      e.target.value = '';
    }
  };

  const trafficLights = useMemo(
    () => evaluateAllDockTrafficLights(project, generationTasks),
    [project, generationTasks]
  );

  const readyFrames = project.scenes.reduce(
    (acc, s) => acc + (s.startFrame.imageUrl ? 1 : 0) + (s.endFrame.imageUrl ? 1 : 0),
    0
  );

  const getCount = (id: StudioPageId): { value: string; tooltip: string } | null => {
    switch (id) {
      case 'storyboard':
        return {
          value: `${project.scenes.length}`,
          tooltip: `${project.scenes.length} storyboard shots in current project`,
        };
      case 'characters':
        return {
          value: `${project.characters.length}`,
          tooltip: `${project.characters.length} character profiles in cast`,
        };
      case 'images':
        return {
          value: `${readyFrames}/${project.scenes.length * 2}`,
          tooltip: `${readyFrames} of ${project.scenes.length * 2} required shot frame slots ready`,
        };
      case 'audio':
        return {
          value: `${project.audioClips.length}`,
          tooltip: `${project.audioClips.length} audio clips on timeline`,
        };
      default:
        return null;
    }
  };

  return (
    <footer className="shrink-0 z-20 select-none border-t border-white/[0.08] lg-glass-soft">
      <div className="w-full h-[42px] px-3 flex items-center justify-between gap-2">
        {/* Far Left: Compact Studio Emblem + Brand */}
        <button
          onClick={onOpenProjects}
          className="hidden xl:inline-flex items-center gap-2 px-2 py-1 rounded-md hover:bg-white/[0.07] text-zinc-200 hover:text-white transition-all cursor-pointer shrink-0"
          title="Creator X Studio — Switch or Manage Projects"
        >
          <BrandWordmark
            markSize={20}
            className="text-[11px] font-semibold tracking-tight text-zinc-100"
          />
        </button>

        {/* Center: Compact Studio Workflow Tabs + Proportionate 3-LED Traffic Lights */}
        <nav
          role="tablist"
          aria-label="Studio Workflow Dock"
          className="flex items-stretch justify-center overflow-x-auto h-full mx-auto gap-0.5"
        >
          {DOCK_PAGES.map((page, idx) => {
            const Icon = page.icon;
            const isActive = activePage === page.id;
            const count = getCount(page.id);
            const traffic = trafficLights[page.id];
            const isRed = traffic.color === 'red';
            const isYellow = traffic.color === 'yellow';
            const isGreen = traffic.color === 'green';

            return (
              <button
                key={page.id}
                role="tab"
                aria-selected={isActive}
                aria-label={`${page.label} — ${traffic.statusLabel}: ${traffic.reason}`}
                onClick={() => setActivePage(page.id)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    const next = DOCK_PAGES[(idx + 1) % DOCK_PAGES.length];
                    setActivePage(next.id);
                  } else if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    const prev = DOCK_PAGES[(idx - 1 + DOCK_PAGES.length) % DOCK_PAGES.length];
                    setActivePage(prev.id);
                  }
                }}
                title={`${page.step}. ${page.fullTitle} (Alt+${page.step}) · [${traffic.statusLabel}] ${traffic.reason}${
                  count ? ` — ${count.tooltip}` : ''
                }`}
                className={`relative h-full min-w-[52px] sm:min-w-[60px] px-1.5 rounded-t-md flex flex-col items-center justify-center gap-0.5 transition-all focus:outline-none focus-visible:ring-1 focus-visible:ring-[#EF4444]/60 shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-[#09090B]/95 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.10)]'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                {/* Compact 3-Light Traffic Signal Capsule */}
                <span
                  aria-hidden="true"
                  className="absolute top-1 right-1.5 flex flex-col items-center gap-[1.5px] px-[2px] py-[2px] rounded-full bg-[#09090B]/95 border border-white/[0.12]"
                >
                  <span
                    className={`w-[3.5px] h-[3.5px] rounded-full transition-all ${
                      isRed
                        ? 'bg-[#EF4444] shadow-[0_0_5px_rgba(239,68,68,0.95)]'
                        : 'bg-[#EF4444]/20'
                    }`}
                  />
                  <span
                    className={`w-[3.5px] h-[3.5px] rounded-full transition-all ${
                      isYellow
                        ? 'bg-[#F59E0B] shadow-[0_0_5px_rgba(245,158,11,0.95)]'
                        : 'bg-[#F59E0B]/20'
                    }`}
                  />
                  <span
                    className={`w-[3.5px] h-[3.5px] rounded-full transition-all ${
                      isGreen
                        ? 'bg-[#22C55E] shadow-[0_0_5px_rgba(34,197,94,0.95)]'
                        : 'bg-[#22C55E]/20'
                    }`}
                  />
                </span>

                <div className="relative flex items-center justify-center">
                  <Icon
                    className={`w-[15px] h-[15px] transition-transform ${
                      isActive ? 'text-[#F04B5B] scale-105' : 'text-zinc-300'
                    }`}
                  />
                </div>
                <div className="flex items-center justify-center leading-none">
                  <span
                    className={`text-[10px] font-medium tracking-wide whitespace-nowrap ${
                      isActive ? 'text-white font-semibold' : 'text-zinc-300'
                    }`}
                  >
                    {page.label}
                  </span>
                </div>
                {isActive && (
                  <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#EF4444] shadow-[0_0_8px_rgba(239,68,68,0.85)]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Far Right: AI Panel, Agents, Command Palette, Local Bridge, Import/Export, Home & Studio Settings */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={onToggleAiChat}
            className={`px-2 h-7 rounded-md text-[10.5px] font-semibold inline-flex items-center gap-1 transition-all cursor-pointer ${
              aiChatOpen
                ? 'bg-gradient-to-b from-[#F04B5B] to-[#DC2626] text-white border border-white/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]'
                : 'lg-glass-soft text-white/90 hover:text-white'
            }`}
            title="Toggle AI Director Panel (Ctrl+J)"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#FCA5A5]" />
            <span className="hidden md:inline font-semibold">AI Panel</span>
          </button>

          <button
            onClick={() => setWorkforceOpen(true)}
            className="h-7 px-2 rounded-md bg-[#F04B5B]/15 hover:bg-[#F04B5B]/25 border border-[#F04B5B]/45 text-white text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0"
            title="Open Agent Control Center — AI Production Workforce OS"
          >
            <Bot className="w-3.5 h-3.5 text-[#F04B5B]" />
            <span className="hidden md:inline">Agents</span>
            {(activeWfCount > 0 || pendingWfApprovals > 0) && (
              <span className="px-1 py-0.5 rounded bg-[#F04B5B] text-white font-mono text-[9px] leading-none">
                {pendingWfApprovals > 0 ? `${pendingWfApprovals}!` : activeWfCount}
              </span>
            )}
          </button>

          <button
            onClick={onOpenCommand}
            className="hidden 2xl:inline-flex items-center gap-1 h-7 px-2 rounded-md lg-glass-soft text-[10.5px] text-white/80 hover:text-white cursor-pointer"
            title="Command Palette (Ctrl+K)"
          >
            <Command className="w-3.5 h-3.5 text-white/70" />
            <span>⌘K</span>
          </button>

          {localJobs.length > 0 && (
            <button
              onClick={() =>
                window.dispatchEvent(
                  new CustomEvent('creatorx:open-settings-section', {
                    detail: { tab: 'system', section: 'local_setup' },
                  })
                )
              }
              className="h-7 px-2 rounded-md bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-cyan-200 text-[10px] font-mono inline-flex items-center gap-1 cursor-pointer shrink-0"
              title={`Background: ${localJobs[0].label} (${localJobs[0].percent}%)`}
            >
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>{localJobs[0].percent}%</span>
            </button>
          )}

          <button
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent('creatorx:open-settings-section', {
                  detail: { tab: 'system', section: 'local_setup' },
                })
              )
            }
            className={`lg-circle-btn w-7 h-7 cursor-pointer ${
              localBridgeOnline
                ? '!bg-[#22C55E]/15 !border-[#22C55E]/45 text-[#22C55E]'
                : 'text-white/75 hover:text-white'
            }`}
            title="Local Setup, Models & System Preferences (Ctrl+,)"
          >
            {localBridgeOnline ? (
              <Wifi className="w-3.5 h-3.5 text-[#22C55E]" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-white/55" />
            )}
          </button>

          <input ref={fileRef} type="file" accept=".json" onChange={handleImportFile} className="hidden" />
          <button
            onClick={() => fileRef.current?.click()}
            className="hidden sm:inline-flex lg-circle-btn w-7 h-7 text-white/80 hover:text-white cursor-pointer items-center justify-center"
            title="Import Project JSON"
          >
            <Upload className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => exportFullProjectJson(project)}
            className="hidden sm:inline-flex lg-circle-btn w-7 h-7 text-white/80 hover:text-white cursor-pointer items-center justify-center"
            title="Export Project JSON (Ctrl+E)"
          >
            <Download className="w-3.5 h-3.5" />
          </button>

          <span className="h-4 w-px bg-white/10 mx-0.5 shrink-0" />

          <button
            onClick={onOpenProjects}
            className="lg-circle-btn w-7 h-7 text-zinc-200 hover:text-white cursor-pointer"
            title="Home — Projects & Packages"
          >
            <HomeProjectsIcon className="w-[15px] h-[15px]" />
          </button>
          <button
            onClick={() => setSettingsOpen(true)}
            className="lg-circle-btn w-7 h-7 text-zinc-200 hover:text-white cursor-pointer"
            title="Preferences & Studio Setup (Ctrl+,)"
          >
            <StudioSetupIcon className="w-[15px] h-[15px]" />
          </button>
        </div>
      </div>
    </footer>
  );
}
