import { useEffect, useState } from 'react';
import {
  Check,
  Film,
  FileText,
  Palette,
  RotateCcw,
  Search,
  Sliders,
  Sparkles,
  Subtitles,
  Volume2,
  X,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import type {
  ColorGradeSettings,
  StudioProject,
  SubtitleStyle,
  SystemPreferences,
  UIPreferences,
} from '../../types/studio';

type CategoryId = 'master' | 'editing' | 'color' | 'fairlight' | 'subtitles' | 'notes';

const CATEGORIES: { id: CategoryId; label: string; icon: typeof Film; keywords: string }[] = [
  {
    id: 'master',
    label: 'Master Format',
    icon: Film,
    keywords: 'resolution fps aspect ratio vertical square cinemascope title genre logline 4k hd',
  },
  {
    id: 'editing',
    label: 'Editing & Playback',
    icon: Sliders,
    keywords: 'duration transition ripple scroll zoom safe area playhead proxy cache scrub',
  },
  {
    id: 'color',
    label: 'Color Management',
    icon: Palette,
    keywords: 'color science yrgb acescct rec709 p3 srgb look lut preset wheel gray viewer',
  },
  {
    id: 'fairlight',
    label: 'Audio & Fairlight',
    icon: Volume2,
    keywords: 'sample rate 48khz loudness lufs stereo mono surround crossfade ducking voiceover',
  },
  {
    id: 'subtitles',
    label: 'Subtitles & Captions',
    icon: Subtitles,
    keywords: 'subtitle caption st1 font size color accent position auto generate reels cinema',
  },
  {
    id: 'notes',
    label: 'Notes & Metadata',
    icon: FileText,
    keywords: 'notes director metadata author copyright camera profile',
  },
];

const RESOLUTIONS: {
  label: string;
  w: number;
  h: number;
  aspect: StudioProject['aspectRatio'];
}[] = [
  { label: '1920 x 1080 HD', w: 1920, h: 1080, aspect: '16:9' },
  { label: '3840 x 2160 Ultra HD', w: 3840, h: 2160, aspect: '16:9' },
  { label: '1280 x 720 Web HD', w: 1280, h: 720, aspect: '16:9' },
  { label: '1080 x 1920 Vertical', w: 1080, h: 1920, aspect: '9:16' },
  { label: '2560 x 1080 Cinemascope', w: 2560, h: 1080, aspect: '2.39:1' },
  { label: '1080 x 1080 Square', w: 1080, h: 1080, aspect: '1:1' },
];

const QUICK_FORMAT_PRESETS: {
  id: string;
  label: string;
  sub: string;
  resolution: string;
  useVertical: boolean;
  pixelAspect: 'Square' | 'Cinemascope';
  fps: 24 | 30 | 60;
}[] = [
  {
    id: 'yt-hd',
    label: 'YouTube HD',
    sub: '16:9 · 1080p · 24fps',
    resolution: '1920 x 1080 HD',
    useVertical: false,
    pixelAspect: 'Square',
    fps: 24,
  },
  {
    id: 'yt-4k',
    label: 'YouTube 4K',
    sub: '16:9 · 2160p · 30fps',
    resolution: '3840 x 2160 Ultra HD',
    useVertical: false,
    pixelAspect: 'Square',
    fps: 30,
  },
  {
    id: 'reels',
    label: 'Reels / Shorts',
    sub: '9:16 · 1080×1920 · 30fps',
    resolution: '1080 x 1920 Vertical',
    useVertical: true,
    pixelAspect: 'Square',
    fps: 30,
  },
  {
    id: 'cinema',
    label: 'Cinema Scope',
    sub: '2.39:1 · Anamorphic · 24fps',
    resolution: '2560 x 1080 Cinemascope',
    useVertical: false,
    pixelAspect: 'Cinemascope',
    fps: 24,
  },
  {
    id: 'square',
    label: 'Social Square',
    sub: '1:1 · 1080×1080 · 30fps',
    resolution: '1080 x 1080 Square',
    useVertical: false,
    pixelAspect: 'Square',
    fps: 30,
  },
];

const GENRE_OPTIONS = [
  'Cinematic Film',
  'Commercial / Ad',
  'YouTube Documentary',
  'Short Reel / Viral',
  'Music Video',
  'Sci-Fi / Cyberpunk',
  'Horror / Thriller',
  'Animation / Anime',
  'Product Showcase',
  'Vlog / Lifestyle',
];

const COLOR_LOOK_PRESETS: {
  id: ColorGradeSettings['preset'];
  label: string;
  swatch: string;
}[] = [
  { id: 'Neutral', label: 'Neutral (Rec.709)', swatch: '#a1a1aa' },
  { id: 'Teal & Orange', label: 'Teal & Orange', swatch: '#06b6d4' },
  { id: 'Film Kodak 2383', label: 'Film Kodak 2383', swatch: '#f59e0b' },
  { id: 'Cyberpunk Neon', label: 'Cyberpunk Neon', swatch: '#ec4899' },
  { id: 'Warm Sunset', label: 'Warm Sunset', swatch: '#f97316' },
  { id: 'Noir B&W', label: 'Noir B&W', swatch: '#52525b' },
];

const SUBTITLE_PRESETS: { id: SubtitleStyle['preset']; label: string; desc: string }[] = [
  { id: 'cinema', label: 'Cinema Clean', desc: 'Classic film lower-third captions' },
  { id: 'reels-pop', label: 'Reels Pop', desc: 'Bold high-contrast social style' },
  { id: 'netflix-bold', label: 'Netflix Bold', desc: 'Crisp streaming subtitle weight' },
  { id: 'cyber-glow', label: 'Cyber Glow', desc: 'Neon accented stylized captions' },
];

const DEFAULT_SUBTITLE_STYLE: SubtitleStyle = {
  preset: 'cinema',
  fontSize: 22,
  color: '#FFFFFF',
  accentColor: '#F04B5B',
  posY: 12,
};

export function ProjectSettingsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const {
    project,
    uiPreferences,
    systemPreferences,
    updateProjectMeta,
    updateColorGrade,
    updateSubtitleStyle,
    autoGenerateSubtitlesFromScenes,
    updateUIPreferences,
    updateSystemPreferences,
  } = useStudioStore();

  const [cat, setCat] = useState<CategoryId>('master');
  const [search, setSearch] = useState('');
  const [statusNote, setStatusNote] = useState<string | null>(null);

  // Master Format & Identity
  const [title, setTitle] = useState(project.title);
  const [genre, setGenre] = useState(project.genre);
  const [logline, setLogline] = useState(project.logline || '');
  const [resolution, setResolution] = useState(project.timelineResolution || '1920 x 1080 HD');
  const [useVertical, setUseVertical] = useState(project.aspectRatio === '9:16');
  const [pixelAspect, setPixelAspect] = useState<'Square' | 'Cinemascope'>(
    project.pixelAspectRatio || 'Square'
  );
  const [fps, setFps] = useState<StudioProject['fps']>(project.fps);

  // Editing & Playback
  const [defaultSceneDurationSec, setDefaultSceneDurationSec] = useState(
    uiPreferences.defaultSceneDurationSec
  );
  const [defaultTransition, setDefaultTransition] = useState<UIPreferences['defaultTransition']>(
    uiPreferences.defaultTransition
  );
  const [rippleEditDefault, setRippleEditDefault] = useState(uiPreferences.rippleEditDefault);
  const [twoDTimelineScrolling, setTwoDTimelineScrolling] = useState(
    uiPreferences.twoDTimelineScrolling
  );
  const [mouseWheelZoomsTimeline, setMouseWheelZoomsTimeline] = useState(
    uiPreferences.mouseWheelZoomsTimeline
  );
  const [showSafeAreaGuides, setShowSafeAreaGuides] = useState(uiPreferences.showSafeAreaGuides);
  const [showPlayheadShadow, setShowPlayheadShadow] = useState(uiPreferences.showPlayheadShadow);
  const [audioScrubbing, setAudioScrubbing] = useState(uiPreferences.audioScrubbing);
  const [renderCacheMode, setRenderCacheMode] = useState<UIPreferences['renderCacheMode']>(
    uiPreferences.renderCacheMode
  );
  const [proxyResolution, setProxyResolution] = useState<SystemPreferences['proxyResolution']>(
    systemPreferences.proxyResolution
  );

  // Color Management
  const [colorScience, setColorScience] = useState<UIPreferences['colorScience']>(
    uiPreferences.colorScience
  );
  const [timelineColorSpace, setTimelineColorSpace] = useState<UIPreferences['timelineColorSpace']>(
    uiPreferences.timelineColorSpace
  );
  const [colorPreset, setColorPreset] = useState<ColorGradeSettings['preset']>(
    project.colorGrade?.preset || 'Neutral'
  );
  const [grayViewerBackground, setGrayViewerBackground] = useState(
    uiPreferences.grayViewerBackground
  );
  const [colorWheelSensitivity, setColorWheelSensitivity] = useState(
    uiPreferences.colorWheelSensitivity
  );

  // Audio & Fairlight
  const [audioSampleRate, setAudioSampleRate] = useState<SystemPreferences['audioSampleRate']>(
    systemPreferences.audioSampleRate
  );
  const [defaultAudioFormat, setDefaultAudioFormat] = useState<UIPreferences['defaultAudioFormat']>(
    uiPreferences.defaultAudioFormat
  );
  const [defaultLoudnessLufs, setDefaultLoudnessLufs] = useState<
    UIPreferences['defaultLoudnessLufs']
  >(uiPreferences.defaultLoudnessLufs);
  const [defaultCrossfadeMs, setDefaultCrossfadeMs] = useState(uiPreferences.defaultCrossfadeMs);
  const [autoDuckMusicOnVo, setAutoDuckMusicOnVo] = useState(uiPreferences.autoDuckMusicOnVo);

  // Subtitles
  const [subStyle, setSubStyle] = useState<SubtitleStyle>(
    project.subtitleStyle ?? DEFAULT_SUBTITLE_STYLE
  );
  const [showSubtitleRegions, setShowSubtitleRegions] = useState(
    uiPreferences.showSubtitleRegions
  );

  // Notes & Metadata
  const [notes, setNotes] = useState(project.projectNotes || project.ideaNotes || '');
  const [metadataAuthor, setMetadataAuthor] = useState(uiPreferences.metadataAuthor);
  const [metadataCopyright, setMetadataCopyright] = useState(uiPreferences.metadataCopyright);
  const [metadataCameraPreset, setMetadataCameraPreset] = useState(
    uiPreferences.metadataCameraPreset
  );

  useEffect(() => {
    if (!open) return;
    setStatusNote(null);
    setTitle(project.title);
    setGenre(project.genre);
    setLogline(project.logline || '');
    setResolution(project.timelineResolution || '1920 x 1080 HD');
    setUseVertical(project.aspectRatio === '9:16');
    setPixelAspect(project.pixelAspectRatio || 'Square');
    setFps(project.fps);

    setDefaultSceneDurationSec(uiPreferences.defaultSceneDurationSec);
    setDefaultTransition(uiPreferences.defaultTransition);
    setRippleEditDefault(uiPreferences.rippleEditDefault);
    setTwoDTimelineScrolling(uiPreferences.twoDTimelineScrolling);
    setMouseWheelZoomsTimeline(uiPreferences.mouseWheelZoomsTimeline);
    setShowSafeAreaGuides(uiPreferences.showSafeAreaGuides);
    setShowPlayheadShadow(uiPreferences.showPlayheadShadow);
    setAudioScrubbing(uiPreferences.audioScrubbing);
    setRenderCacheMode(uiPreferences.renderCacheMode);
    setProxyResolution(systemPreferences.proxyResolution);

    setColorScience(uiPreferences.colorScience);
    setTimelineColorSpace(uiPreferences.timelineColorSpace);
    setColorPreset(project.colorGrade?.preset || 'Neutral');
    setGrayViewerBackground(uiPreferences.grayViewerBackground);
    setColorWheelSensitivity(uiPreferences.colorWheelSensitivity);

    setAudioSampleRate(systemPreferences.audioSampleRate);
    setDefaultAudioFormat(uiPreferences.defaultAudioFormat);
    setDefaultLoudnessLufs(uiPreferences.defaultLoudnessLufs);
    setDefaultCrossfadeMs(uiPreferences.defaultCrossfadeMs);
    setAutoDuckMusicOnVo(uiPreferences.autoDuckMusicOnVo);

    setSubStyle(project.subtitleStyle ?? DEFAULT_SUBTITLE_STYLE);
    setShowSubtitleRegions(uiPreferences.showSubtitleRegions);

    setNotes(project.projectNotes || project.ideaNotes || '');
    setMetadataAuthor(uiPreferences.metadataAuthor);
    setMetadataCopyright(uiPreferences.metadataCopyright);
    setMetadataCameraPreset(uiPreferences.metadataCameraPreset);
  }, [open, project, uiPreferences, systemPreferences]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const currentRes = RESOLUTIONS.find((r) => r.label === resolution) ?? RESOLUTIONS[0];
  const computedW = useVertical ? 1080 : currentRes.w;
  const computedH = useVertical ? 1920 : currentRes.h;
  const computedAspect: StudioProject['aspectRatio'] = useVertical
    ? '9:16'
    : pixelAspect === 'Cinemascope'
      ? '2.39:1'
      : currentRes.aspect;

  const handleResetDefaults = () => {
    setResolution('1920 x 1080 HD');
    setUseVertical(false);
    setPixelAspect('Square');
    setFps(24);
    setDefaultSceneDurationSec(5);
    setDefaultTransition('crossfade');
    setRippleEditDefault(true);
    setShowSafeAreaGuides(false);
    setColorScience('DaVinci YRGB');
    setTimelineColorSpace('Rec.709');
    setColorPreset('Neutral');
    setAudioSampleRate(48000);
    setDefaultAudioFormat('stereo');
    setDefaultLoudnessLufs(-14);
    setDefaultCrossfadeMs(250);
    setAutoDuckMusicOnVo(true);
    setSubStyle(DEFAULT_SUBTITLE_STYLE);
    setStatusNote('Reset fields to standard video editing defaults. Click Save to apply.');
  };

  const handleSave = () => {
    updateProjectMeta({
      title: title.trim() || project.title,
      genre: genre.trim() || project.genre,
      logline: logline.trim(),
      timelineResolution: useVertical ? '1080 x 1920 Vertical' : resolution,
      pixelAspectRatio: pixelAspect,
      aspectRatio: computedAspect,
      fps,
      projectNotes: notes,
    });

    if (colorPreset !== project.colorGrade?.preset) {
      updateColorGrade({ preset: colorPreset });
    }

    updateSubtitleStyle(subStyle);

    updateUIPreferences({
      defaultSceneDurationSec: Math.max(1, Math.min(30, Number(defaultSceneDurationSec) || 5)),
      defaultTransition,
      rippleEditDefault,
      twoDTimelineScrolling,
      mouseWheelZoomsTimeline,
      showSafeAreaGuides,
      showPlayheadShadow,
      audioScrubbing,
      renderCacheMode,
      colorScience,
      timelineColorSpace,
      grayViewerBackground,
      colorWheelSensitivity,
      defaultAudioFormat,
      defaultLoudnessLufs,
      defaultCrossfadeMs: Math.max(50, Math.min(2000, Number(defaultCrossfadeMs) || 250)),
      autoDuckMusicOnVo,
      showSubtitleRegions,
      metadataAuthor,
      metadataCopyright,
      metadataCameraPreset,
    });

    updateSystemPreferences({
      proxyResolution,
      audioSampleRate,
    });

    onClose();
  };

  const q = search.trim().toLowerCase();
  const filteredCats = CATEGORIES.filter(
    (c) => !q || c.label.toLowerCase().includes(q) || c.keywords.includes(q)
  );

  const voCount = project.audioClips.filter((a) => a.type === 'voiceover').length;
  const musicCount = project.audioClips.filter((a) => a.type === 'music').length;
  const sfxCount = project.audioClips.filter((a) => a.type === 'sfx').length;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-xl flex items-center justify-center p-4 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl h-[640px] max-h-[90vh] lg-glass rounded-xl shadow-2xl flex flex-col overflow-hidden text-xs border border-white/[0.12]"
      >
        {/* Title Bar */}
        <div className="h-12 bg-black/50 border-b border-white/[0.08] px-5 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-[#F04B5B]/20 border border-[#F04B5B]/40 flex items-center justify-center shrink-0">
              <Sliders className="w-4 h-4 text-[#F04B5B]" />
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-white text-sm truncate">
                Project Settings — {project.title}
              </div>
              <div className="text-[11px] text-zinc-400 font-mono truncate">
                {computedW}×{computedH} · {computedAspect} · {fps} fps · {audioSampleRate / 1000} kHz · {timelineColorSpace}
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close Project Settings"
            className="w-8 h-8 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.08] flex items-center justify-center text-white/75 hover:text-white cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body: Left Sidebar + Right Settings Form */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <aside className="w-56 shrink-0 bg-black/35 border-r border-white/[0.08] p-3 flex flex-col gap-3">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-white/45" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search settings..."
                className="w-full studio-input rounded-lg px-3 pl-9 py-2 text-xs text-zinc-200"
              />
            </div>

            <div className="space-y-1 flex-1 overflow-y-auto">
              {filteredCats.map((c) => {
                const Icon = c.icon;
                const active = cat === c.id;
                return (
                  <button
                    key={c.id}
                    onClick={() => setCat(c.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs transition-all cursor-pointer text-left ${
                      active
                        ? 'bg-[#F04B5B]/15 text-white font-semibold border border-[#F04B5B]/40'
                        : 'text-zinc-400 hover:text-white hover:bg-white/[0.06] border border-transparent'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#F04B5B]' : 'text-zinc-500'}`} />
                    <span className="truncate">{c.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="p-2.5 rounded-lg bg-white/[0.03] border border-white/[0.07] text-[11px] text-zinc-400 space-y-1">
              <div className="flex justify-between">
                <span>Scenes</span>
                <span className="text-zinc-200 font-mono">{project.scenes.length}</span>
              </div>
              <div className="flex justify-between">
                <span>Audio Clips</span>
                <span className="text-zinc-200 font-mono">{project.audioClips.length}</span>
              </div>
              <div className="flex justify-between">
                <span>Subtitles</span>
                <span className="text-zinc-200 font-mono">{project.subtitles?.length ?? 0}</span>
              </div>
            </div>
          </aside>

          <section className="flex-1 overflow-y-auto p-5 space-y-5 bg-white/[0.015]">
            {statusNote && (
              <div className="px-3.5 py-2 rounded-lg bg-[#F04B5B]/12 border border-[#F04B5B]/35 text-xs text-zinc-100 flex items-center justify-between gap-2">
                <span>{statusNote}</span>
                <button
                  onClick={() => setStatusNote(null)}
                  className="text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* 1. MASTER FORMAT */}
            {cat === 'master' && (
              <>
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-zinc-200 uppercase tracking-wider">
                    Quick Video Format Presets
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                    {QUICK_FORMAT_PRESETS.map((p) => {
                      const active =
                        resolution === p.resolution &&
                        useVertical === p.useVertical &&
                        fps === p.fps;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setResolution(p.resolution);
                            setUseVertical(p.useVertical);
                            setPixelAspect(p.pixelAspect);
                            setFps(p.fps);
                          }}
                          className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                            active
                              ? 'bg-[#F04B5B]/15 border-[#F04B5B]/60 text-white'
                              : 'bg-white/[0.03] border-white/[0.08] text-zinc-300 hover:border-white/25 hover:bg-white/[0.06]'
                          }`}
                        >
                          <div className="text-xs font-semibold truncate">{p.label}</div>
                          <div className="text-[10px] text-zinc-400 mt-0.5 truncate">{p.sub}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-zinc-200 uppercase tracking-wider">
                    Timeline Format & Frame Rate
                  </div>
                  <div className="p-4 rounded-xl lg-glass-soft space-y-3.5 border border-white/[0.08]">
                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">Timeline Resolution</span>
                      <select
                        value={resolution}
                        onChange={(e) => {
                          setResolution(e.target.value);
                          setUseVertical(e.target.value.includes('Vertical'));
                          if (e.target.value.includes('Cinemascope')) {
                            setPixelAspect('Cinemascope');
                          } else {
                            setPixelAspect('Square');
                          }
                        }}
                        className="col-span-6 studio-input rounded-lg px-3 py-1.5 text-zinc-100"
                      >
                        {RESOLUTIONS.map((r) => (
                          <option key={r.label} value={r.label}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">Output Dimensions</span>
                      <div className="col-span-8 flex flex-wrap items-center gap-2 text-zinc-300 font-mono">
                        <span className="px-2.5 py-1 rounded-md bg-black/50 border border-white/10">
                          {computedW}
                        </span>
                        <span className="text-zinc-500">×</span>
                        <span className="px-2.5 py-1 rounded-md bg-black/50 border border-white/10">
                          {computedH}
                        </span>
                        <span className="px-2 py-1 rounded-md bg-[#F04B5B]/15 border border-[#F04B5B]/35 text-[#F04B5B] text-[11px]">
                          {computedAspect}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4" />
                      <label className="col-span-8 flex items-center gap-2.5 text-zinc-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={useVertical}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setUseVertical(checked);
                            if (checked) setResolution('1080 x 1920 Vertical');
                            else if (resolution.includes('Vertical')) setResolution('1920 x 1080 HD');
                          }}
                          className="resolve-check"
                        />
                        Use vertical resolution (9:16 Reels / Shorts / TikTok)
                      </label>
                    </div>

                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">Pixel Aspect Ratio</span>
                      <div className="col-span-8 flex items-center gap-5 text-zinc-200">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            checked={pixelAspect === 'Square'}
                            onChange={() => setPixelAspect('Square')}
                            className="accent-[#F04B5B]"
                          />
                          Square (1.0)
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            checked={pixelAspect === 'Cinemascope'}
                            onChange={() => {
                              setPixelAspect('Cinemascope');
                              setUseVertical(false);
                            }}
                            className="accent-[#F04B5B]"
                          />
                          Cinemascope (2.39:1)
                        </label>
                      </div>
                    </div>

                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">Timeline Frame Rate</span>
                      <div className="col-span-8 flex items-center gap-2.5">
                        <select
                          value={fps}
                          onChange={(e) => setFps(Number(e.target.value) as StudioProject['fps'])}
                          className="w-32 studio-input rounded-lg px-3 py-1.5 text-zinc-100 font-mono"
                        >
                          <option value={24}>24 fps (Film)</option>
                          <option value={30}>30 fps (Web)</option>
                          <option value={60}>60 fps (Smooth)</option>
                        </select>
                        <span className="text-zinc-400 text-[11px]">Playback & Export FPS</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-zinc-200 uppercase tracking-wider">
                    Project Identity
                  </div>
                  <div className="p-4 rounded-xl lg-glass-soft space-y-3 border border-white/[0.08]">
                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">Project Name</span>
                      <input
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        className="col-span-7 studio-input rounded-lg px-3 py-1.5 text-zinc-100"
                      />
                    </div>
                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">Genre / Style</span>
                      <div className="col-span-7 flex gap-2">
                        <select
                          value={GENRE_OPTIONS.includes(genre) ? genre : '__custom__'}
                          onChange={(e) => {
                            if (e.target.value !== '__custom__') setGenre(e.target.value);
                          }}
                          className="w-44 shrink-0 studio-input rounded-lg px-2.5 py-1.5 text-zinc-100"
                        >
                          {GENRE_OPTIONS.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                          <option value="__custom__">Custom Genre</option>
                        </select>
                        <input
                          value={genre}
                          onChange={(e) => setGenre(e.target.value)}
                          placeholder="Custom genre..."
                          className="flex-1 min-w-0 studio-input rounded-lg px-3 py-1.5 text-zinc-100"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">Logline / Summary</span>
                      <input
                        value={logline}
                        onChange={(e) => setLogline(e.target.value)}
                        placeholder="One-line summary of this video..."
                        className="col-span-7 studio-input rounded-lg px-3 py-1.5 text-zinc-100"
                      />
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* 2. EDITING & PLAYBACK */}
            {cat === 'editing' && (
              <>
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-zinc-200 uppercase tracking-wider">
                    Timeline & Editing Defaults
                  </div>
                  <div className="p-4 rounded-xl lg-glass-soft space-y-3.5 border border-white/[0.08]">
                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">
                        Default Clip / Scene Duration
                      </span>
                      <div className="col-span-8 flex items-center gap-3">
                        <input
                          type="range"
                          min={1}
                          max={20}
                          value={defaultSceneDurationSec}
                          onChange={(e) => setDefaultSceneDurationSec(Number(e.target.value))}
                          className="w-44 accent-[#F04B5B]"
                        />
                        <span className="px-2.5 py-1 rounded-md bg-black/50 border border-white/10 font-mono text-zinc-100">
                          {defaultSceneDurationSec}s
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">Default Cut Transition</span>
                      <select
                        value={defaultTransition}
                        onChange={(e) =>
                          setDefaultTransition(
                            e.target.value as UIPreferences['defaultTransition']
                          )
                        }
                        className="col-span-5 studio-input rounded-lg px-3 py-1.5 text-zinc-100"
                      >
                        <option value="cut">Hard Cut</option>
                        <option value="crossfade">Crossfade / Dissolve</option>
                        <option value="fade-black">Dip to Black</option>
                        <option value="whip-pan">Whip Pan</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-12 items-start gap-3 pt-1">
                      <span className="col-span-4 text-right text-zinc-400 pt-0.5">
                        Timeline Behavior
                      </span>
                      <div className="col-span-8 space-y-2 text-zinc-200">
                        <label className="flex items-center gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={rippleEditDefault}
                            onChange={(e) => setRippleEditDefault(e.target.checked)}
                            className="resolve-check"
                          />
                          Enable Ripple Edit mode by default
                        </label>
                        <label className="flex items-center gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={twoDTimelineScrolling}
                            onChange={(e) => setTwoDTimelineScrolling(e.target.checked)}
                            className="resolve-check"
                          />
                          2D Timeline scrolling (horizontal + vertical)
                        </label>
                        <label className="flex items-center gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={mouseWheelZoomsTimeline}
                            onChange={(e) => setMouseWheelZoomsTimeline(e.target.checked)}
                            className="resolve-check"
                          />
                          Mouse wheel zooms timeline
                        </label>
                        <label className="flex items-center gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={audioScrubbing}
                            onChange={(e) => setAudioScrubbing(e.target.checked)}
                            className="resolve-check"
                          />
                          Audio scrubbing when dragging playhead
                        </label>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-zinc-200 uppercase tracking-wider">
                    Viewer Guides & Performance
                  </div>
                  <div className="p-4 rounded-xl lg-glass-soft space-y-3.5 border border-white/[0.08]">
                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">Proxy / Decode Mode</span>
                      <select
                        value={proxyResolution}
                        onChange={(e) =>
                          setProxyResolution(
                            e.target.value as SystemPreferences['proxyResolution']
                          )
                        }
                        className="col-span-5 studio-input rounded-lg px-3 py-1.5 text-zinc-100"
                      >
                        <option value="full">Full Resolution (Best Quality)</option>
                        <option value="half">Half Resolution (Balanced)</option>
                        <option value="quarter">Quarter Resolution (Fast Scrubbing)</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">Render Cache Mode</span>
                      <select
                        value={renderCacheMode}
                        onChange={(e) =>
                          setRenderCacheMode(e.target.value as UIPreferences['renderCacheMode'])
                        }
                        className="col-span-5 studio-input rounded-lg px-3 py-1.5 text-zinc-100"
                      >
                        <option value="smart">Smart (Auto-cache heavy FX)</option>
                        <option value="user">User (Manual cache)</option>
                        <option value="none">None (Direct playback)</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-12 items-start gap-3">
                      <span className="col-span-4 text-right text-zinc-400 pt-0.5">Overlays</span>
                      <div className="col-span-8 space-y-2 text-zinc-200">
                        <label className="flex items-center gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={showSafeAreaGuides}
                            onChange={(e) => setShowSafeAreaGuides(e.target.checked)}
                            className="resolve-check"
                          />
                          Show Title & Action Safe Area guides in viewer
                        </label>
                        <label className="flex items-center gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={showPlayheadShadow}
                            onChange={(e) => setShowPlayheadShadow(e.target.checked)}
                            className="resolve-check"
                          />
                          Show playhead shadow across timeline tracks
                        </label>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* 3. COLOR MANAGEMENT */}
            {cat === 'color' && (
              <>
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-zinc-200 uppercase tracking-wider">
                    Color Science & Timeline Space
                  </div>
                  <div className="p-4 rounded-xl lg-glass-soft space-y-3.5 border border-white/[0.08]">
                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">Color Science</span>
                      <select
                        value={colorScience}
                        onChange={(e) =>
                          setColorScience(e.target.value as UIPreferences['colorScience'])
                        }
                        className="col-span-6 studio-input rounded-lg px-3 py-1.5 text-zinc-100"
                      >
                        <option value="DaVinci YRGB">DaVinci YRGB (Standard)</option>
                        <option value="DaVinci YRGB Color Managed">
                          DaVinci YRGB Color Managed
                        </option>
                        <option value="ACEScct">ACEScct (Cinema Wide Gamut)</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">
                        Timeline Color Space
                      </span>
                      <select
                        value={timelineColorSpace}
                        onChange={(e) =>
                          setTimelineColorSpace(
                            e.target.value as UIPreferences['timelineColorSpace']
                          )
                        }
                        className="col-span-6 studio-input rounded-lg px-3 py-1.5 text-zinc-100"
                      >
                        <option value="Rec.709">Rec.709 (YouTube / Broadcast Standard)</option>
                        <option value="sRGB">sRGB (Web / Social)</option>
                        <option value="DCI-P3">DCI-P3 (Wide Gamut / Cinema)</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">
                        Color Wheel Sensitivity
                      </span>
                      <div className="col-span-8 flex items-center gap-3">
                        <input
                          type="range"
                          min={0.2}
                          max={2.0}
                          step={0.1}
                          value={colorWheelSensitivity}
                          onChange={(e) => setColorWheelSensitivity(Number(e.target.value))}
                          className="w-44 accent-[#F04B5B]"
                        />
                        <span className="font-mono text-zinc-200">
                          {colorWheelSensitivity.toFixed(1)}×
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4" />
                      <label className="col-span-8 flex items-center gap-2.5 text-zinc-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={grayViewerBackground}
                          onChange={(e) => setGrayViewerBackground(e.target.checked)}
                          className="resolve-check"
                        />
                        Use neutral mid-gray viewer surround for accurate grading
                      </label>
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-zinc-200 uppercase tracking-wider">
                    Project Base Look Preset
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {COLOR_LOOK_PRESETS.map((look) => {
                      const active = colorPreset === look.id;
                      return (
                        <button
                          key={look.id}
                          type="button"
                          onClick={() => setColorPreset(look.id)}
                          className={`p-3 rounded-lg border flex items-center gap-2.5 text-left transition-all cursor-pointer ${
                            active
                              ? 'bg-[#F04B5B]/15 border-[#F04B5B]/60 text-white font-semibold'
                              : 'bg-white/[0.03] border-white/[0.08] text-zinc-300 hover:border-white/25'
                          }`}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-sm shrink-0 border border-white/25"
                            style={{ backgroundColor: look.swatch }}
                          />
                          <span className="truncate flex-1">{look.label}</span>
                          {active && <Check className="w-3.5 h-3.5 text-[#F04B5B] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {/* 4. AUDIO & FAIRLIGHT */}
            {cat === 'fairlight' && (
              <>
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-zinc-200 uppercase tracking-wider">
                    Audio Bus & Mastering Standards
                  </div>
                  <div className="p-4 rounded-xl lg-glass-soft space-y-3.5 border border-white/[0.08]">
                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">Sample Rate</span>
                      <select
                        value={audioSampleRate}
                        onChange={(e) =>
                          setAudioSampleRate(
                            Number(e.target.value) as SystemPreferences['audioSampleRate']
                          )
                        }
                        className="col-span-6 studio-input rounded-lg px-3 py-1.5 text-zinc-100 font-mono"
                      >
                        <option value={44100}>44.1 kHz (CD / Music)</option>
                        <option value={48000}>48 kHz (Video Standard)</option>
                        <option value={96000}>96 kHz (High-Res Mastering)</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">
                        Master Bus Format
                      </span>
                      <select
                        value={defaultAudioFormat}
                        onChange={(e) =>
                          setDefaultAudioFormat(
                            e.target.value as UIPreferences['defaultAudioFormat']
                          )
                        }
                        className="col-span-6 studio-input rounded-lg px-3 py-1.5 text-zinc-100"
                      >
                        <option value="stereo">Stereo (2.0)</option>
                        <option value="mono">Mono (1.0)</option>
                        <option value="5.1">Surround (5.1)</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">Target Loudness</span>
                      <select
                        value={defaultLoudnessLufs}
                        onChange={(e) =>
                          setDefaultLoudnessLufs(
                            Number(e.target.value) as UIPreferences['defaultLoudnessLufs']
                          )
                        }
                        className="col-span-6 studio-input rounded-lg px-3 py-1.5 text-zinc-100 font-mono"
                      >
                        <option value={-14}>-14 LUFS (YouTube / Reels / Web)</option>
                        <option value={-16}>-16 LUFS (Podcast / Mobile)</option>
                        <option value={-23}>-23 LUFS (EBU R128 Broadcast TV)</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">
                        Default Audio Crossfade
                      </span>
                      <div className="col-span-8 flex items-center gap-3">
                        <input
                          type="range"
                          min={50}
                          max={1500}
                          step={50}
                          value={defaultCrossfadeMs}
                          onChange={(e) => setDefaultCrossfadeMs(Number(e.target.value))}
                          className="w-44 accent-[#F04B5B]"
                        />
                        <span className="px-2.5 py-1 rounded-md bg-black/50 border border-white/10 font-mono text-zinc-100">
                          {defaultCrossfadeMs} ms
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4" />
                      <label className="col-span-8 flex items-center gap-2.5 text-zinc-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={autoDuckMusicOnVo}
                          onChange={(e) => setAutoDuckMusicOnVo(e.target.checked)}
                          className="resolve-check"
                        />
                        Auto-duck Music (A2) underneath Voiceover (A1)
                      </label>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3 rounded-lg bg-white/[0.03] border border-white/[0.08]">
                    <div className="text-[11px] text-zinc-400">A1 Voiceover</div>
                    <div className="text-base font-semibold text-white font-mono mt-0.5">
                      {voCount} clips
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-white/[0.03] border border-white/[0.08]">
                    <div className="text-[11px] text-zinc-400">A2 Music</div>
                    <div className="text-base font-semibold text-white font-mono mt-0.5">
                      {musicCount} clips
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-white/[0.03] border border-white/[0.08]">
                    <div className="text-[11px] text-zinc-400">A3 SFX</div>
                    <div className="text-base font-semibold text-white font-mono mt-0.5">
                      {sfxCount} clips
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* 5. SUBTITLES & CAPTIONS */}
            {cat === 'subtitles' && (
              <>
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-zinc-200 uppercase tracking-wider">
                    ST1 Caption Styling
                  </div>
                  <div className="p-4 rounded-xl lg-glass-soft space-y-3.5 border border-white/[0.08]">
                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">Caption Preset</span>
                      <select
                        value={subStyle.preset}
                        onChange={(e) =>
                          setSubStyle((s) => ({
                            ...s,
                            preset: e.target.value as SubtitleStyle['preset'],
                          }))
                        }
                        className="col-span-6 studio-input rounded-lg px-3 py-1.5 text-zinc-100"
                      >
                        {SUBTITLE_PRESETS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label} — {p.desc}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">Font Size</span>
                      <div className="col-span-8 flex items-center gap-3">
                        <input
                          type="range"
                          min={14}
                          max={42}
                          value={subStyle.fontSize}
                          onChange={(e) =>
                            setSubStyle((s) => ({ ...s, fontSize: Number(e.target.value) }))
                          }
                          className="w-44 accent-[#F04B5B]"
                        />
                        <span className="font-mono text-zinc-200">{subStyle.fontSize}px</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">
                        Bottom Position (Y)
                      </span>
                      <div className="col-span-8 flex items-center gap-3">
                        <input
                          type="range"
                          min={5}
                          max={45}
                          value={subStyle.posY}
                          onChange={(e) =>
                            setSubStyle((s) => ({ ...s, posY: Number(e.target.value) }))
                          }
                          className="w-44 accent-[#F04B5B]"
                        />
                        <span className="font-mono text-zinc-200">{subStyle.posY}%</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">Text & Accent</span>
                      <div className="col-span-8 flex items-center gap-4">
                        <label className="flex items-center gap-2 text-zinc-300">
                          <input
                            type="color"
                            value={subStyle.color}
                            onChange={(e) =>
                              setSubStyle((s) => ({ ...s, color: e.target.value }))
                            }
                            className="w-7 h-7 rounded bg-transparent border border-white/15 cursor-pointer"
                          />
                          Text
                        </label>
                        <label className="flex items-center gap-2 text-zinc-300">
                          <input
                            type="color"
                            value={subStyle.accentColor}
                            onChange={(e) =>
                              setSubStyle((s) => ({ ...s, accentColor: e.target.value }))
                            }
                            className="w-7 h-7 rounded bg-transparent border border-white/15 cursor-pointer"
                          />
                          Accent
                        </label>
                      </div>
                    </div>

                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4" />
                      <label className="col-span-8 flex items-center gap-2.5 text-zinc-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={showSubtitleRegions}
                          onChange={(e) => setShowSubtitleRegions(e.target.checked)}
                          className="resolve-check"
                        />
                        Show ST1 subtitle regions in viewer & timeline
                      </label>
                    </div>
                  </div>
                </div>

                {/* Live Caption Preview + Auto-Generate */}
                <div className="p-4 rounded-xl bg-black/55 border border-white/[0.08] flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div className="flex-1 w-full bg-zinc-950 rounded-lg border border-white/[0.06] h-20 flex items-center justify-center px-4 overflow-hidden">
                    <span
                      style={{
                        color: subStyle.color,
                        fontSize: `${Math.min(26, Math.max(13, Math.round(subStyle.fontSize * 0.72)))}px`,
                        textShadow:
                          subStyle.preset === 'cyber-glow'
                            ? `0 0 12px ${subStyle.accentColor}`
                            : '0 2px 6px rgba(0,0,0,0.9)',
                      }}
                      className={`font-semibold tracking-wide px-3 py-1 rounded ${
                        subStyle.preset === 'reels-pop'
                          ? 'uppercase bg-black/75 border border-white/15'
                          : 'bg-black/55'
                      }`}
                    >
                      Sample <span style={{ color: subStyle.accentColor }}>Caption</span> Preview
                    </span>
                  </div>
                  <div className="shrink-0 flex flex-col items-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        autoGenerateSubtitlesFromScenes();
                        setStatusNote('Generated ST1 subtitle cues from your scene dialogue/VO.');
                      }}
                      className="px-3.5 py-2 rounded-lg bg-[#F04B5B] hover:bg-[#e13c4d] text-white font-semibold flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <Sparkles className="w-4 h-4" />
                      Auto-Generate ST1
                    </button>
                    <span className="text-[11px] text-zinc-400">
                      Current cues: <b className="text-zinc-200">{project.subtitles?.length ?? 0}</b>
                    </span>
                  </div>
                </div>
              </>
            )}

            {/* 6. NOTES & METADATA */}
            {cat === 'notes' && (
              <>
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-zinc-200 uppercase tracking-wider">
                    Director&apos;s Project Notes
                  </div>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={7}
                    placeholder="Add production notes, delivery specs, client feedback, or shooting reminders..."
                    className="w-full studio-input rounded-xl p-3.5 text-xs text-zinc-100 leading-relaxed resize-y"
                  />
                </div>

                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-zinc-200 uppercase tracking-wider">
                    Export & Clip Metadata
                  </div>
                  <div className="p-4 rounded-xl lg-glass-soft space-y-3 border border-white/[0.08]">
                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">Creator / Studio</span>
                      <input
                        value={metadataAuthor}
                        onChange={(e) => setMetadataAuthor(e.target.value)}
                        className="col-span-7 studio-input rounded-lg px-3 py-1.5 text-zinc-100"
                      />
                    </div>
                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">Copyright</span>
                      <input
                        value={metadataCopyright}
                        onChange={(e) => setMetadataCopyright(e.target.value)}
                        className="col-span-7 studio-input rounded-lg px-3 py-1.5 text-zinc-100"
                      />
                    </div>
                    <div className="grid grid-cols-12 items-center gap-3">
                      <span className="col-span-4 text-right text-zinc-400">Camera / Profile</span>
                      <input
                        value={metadataCameraPreset}
                        onChange={(e) => setMetadataCameraPreset(e.target.value)}
                        className="col-span-7 studio-input rounded-lg px-3 py-1.5 text-zinc-100"
                      />
                    </div>
                  </div>
                </div>
              </>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="h-14 bg-black/50 border-t border-white/[0.08] px-5 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="px-3.5 py-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-zinc-300 hover:text-white flex items-center gap-2 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            Reset Defaults
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-zinc-300 hover:text-white cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-6 py-2 rounded-lg bg-[#F04B5B] hover:bg-[#e13c4d] text-white font-semibold shadow-lg shadow-[#F04B5B]/20 cursor-pointer transition-colors"
            >
              Save Settings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
