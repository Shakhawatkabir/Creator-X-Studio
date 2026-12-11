import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Bot, Download, Loader2, RefreshCw, X } from 'lucide-react';
import { TopBar } from './components/layout/TopBar';
import { BottomDock } from './components/layout/BottomDock';
import { SettingsModal } from './components/layout/SettingsModal';
import { ProjectSettingsModal } from './components/layout/ProjectSettingsModal';
import { ProjectManagerModal } from './components/layout/ProjectManagerModal';
import { CommandPaletteModal } from './components/layout/CommandPaletteModal';
import { DesktopUpdaterBanner } from './components/layout/DesktopUpdaterBanner';
import { SplashScreen } from './components/layout/SplashScreen';
import { AgentControlCenterModal } from './components/workforce/AgentControlCenterModal';
import { AICopilotDrawer } from './components/layout/AICopilotDrawer';
import { SmartAssetVault } from './components/layout/SmartAssetVault';
import { AIChatBar } from './components/layout/AIChatBar';
import { ResizeHandle } from './components/ui/ResizeHandle';
import { HandoffBanner } from './components/ui/HandoffBanner';
import { GlobalSyncVersionBar } from './components/layout/GlobalSyncVersionBar';
import { StudioErrorBoundary } from './components/ui/ErrorBoundary';
import { useStudioStore } from './store/useStudioStore';
import { checkLocalBridge } from './services/aiEngine';
import { getMissingImportantSteps, isPreProdStage } from './services/approvalEngine';
import { exportDaVinciFcpxml, exportFullProjectJson } from './utils/exporters';
import { exportOrganizedProjectBundle } from './utils/projectBundle';
import { getMediaObjectUrl, persistImageSourceToVault } from './utils/mediaDb';
import type { StudioPageId } from './types/studio';

// Code-split each of the 9 Resolve pages for ultra-fast Vercel loads & zero chunk warnings
const BrainstormPage = lazy(() =>
  import('./pages/BrainstormPage').then((m) => ({ default: m.BrainstormPage }))
);
const StoryboardPage = lazy(() =>
  import('./pages/StoryboardPage').then((m) => ({ default: m.StoryboardPage }))
);
const CharacterPage = lazy(() =>
  import('./pages/CharacterPage').then((m) => ({ default: m.CharacterPage }))
);
const ImageStudioPage = lazy(() =>
  import('./pages/ImageStudioPage').then((m) => ({ default: m.ImageStudioPage }))
);
const VideoStudioPage = lazy(() =>
  import('./pages/VideoStudioPage').then((m) => ({ default: m.VideoStudioPage }))
);
const EditPage = lazy(() => import('./pages/EditPage').then((m) => ({ default: m.EditPage })));
const ColorPage = lazy(() => import('./pages/ColorPage').then((m) => ({ default: m.ColorPage })));
const AudioPage = lazy(() => import('./pages/AudioPage').then((m) => ({ default: m.AudioPage })));
const DeliverPage = lazy(() =>
  import('./pages/DeliverPage').then((m) => ({ default: m.DeliverPage }))
);

const PAGE_ORDER: StudioPageId[] = [
  'brainstorm',
  'characters',
  'storyboard',
  'images',
  'video',
  'edit',
  'color',
  'audio',
  'deliver',
];

