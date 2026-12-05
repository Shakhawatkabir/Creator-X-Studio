import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Search } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import {
  exportAllPromptsTxt,
  exportFullProjectJson,
  exportIdeaAndStoryMarkdown,
  exportSubtitlesSrt,
} from '../../utils/exporters';

interface MenuEntry {
  type?: 'item' | 'divider';
  label?: string;
  shortcut?: string;
  checked?: boolean;
  disabled?: boolean;
  action?: () => void;
}

interface MenuBarProps {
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

export function MenuBar({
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
}: MenuBarProps) {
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
    duplicateScene,
    deleteScene,
    reorderScenes,
    updateColorGrade,
    resetColorGrade,
    autoColorBalance,
    addColorStill,
    addAudioClip,
    updateUIPreferences,
  } = useStudioStore();

  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [helpQuery, setHelpQuery] = useState('');
  const barRef = useRef<HTMLDivElement>(null);

  const activeIdx = project.scenes.findIndex((s) => s.id === selectedSceneId);
  const activeScene = project.scenes[activeIdx] ?? project.scenes[0];
  const totalSec = Math.max(1, project.scenes.reduce((a, s) => a + s.durationSec, 0));

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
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

  const menus: Record<string, MenuEntry[]> = useMemo(
    () => ({
      'Creator X Studio': [
        {
          label: 'About Creator X Studio',
          action: () =>
            onNotify('Creator X Studio v1.0 — DaVinci Resolve-style AI Production Suite (Web + Local)'),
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
          label: 'Export Project JSON...',
          shortcut: 'Ctrl+E',
          action: () => {
            exportFullProjectJson(project);
            onNotify('Exported project JSON backup.');
          },
        },
        {
          label: 'Export Story & Breakdown (.md)',
          action: () => exportIdeaAndStoryMarkdown(project),
        },
        {
          label: 'Export All AI Prompts (.txt)',
          action: () => exportAllPromptsTxt(project),
        },
        {
          label: 'Export Subtitles (.srt)',
          action: () => exportSubtitlesSrt(project),
        },
        { type: 'divider' },
        {
          label: 'Quick Export / Deliver...',
          action: () => setActivePage('deliver'),
        },
        { type: 'divider' },
        {
          label: 'Project Manager...',
          shortcut: 'Shift+0',
          action: onOpenProjects,
        },
        {
          label: 'Project Settings...',
          shortcut: 'Shift+9',
          action: onOpenProjectSettings,
        },
        {
          label: 'Project Notes...',
          action: onOpenProjectSettings,
        },
        { type: 'divider' },
        {
          label: 'Setup AI Assistants & Local Bridge...',
          action: () => onOpenPreferences('system', 'hardware'),
        },
      ],
      Edit: [
        { label: 'Undo', shortcut: 'Ctrl+Z', disabled: past.length === 0, action: undo },
        {
          label: 'Redo',
          shortcut: 'Ctrl+Shift+Z',
          disabled: future.length === 0,
          action: redo,
        },
        { type: 'divider' },
        {
          label: 'Duplicate Selected Clip',
          disabled: !activeScene,
          action: () => activeScene && duplicateScene(activeScene.id),
        },
        {
          label: 'Delete Selected Clip',
          shortcut: 'Backspace',
          disabled: !activeScene || project.scenes.length <= 1,
          action: () => activeScene && deleteScene(activeScene.id),
        },
        { type: 'divider' },
        {
          label: 'Swap Clip Towards Left',
          disabled: activeIdx <= 0,
          action: () => activeIdx > 0 && reorderScenes(activeIdx, activeIdx - 1),
        },
        {
          label: 'Swap Clip Towards Right',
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
        { label: 'Add New Scene Clip', action: () => addScene() },
        {
          label: 'Split Selected Clip',
          shortcut: 'B',
          disabled: !activeScene || activeScene.durationSec < 2,
          action: () => {
            if (!activeScene || activeScene.durationSec < 2) return;
            updateScene(activeScene.id, {
              durationSec: Math.max(1, Math.floor(activeScene.durationSec / 2)),
            });
            duplicateScene(activeScene.id);
          },
        },
        {
          label: 'Add Cross Dissolve Transition',
          shortcut: 'Ctrl+T',
          disabled: !activeScene,
          action: () => activeScene && updateScene(activeScene.id, { transition: 'crossfade' }),
        },
        { type: 'divider' },
        { label: 'Add Marker at Playhead', shortcut: 'M', action: () => addMarker(playheadSec) },
        { label: 'Mark In', shortcut: 'I', action: () => setMarkIn(playheadSec) },
        { label: 'Mark Out', shortcut: 'O', action: () => setMarkOut(playheadSec) },
        { label: 'Clear In / Out', shortcut: 'Alt+X', action: clearInOut },
        { type: 'divider' },
        {
          label: 'AI Auto-Build Flow Pipeline...',
          action: () => setActivePage('brainstorm'),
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
          label: 'Safe Area Guides (Title / Action Safe)',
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
      ],
      Playback: [
        { label: 'Jump to Timeline Start', action: () => setPlayheadSec(0) },
        {
          label: 'Step Reverse 1s',
          shortcut: 'J',
          action: () => setPlayheadSec(Math.max(0, playheadSec - 1)),
        },
        {
          label: 'Step Forward 1s',
          shortcut: 'L',
          action: () => setPlayheadSec(Math.min(totalSec, playheadSec + 1)),
        },
        { label: 'Jump to Timeline End', action: () => setPlayheadSec(totalSec) },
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
        { label: 'Reset Grade to Neutral', action: resetColorGrade },
        { type: 'divider' },
        {
          label: 'LUT: Teal & Orange',
          action: () =>
            updateColorGrade({
              preset: 'Teal & Orange',
              exposure: 4,
              contrast: 18,
              saturation: 14,
              temperature: 14,
              tint: -8,
              vignette: 20,
              bypass: false,
            }),
        },
        {
          label: 'LUT: Cyberpunk Neon',
          action: () =>
            updateColorGrade({
              preset: 'Cyberpunk Neon',
              exposure: 3,
              contrast: 24,
              saturation: 32,
              temperature: -18,
              tint: 18,
              vignette: 28,
              bypass: false,
            }),
        },
        {
          label: 'LUT: Noir B&W',
          action: () =>
            updateColorGrade({
              preset: 'Noir B&W',
              exposure: 0,
              contrast: 32,
              saturation: -100,
              temperature: 0,
              tint: 0,
              vignette: 35,
              bypass: false,
            }),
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
              startTimeSec: playheadSec,
              durationSec: 5,
              volume: 90,
              muted: false,
              solo: false,
            });
            setActivePage('audio');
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
            onNotify('Reset studio workspace layout to default sizes.');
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
            onNotify('Creator X Studio — AI Production Suite inspired by DaVinci Resolve Studio 21.'),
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

  // Flattened searchable commands for Resolve's Help → Search bar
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
    <div
      ref={barRef}
      className="h-7 bg-[#1a1b20] border-b border-[#2b2e38] px-2 flex items-center justify-between text-[11px] select-none shrink-0 z-40"
    >
      <div className="flex items-center gap-0.5 overflow-x-auto">
        {Object.keys(menus).map((menuName) => {
          const isOpen = openMenu === menuName;
          const isBrand = menuName === 'Creator X Studio';
          return (
            <div key={menuName} className="relative">
              <button
                onClick={() => {
                  setOpenMenu(isOpen ? null : menuName);
                  if (menuName === 'Help') setHelpQuery('');
                }}
                onMouseEnter={() => {
                  if (openMenu && openMenu !== menuName) setOpenMenu(menuName);
                }}
                className={`px-2 py-0.5 rounded-xs flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isOpen
                    ? 'bg-[#343744] text-white'
                    : isBrand
                      ? 'text-zinc-100 font-semibold hover:bg-white/[0.06]'
                      : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
                }`}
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

              {isOpen && (
                <div className="fixed sm:absolute left-0 top-full mt-0.5 min-w-[240px] resolve-menu-dropdown rounded-sm py-1 z-50">
                  {menuName === 'Help' && (
                    <div className="px-2 pb-1.5 mb-1 border-b border-[#343744]">
                      <div className="relative">
                        <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-zinc-400" />
                        <input
                          autoFocus
                          value={helpQuery}
                          onChange={(e) => setHelpQuery(e.target.value)}
                          placeholder="Search menu commands..."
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
                              className="w-full px-2 py-1 text-left text-[11px] hover:bg-[#353947] text-zinc-100 flex items-center justify-between rounded-xs cursor-pointer"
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

                  {menus[menuName].map((entry, i) => {
                    if (entry.type === 'divider') {
                      return <div key={i} className="my-1 border-t border-[#343744]" />;
                    }
                    return (
                      <button
                        key={entry.label}
                        disabled={entry.disabled}
                        onClick={() => {
                          entry.action?.();
                          setOpenMenu(null);
                        }}
                        className="w-full px-3 py-1 text-left text-[11px] flex items-center justify-between gap-4 hover:bg-[#343846] disabled:opacity-35 disabled:hover:bg-transparent text-zinc-200 hover:text-white cursor-pointer"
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
            </div>
          );
        })}
      </div>

      <span className="hidden lg:inline text-[10px] text-zinc-500 font-mono">
        {project.timelineResolution || '1920 x 1080 HD'} • {project.fps}p
      </span>
    </div>
  );
}
