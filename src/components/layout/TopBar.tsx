import { useRef } from 'react';
import {
  Command,
  Download,
  Globe,
  HardDrive,
  MessageSquareText,
  Sparkles,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { exportFullProjectJson } from '../../utils/exporters';
import type { StudioProject } from '../../types/studio';

function formatTimecode(totalSeconds: number, fps: number): string {
  const hrs = Math.floor(totalSeconds / 3600) + 1; // Resolve starts at 01:00:00:00
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.floor(totalSeconds % 60);
  const frames = Math.floor((totalSeconds - Math.floor(totalSeconds)) * fps);
  return [hrs, mins, secs, frames].map((n) => String(n).padStart(2, '0')).join(':');
}

export function TopBar({
  onOpenCommand,
  aiChatOpen,
  onToggleAiChat,
}: {
  onOpenCommand: () => void;
  aiChatOpen: boolean;
  onToggleAiChat: () => void;
}) {
  const {
    project,
    activePage,
    updateProjectMeta,
    engineSettings,
    updateEngineSettings,
    localBridgeOnline,
    setSettingsOpen,
    importProjectJson,
  } = useStudioStore();
  const fileRef = useRef<HTMLInputElement>(null);

  const totalDuration = project.scenes.reduce((acc, s) => acc + s.durationSec, 0);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as StudioProject;
      if (parsed?.scenes && parsed?.title) importProjectJson(parsed);
    } catch {
      // ignore invalid file
    } finally {
      e.target.value = '';
    }
  };

  return (
    <header className="h-10 bg-[#191a1f] border-b border-[#2b2e37] px-3 flex items-center justify-between gap-3 shrink-0 select-none text-xs">
      {/* Left: Resolve-style Brand + Project Name + Page Breadcrumb */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-1.5 pr-2.5 border-r border-[#2d303a]">
          {/* Iconic 3-circle Resolve-inspired Color Wheel Emblem */}
          <span className="relative flex items-center justify-center w-4 h-4">
            <span className="w-2 h-2 rounded-full bg-rose-500 absolute top-0 left-1" />
            <span className="w-2 h-2 rounded-full bg-emerald-400 absolute bottom-0 left-0" />
            <span className="w-2 h-2 rounded-full bg-cyan-400 absolute bottom-0 right-0" />
          </span>
          <span className="font-bold tracking-wider uppercase text-[11px] text-zinc-100">
            Creator X <span className="text-zinc-500 font-normal">Studio</span>
          </span>
        </div>

        <input
          value={project.title}
          onChange={(e) => updateProjectMeta({ title: e.target.value })}
          className="bg-transparent text-xs font-medium text-zinc-100 focus:outline-none focus:bg-[#111216] px-2 py-0.5 rounded border border-transparent focus:border-cyan-500/60 w-48 truncate"
          title="Click to rename project"
        />

        <span className="hidden md:inline text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-[#23252d] text-zinc-400 border border-[#30333f]">
          {activePage}
        </span>
      </div>

      {/* Center: Authentic Resolve Timecode + Spec Strip */}
      <div className="hidden lg:flex items-center gap-3 bg-[#111216] border border-[#2a2d37] rounded px-3 py-0.5">
        <span className="resolve-timecode text-xs font-semibold text-zinc-200">
          {formatTimecode(totalDuration, project.fps)}
        </span>
        <span className="h-3 w-px bg-[#2b2e37]" />
        <span className="text-[10px] text-zinc-400">
          {project.aspectRatio} • {project.fps} FPS • {project.scenes.length} Clips
        </span>
      </div>

      {/* Right: Engine Mode, Command Palette, Bridge, Import/Export */}
      <div className="flex items-center gap-1.5">
        <div className="hidden sm:flex items-center bg-[#111216] border border-[#2a2d37] rounded p-0.5 text-[10px]">
          {(
            [
              { id: 'web-free', label: 'Web', icon: Globe },
              { id: 'hybrid', label: 'Hybrid', icon: Sparkles },
              { id: 'local', label: 'Local', icon: HardDrive },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => updateEngineSettings({ mode: id })}
              className={`flex items-center gap-1 px-2 py-0.5 rounded transition-colors cursor-pointer ${
                engineSettings.mode === id
                  ? 'bg-[#282b35] text-cyan-300 font-semibold'
                  : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              <Icon className="w-3 h-3" />
              {label}
            </button>
          ))}
        </div>

        <button
          onClick={onToggleAiChat}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold border transition-colors cursor-pointer ${
            aiChatOpen
              ? 'bg-[#e5484d] border-[#e5484d] text-white'
              : 'bg-[#242630] border-[#343846] text-cyan-300 hover:border-cyan-400'
          }`}
          title="Toggle AI Chat Copilot on this page (Ctrl+J)"
        >
          <MessageSquareText className="w-3.5 h-3.5" />
          <span>AI Chat</span>
        </button>

        <button
          onClick={onOpenCommand}
          className="hidden md:flex items-center gap-1 px-2 py-1 rounded bg-[#22242c] border border-[#30333e] text-[10px] text-zinc-300 hover:text-white cursor-pointer"
          title="Quick Command Palette (Ctrl+K)"
        >
          <Command className="w-3 h-3 text-zinc-400" />
          <span>Ctrl+K</span>
        </button>

        <button
          onClick={() => setSettingsOpen(true)}
          className={`flex items-center gap-1 px-2 py-1 rounded text-[10px] border cursor-pointer ${
            localBridgeOnline
              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
              : 'bg-[#22242c] border-[#30333e] text-zinc-400 hover:text-zinc-200'
          }`}
          title="Local AI Bridge Status"
        >
          {localBridgeOnline ? (
            <Wifi className="w-3 h-3 text-emerald-400" />
          ) : (
            <WifiOff className="w-3 h-3 text-zinc-500" />
          )}
          <span className="hidden xl:inline">{localBridgeOnline ? 'Bridge ON' : 'Web Only'}</span>
        </button>

        <input ref={fileRef} type="file" accept=".json" onChange={handleImportFile} className="hidden" />
        <button
          onClick={() => fileRef.current?.click()}
          className="p-1 rounded hover:bg-[#262933] text-zinc-400 hover:text-zinc-100 cursor-pointer"
          title="Import Project JSON"
        >
          <Upload className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => exportFullProjectJson(project)}
          className="p-1 rounded hover:bg-[#262933] text-zinc-400 hover:text-zinc-100 cursor-pointer"
          title="Save Project JSON"
        >
          <Download className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
}
