import { useEffect, useState } from 'react';
import { TopBar } from './components/layout/TopBar';
import { BottomDock } from './components/layout/BottomDock';
import { SettingsModal } from './components/layout/SettingsModal';
import { ProjectManagerModal } from './components/layout/ProjectManagerModal';
import { CommandPaletteModal } from './components/layout/CommandPaletteModal';
import { AICopilotDrawer } from './components/layout/AICopilotDrawer';
import { AIChatBar } from './components/layout/AIChatBar';
import { AssetLibraryBar } from './components/layout/AssetLibraryBar';
import { ResizeHandle } from './components/ui/ResizeHandle';
import { useStudioStore } from './store/useStudioStore';
import { checkLocalBridge } from './services/aiEngine';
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
  const { activePage, setActivePage, engineSettings, setLocalBridgeOnline, undo, redo } =
    useStudioStore();
  const [projectsOpen, setProjectsOpen] = useState(true);
  const [commandOpen, setCommandOpen] = useState(false);
  const [aiChatOpen, setAiChatOpen] = useState(false);
  const [assetLibOpen, setAssetLibOpen] = useState(true);
  const [assetLibWidth, setAssetLibWidth] = useState(250);
  const [aiDrawerWidth, setAiDrawerWidth] = useState(340);

  useEffect(() => {
    let active = true;
    checkLocalBridge(engineSettings).then((res) => {
      if (active) setLocalBridgeOnline(res.online);
    });
    return () => {
      active = false;
    };
  }, [engineSettings.localBridgeUrl, setLocalBridgeOnline]);

  // Global Resolve Keyboard Shortcuts: Ctrl+Z/Y (Undo/Redo), Ctrl+B (Assets), Ctrl+J (AI), Ctrl+K (Command), Alt+1..9 (Pages)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const tag = (e.target as HTMLElement)?.tagName;
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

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
      if (e.altKey && e.key >= '1' && e.key <= '9') {
        const idx = Number(e.key) - 1;
        if (PAGE_ORDER[idx]) {
          e.preventDefault();
          setActivePage(PAGE_ORDER[idx]);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setActivePage, undo, redo]);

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
    <div className="h-screen w-screen flex flex-col studio-canvas text-zinc-100 overflow-hidden">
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

      {/* Always-On Universal AI Chat Bar */}
      <AIChatBar
        drawerOpen={aiChatOpen}
        onToggleDrawer={() => setAiChatOpen((v) => !v)}
      />

      {/* Resolve 21 Bottom Workflow Dock */}
      <BottomDock onOpenProjects={() => setProjectsOpen(true)} />

      <SettingsModal />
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
