import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Search } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { BrandWordmark } from '../ui/AppLogo';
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

export function formatTimecode(totalSeconds: number, fps: number): string {
  const hrs = Math.floor(totalSeconds / 3600) + 1;
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.floor(totalSeconds % 60);
  const frames = Math.floor((totalSeconds - Math.floor(totalSeconds)) * fps);
  return [hrs, mins, secs, frames].map((n) => String(n).padStart(2, '0')).join(':');
}

export interface TopBarProps {
  aiChatOpen: boolean;
  onToggleAiChat: () => void;
  onOpenProjects: () => void;
  onOpenProjectSettings: () => void;
  onOpenPreferences: (tab?: 'system' | 'user', section?: string) => void;
  onOpenCommand: () => void;
  onResetLayout: () => void;
  onOpenAbout: () => void;
  onNotify: (msg: string) => void;
}

export function TopBar({
  aiChatOpen,
  onToggleAiChat,
  onOpenProjects,
  onOpenProjectSettings,
  onOpenPreferences,
  onOpenCommand,
  onResetLayout,
  onOpenAbout,
  onNotify,
}: TopBarProps) {
  const {
    project,
    selectedSceneId,
    playheadSec,
    past,
    future,
    uiPreferences,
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
    updateUIPreferences,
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
          action: () => onOpenAbout(),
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
              color: '#FFFFFF',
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
              color: '#FFFFFF',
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
            onNotify('Saved Color Still to Gallery.');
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
        { label: '1. Idea (Blueprint)', shortcut: 'Alt+1', action: () => setActivePage('brainstorm') },
        { label: '2. Cast (Characters & Prep)', shortcut: 'Alt+2', action: () => setActivePage('characters') },
        { label: '3. Board (Storyboard)', shortcut: 'Alt+3', action: () => setActivePage('storyboard') },
        { label: '4. Image Studio', shortcut: 'Alt+4', action: () => setActivePage('images') },
        { label: '5. Video & Sound', shortcut: 'Alt+5', action: () => setActivePage('video') },
        { label: '6. Edit', shortcut: 'Alt+6', action: () => setActivePage('edit') },
        { label: '7. Color', shortcut: 'Alt+7', action: () => setActivePage('color') },
        { label: '8. Fairlight', shortcut: 'Alt+8', action: () => setActivePage('audio') },
        { label: '9. Deliver', shortcut: 'Alt+9', action: () => setActivePage('deliver') },
        { type: 'divider' },
        {
          label: 'Full Screen Window',
          action: () => {
            if (!document.fullscreenElement) {
              document.documentElement.requestFullscreen?.().catch(() => { });
            } else {
              document.exitFullscreen?.().catch(() => { });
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
        {
          label: 'Check for Updates...',
          action: () => {
            const desk = (
              window as unknown as {
                creatorXDesktop?: { checkForUpdates?: () => Promise<unknown> };
              }
            ).creatorXDesktop;
            if (desk?.checkForUpdates) {
              void desk.checkForUpdates();
              onNotify('Checking GitHub Releases for online updates...');
            } else {
              window.dispatchEvent(new CustomEvent('creatorx:check-updates'));
              onNotify('Checking GitHub Releases for updates...');
            }
          },
        },
        { type: 'divider' },
        {
          label: 'About Creator X Studio',
          action: () => onOpenAbout(),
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
      aiChatOpen,
      onOpenAbout,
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

  const isDesktopApp =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { creatorXDesktop?: { isDesktopApp?: boolean } }).creatorXDesktop?.isDesktopApp);

  return (
    <>
      {/* INTEGRATED TOP TITLE MENU BAR + REBALANCED STUDIO ACTION BAR */}
      <header ref={headerRef} className="shrink-0 select-none z-40">
        {/* Row 1: Integrated App Titlebar with All Top-Level Menus */}
        <div
          className={`h-8 bg-[#111216] border-b border-white/[0.07] px-2.5 flex items-center justify-between gap-2 app-drag-region ${
            isDesktopApp ? 'pr-[140px]' : ''
          }`}
        >
          <div className="flex items-center gap-0.5 min-w-0 app-no-drag">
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
                  className={`px-2 py-0.5 rounded flex items-center gap-1.5 text-[11px] transition-all cursor-pointer shrink-0 ${
                    isOpen
                      ? 'bg-white/[0.15] text-white ring-1 ring-white/25'
                      : isBrand
                        ? 'text-white font-semibold hover:bg-white/[0.08]'
                        : 'text-white/75 hover:bg-white/[0.08] hover:text-white'
                  } ${!isBrand && menuName !== 'File' && menuName !== 'Edit' && menuName !== 'Help' ? 'hidden md:inline-flex' : ''}`}
                >
                  {isBrand ? (
                    <BrandWordmark markSize={20} showStudio={false} />
                  ) : (
                    <span className="whitespace-nowrap">{menuName}</span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="hidden xl:block text-[11px] text-zinc-400 truncate pointer-events-none">
            {project.title} — Creator X Studio
          </div>

          <div className="w-4 shrink-0" />
        </div>
        <input ref={fileRef} type="file" accept=".json" onChange={handleImportFile} className="hidden" />
      </header>

      {/* FIXED NON-CLIPPING DROPDOWN MENU PORTAL LAYER */}
      {openMenu && menus[openMenu] && (
        <div
          ref={dropdownRef}
          style={{ left: `${menuPos.left}px`, top: `${menuPos.top}px` }}
          className="fixed min-w-[260px] max-h-[82vh] overflow-y-auto resolve-menu-dropdown rounded-lg py-1.5 z-[100] select-none"
        >
          {openMenu === 'Help' && (
            <div className="px-2.5 pb-2 mb-1.5 border-b border-white/10">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  autoFocus
                  value={helpQuery}
                  onChange={(e) => setHelpQuery(e.target.value)}
                  placeholder="Search any command..."
                  className="w-full bg-white/[0.06] border border-white/15 rounded-lg pl-8 pr-2.5 py-1.5 text-[11px] text-white placeholder:text-white/40 focus:outline-none focus:border-[#F04B5B]/70"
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
                      className="w-full px-2.5 py-1.5 text-left text-[11px] hover:bg-white/[0.09] text-zinc-100 flex items-center justify-between rounded-md cursor-pointer"
                    >
                      <span className="truncate">
                        <span className="text-zinc-400 mr-1">{m.menu} ›</span>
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
              return <div key={i} className="my-1 border-t border-white/10" />;
            }
            return (
              <button
                key={entry.label}
                disabled={entry.disabled}
                onClick={() => {
                  entry.action?.();
                  setOpenMenu(null);
                }}
                className="w-full px-3 py-1.5 text-left text-[11.5px] flex items-center justify-between gap-4 hover:bg-[#F04B5B]/15 disabled:opacity-35 disabled:hover:bg-transparent text-zinc-200 hover:text-white cursor-pointer"
              >
                <span className="flex items-center gap-2 truncate">
                  <span className="w-4 flex items-center justify-center shrink-0">
                    {entry.checked && <Check className="w-4 h-4 text-[#22C55E]" />}
                  </span>
                  <span className="truncate">{entry.label}</span>
                </span>
                {entry.shortcut && (
                  <span className="text-[10px] text-zinc-400 font-mono shrink-0">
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
