import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Command,
  Download,
  FolderKanban,
  Globe,
  HardDrive,
  MessageSquareText,
  Redo2,
  Search,
  Sparkles,
  Undo2,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import {
  exportAllPromptsTxt,
  exportCmx3600Edl,
  exportColorCubeLut,
  exportDaVinciFcpxml,
  exportFullProjectJson,
  exportIdeaAndStoryMarkdown,
  exportSubtitlesSrt,
} from '../../utils/exporters';
import type { StudioProject } from '../../types/studio';

interface MenuEntry {
  type?: 'item' | 'divider';
  label?: string;
  shortcut?: string;
  checked?: boolean;
  disabled?: boolean;
  action?: () => void;
}

function formatTimecode(totalSeconds: number, fps: number): string {
  const hrs = Math.floor(totalSeconds / 3600) + 1;
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.floor(totalSeconds % 60);
  const frames = Math.floor((totalSeconds - Math.floor(totalSeconds)) * fps);
  return [hrs, mins, secs, frames].map((n) => String(n).padStart(2, '0')).join(':');
}

export interface TopBarProps {
  assetLibOpen: boolean;
  aiChatOpen: boolean;
  onToggleAssetLib: () => void;
  onToggleAiChat: () => void;
  onOpenProjects: () => void;
  onOpenProjectSettings: () => void;
  onOpenPreferences: (tab?: 'system' | 'user', section?: string) => void;
  onOpenCommand: () => void;
  onResetLayout: () => void;
  onNotify: (msg: string) => void;
}

