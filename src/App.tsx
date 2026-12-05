import { useEffect, useState } from 'react';
import { TopBar } from './components/layout/TopBar';
import { BottomDock } from './components/layout/BottomDock';
import { SettingsModal } from './components/layout/SettingsModal';
import { ProjectManagerModal } from './components/layout/ProjectManagerModal';
import { CommandPaletteModal } from './components/layout/CommandPaletteModal';
import { AICopilotDrawer } from './components/layout/AICopilotDrawer';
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
  const { activePage, setActivePage, engineSettings, setLocalBridgeOnline } = useStudioStore();
  const [projectsOpen, setProjectsOpen] = useState(true);
  const [commandOpen, setCommandOpen] = useState(false);
  const [aiChatOpen, setAiChatOpen] = useState(false);

  useEffect(() => {
    let active = true;
    checkLocalBridge(engineSettings).then((res) => {
      if (active) setLocalBridgeOnline(res.online);
    });
    return () => {
      active = false;
    };
  }, [engineSettings.localBridgeUrl, setLocalBridgeOnline]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setAiChatOpen((v) => !v);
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
  }, [setActivePage]);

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
      />
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <main className="flex-1 min-w-0 min-h-0 overflow-hidden">{renderPage()}</main>
        <AICopilotDrawer open={aiChatOpen} onClose={() => setAiChatOpen(false)} />
      </div>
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
