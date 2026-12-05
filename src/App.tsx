import { useEffect, useState } from 'react';
import { MenuBar } from './components/layout/MenuBar';
import { TopBar } from './components/layout/TopBar';
import { BottomDock } from './components/layout/BottomDock';
import { SettingsModal } from './components/layout/SettingsModal';
import { ProjectSettingsModal } from './components/layout/ProjectSettingsModal';
import { ProjectManagerModal } from './components/layout/ProjectManagerModal';
import { CommandPaletteModal } from './components/layout/CommandPaletteModal';
import { AICopilotDrawer } from './components/layout/AICopilotDrawer';
import { AIChatBar } from './components/layout/AIChatBar';
import { AssetLibraryBar } from './components/layout/AssetLibraryBar';
import { ResizeHandle } from './components/ui/ResizeHandle';
import { useStudioStore } from './store/useStudioStore';
import { checkLocalBridge } from './services/aiEngine';
import { exportFullProjectJson } from './utils/exporters';
import type { StudioPageId } from './types/studio';
import { BrainstormPage } from './pages/BrainstormPage';
import { StoryboardPage } from './pages/StoryboardPage';
import { CharacterPage } from './pages/CharacterPage';
import { ImageStudioPage } from './pages/ImageStudioPage';
import { VideoStudioPage } from './pages/VideoStudioPage';
import { EditPage } from './pages/EditPage';
import { ColorPage } from './pages/ColorPage';
import { AudioPage } from './pages/AudioPage';
import { DeliverPage } from './pages/DeliverPage';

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
    engineSettings,
    uiPreferences,
    setSettingsOpen,
    setLocalBridgeOnline,
    undo,
    redo,
    autoColorBalance,
  } = useStudioStore();

  const [projectsOpen, setProjectsOpen] = useState(!uiPreferences.reloadLastProjectOnStartup);
  const [projectSettingsOpen, setProjectSettingsOpen] = useState(false);
  const [prefTab, setPrefTab] = useState<'system' | 'user'>('system');
  const [prefSection, setPrefSection] = useState<string | undefined>(undefined);
  const [commandOpen, setCommandOpen] = useState(false);
  const [aiChatOpen, setAiChatOpen] = useState(false);
  const [assetLibOpen, setAssetLibOpen] = useState(true);
  const [assetLibWidth, setAssetLibWidth] = useState(250);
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
    setAssetLibOpen(true);
    setAssetLibWidth(250);
    setAiDrawerWidth(340);
  };

  useEffect(() => {
    let active = true;
    checkLocalBridge(engineSettings).then((res) => {
      if (active) setLocalBridgeOnline(res.online);
    });
    return () => {
      active = false;
    };
  }, [engineSettings.localBridgeUrl, setLocalBridgeOnline]);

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
      if (mod && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        exportFullProjectJson(project);
        notify('Exported project JSON backup.');
        return;
      }
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
        return;
      }
      if (mod && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setAiChatOpen((v) => !v);
        return;
      }
      if (mod && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setAssetLibOpen((v) => !v);
        return;
      }
      if (!isTyping && e.shiftKey && !mod && !e.altKey && (e.key === '0' || e.key === ')')) {
        e.preventDefault();
        setProjectsOpen(true);
        return;
      }
      if (!isTyping && e.shiftKey && !mod && !e.altKey && (e.key === '9' || e.key === '(')) {
        e.preventDefault();
        setProjectSettingsOpen(true);
        return;
      }
      if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        autoColorBalance();
        notify('Applied Auto Color Balance (Film Kodak 2383).');
        return;
      }
      if (mod && !isTyping && e.key.toLowerCase() === 'z' && !e.shiftKey) {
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
    <div className="h-screen w-screen flex flex-col studio-canvas text-zinc-100 overflow-hidden relative">
      {/* Authentic DaVinci Resolve 21 Top Desktop Menu Bar */}
      <MenuBar
        assetLibOpen={assetLibOpen}
        aiChatOpen={aiChatOpen}
        onToggleAssetLib={() => setAssetLibOpen((v) => !v)}
        onToggleAiChat={() => setAiChatOpen((v) => !v)}
        onOpenProjects={() => setProjectsOpen(true)}
        onOpenProjectSettings={() => setProjectSettingsOpen(true)}
        onOpenPreferences={openPreferences}
        onOpenCommand={() => setCommandOpen(true)}
        onResetLayout={resetLayout}
        onNotify={notify}
      />

      {/* Quick Studio Bar */}
      <TopBar
        onOpenCommand={() => setCommandOpen(true)}
        aiChatOpen={aiChatOpen}
        onToggleAiChat={() => setAiChatOpen((v) => !v)}
        assetLibOpen={assetLibOpen}
        onToggleAssetLib={() => setAssetLibOpen((v) => !v)}
      />

      {/* Global 3-Zone Studio Shell: Resizable Asset Library | Active Page | Resizable AI History */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {assetLibOpen && (
          <>
            <AssetLibraryBar
              open={assetLibOpen}
              width={assetLibWidth}
              onClose={() => setAssetLibOpen(false)}
            />
            <ResizeHandle
              direction="horizontal"
              onDelta={(dx) =>
                setAssetLibWidth((w) => Math.max(210, Math.min(440, w + dx)))
              }
              onReset={() => setAssetLibWidth(250)}
            />
          </>
        )}

        <main className="flex-1 min-w-0 min-h-0 overflow-hidden">{renderPage()}</main>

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

      {/* Always-On Universal AI Chat Bar (toggleable in Workspace menu or Preferences) */}
      {uiPreferences.alwaysShowAiBar && (
        <AIChatBar
          drawerOpen={aiChatOpen}
          onToggleDrawer={() => setAiChatOpen((v) => !v)}
        />
      )}

      {/* Resolve 21 Bottom Workflow Dock */}
      <BottomDock onOpenProjects={() => setProjectsOpen(true)} />

      {/* Subtle Toast Banner */}
      {toastMsg && (
        <div className="fixed top-20 right-4 z-50 px-3.5 py-2 rounded-md resolve-menu-dropdown text-xs text-zinc-100 border-l-2 border-l-[#e5484d] shadow-2xl">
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
  );
}

export default App;
