import { useRef } from 'react';
import {
  Command,
  Download,
  FolderKanban,
  Globe,
  HardDrive,
  MessageSquareText,
  Redo2,
  Sparkles,
  Undo2,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { exportFullProjectJson } from '../../utils/exporters';
import type { StudioProject } from '../../types/studio';

function formatTimecode(totalSeconds: number, fps: number): string {
  const hrs = Math.floor(totalSeconds / 3600) + 1;
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.floor(totalSeconds % 60);
  const frames = Math.floor((totalSeconds - Math.floor(totalSeconds)) * fps);
  return [hrs, mins, secs, frames].map((n) => String(n).padStart(2, '0')).join(':');
}

export function TopBar({
  onOpenCommand,
  aiChatOpen,
  onToggleAiChat,
  assetLibOpen,
  onToggleAssetLib,
}: {
  onOpenCommand: () => void;
  aiChatOpen: boolean;
  onToggleAiChat: () => void;
  assetLibOpen: boolean;
  onToggleAssetLib: () => void;
}) {
  const {
    project,
    playheadSec,
    past,
    future,
    undo,
    redo,
    updateProjectMeta,
    engineSettings,
    updateEngineSettings,
    localBridgeOnline,
    setSettingsOpen,
    importProjectJson,
  } = useStudioStore();
  const fileRef = useRef<HTMLInputElement>(null);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as StudioProject;
      if (parsed?.scenes && parsed?.title) importProjectJson(parsed);
    } catch {
      // ignore invalid json
    } finally {
      e.target.value = '';
    }
  };

  return (
    <header className="h-11 resolve-panel-header px-3 flex items-center justify-between gap-2 shrink-0 select-none text-xs">
      {/* Left: Brand + Global Asset Library Toggle + Undo/Redo + Project Name */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="flex items-center gap-2 pr-2 border-r border-[#2e323e] shrink-0">
          <span className="relative flex items-center justify-center w-4 h-4">
            <span className="w-2 h-2 rounded-full bg-rose-500 absolute top-0 left-1" />
            <span className="w-2 h-2 rounded-full bg-emerald-400 absolute bottom-0 left-0" />
            <span className="w-2 h-2 rounded-full bg-cyan-400 absolute bottom-0 right-0" />
          </span>
          <span className="font-bold tracking-wider uppercase text-[11px] text-zinc-100 hidden sm:inline">
            Creator X
          </span>
        </div>

        {/* Global Asset Library Bar Toggle (available on EVERY page!) */}
        <button
          onClick={onToggleAssetLib}
          className={`btn-studio btn-pill px-2.5 py-1 text-[11px] shrink-0 ${
            assetLibOpen ? 'btn-primary' : 'btn-secondary'
          }`}
          title="Toggle Global Asset Library / Media Pool (Ctrl+B)"
        >
          <FolderKanban className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Assets</span>
        </button>

        {/* Resolve-style Undo / Redo History */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            onClick={undo}
            disabled={past.length === 0}
            className="btn-studio btn-ghost p-1.5"
            title={`Undo (Ctrl+Z) — ${past.length} steps`}
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={redo}
            disabled={future.length === 0}
            className="btn-studio btn-ghost p-1.5"
            title={`Redo (Ctrl+Y) — ${future.length} steps`}
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <input
          value={project.title}
          onChange={(e) => updateProjectMeta({ title: e.target.value })}
          className="bg-transparent text-xs font-semibold text-zinc-100 focus:outline-none focus:bg-[#101116] px-2 py-1 rounded-md border border-transparent focus:border-[#e5484d]/60 w-36 sm:w-48 truncate"
          title="Click to rename project"
        />
      </div>

      {/* Center: Live Synced Resolve Playhead Timecode + Sequence Spec */}
      <div className="hidden lg:flex items-center gap-3 bg-[#101116] border border-[#2b2f3b] rounded-full px-3.5 py-1 shadow-inner">
        <span className="resolve-timecode text-[11px] font-semibold text-[#f25f64]" title="Global Synced Playhead Timecode">
          {formatTimecode(playheadSec, project.fps)}
        </span>
        <span className="h-3 w-px bg-[#2b2f3b]" />
        <span className="text-[10px] text-zinc-400 font-medium">
          {project.aspectRatio} • {project.fps} FPS • {project.scenes.length} Scenes
        </span>
      </div>

      {/* Right: Engine Mode, AI History, Command Palette, Bridge, Import/Export */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="hidden xl:flex items-center bg-[#101116] border border-[#2a2e3a] rounded-full p-0.5 text-[10px]">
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
              className={`btn-studio btn-pill px-2.5 py-0.5 text-[10px] ${
                engineSettings.mode === id ? 'btn-ghost-active !text-cyan-200' : 'btn-ghost'
              }`}
            >
              <Icon className="w-3 h-3" />
              {label}
            </button>
          ))}
        </div>

        <button
          onClick={onToggleAiChat}
          className={`btn-studio btn-pill px-2.5 py-1 text-[11px] ${
            aiChatOpen ? 'btn-primary' : 'btn-ai'
          }`}
          title="Toggle AI Director History Panel (Ctrl+J)"
        >
          <MessageSquareText className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">AI History</span>
        </button>

        <button
          onClick={onOpenCommand}
          className="hidden md:inline-flex btn-studio btn-secondary btn-pill px-2.5 py-1 text-[10px]"
          title="Command Palette (Ctrl+K)"
        >
          <Command className="w-3 h-3 text-zinc-400" />
          <span>Ctrl+K</span>
        </button>

        <button
          onClick={() => setSettingsOpen(true)}
          className={`btn-studio btn-pill px-2 py-1 text-[10px] ${
            localBridgeOnline
              ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
              : 'btn-secondary !text-zinc-400'
          }`}
          title="Local AI Bridge & Engine Settings"
        >
          {localBridgeOnline ? <Wifi className="w-3 h-3 text-emerald-400" /> : <WifiOff className="w-3 h-3 text-zinc-500" />}
        </button>

        <input ref={fileRef} type="file" accept=".json" onChange={handleImportFile} className="hidden" />
        <button onClick={() => fileRef.current?.click()} className="btn-studio btn-ghost p-1.5" title="Import Project JSON">
          <Upload className="w-3.5 h-3.5" />
        </button>
        <button onClick={() => exportFullProjectJson(project)} className="btn-studio btn-ghost p-1.5" title="Export Project JSON">
          <Download className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
}
