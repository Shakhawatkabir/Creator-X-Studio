import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { characterGraphId, sceneGraphId, shotGraphId } from '../../services/projectGraph';
import type { StudioPageId } from '../../types/studio';
import {
  exportAllPromptsTxt,
  exportFullProjectJson,
  exportIdeaAndStoryMarkdown,
  exportSubtitlesSrt,
} from '../../utils/exporters';

export function CommandPaletteModal({
  open,
  onClose,
  onOpenProjects,
}: {
  open: boolean;
  onClose: () => void;
  onOpenProjects: () => void;
}) {
  const {
    project,
    setActivePage,
    setSelectedSceneId,
    setSelectedCharacterId,
    addScene,
    addCharacter,
    setSettingsOpen,
  } = useStudioStore();
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
    }
  }, [open]);

  const actions = useMemo(() => {
    const pageActions: { label: string; category: string; run: () => void }[] = (
      [
        ['brainstorm', 'Go to 1. Idea (Natural Language & Production Blueprint)'],
        ['characters', 'Go to 2. Cast (Characters, Turnarounds & Scene Appearances)'],
        ['storyboard', 'Go to 3. Board (Storyboard Shots & Continuity)'],
        ['images', 'Go to 4. Image Studio (Start/End + Upscayl)'],
        ['video', 'Go to 5. Video & Sound (Wan / LTX / VO / Music / SFX)'],
        ['edit', 'Go to 6. Edit Page (NLE Timeline)'],
        ['color', 'Go to 7. Color Grading (Wheels, Nodes & LUTs)'],
        ['audio', 'Go to 8. Fairlight Audio (VO, Music, SFX)'],
        ['deliver', 'Go to 9. Deliver & Granular Exports'],
      ] as [StudioPageId, string][]
    ).map(([id, label]) => ({
      label,
      category: 'Navigate',
      run: () => setActivePage(id),
    }));

    const characterActions = project.characters.map((ch) => ({
      label: `${characterGraphId(project, ch.id)} · ${ch.name}${ch.role ? ` (${ch.role})` : ''}`,
      category: 'Cast',
      run: () => {
        setSelectedCharacterId(ch.id);
        setActivePage('characters');
      },
    }));

    const shotActions = project.scenes.map((sc) => ({
      label: `${sceneGraphId(project, sc)} · ${shotGraphId(sc)} · ${sc.title || 'Untitled Shot'}`,
      category: 'Shot',
      run: () => {
        setSelectedSceneId(sc.id);
        setActivePage('storyboard');
      },
    }));

    return [
      ...pageActions,
      ...shotActions,
      ...characterActions,
      { label: 'Add New Character Profile', category: 'Create', run: () => { addCharacter(); setActivePage('characters'); } },
      { label: 'Add New Shot to Board', category: 'Create', run: () => { addScene(); setActivePage('storyboard'); } },
      { label: 'Open Project Manager', category: 'Studio', run: onOpenProjects },
      { label: 'Configure Local AI Engines (Ollama / Upscayl / ComfyUI)', category: 'Studio', run: () => setSettingsOpen(true) },
      { label: 'Export Idea & Story (.md)', category: 'Export', run: () => exportIdeaAndStoryMarkdown(project) },
      { label: 'Export All AI Prompts (.txt)', category: 'Export', run: () => exportAllPromptsTxt(project) },
      { label: 'Export Subtitles (.srt)', category: 'Export', run: () => exportSubtitlesSrt(project) },
      { label: 'Export Full Project Backup (.json)', category: 'Export', run: () => exportFullProjectJson(project) },
    ];
  }, [project, setActivePage, setSelectedSceneId, setSelectedCharacterId, addScene, addCharacter, onOpenProjects, setSettingsOpen]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter((a) => `${a.label} ${a.category}`.toLowerCase().includes(q));
  }, [actions, query]);

  if (!open) return null;

  const clampedIdx = Math.min(activeIdx, Math.max(0, filtered.length - 1));

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xl flex items-start justify-center pt-20 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg lg-glass rounded-xl shadow-2xl overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-white/[0.08] flex items-center gap-2.5">
          <Search className="w-[18px] h-[18px] text-white/60 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIdx((i) => Math.min(filtered.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && filtered[clampedIdx]) {
                e.preventDefault();
                filtered[clampedIdx].run();
                onClose();
              }
            }}
            placeholder="Jump to page (1-9), shot (SH-01), character (CHAR-01), or action..."
            className="flex-1 bg-transparent text-xs text-white placeholder:text-white/40 focus:outline-none"
          />
          <button
            onClick={onClose}
            className="lg-circle-btn w-8 h-8 text-white/70 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-zinc-400">
              No matching pages, shots, characters, or commands.
            </div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={`${item.category}-${item.label}`}
                onClick={() => {
                  item.run();
                  onClose();
                }}
                className={`w-full px-3.5 py-2.5 rounded-lg text-left text-xs flex items-center justify-between border transition-all cursor-pointer ${
                  idx === clampedIdx
                    ? 'bg-white/[0.11] border-white/15 text-white'
                    : 'border-transparent hover:bg-white/[0.08] text-zinc-100'
                }`}
              >
                <span className="truncate">{item.label}</span>
                <span className="text-[11px] text-white/55 flex items-center gap-1.5 shrink-0 ml-2">
                  {item.category} <ArrowRight className="w-4 h-4 text-[#F04B5B]" />
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
