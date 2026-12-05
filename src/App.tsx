import { lazy, Suspense, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { TopBar } from './components/layout/TopBar';
import { BottomDock } from './components/layout/BottomDock';
import { SettingsModal } from './components/layout/SettingsModal';
import { ProjectSettingsModal } from './components/layout/ProjectSettingsModal';
import { ProjectManagerModal } from './components/layout/ProjectManagerModal';
import { CommandPaletteModal } from './components/layout/CommandPaletteModal';
import { AICopilotDrawer } from './components/layout/AICopilotDrawer';
import { AIChatBar } from './components/layout/AIChatBar';
import { ResizeHandle } from './components/ui/ResizeHandle';
import { HandoffBanner } from './components/ui/HandoffBanner';
import { StudioErrorBoundary } from './components/ui/ErrorBoundary';
import { useStudioStore } from './store/useStudioStore';
import { checkLocalBridge } from './services/aiEngine';
import { exportDaVinciFcpxml, exportFullProjectJson } from './utils/exporters';
import { getMediaObjectUrl } from './utils/mediaDb';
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
  'storyboard',
  'characters',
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
    uiPreferences,
    setSettingsOpen,
    setLocalBridgeOnline,
    undo,
    redo,
    autoColorBalance,
    hydrateProjectMediaUrls,
  } = useStudioStore();

  const [projectsOpen, setProjectsOpen] = useState(!uiPreferences.reloadLastProjectOnStartup);
  const [projectSettingsOpen, setProjectSettingsOpen] = useState(false);
  const [prefTab, setPrefTab] = useState<'system' | 'user'>('system');
  const [prefSection, setPrefSection] = useState<string | undefined>(undefined);
  const [commandOpen, setCommandOpen] = useState(false);
  const [aiChatOpen, setAiChatOpen] = useState(false);
  const [aiDrawerWidth, setAiDrawerWidth] = useState(340);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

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
    setAiDrawerWidth(340);
  };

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
    checkLocalBridge(engineSettings).then((res) => {
      if (active) setLocalBridgeOnline(res.online);
    });
    return () => {
      active = false;
    };
  }, [engineSettings.localBridgeUrl, setLocalBridgeOnline]);

  // Automatically re-hydrate persistent IndexedDB video/audio/image Blobs on boot & project switch
  useEffect(() => {
    let cancelled = false;
    const neededIds = new Set<string>();
    for (const s of project.scenes) {
      if (s.videoMediaId && !s.videoUrl) neededIds.add(s.videoMediaId);
    }
    for (const a of project.audioClips) {
      if (a.audioMediaId && !a.audioUrl) neededIds.add(a.audioMediaId);
    }
    for (const m of project.mediaLibrary ?? []) {
      if (m.mediaId && !m.url) neededIds.add(m.mediaId);
    }
    if (neededIds.size === 0) return;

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

    return () => {
      cancelled = true;
    };
  }, [project.id, project.scenes.length, project.audioClips.length, hydrateProjectMediaUrls]);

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
      if (e.altKey && !e.shiftKey && e.key >= '1' && e.key <= '9') {
        const idx = Number(e.key) - 1;
        if (PAGE_ORDER[idx]) {
          e.preventDefault();
          setActivePage(PAGE_ORDER[idx]);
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
      <div className="h-screen w-screen flex flex-col studio-canvas text-zinc-100 overflow-hidden relative">
        <TopBar
          aiChatOpen={aiChatOpen}
          onToggleAiChat={() => setAiChatOpen((v) => !v)}
          onOpenProjects={() => setProjectsOpen(true)}
          onOpenProjectSettings={() => setProjectSettingsOpen(true)}
          onOpenPreferences={openPreferences}
          onOpenCommand={() => setCommandOpen(true)}
          onResetLayout={resetLayout}
          onNotify={notify}
        />

        <HandoffBanner />

        <div className="flex-1 min-h-0 flex overflow-hidden">
          <main className="flex-1 min-w-0 min-h-0 overflow-hidden">
            <StudioErrorBoundary>
              <Suspense
                fallback={
                  <div className="h-full w-full flex items-center justify-center gap-2 text-xs text-zinc-400">
                    <Loader2 className="w-4 h-4 animate-spin text-[#e5484d]" />
                    <span>Loading workspace...</span>
                  </div>
                }
              >
                {renderPage()}
              </Suspense>
            </StudioErrorBoundary>
          </main>

          {aiChatOpen && (
            <>
              <ResizeHandle
                direction="horizontal"
                onDelta={(dx) =>
                  setAiDrawerWidth((w) => Math.max(270, Math.min(560, w - dx)))
                }
                onReset={() => setAiDrawerWidth(340)}
              />
              <AICopilotDrawer
                open={aiChatOpen}
                width={aiDrawerWidth}
                onClose={() => setAiChatOpen(false)}
              />
            </>
          )}
        </div>

        {uiPreferences.alwaysShowAiBar && (
          <AIChatBar
            drawerOpen={aiChatOpen}
            onToggleDrawer={() => setAiChatOpen((v) => !v)}
          />
        )}

        <BottomDock onOpenProjects={() => setProjectsOpen(true)} />

        {toastMsg && (
          <div className="fixed top-12 right-4 z-[110] px-3.5 py-2 rounded-md resolve-menu-dropdown text-xs text-zinc-100 border-l-2 border-l-[#e5484d] shadow-2xl">
            {toastMsg}
          </div>
        )}

        <SettingsModal initialTab={prefTab} initialSection={prefSection} />
        <ProjectSettingsModal
          open={projectSettingsOpen}
          onClose={() => setProjectSettingsOpen(false)}
        />
        <ProjectManagerModal open={projectsOpen} onClose={() => setProjectsOpen(false)} />
        <CommandPaletteModal
          open={commandOpen}
          onClose={() => setCommandOpen(false)}
          onOpenProjects={() => setProjectsOpen(true)}
        />
      </div>
    </StudioErrorBoundary>
  );
}

export default App;
