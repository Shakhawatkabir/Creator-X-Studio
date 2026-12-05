import {
  Clapperboard,
  FolderKanban,
  Image,
  LayoutGrid,
  MessageSquareText,
  Music,
  Palette,
  Rocket,
  Scissors,
  Settings,
  Users,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import type { StudioPageId } from '../../types/studio';

const DOCK_PAGES: {
  id: StudioPageId;
  step: number;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'brainstorm', step: 1, label: 'Brainstorm', icon: MessageSquareText },
  { id: 'storyboard', step: 2, label: 'Storyboard', icon: LayoutGrid },
  { id: 'characters', step: 3, label: 'Characters', icon: Users },
  { id: 'images', step: 4, label: 'Images', icon: Image },
  { id: 'video', step: 5, label: 'Video', icon: Clapperboard },
  { id: 'edit', step: 6, label: 'Edit', icon: Scissors },
  { id: 'color', step: 7, label: 'Color', icon: Palette },
  { id: 'audio', step: 8, label: 'Fairlight', icon: Music },
  { id: 'deliver', step: 9, label: 'Deliver', icon: Rocket },
];

export function BottomDock({ onOpenProjects }: { onOpenProjects: () => void }) {
  const { activePage, setActivePage, setSettingsOpen, project } = useStudioStore();

  const readyFrames = project.scenes.reduce(
    (acc, s) => acc + (s.startFrame.imageUrl ? 1 : 0) + (s.endFrame.imageUrl ? 1 : 0),
    0
  );

  const getCount = (id: StudioPageId): string | null => {
    switch (id) {
      case 'storyboard':
        return `${project.scenes.length}`;
      case 'characters':
        return `${project.characters.length}`;
      case 'images':
        return `${readyFrames}/${project.scenes.length * 2}`;
      case 'audio':
        return `${project.audioClips.length}`;
      default:
        return null;
    }
  };

  return (
    <footer className="h-12 bg-[#16171b] border-t border-[#2a2d36] px-2.5 flex items-center justify-between shrink-0 select-none">
      {/* Far Left: DaVinci Resolve-style Project Manager Home Button */}
      <button
        onClick={onOpenProjects}
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded hover:bg-[#24262e] text-zinc-400 hover:text-zinc-100 text-[11px] transition-colors cursor-pointer"
        title="Project Manager (Home)"
      >
        <FolderKanban className="w-4 h-4 text-zinc-300" />
        <span className="hidden md:inline font-medium">Projects</span>
      </button>

      {/* Center: Iconic DaVinci Resolve Left-to-Right Page Bar */}
      <nav
        aria-label="DaVinci Resolve Workflow Dock"
        className="flex items-center justify-center gap-0.5 overflow-x-auto h-full"
      >
        {DOCK_PAGES.map((page) => {
          const Icon = page.icon;
          const isActive = activePage === page.id;
          const count = getCount(page.id);

          return (
            <button
              key={page.id}
              onClick={() => setActivePage(page.id)}
              title={`${page.step}. ${page.label} (Alt+${page.step})`}
              className={`relative h-full px-3 flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#22242c] text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-[#1c1e24]'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <Icon
                  className={`w-4 h-4 ${
                    isActive ? 'text-[#e5484d]' : 'text-zinc-400'
                  }`}
                />
                <span className="hidden lg:inline text-[11px] font-medium tracking-wide">
                  {page.label}
                </span>
                {count && (
                  <span
                    className={`hidden xl:inline text-[9px] font-mono px-1 rounded ${
                      isActive
                        ? 'bg-[#e5484d]/20 text-rose-200'
                        : 'bg-[#252730] text-zinc-500'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </div>
              {isActive && (
                <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#e5484d]" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Far Right: DaVinci Resolve-style Settings Gear */}
      <button
        onClick={() => setSettingsOpen(true)}
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded hover:bg-[#24262e] text-zinc-400 hover:text-zinc-100 text-[11px] transition-colors cursor-pointer"
        title="Studio Preferences & Local AI Engines"
      >
        <Settings className="w-4 h-4" />
        <span className="hidden md:inline">Engines</span>
      </button>
    </footer>
  );
}