export function App() {
  const {
    activePage,
    setActivePage,
    project,
    projects,
    selectedSceneId,
    setSelectedSceneId,
    switchProject,
    engineSettings,
    systemPreferences,
    uiPreferences,
    setSettingsOpen,
    setLocalBridgeOnline,
    saveState,
    saveError,
    retrySaveProject,
    dismissSaveError,
    updateCharacter,
    updateScene,
    undo,
    redo,
    autoColorBalance,
    hydrateProjectMediaUrls,
  } = useStudioStore();

  const [splashVisible, setSplashVisible] = useState(true);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(!uiPreferences.reloadLastProjectOnStartup);

  const handleSplashComplete = useCallback(() => {
    setSplashVisible(false);
    setProjectsOpen(true);
  }, []);
  const [projectSettingsOpen, setProjectSettingsOpen] = useState(false);
  const [prefTab, setPrefTab] = useState<'system' | 'user'>('system');
  const [prefSection, setPrefSection] = useState<string | undefined>(undefined);
  const [commandOpen, setCommandOpen] = useState(false);
  const [aiChatOpen, setAiChatOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : true
  );
  const [aiDrawerWidth, setAiDrawerWidth] = useState(332);
  const [vaultOpen, setVaultOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [vaultWidth, setVaultWidth] = useState(268);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const handleToggleAiPanel = () => {
    setAiChatOpen((v) => !v);
  };

  const notify = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 2800);
  };

  const openPreferences = (tab: 'system' | 'user' = 'system', section?: string) => {
    setPrefTab(tab);
    setPrefSection(section);
    setSettingsOpen(true);
  };

  const resetLayout = () => {
    setAiDrawerWidth(332);
    setVaultWidth(268);
  };

  // Auto-collapse global drawers when crossing below narrow viewport breakpoints
  useEffect(() => {
    let lastWidth = window.innerWidth;
    const onResize = () => {
      const nextWidth = window.innerWidth;
      if (lastWidth >= 1280 && nextWidth < 1280) {
        setAiChatOpen(false);
      }
      if (lastWidth >= 1024 && nextWidth < 1024) {
        setVaultOpen(false);
      }
      lastWidth = nextWidth;
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Project-scoped URL hash sync + browser Back/Forward deep-link support (Spec Section 2.1 & 2.7)
  useEffect(() => {
    const applyFromHash = () => {
      const raw = window.location.hash.replace(/^#/, '');
      if (!raw) return;
      const params = new URLSearchParams(raw);
      const pid = params.get('project');
      const pg = params.get('page') as StudioPageId | null;
      const sc = params.get('scene');
      if (pid && pid !== project.id && projects.some((p) => p.id === pid)) {
        switchProject(pid);
      }
      if (pg && PAGE_ORDER.includes(pg) && pg !== activePage) {
        setActivePage(pg);
      }
      if (sc && sc !== selectedSceneId) {
        setSelectedSceneId(sc);
      }
    };
    applyFromHash();
    window.addEventListener('hashchange', applyFromHash);
    return () => window.removeEventListener('hashchange', applyFromHash);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    params.set('project', project.id);
    params.set('page', activePage);
    if (selectedSceneId) params.set('scene', selectedSceneId);
    const nextHash = `#${params.toString()}`;
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, '', nextHash);
    }
    const pageNames: Record<StudioPageId, string> = {
      brainstorm: 'Idea',
      storyboard: 'Board',
      characters: 'Cast',
      images: 'Image',
      video: 'Video',
      edit: 'Edit',
      color: 'Color',
      audio: 'Audio',
      deliver: 'Export',
    };
    document.title = `${pageNames[activePage]} · ${project.title} — Creator X Studio`;
  }, [project.id, project.title, activePage, selectedSceneId]);

  useEffect(() => {
    let active = true;
    const poll = () => {
      checkLocalBridge(engineSettings).then((res) => {
        if (active) setLocalBridgeOnline(res.online);
      });
    };
    poll();
    const intervalSec = systemPreferences?.bridgePollSec ?? 15;
    const timer = intervalSec > 0 ? window.setInterval(poll, intervalSec * 1000) : null;
    return () => {
      active = false;
      if (timer) window.clearInterval(timer);
    };
  }, [engineSettings.localBridgeUrl, systemPreferences?.bridgePollSec, setLocalBridgeOnline]);

  // Apply root UI Display Scale & Document Lang attribute dynamically from User Preferences
  useEffect(() => {
    const scalePct =
      uiPreferences.uiScale === 'compact'
        ? '93%'
        : uiPreferences.uiScale === 'comfortable'
          ? '106%'
          : '100%';
    document.documentElement.style.fontSize = scalePct;
    document.documentElement.lang =
      uiPreferences.language === 'Bengali' ? 'bn' : 'en';
  }, [uiPreferences.uiScale, uiPreferences.language]);

  // Real background Auto-Save Snapshot timer driven by System -> General + User -> Project Save and Load
  useEffect(() => {
    const mins = systemPreferences?.autoSaveIntervalMin ?? 3;
    if (!uiPreferences.liveSave || mins <= 0) return;
    const timer = window.setInterval(() => {
      retrySaveProject();
    }, mins * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [systemPreferences?.autoSaveIntervalMin, uiPreferences.liveSave, retrySaveProject]);

  // Automatically re-hydrate persistent IndexedDB Image/Video/Audio Blobs AND migrate any legacy Base64 data: URLs into IndexedDB
  useEffect(() => {
    let cancelled = false;
    const neededIds = new Set<string>();

    const collectFromProject = (proj: typeof project) => {
      for (const att of proj.ideaReferenceAttachments ?? []) {
        if (att.mediaId && !att.url) neededIds.add(att.mediaId);
      }
      for (const app of proj.sceneAppearances ?? []) {
        if (app.previewMediaId && !app.previewUrl) neededIds.add(app.previewMediaId);
      }
      for (const c of proj.characters) {
        if (c.referenceMediaId && !c.referenceImageUrl) neededIds.add(c.referenceMediaId);
        if (c.upscaledMediaId && !c.upscaledImageUrl) neededIds.add(c.upscaledMediaId);
        if (c.turnaround?.fullBodyMediaId && !c.turnaround.fullBody) {
          neededIds.add(c.turnaround.fullBodyMediaId);
        }
        if (c.turnaround?.frontMediaId && !c.turnaround.front) neededIds.add(c.turnaround.frontMediaId);
        if (c.turnaround?.sideMediaId && !c.turnaround.side) neededIds.add(c.turnaround.sideMediaId);
        if (c.turnaround?.threeQuarterMediaId && !c.turnaround.threeQuarter) {
          neededIds.add(c.turnaround.threeQuarterMediaId);
        }
        if (c.turnaround?.backMediaId && !c.turnaround.back) {
          neededIds.add(c.turnaround.backMediaId);
        }
        if (c.turnaround?.expressionsMediaId && !c.turnaround.expressions) {
          neededIds.add(c.turnaround.expressionsMediaId);
        }
        for (const rv of c.referenceVersions ?? []) {
          if (rv.mediaId && !rv.url) neededIds.add(rv.mediaId);
        }
        for (const ov of c.outfitVariants ?? []) {
          if (ov.mediaId && !ov.imageUrl) neededIds.add(ov.mediaId);
        }
      }
      for (const s of proj.scenes) {
        if (s.environmentRefMediaId && !s.environmentRefUrl) neededIds.add(s.environmentRefMediaId);
        if (s.startFrame.mediaId && !s.startFrame.imageUrl) neededIds.add(s.startFrame.mediaId);
        if (s.startFrame.upscaledMediaId && !s.startFrame.upscaledUrl) {
          neededIds.add(s.startFrame.upscaledMediaId);
        }
        if (s.endFrame.mediaId && !s.endFrame.imageUrl) neededIds.add(s.endFrame.mediaId);
        if (s.endFrame.upscaledMediaId && !s.endFrame.upscaledUrl) {
          neededIds.add(s.endFrame.upscaledMediaId);
        }
        for (const fv of s.frameVersions ?? []) {
          if (fv.mediaId && !fv.url) neededIds.add(fv.mediaId);
        }
        if (s.videoMediaId && !s.videoUrl) neededIds.add(s.videoMediaId);
        for (const vv of s.videoVersions ?? []) {
          if (vv.mediaId && !vv.url) neededIds.add(vv.mediaId);
        }
      }
      for (const st of proj.colorStills ?? []) {
        if (st.previewMediaId && !st.previewUrl) neededIds.add(st.previewMediaId);
      }
      for (const a of proj.audioClips) {
        if (a.audioMediaId && !a.audioUrl) neededIds.add(a.audioMediaId);
        for (const av of a.versions ?? []) {
          if (av.mediaId && !av.url) neededIds.add(av.mediaId);
        }
      }
      for (const m of proj.mediaLibrary ?? []) {
        if (m.mediaId && !m.url) neededIds.add(m.mediaId);
      }
      for (const ex of proj.exportHistory ?? []) {
        if (ex.mediaId && !ex.url) neededIds.add(ex.mediaId);
      }
    };

    collectFromProject(project);
    for (const p of projects) collectFromProject(p);

    if (neededIds.size > 0) {
      Promise.all(
        Array.from(neededIds).map(async (id) => [id, await getMediaObjectUrl(id)] as const)
      ).then((pairs) => {
        if (cancelled) return;
        const map: Record<string, string> = {};
        for (const [id, url] of pairs) {
          if (url) map[id] = url;
        }
        if (Object.keys(map).length > 0) hydrateProjectMediaUrls(map);
      });
    }

    // One-time automatic migration of any legacy in-memory `data:` Base64 images to IndexedDB
    void (async () => {
      for (const c of project.characters) {
        if (c.referenceImageUrl?.startsWith('data:') && !c.referenceMediaId) {
          const { mediaId, url } = await persistImageSourceToVault(c.referenceImageUrl, `${c.name}.png`);
          if (!cancelled && mediaId) {
            updateCharacter(c.id, { referenceImageUrl: url, referenceMediaId: mediaId });
          }
        }
        if (c.upscaledImageUrl?.startsWith('data:') && !c.upscaledMediaId) {
          const { mediaId, url } = await persistImageSourceToVault(c.upscaledImageUrl, `${c.name}-4x.png`);
          if (!cancelled && mediaId) {
            updateCharacter(c.id, { upscaledImageUrl: url, upscaledMediaId: mediaId });
          }
        }
      }
      for (const s of project.scenes) {
        if (s.startFrame.imageUrl?.startsWith('data:') && !s.startFrame.mediaId) {
          const { mediaId, url } = await persistImageSourceToVault(s.startFrame.imageUrl, `scene-${s.order}-start.png`);
          if (!cancelled && mediaId) {
            updateScene(s.id, {
              startFrame: { ...s.startFrame, imageUrl: url, mediaId },
            });
          }
        }
        if (s.endFrame.imageUrl?.startsWith('data:') && !s.endFrame.mediaId) {
          const { mediaId, url } = await persistImageSourceToVault(s.endFrame.imageUrl, `scene-${s.order}-end.png`);
          if (!cancelled && mediaId) {
            updateScene(s.id, {
              endFrame: { ...s.endFrame, imageUrl: url, mediaId },
            });
          }
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    project.id,
    project.characters.length,
    project.scenes.length,
    project.audioClips.length,
    hydrateProjectMediaUrls,
    updateCharacter,
    updateScene,
  ]);

  // Global Resolve 21 Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const tag = (e.target as HTMLElement)?.tagName;
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (mod && e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openPreferences('user', 'shortcuts');
        return;
      }
      if (mod && e.key === ',') {
        e.preventDefault();
        openPreferences('system');
        return;
      }
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        notify(`Saved "${project.title}" to Local Database.`);
        return;
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        exportDaVinciFcpxml(project);
        notify('Exported DaVinci Resolve Timeline (.fcpxml).');
        return;
      }
      if (mod && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        exportFullProjectJson(project);
        notify('Exported project JSON backup.');
        return;
      }
      if ((mod && e.key.toLowerCase() === 'k') || (mod && e.shiftKey && e.key === '?') || (mod && e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setCommandOpen((v) => !v);
        return;
      }
      if (mod && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setAiChatOpen((v) => !v);
        return;
      }
      if (!isTyping && e.shiftKey && !mod && !e.altKey) {
        if (e.key === '0' || e.key === ')') {
          e.preventDefault();
          setProjectsOpen(true);
          return;
        }
        if (e.key === '9' || e.key === '(') {
          e.preventDefault();
          setProjectSettingsOpen(true);
          return;
        }
        // Official DaVinci Resolve Keys.txt Workspace Primary Switching (Shift+4 Edit, Shift+6 Color, Shift+7 Fairlight, Shift+8 Deliver)
        if (e.code === 'Digit4') {
          e.preventDefault();
          setActivePage('edit');
          return;
        }
        if (e.code === 'Digit6') {
          e.preventDefault();
          setActivePage('color');
          return;
        }
        if (e.code === 'Digit7') {
          e.preventDefault();
          setActivePage('audio');
          return;
        }
        if (e.code === 'Digit8') {
          e.preventDefault();
          setActivePage('deliver');
          return;
        }
      }
      if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        autoColorBalance();
        notify('Applied Auto Color Balance (Film Kodak 2383).');
        return;
      }
      // DaVinci Resolve editUndo := Ctrl+Z | `
      if (!isTyping && ((mod && e.key.toLowerCase() === 'z' && !e.shiftKey) || (!mod && !e.shiftKey && !e.altKey && e.code === 'Backquote'))) {
        e.preventDefault();
        undo();
        return;
      }
      if (mod && !isTyping && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
        e.preventDefault();
        redo();
        return;
      }
      if (
        ((!isTyping && !mod && !e.shiftKey && !e.altKey) || (e.altKey && !e.shiftKey)) &&
        e.key >= '1' &&
        e.key <= '9'
      ) {
        const idx = Number(e.key) - 1;
        const target = PAGE_ORDER[idx];
        if (target) {
          e.preventDefault();
          if (isPreProdStage(target)) {
            const missing = getMissingImportantSteps(project, target);
            if (missing.length > 0) {
              notify(`Opened ${target.toUpperCase()} · Pending earlier step: ${missing[0].label}`);
            }
          }
          setActivePage(target);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setActivePage, undo, redo, project, autoColorBalance]);

  const renderPage = () => {
    switch (activePage) {
      case 'brainstorm':
        return <BrainstormPage />;
      case 'storyboard':
        return <StoryboardPage />;
      case 'characters':
        return <CharacterPage />;
      case 'images':
        return <ImageStudioPage />;
      case 'video':
        return <VideoStudioPage />;
      case 'edit':
        return <EditPage />;
      case 'color':
        return <ColorPage />;
      case 'audio':
        return <AudioPage />;
      case 'deliver':
        return <DeliverPage />;
    }
  };

  return (
    <StudioErrorBoundary>
      <div
        className={`h-screen w-screen flex flex-col studio-canvas text-zinc-100 overflow-hidden relative ${
          uiPreferences.showFocusIndicators ? 'cx-focus-indicators' : ''
        } ${uiPreferences.grayUiBackground ? 'cx-gray-ui' : ''}`}
        spellCheck={uiPreferences.autoSpellCheck}
      >
        <div className="app-aurora" aria-hidden="true" />

        <div className="relative z-10 flex flex-col flex-1 min-h-0">
          <TopBar
            aiChatOpen={aiChatOpen}
            onToggleAiChat={handleToggleAiPanel}
            onOpenProjects={() => setProjectsOpen(true)}
            onOpenProjectSettings={() => setProjectSettingsOpen(true)}
            onOpenPreferences={openPreferences}
            onOpenCommand={() => setCommandOpen(true)}
            onResetLayout={resetLayout}
            onOpenAbout={() => setAboutOpen(true)}
            onNotify={notify}
          />

          {saveState === 'error' && saveError && (
            <div
              role="alert"
              className="shrink-0 px-4 py-2 bg-[#F87171]/15 border-b border-[#F87171]/50 flex flex-wrap items-center justify-between gap-2 text-xs text-[#F4F4F5]"
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-[#F87171] shrink-0" />
                <span className="truncate">
                  <strong className="text-[#F87171]">Storage Save Error:</strong> {saveError}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={retrySaveProject}
                  className="h-8 px-3 rounded-md bg-[#1C1C20] hover:bg-[#25252B] border border-[#303036] text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  Retry Save
                </button>
                <button
                  type="button"
                  onClick={() => exportOrganizedProjectBundle(project)}
                  className="h-8 px-3 rounded-md bg-[#F04B5B] hover:bg-[#E63850] text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Export Backup
                </button>
                <button
                  type="button"
                  onClick={dismissSaveError}
                  aria-label="Dismiss storage error"
                  className="p-1.5 text-[#A1A1AA] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          <GlobalSyncVersionBar
            onOpenProjects={() => setProjectsOpen(true)}
            onOpenProjectSettings={() => setProjectSettingsOpen(true)}
          />

          <HandoffBanner />

          <div className="flex-1 min-h-0 flex overflow-hidden">
            <SmartAssetVault
              open={vaultOpen}
              width={vaultWidth}
              onToggle={() => setVaultOpen((v) => !v)}
            />
            {vaultOpen && (
              <ResizeHandle
                direction="horizontal"
                onDelta={(dx) =>
                  setVaultWidth((w) => Math.max(240, Math.min(340, w + dx)))
                }
                onReset={() => setVaultWidth(268)}
              />
            )}

            <main className="flex-1 min-w-0 min-h-0 overflow-hidden bg-[#101012]">
              <StudioErrorBoundary>
                <Suspense
                  fallback={
                    <div className="h-full w-full flex items-center justify-center gap-2 text-xs text-zinc-400">
                      <Loader2 className="w-4 h-4 animate-spin text-[#F04B5B]" />
                      <span>Loading workspace...</span>
                    </div>
                  }
                >
                  {renderPage()}
                </Suspense>
              </StudioErrorBoundary>
            </main>

            {aiChatOpen ? (
              <>
                <ResizeHandle
                  direction="horizontal"
                  onDelta={(dx) =>
                    setAiDrawerWidth((w) => Math.max(290, Math.min(440, w - dx)))
                  }
                  onReset={() => setAiDrawerWidth(332)}
                />
                <AICopilotDrawer
                  open={aiChatOpen}
                  width={aiDrawerWidth}
                  onClose={() => setAiChatOpen(false)}
                />
              </>
            ) : (
              <div className="shrink-0 w-10 bg-[#101012] border-l border-[#303036] flex flex-col items-center py-2.5 gap-2.5 select-none">
                <button
                  type="button"
                  onClick={() => setAiChatOpen(true)}
                  title="Expand AI Agent Panel (Ctrl+J)"
                  className="relative w-7 h-7 rounded-[6px] bg-[#151518] hover:bg-[#1C1C20] border border-[#303036] hover:border-[#F04B5B] flex items-center justify-center text-[#F4F4F5] cursor-pointer"
                >
                  <Bot className="w-3.5 h-3.5 text-[#F04B5B]" />
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#22C55E] border border-[#101012]" />
                </button>
                <span
                  className="text-[9.5px] font-mono uppercase tracking-widest text-[#71717A]"
                  style={{ writingMode: 'vertical-rl' }}
                >
                  AI Agent
                </span>
              </div>
            )}
          </div>

            {uiPreferences.alwaysShowAiBar && activePage !== 'brainstorm' && (
              <AIChatBar
                drawerOpen={aiChatOpen}
                onToggleDrawer={handleToggleAiPanel}
              />
            )}

            <BottomDock
              aiChatOpen={aiChatOpen}
              onToggleAiChat={handleToggleAiPanel}
              onOpenProjects={() => setProjectsOpen(true)}
              onOpenCommand={() => setCommandOpen(true)}
              onNotify={notify}
            />

            {toastMsg && (
              <div className="fixed top-14 right-4 z-[110] px-4 py-2 rounded-[8px] bg-[#151518] border border-[#303036] border-l-2 border-l-[#F04B5B] text-xs text-[#F4F4F5] shadow-xl">
                {toastMsg}
              </div>
            )}

          <SettingsModal initialTab={prefTab} initialSection={prefSection} />
          <ProjectSettingsModal
            open={projectSettingsOpen}
            onClose={() => setProjectSettingsOpen(false)}
          />
          <ProjectManagerModal
            open={projectsOpen}
            onClose={() => setProjectsOpen(false)}
            onOpenProjectSettings={() => setProjectSettingsOpen(true)}
          />
          <CommandPaletteModal
            open={commandOpen}
            onClose={() => setCommandOpen(false)}
            onOpenProjects={() => setProjectsOpen(true)}
          />
          <AgentControlCenterModal />
          <DesktopUpdaterBanner />
          {splashVisible && <SplashScreen onComplete={handleSplashComplete} />}
          {aboutOpen && <SplashScreen mode="about" onComplete={() => setAboutOpen(false)} />}
        </div>
      </div>
    </StudioErrorBoundary>
  );
}

export default App;