export function TopBar({
  assetLibOpen,
  aiChatOpen,
  onToggleAssetLib,
  onToggleAiChat,
  onOpenProjects,
  onOpenProjectSettings,
  onOpenPreferences,
  onOpenCommand,
  onResetLayout,
  onNotify,
}: TopBarProps) {
  const {
    project,
    selectedSceneId,
    playheadSec,
    past,
    future,
    engineSettings,
    uiPreferences,
    localBridgeOnline,
    undo,
    redo,
    setActivePage,
    setPlayheadSec,
    setMarkIn,
    setMarkOut,
    clearInOut,
    addMarker,
    addScene,
    updateScene,
    splitSceneAtOffset,
    duplicateScene,
    deleteScene,
    reorderScenes,
    addOverlayClip,
    updateColorGrade,
    resetColorGrade,
    autoColorBalance,
    addColorStill,
    addAudioClip,
    updateProjectMeta,
    updateEngineSettings,
    updateUIPreferences,
    setSettingsOpen,
    importProjectJson,
  } = useStudioStore();

  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [menuPos, setMenuPos] = useState<{ left: number; top: number }>({ left: 8, top: 40 });
  const [helpQuery, setHelpQuery] = useState('');
  const headerRef = useRef<HTMLElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const activeIdx = project.scenes.findIndex((s) => s.id === selectedSceneId);
  const activeScene = project.scenes[activeIdx] ?? project.scenes[0];
  const totalSec = Math.max(1, project.scenes.reduce((a, s) => a + s.durationSec, 0));

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        headerRef.current &&
        !headerRef.current.contains(target) &&
        (!dropdownRef.current || !dropdownRef.current.contains(target))
      ) {
        setOpenMenu(null);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, []);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as StudioProject;
      if (parsed?.scenes && parsed?.title) {
        importProjectJson(parsed);
        onNotify(`Imported project "${parsed.title}".`);
      }
    } catch {
      onNotify('Invalid project JSON file.');
    } finally {
      e.target.value = '';
    }
  };

  const openMenuFromButton = (menuName: string, el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    const clampedLeft = Math.min(rect.left, Math.max(8, window.innerWidth - 265));
    setMenuPos({ left: clampedLeft, top: rect.bottom + 2 });
    setOpenMenu(menuName);
    if (menuName === 'Help') setHelpQuery('');
  };

  const menus: Record<string, MenuEntry[]> = useMemo(
    () => ({
      'Creator X': [
        {
          label: 'About Creator X Studio',
          action: () =>
            onNotify('Creator X Studio — DaVinci Resolve-style AI Production Suite (Web + Local)'),
        },
        { type: 'divider' },
        {
          label: 'Keyboard Customization...',
          shortcut: 'Ctrl+Alt+K',
          action: () => onOpenPreferences('user', 'shortcuts'),
        },
        {
          label: 'Preferences...',
          shortcut: 'Ctrl+,',
          action: () => onOpenPreferences('system'),
        },
        { type: 'divider' },
        {
          label: 'Project Manager...',
          shortcut: 'Shift+0',
          action: onOpenProjects,
        },
      ],
      File: [
        { label: 'New Project...', action: onOpenProjects },
        {
          label: 'Save Project',
          shortcut: 'Ctrl+S',
          action: () => onNotify(`Saved "${project.title}" to Local Database.`),
        },
        { type: 'divider' },
        {
          label: 'Import Project JSON...',
          action: () => fileRef.current?.click(),
        },
        {
          label: 'Export Project JSON...',
          shortcut: 'Ctrl+E',
          action: () => {
            exportFullProjectJson(project);
            onNotify('Exported project JSON backup.');
          },
        },
        {
          label: 'Export Story & Breakdown (.md)',
          action: () => {
            exportIdeaAndStoryMarkdown(project);
            onNotify('Exported Story & Storyboard (.md).');
          },
        },
        {
          label: 'Export All AI Prompts (.txt)',
          action: () => {
            exportAllPromptsTxt(project);
            onNotify('Exported AI Prompt Pack (.txt).');
          },
        },
        {
          label: 'Export Subtitles (.srt)',
          action: () => {
            exportSubtitlesSrt(project);
            onNotify('Exported Subtitles (.srt).');
          },
        },
        {
          label: 'Export to DaVinci Resolve (.fcpxml)',
          action: () => {
            exportDaVinciFcpxml(project);
            onNotify('Exported Resolve Timeline (.fcpxml)!');
          },
        },
        {
          label: 'Export CMX 3600 EDL (.edl)',
          action: () => {
            exportCmx3600Edl(project);
            onNotify('Exported Edit Decision List (.edl)!');
          },
        },
        {
          label: 'Export 3D Color LUT (.cube)',
          action: () => {
            exportColorCubeLut(project);
            onNotify('Exported 3D Color LUT (.cube)!');
          },
        },
        { type: 'divider' },
        { label: 'Quick Export / Deliver...', action: () => setActivePage('deliver') },
        { type: 'divider' },
        { label: 'Project Manager...', shortcut: 'Shift+0', action: onOpenProjects },
        { label: 'Project Settings...', shortcut: 'Shift+9', action: onOpenProjectSettings },
        {
          label: 'Setup AI Assistants & Local Bridge...',
          action: () => onOpenPreferences('system', 'hardware'),
        },
      ],
      Edit: [
        { label: 'Undo', shortcut: 'Ctrl+Z', disabled: past.length === 0, action: undo },
        { label: 'Redo', shortcut: 'Ctrl+Y', disabled: future.length === 0, action: redo },
        { type: 'divider' },
        {
          label: 'Duplicate Selected Clip',
          disabled: !activeScene,
          action: () => {
            if (!activeScene) return;
            duplicateScene(activeScene.id);
            onNotify(`Duplicated "${activeScene.title}".`);
          },
        },
        {
          label: 'Delete Selected Clip',
          disabled: !activeScene || project.scenes.length <= 1,
          action: () => {
            if (!activeScene) return;
            deleteScene(activeScene.id);
            onNotify(`Deleted "${activeScene.title}".`);
          },
        },
        { type: 'divider' },
        {
          label: 'Swap Clip Left',
          disabled: activeIdx <= 0,
          action: () => activeIdx > 0 && reorderScenes(activeIdx, activeIdx - 1),
        },
        {
          label: 'Swap Clip Right',
          disabled: activeIdx < 0 || activeIdx >= project.scenes.length - 1,
          action: () =>
            activeIdx >= 0 &&
            activeIdx < project.scenes.length - 1 &&
            reorderScenes(activeIdx, activeIdx + 1),
        },
        { type: 'divider' },
        { label: 'Command Palette...', shortcut: 'Ctrl+K', action: onOpenCommand },
      ],
      Timeline: [
        {
          label: 'Add New Scene Clip (V1)',
          action: () => {
            addScene();
            onNotify('Added new scene clip to V1.');
          },
        },
        {
          label: 'Add Cinematic Title (V2)',
          action: () => {
            addOverlayClip({
              name: 'Center Title',
              kind: 'title',
              startTimeSec: Math.round(playheadSec * 10) / 10,
              durationSec: 4,
              text: project.title.toUpperCase(),
              subtext: 'CREATOR X STUDIO',
              color: '#ffffff',
              bgColor: 'transparent',
              fontSize: 34,
              posX: 0,
              posY: 0,
              opacity: 100,
              compositeMode: 'normal',
            });
            setActivePage('edit');
            onNotify('Added Cinematic Title on V2 at playhead.');
          },
        },
        {
          label: 'Add Solid Color Generator (V2)',
          action: () => {
            addOverlayClip({
              name: 'Solid Color',
              kind: 'solid',
              startTimeSec: Math.round(playheadSec * 10) / 10,
              durationSec: 5,
              text: '',
              color: '#ffffff',
              bgColor: '#000000',
              fontSize: 24,
              posX: 0,
              posY: 0,
              opacity: 85,
              compositeMode: 'normal',
            });
            setActivePage('edit');
            onNotify('Added Solid Color Generator on V2.');
          },
        },
        { type: 'divider' },
        {
          label: 'Split Selected Clip',
          shortcut: 'Ctrl+\\',
          disabled: !activeScene || activeScene.durationSec < 1,
          action: () => {
            if (!activeScene) return;
            splitSceneAtOffset(activeScene.id, activeScene.durationSec / 2);
            onNotify(`Split "${activeScene.title}".`);
          },
        },
        {
          label: 'Set Cross Dissolve Transition',
          disabled: !activeScene,
          action: () => {
            if (!activeScene) return;
            updateScene(activeScene.id, { transition: 'crossfade' });
            onNotify('Applied Cross Dissolve transition.');
          },
        },
        { type: 'divider' },
        {
          label: 'Add Marker at Playhead',
          shortcut: 'M',
          action: () => {
            addMarker(playheadSec);
            onNotify(`Dropped marker at ${formatTimecode(playheadSec, project.fps)}.`);
          },
        },
        {
          label: 'Mark In',
          shortcut: 'I',
          action: () => {
            setMarkIn(playheadSec);
            onNotify(`Marked IN at ${formatTimecode(playheadSec, project.fps)}.`);
          },
        },
        {
          label: 'Mark Out',
          shortcut: 'O',
          action: () => {
            setMarkOut(playheadSec);
            onNotify(`Marked OUT at ${formatTimecode(playheadSec, project.fps)}.`);
          },
        },
        {
          label: 'Clear In / Out',
          shortcut: 'Alt+X',
          action: () => {
            clearInOut();
            onNotify('Cleared In/Out range.');
          },
        },
      ],
      View: [
        {
          label: 'Bypass Color Grade',
          shortcut: 'Ctrl+D',
          checked: Boolean(project.colorGrade.bypass),
          action: () => updateColorGrade({ bypass: !project.colorGrade.bypass }),
        },
        { type: 'divider' },
        {
          label: 'Safe Area Guides (Action/Title Safe)',
          checked: uiPreferences.showSafeAreaGuides,
          action: () =>
            updateUIPreferences({ showSafeAreaGuides: !uiPreferences.showSafeAreaGuides }),
        },
        {
          label: 'Use Gray Background in Viewers',
          checked: uiPreferences.grayViewerBackground,
          action: () =>
            updateUIPreferences({ grayViewerBackground: !uiPreferences.grayViewerBackground }),
        },
        {
          label: 'Show Subtitle Regions',
          checked: uiPreferences.showSubtitleRegions,
          action: () =>
            updateUIPreferences({ showSubtitleRegions: !uiPreferences.showSubtitleRegions }),
        },
        { type: 'divider' },
        {
          label: 'Jump Playhead to Start',
          action: () => setPlayheadSec(0),
        },
        {
          label: 'Jump Playhead to End',
          action: () => setPlayheadSec(totalSec),
        },
      ],
      Color: [
        {
          label: 'Auto Color Balance',
          shortcut: 'Alt+Shift+C',
          action: () => {
            autoColorBalance();
            onNotify('Applied Auto Color Balance (Film Kodak 2383).');
          },
        },
        {
          label: 'Grab Still to Gallery',
          action: () => {
            addColorStill(
              `Still ${(project.colorStills?.length ?? 0) + 1} (${project.colorGrade.preset})`,
              activeScene?.startFrame.upscaledUrl || activeScene?.startFrame.imageUrl
            );
            onNotify('Saved Color Still to Gallery & Asset Library.');
          },
        },
        {
          label: 'Bypass Color Grade',
          shortcut: 'Ctrl+D',
          checked: Boolean(project.colorGrade.bypass),
          action: () => updateColorGrade({ bypass: !project.colorGrade.bypass }),
        },
        {
          label: 'Reset Grade to Neutral',
          action: () => {
            resetColorGrade();
            onNotify('Reset Color Grade to Neutral.');
          },
        },
        { type: 'divider' },
        {
          label: 'LUT: Teal & Orange',
          action: () => {
            updateColorGrade({
              preset: 'Teal & Orange',
              exposure: 4,
              contrast: 18,
              saturation: 14,
              temperature: 14,
              tint: -8,
              vignette: 20,
              bypass: false,
            });
            onNotify('Applied Teal & Orange LUT.');
          },
        },
        {
          label: 'LUT: Cyberpunk Neon',
          action: () => {
            updateColorGrade({
              preset: 'Cyberpunk Neon',
              exposure: 3,
              contrast: 24,
              saturation: 32,
              temperature: -18,
              tint: 18,
              vignette: 28,
              bypass: false,
            });
            onNotify('Applied Cyberpunk Neon LUT.');
          },
        },
        {
          label: 'LUT: Noir B&W',
          action: () => {
            updateColorGrade({
              preset: 'Noir B&W',
              exposure: 0,
              contrast: 32,
              saturation: -100,
              temperature: 0,
              tint: 0,
              vignette: 35,
              bypass: false,
            });
            onNotify('Applied Noir B&W LUT.');
          },
        },
      ],
      Fairlight: [
        {
          label: 'Add Voiceover Track',
          action: () => {
            addAudioClip({
              name: `VO — Track ${project.audioClips.length + 1}`,
              type: 'voiceover',
              promptOrText: activeScene?.voiceoverText || 'New narration line',
              startTimeSec: Math.round(playheadSec),
              durationSec: 5,
              volume: 90,
              muted: false,
              solo: false,
            });
            setActivePage('audio');
            onNotify('Added Voiceover track.');
          },
        },
        {
          label: 'Add AI Music Score Track',
          action: () => {
            addAudioClip({
              name: `Music — ${project.genre}`,
              type: 'music',
              promptOrText: `Cinematic ${project.genre} score`,
              startTimeSec: 0,
              durationSec: totalSec,
              volume: 68,
              muted: false,
              solo: false,
            });
            setActivePage('audio');
            onNotify('Added Music track.');
          },
        },
        {
          label: 'Add Monsoon Rain SFX',
          action: () => {
            addAudioClip({
              name: 'SFX — Monsoon Rain Bed',
              type: 'sfx',
              promptOrText: 'Heavy monsoon rain ambience',
              startTimeSec: 0,
              durationSec: totalSec,
              volume: 60,
              muted: false,
              solo: false,
            });
            setActivePage('audio');
            onNotify('Added Rain SFX track.');
          },
        },
        { type: 'divider' },
        { label: 'Open Fairlight Console', shortcut: 'Alt+8', action: () => setActivePage('audio') },
      ],
      Workspace: [
        {
          label: 'Asset Library / Media Pool',
          shortcut: 'Ctrl+B',
          checked: assetLibOpen,
          action: onToggleAssetLib,
        },
        {
          label: 'AI Director History Panel',
          shortcut: 'Ctrl+J',
          checked: aiChatOpen,
          action: onToggleAiChat,
        },
        {
          label: 'Always-On AI Chat Bar',
          checked: uiPreferences.alwaysShowAiBar,
          action: () =>
            updateUIPreferences({ alwaysShowAiBar: !uiPreferences.alwaysShowAiBar }),
        },
        { type: 'divider' },
        { label: '1. Brainstorm', shortcut: 'Alt+1', action: () => setActivePage('brainstorm') },
        { label: '2. Storyboard', shortcut: 'Alt+2', action: () => setActivePage('storyboard') },
        { label: '3. Characters', shortcut: 'Alt+3', action: () => setActivePage('characters') },
        { label: '4. Images', shortcut: 'Alt+4', action: () => setActivePage('images') },
        { label: '5. Video', shortcut: 'Alt+5', action: () => setActivePage('video') },
        { label: '6. Edit', shortcut: 'Alt+6', action: () => setActivePage('edit') },
        { label: '7. Color', shortcut: 'Alt+7', action: () => setActivePage('color') },
        { label: '8. Fairlight', shortcut: 'Alt+8', action: () => setActivePage('audio') },
        { label: '9. Deliver', shortcut: 'Alt+9', action: () => setActivePage('deliver') },
        { type: 'divider' },
        {
          label: 'Full Screen Window',
          action: () => {
            if (!document.fullscreenElement) {
              document.documentElement.requestFullscreen?.().catch(() => {});
            } else {
              document.exitFullscreen?.().catch(() => {});
            }
          },
        },
        {
          label: 'Reset UI Layout',
          action: () => {
            onResetLayout();
            onNotify('Reset studio layout to defaults.');
          },
        },
      ],
      Help: [
        {
          label: 'Keyboard Shortcuts Reference...',
          shortcut: 'Ctrl+Alt+K',
          action: () => onOpenPreferences('user', 'shortcuts'),
        },
        {
          label: 'Local AI Engine Setup (Ollama / ComfyUI / Upscayl)',
          action: () => onOpenPreferences('system', 'hardware'),
        },
        { type: 'divider' },
        {
          label: 'About Creator X Studio',
          action: () =>
            onNotify('Creator X Studio — DaVinci Resolve 21-style AI Production Suite.'),
        },
      ],
    }),
    [
      project,
      activeScene,
      activeIdx,
      playheadSec,
      totalSec,
      past.length,
      future.length,
      uiPreferences,
      assetLibOpen,
      aiChatOpen,
    ]
  );

  const allSearchable = useMemo(() => {
    const out: { menu: string; label: string; shortcut?: string; action: () => void }[] = [];
    for (const [menu, items] of Object.entries(menus)) {
      for (const item of items) {
        if (item.label && item.action && !item.disabled) {
          out.push({ menu, label: item.label, shortcut: item.shortcut, action: item.action });
        }
      }
    }
    return out;
  }, [menus]);

  const helpMatches = helpQuery.trim()
    ? allSearchable
        .filter((x) => `${x.menu} ${x.label}`.toLowerCase().includes(helpQuery.toLowerCase()))
        .slice(0, 8)
    : [];

  return (
    <>
      {/* SINGLE UNIFIED RESOLVE 21 HEADER BAR (Menu + Studio Tools + Timecode + Controls) */}
      <header
        ref={headerRef}
        className="h-10 resolve-panel-header px-2.5 flex items-center justify-between gap-2 shrink-0 select-none text-xs z-40"
      >
        {/* LEFT: Resolve Emblem + Interactive Menus + Assets Toggle + Undo/Redo */}
        <div className="flex items-center gap-0.5 min-w-0">
          {Object.keys(menus).map((menuName) => {
            const isOpen = openMenu === menuName;
            const isBrand = menuName === 'Creator X';
            return (
              <button
                key={menuName}
                onClick={(e) => {
                  if (isOpen) setOpenMenu(null);
                  else openMenuFromButton(menuName, e.currentTarget);
                }}
                onMouseEnter={(e) => {
                  if (openMenu && openMenu !== menuName) {
                    openMenuFromButton(menuName, e.currentTarget);
                  }
                }}
                className={`px-2 py-1 rounded-xs flex items-center gap-1.5 text-[11px] transition-colors cursor-pointer shrink-0 ${
                  isOpen
                    ? 'bg-[#363a48] text-white'
                    : isBrand
                      ? 'text-zinc-100 font-bold hover:bg-white/[0.06]'
                      : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
                } ${!isBrand && menuName !== 'File' && menuName !== 'Edit' && menuName !== 'Help' ? 'hidden md:inline-flex' : ''}`}
              >
                {isBrand && (
                  <span className="relative flex items-center justify-center w-3.5 h-3.5 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 absolute top-0 left-1" />
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 absolute bottom-0 left-0" />
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 absolute bottom-0 right-0" />
                  </span>
                )}
                <span>{menuName}</span>
              </button>
            );
          })}

          <span className="h-4 w-px bg-[#333745] mx-1.5 shrink-0" />

          <button
            onClick={onToggleAssetLib}
            className={`btn-studio btn-pill px-2.5 py-1 text-[11px] shrink-0 ${
              assetLibOpen ? 'btn-primary' : 'btn-secondary'
            }`}
            title="Toggle Global Asset Library (Ctrl+B)"
          >
            <FolderKanban className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Assets</span>
          </button>

          <button
            onClick={undo}
            disabled={past.length === 0}
            className="btn-studio btn-ghost p-1 shrink-0"
            title={`Undo (Ctrl+Z) — ${past.length}`}
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={redo}
            disabled={future.length === 0}
            className="btn-studio btn-ghost p-1 shrink-0"
            title={`Redo (Ctrl+Y) — ${future.length}`}
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* CENTER: Editable Project Name + Live Synced Timecode */}
        <div className="hidden lg:flex items-center gap-2.5 min-w-0">
          <input
            value={project.title}
            onChange={(e) => updateProjectMeta({ title: e.target.value })}
            className="bg-transparent text-xs font-semibold text-zinc-100 focus:outline-none focus:bg-[#111216] px-2 py-0.5 rounded border border-transparent focus:border-[#e5484d]/60 w-40 2xl:w-52 truncate text-center"
            title="Click to rename project"
          />
          <div className="flex items-center gap-2 bg-[#111217] border border-[#2f3340] rounded-full px-3 py-0.5 shadow-inner shrink-0">
            <span className="resolve-timecode text-[11px] font-semibold text-[#f25f64]">
              {formatTimecode(playheadSec, project.fps)}
            </span>
            <span className="h-2.5 w-px bg-[#2f3340]" />
            <span className="text-[10px] text-zinc-400">
              {project.aspectRatio} • {project.fps}p
            </span>
          </div>
        </div>

        {/* RIGHT: Engine Mode + AI History + Ctrl+K + Bridge + Import/Export */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="hidden 2xl:flex items-center bg-[#111217] border border-[#2e323f] rounded-full p-0.5 text-[10px]">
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
                className={`btn-studio btn-pill px-2 py-0.5 text-[10px] ${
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
            className="hidden md:inline-flex btn-studio btn-secondary btn-pill px-2 py-1 text-[10px]"
            title="Command Palette (Ctrl+K)"
          >
            <Command className="w-3 h-3 text-zinc-400" />
            <span>Ctrl+K</span>
          </button>

          <button
            onClick={() => setSettingsOpen(true)}
            className={`btn-studio btn-pill p-1.5 ${
              localBridgeOnline
                ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
                : 'btn-secondary !text-zinc-400'
            }`}
            title="Local AI Bridge & System Preferences (Ctrl+,)"
          >
            {localBridgeOnline ? (
              <Wifi className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-zinc-500" />
            )}
          </button>

          <input ref={fileRef} type="file" accept=".json" onChange={handleImportFile} className="hidden" />
          <button
            onClick={() => fileRef.current?.click()}
            className="btn-studio btn-ghost p-1"
            title="Import Project JSON"
          >
            <Upload className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => exportFullProjectJson(project)}
            className="btn-studio btn-ghost p-1"
            title="Export Project JSON (Ctrl+E)"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* FIXED NON-CLIPPING DROPDOWN MENU PORTAL LAYER */}
      {openMenu && menus[openMenu] && (
        <div
          ref={dropdownRef}
          style={{ left: `${menuPos.left}px`, top: `${menuPos.top}px` }}
          className="fixed min-w-[248px] max-h-[82vh] overflow-y-auto resolve-menu-dropdown rounded-sm py-1 z-[100] select-none"
        >
          {openMenu === 'Help' && (
            <div className="px-2 pb-1.5 mb-1 border-b border-[#363946]">
              <div className="relative">
                <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  autoFocus
                  value={helpQuery}
                  onChange={(e) => setHelpQuery(e.target.value)}
                  placeholder="Search any command..."
                  className="w-full bg-[#15161b] border border-[#e5484d] rounded-xs pl-6 pr-2 py-1 text-[11px] text-zinc-100 focus:outline-none"
                />
              </div>
              {helpMatches.length > 0 && (
                <div className="mt-1 space-y-0.5">
                  {helpMatches.map((m) => (
                    <button
                      key={`${m.menu}-${m.label}`}
                      onClick={() => {
                        m.action();
                        setOpenMenu(null);
                      }}
                      className="w-full px-2 py-1 text-left text-[11px] hover:bg-[#373b4a] text-zinc-100 flex items-center justify-between rounded-xs cursor-pointer"
                    >
                      <span className="truncate">
                        <span className="text-zinc-500 mr-1">{m.menu} ›</span>
                        {m.label}
                      </span>
                      {m.shortcut && (
                        <span className="text-[10px] text-zinc-400 font-mono ml-2">
                          {m.shortcut}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {menus[openMenu].map((entry, i) => {
            if (entry.type === 'divider') {
              return <div key={i} className="my-1 border-t border-[#363946]" />;
            }
            return (
              <button
                key={entry.label}
                disabled={entry.disabled}
                onClick={() => {
                  entry.action?.();
                  setOpenMenu(null);
                }}
                className="w-full px-3 py-1.5 text-left text-[11px] flex items-center justify-between gap-4 hover:bg-[#373b4a] disabled:opacity-35 disabled:hover:bg-transparent text-zinc-200 hover:text-white cursor-pointer"
              >
                <span className="flex items-center gap-2 truncate">
                  <span className="w-3 flex items-center justify-center shrink-0">
                    {entry.checked && <Check className="w-3 h-3 text-zinc-100" />}
                  </span>
                  <span className="truncate">{entry.label}</span>
                </span>
                {entry.shortcut && (
                  <span className="text-[10px] text-zinc-500 font-mono shrink-0">
                    {entry.shortcut}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}
