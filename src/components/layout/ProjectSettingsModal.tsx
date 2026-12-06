import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import type { StudioProject } from '../../types/studio';

type CategoryId = 'master' | 'color' | 'subtitles' | 'fairlight' | 'notes';

const CATEGORIES: { id: CategoryId; label: string }[] = [
  { id: 'master', label: 'Master Settings' },
  { id: 'color', label: 'Color Management' },
  { id: 'subtitles', label: 'Subtitles & AI' },
  { id: 'fairlight', label: 'Fairlight' },
  { id: 'notes', label: 'Project Notes' },
];

const RESOLUTIONS = [
  { label: '1920 x 1080 HD', w: 1920, h: 1080, aspect: '16:9' as const },
  { label: '3840 x 2160 Ultra HD', w: 3840, h: 2160, aspect: '16:9' as const },
  { label: '1080 x 1920 Vertical', w: 1080, h: 1920, aspect: '9:16' as const },
  { label: '2560 x 1080 Cinemascope', w: 2560, h: 1080, aspect: '2.39:1' as const },
  { label: '1080 x 1080 Square', w: 1080, h: 1080, aspect: '1:1' as const },
];

export function ProjectSettingsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { project, updateProjectMeta } = useStudioStore();
  const [cat, setCat] = useState<CategoryId>('master');
  const [search, setSearch] = useState('');

  const [title, setTitle] = useState(project.title);
  const [genre, setGenre] = useState(project.genre);
  const [resolution, setResolution] = useState(project.timelineResolution || '1920 x 1080 HD');
  const [useVertical, setUseVertical] = useState(project.aspectRatio === '9:16');
  const [pixelAspect, setPixelAspect] = useState<'Square' | 'Cinemascope'>(
    project.pixelAspectRatio || 'Square'
  );
  const [fps, setFps] = useState<StudioProject['fps']>(project.fps);
  const [notes, setNotes] = useState(project.projectNotes || project.ideaNotes || '');

  useEffect(() => {
    if (!open) return;
    setTitle(project.title);
    setGenre(project.genre);
    setResolution(project.timelineResolution || '1920 x 1080 HD');
    setUseVertical(project.aspectRatio === '9:16');
    setPixelAspect(project.pixelAspectRatio || 'Square');
    setFps(project.fps);
    setNotes(project.projectNotes || project.ideaNotes || '');
  }, [open, project]);

  if (!open) return null;

  const currentRes = RESOLUTIONS.find((r) => r.label === resolution) ?? RESOLUTIONS[0];

  const handleSave = () => {
    const aspectRatio = useVertical
      ? '9:16'
      : pixelAspect === 'Cinemascope'
        ? '2.39:1'
        : currentRes.aspect;

    updateProjectMeta({
      title: title.trim() || project.title,
      genre,
      timelineResolution: useVertical ? '1080 x 1920 Vertical' : resolution,
      pixelAspectRatio: pixelAspect,
      aspectRatio,
      fps,
      projectNotes: notes,
    });
    onClose();
  };

  const filteredCats = CATEGORIES.filter((c) =>
    c.label.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xl flex items-center justify-center p-4 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl h-[560px] max-h-[88vh] lg-glass rounded-3xl shadow-2xl flex flex-col overflow-hidden text-xs"
      >
        {/* Title Bar */}
        <div className="h-11 bg-black/45 border-b border-white/[0.08] px-5 flex items-center justify-between shrink-0">
          <span className="font-semibold text-white">
            Project Settings: {project.title}
          </span>
          <button
            onClick={onClose}
            className="lg-circle-btn w-7 h-7 text-white/65 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Body: Left Sidebar + Right Settings Form */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <aside className="w-52 shrink-0 bg-black/35 border-r border-white/[0.08] p-3 flex flex-col gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search"
                className="w-full studio-input !rounded-full px-3 pl-8 py-1.5 text-xs text-zinc-200"
              />
            </div>

            <div className="space-y-1">
              {filteredCats.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setCat(c.id)}
                  className={`w-full text-right px-3.5 py-2 rounded-full text-xs transition-all cursor-pointer ${cat === c.id
                      ? 'lg-glass-pill-active text-white font-semibold border-r-2 !border-r-[#F04B5B]'
                      : 'text-white/55 hover:text-white hover:bg-white/[0.06]'
                    }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </aside>

          <section className="flex-1 overflow-y-auto p-5 space-y-5 bg-white/[0.015]">
            {cat === 'master' && (
              <>
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-zinc-200">Timeline Format</div>
                  <div className="p-4 rounded-2xl lg-glass-soft space-y-3">
                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">Timeline resolution</span>
                      <select
                        value={resolution}
                        onChange={(e) => {
                          setResolution(e.target.value);
                          setUseVertical(e.target.value.includes('Vertical'));
                        }}
                        className="col-span-6 studio-input rounded px-2.5 py-1.5 text-zinc-100"
                      >
                        {RESOLUTIONS.map((r) => (
                          <option key={r.label} value={r.label}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">For</span>
                      <div className="col-span-8 flex items-center gap-2 text-zinc-300 font-mono">
                        <span className="px-2.5 py-1 rounded bg-[#0F141F] border border-[#26324E]">
                          {useVertical ? 1080 : currentRes.w}
                        </span>
                        <span className="text-zinc-500">x</span>
                        <span className="px-2.5 py-1 rounded bg-[#0F141F] border border-[#26324E]">
                          {useVertical ? 1920 : currentRes.h}
                        </span>
                        <span className="text-zinc-500 font-sans text-[11px]">processing</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4" />
                      <label className="col-span-8 flex items-center gap-2 text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={useVertical}
                          onChange={(e) => setUseVertical(e.target.checked)}
                          className="resolve-check"
                        />
                        Use vertical resolution (9:16 Reels / Shorts)
                      </label>
                    </div>

                    <div className="grid grid-cols-12 items-start gap-3 pt-1">
                      <span className="col-span-4 text-right text-zinc-400 pt-0.5">Pixel aspect ratio</span>
                      <div className="col-span-8 space-y-1.5 text-zinc-200">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            checked={pixelAspect === 'Square'}
                            onChange={() => setPixelAspect('Square')}
                            className="accent-white"
                          />
                          Square
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            checked={pixelAspect === 'Cinemascope'}
                            onChange={() => setPixelAspect('Cinemascope')}
                            className="accent-white"
                          />
                          Cinemascope (2.39:1)
                        </label>
                      </div>
                    </div>

                    <div className="grid grid-cols-12 items-center gap-3 pt-1">
                      <span className="col-span-4 text-right text-zinc-400">Timeline frame rate</span>
                      <div className="col-span-8 flex items-center gap-2">
                        <select
                          value={fps}
                          onChange={(e) => setFps(Number(e.target.value) as StudioProject['fps'])}
                          className="w-28 studio-input rounded px-2.5 py-1.5 text-zinc-100 font-mono"
                        >
                          <option value={24}>24</option>
                          <option value={30}>30</option>
                          <option value={60}>60</option>
                        </select>
                        <span className="text-zinc-400">frames per second</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold text-zinc-200">Project Identity</div>
                  <div className="p-4 rounded border border-[#2B3A60] bg-[#161D2E] space-y-3">
                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">Project Name</span>
                      <input
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        className="col-span-7 studio-input rounded px-2.5 py-1.5 text-zinc-100"
                      />
                    </div>
                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">Genre / Style</span>
                      <input
                        value={genre}
                        onChange={(e) => setGenre(e.target.value)}
                        className="col-span-7 studio-input rounded px-2.5 py-1.5 text-zinc-100"
                      />
                    </div>
                  </div>
                </div>
              </>
            )}

            {cat === 'color' && (
              <div className="p-4 rounded border border-[#2B3A60] bg-[#161D2E] space-y-2 text-zinc-300">
                <div className="font-semibold text-zinc-100">Color Science</div>
                <p className="text-zinc-400">Active Pipeline: DaVinci YRGB + Live CSS/Canvas 32-bit Sync</p>
                <p className="text-zinc-400">Current Look Preset: <span className="text-cyan-300">{project.colorGrade.preset}</span></p>
                <p className="text-zinc-400">Saved Gallery Stills: {(project.colorStills ?? []).length}</p>
              </div>
            )}

            {cat === 'subtitles' && (
              <div className="p-4 rounded border border-[#2B3A60] bg-[#161D2E] space-y-2 text-zinc-300">
                <div className="font-semibold text-zinc-100">Subtitles & AI Transcripts</div>
                <p className="text-zinc-400">
                  Voiceover lines written in Storyboard, Edit, or Fairlight automatically generate timecoded `.srt` subtitles and optional burn-in captions during Deliver video rendering.
                </p>
              </div>
            )}

            {cat === 'fairlight' && (
              <div className="p-4 rounded border border-[#2B3A60] bg-[#161D2E] space-y-2 text-zinc-300">
                <div className="font-semibold text-zinc-100">Fairlight Audio Engine</div>
                <p className="text-zinc-400">Master Bus: 48 kHz Stereo • Active Clips: {project.audioClips.length}</p>
                <p className="text-zinc-400">Built-in Web Audio SFX Synthesizer + Kokoro-82M / F5-TTS / ACE-Step Local Bridge support.</p>
              </div>
            )}

            {cat === 'notes' && (
              <div className="space-y-2 h-full flex flex-col">
                <div className="text-xs font-semibold text-zinc-200">Director&apos;s Project Notes</div>
                <textarea
                  rows={12}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Write production notes, client feedback, shoot checklist, or AI prompt references..."
                  className="w-full flex-1 studio-input rounded p-3 text-zinc-100 leading-relaxed resize-none"
                />
              </div>
            )}
          </section>
        </div>

        {/* Bottom Resolve 21 Action Footer (Cancel + Coral-Outlined Save) */}
        <footer className="h-12 bg-[#141B2A] border-t border-[#26314C] px-4 flex items-center justify-end gap-2.5 shrink-0">
          <button onClick={onClose} className="btn-studio btn-secondary btn-pill px-6 py-1.5 text-xs">
            Cancel
          </button>
          <button onClick={handleSave} className="btn-studio btn-resolve-save px-7 py-1.5 text-xs">
            Save
          </button>
        </footer>
      </div>
    </div>
  );
}
