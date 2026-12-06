import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookOpen,
  BookmarkPlus,
  Bot,
  CheckCircle2,
  Clapperboard,
  ClipboardList,
  Clock,
  Copy,
  Download,
  FileText,
  Film,
  Globe,
  History,
  ImagePlus,
  Layers,
  LayoutGrid,
  Lightbulb,
  Loader2,
  Megaphone,
  Mic,
  Music,
  Palette,
  PanelLeft,
  PanelRight,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Scissors,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  User,
  Wand2,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { runStudioAgent } from '../services/agentOrchestrator';
import { evaluateStageValidation } from '../services/approvalEngine';
import {
  generateFullFlowPipeline,
  refineRawIdeaText,
  type IdeaRefinementResult,
} from '../services/flowPipeline';
import { persistImageSourceToVault } from '../utils/mediaDb';
import { exportIdeaAndStoryMarkdown, exportIdeaAndStoryTxt } from '../utils/exporters';
import { ResizeHandle } from '../components/ui/ResizeHandle';
import { QuickOptionSelect } from '../components/ui/QuickOptionSelect';
import { ProductionBlueprintWorkspace } from '../components/idea/ProductionBlueprintWorkspace';
import { IdeaUploadExtractorCard } from '../components/idea/IdeaUploadExtractorCard';
import { IdeaBoardGallery } from '../components/idea/IdeaBoardGallery';
import type { CreativeBrief, IdeaBoardItem, StudioProject } from '../types/studio';

type MainTab = 'idea' | 'board' | 'blueprint' | 'brief' | 'story' | 'script' | 'outline';
type TemplateCategory = 'All' | 'Cinema' | 'Creator' | 'Commercial';

const GENRE_OPTIONS = [
  'Feature Movie',
  'Cinematic Realism',
  'Film Promo / Trailer',
  'Sci-Fi Noir',
  '3D Animated Film',
  'Documentary',
  'Talking Head / YouTube',
  'Podcast / Interview',
  'Commercial Ad',
  'Music Video',
  'Social Reel / Shorts',
  'Brand Story',
];

const TONE_OPTIONS = [
  'Cinematic',
  'Atmospheric',
  'Emotional',
  'Tense',
  'Noir',
  'Uplifting',
  'Fast-Paced',
  'Minimalist',
];

const DURATION_PRESETS = [30, 60, 90, 180, 600, 1800, 5400];

const TEMPLATE_LIBRARY: {
  id: string;
  name: string;
  category: Exclude<TemplateCategory, 'All'>;
  durationSec: number;
  aspect: StudioProject['aspectRatio'];
  genre: string;
  toneTags: string[];
  platform: string;
  goal: string;
  idea: string;
}[] = [
  {
    id: 'tpl_feature_movie',
    name: 'Feature Movie',
    category: 'Cinema',
    durationSec: 5400,
    aspect: '2.39:1',
    genre: 'Feature Movie',
    toneTags: ['Cinematic', 'Emotional', 'Atmospheric'],
    platform: 'Theatrical / OTT Streaming',
    goal: 'Build a full 3-act feature arc with structured scenes, character arcs, and multi-location progression.',
    idea: 'An estranged sound engineer uncovers an unreleased master tape hiding clues to a decades-old coastal mystery across a three-act journey.',
  },
  {
    id: 'tpl_short_film',
    name: 'Short Film',
    category: 'Cinema',
    durationSec: 90,
    aspect: '16:9',
    genre: 'Sci-Fi Noir',
    toneTags: ['Cinematic', 'Atmospheric', 'Tense'],
    platform: 'YouTube / Festival',
    goal: 'Deliver a tight 3-act visual narrative with strong character motivation.',
    idea: 'In a rain-drenched future city, a quiet archivist discovers an analog tape that reveals a forgotten promise before midnight.',
  },
  {
    id: 'tpl_film_promo',
    name: 'Film Promo / Trailer',
    category: 'Cinema',
    durationSec: 60,
    aspect: '2.39:1',
    genre: 'Film Promo / Trailer',
    toneTags: ['Tense', 'Fast-Paced', 'Cinematic'],
    platform: 'Theatrical / YouTube Premiere',
    goal: 'Hook viewers fast with dramatic montages, percussive sound risers, stinger dialogue, and title cards.',
    idea: 'High-impact teaser cuts opening on silence and breath, escalating through rhythmic chase frames into an explosive title reveal.',
  },
  {
    id: 'tpl_animated_film',
    name: 'Animated Film',
    category: 'Cinema',
    durationSec: 180,
    aspect: '16:9',
    genre: '3D Animated Film',
    toneTags: ['Uplifting', 'Emotional', 'Cinematic'],
    platform: 'YouTube / Family Festival',
    goal: 'Craft expressive stylized worlds, whimsical lighting palettes, and clear character silhouettes.',
    idea: 'A clockwork paperbird leaves an attic workshop to rescue lost lantern sparks floating above a painterly misty valley.',
  },
  {
    id: 'tpl_documentary',
    name: 'Documentary',
    category: 'Cinema',
    durationSec: 600,
    aspect: '16:9',
    genre: 'Documentary',
    toneTags: ['Atmospheric', 'Emotional', 'Minimalist'],
    platform: 'YouTube / Broadcast / OTT',
    goal: 'Blend observational B-roll, archival stills, subject interviews, and grounded voiceover narration.',
    idea: 'Intimate portrait following deep-sea cable divers and coastal communities preserving undersea fiber links.',
  },
  {
    id: 'tpl_talking_head',
    name: 'Talking Head / YouTube',
    category: 'Creator',
    durationSec: 480,
    aspect: '16:9',
    genre: 'Talking Head / YouTube',
    toneTags: ['Minimalist', 'Uplifting'],
    platform: 'YouTube (16:9)',
    goal: 'Open with a sharp 5-second hook, pace presenter A-roll with dynamic B-roll cutaways and lower-thirds.',
    idea: 'Direct-to-camera deep dive breaking down 5 practical cinematography lighting rules with live visual B-roll comparisons.',
  },
  {
    id: 'tpl_explainer',
    name: 'Explainer / Tutorial',
    category: 'Creator',
    durationSec: 120,
    aspect: '16:9',
    genre: 'Explainer / Tutorial',
    toneTags: ['Uplifting', 'Minimalist'],
    platform: 'Website / YouTube / LinkedIn',
    goal: 'Clarify the core user pain point and demonstrate the solution in clear visual chapters.',
    idea: 'A clean step-by-step visual walkthrough showing how creative teams turn rough notes into finished films inside a unified studio.',
  },
  {
    id: 'tpl_social_reel',
    name: 'Social Reel / Shorts',
    category: 'Creator',
    durationSec: 30,
    aspect: '9:16',
    genre: 'Social Reel / Shorts',
    toneTags: ['Fast-Paced', 'Uplifting'],
    platform: 'Instagram Reels / TikTok / Shorts',
    goal: 'Immediate visual hook in frame 1 with punchy vertical framing and captions.',
    idea: 'Three rapid-fire visual transformations from morning coffee steam to a bustling rooftop creative studio at golden hour.',
  },
  {
    id: 'tpl_podcast',
    name: 'Podcast / Interview',
    category: 'Creator',
    durationSec: 1200,
    aspect: '16:9',
    genre: 'Podcast / Interview',
    toneTags: ['Minimalist', 'Emotional'],
    platform: 'YouTube / Spotify Video',
    goal: 'Multi-camera two-shot & closeup coverage with warm key lighting, chapter markers, and highlight clips.',
    idea: 'Candid two-camera studio conversation with a veteran film composer unpacking iconic score breakdowns.',
  },
  {
    id: 'tpl_music_video',
    name: 'Music Video',
    category: 'Commercial',
    durationSec: 180,
    aspect: '2.39:1',
    genre: 'Music Video',
    toneTags: ['Atmospheric', 'Noir', 'Cinematic'],
    platform: 'YouTube / Vevo',
    goal: 'Sync rhythmic visual motifs and dramatic lighting shifts to chorus drops.',
    idea: 'A lone dancer moves through neon-lit empty transit stations as rain freezes mid-air on every beat drop.',
  },
  {
    id: 'tpl_ad',
    name: 'Commercial / Ad',
    category: 'Commercial',
    durationSec: 30,
    aspect: '16:9',
    genre: 'Commercial Ad',
    toneTags: ['Fast-Paced', 'Cinematic', 'Minimalist'],
    platform: 'TV / YouTube Pre-Roll',
    goal: 'Hook viewers in 3 seconds, showcase hero product craft, end with crisp CTA.',
    idea: 'Macro studio shots of a precision matte-black titanium watch emerging from water droplets into warm tungsten key light.',
  },
  {
    id: 'tpl_brand_story',
    name: 'Brand Story',
    category: 'Commercial',
    durationSec: 90,
    aspect: '16:9',
    genre: 'Brand Story',
    toneTags: ['Emotional', 'Cinematic', 'Uplifting'],
    platform: 'YouTube / Keynote',
    goal: 'Build emotional trust by highlighting human craft, heritage, and future vision.',
    idea: 'Behind the hands of independent artisans blending traditional craftsmanship with modern sustainable design.',
  },
];

function renderTemplateIcon(id: string) {
  switch (id) {
    case 'tpl_feature_movie':
      return <Clapperboard className="w-3.5 h-3.5 text-[#F04B5B] shrink-0" />;
    case 'tpl_film_promo':
      return <Megaphone className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
    case 'tpl_animated_film':
      return <Palette className="w-3.5 h-3.5 text-violet-400 shrink-0" />;
    case 'tpl_documentary':
      return <Globe className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
    case 'tpl_talking_head':
      return <User className="w-3.5 h-3.5 text-cyan-400 shrink-0" />;
    case 'tpl_social_reel':
      return <Smartphone className="w-3.5 h-3.5 text-pink-400 shrink-0" />;
    case 'tpl_podcast':
      return <Mic className="w-3.5 h-3.5 text-teal-400 shrink-0" />;
    case 'tpl_music_video':
      return <Music className="w-3.5 h-3.5 text-indigo-400 shrink-0" />;
    case 'tpl_ad':
    case 'tpl_brand_story':
      return <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />;
    default:
      return <Film className="w-3.5 h-3.5 text-zinc-300 shrink-0" />;
  }
}

const DEFAULT_BRIEF: CreativeBrief = {
  goal: 'Create a cohesive visual production ready for storyboard blocking.',
  audience: 'General digital & cinema audience',
  platform: 'YouTube (16:9)',
  language: 'English / Bengali',
  toneTags: ['Cinematic', 'Atmospheric'],
  targetDurationSec: 60,
  styleRef: '35mm anamorphic lens, natural contrast, grounded textures',
  creativity: 'balanced',
};

export function BrainstormPage() {
  const {
    project,
    engineSettings,
    saveState,
    updateProjectMeta,
    addScene,
    updateScene,
    duplicateScene,
    deleteScene,
    reorderScenes,
    addChatMessage,
    applyGeneratedPipeline,
    saveStoryVersion,
    restoreStoryVersion,
    setStoryVersionStatus,
    addIdeaBoardItem,
    resetIdeaWorkspace,
    addGenerationTask,
    updateGenerationTask,
    setStageApproval,
    handoffToPage,
  } = useStudioStore();

  const brief: CreativeBrief = useMemo(
    () => ({ ...DEFAULT_BRIEF, ...(project.creativeBrief ?? {}) }),
    [project.creativeBrief]
  );

  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [leftWidth, setLeftWidth] = useState(252);
  const [rightWidth, setRightWidth] = useState(296);

  const [activeTab, setActiveTab] = useState<MainTab>('idea');
  const [navSearch, setNavSearch] = useState('');
  const [templateCategory, setTemplateCategory] = useState<TemplateCategory>('All');
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [outlineSearch, setOutlineSearch] = useState('');
  const [outlineActFilter, setOutlineActFilter] = useState<'all' | 'act1' | 'act2' | 'act3'>('all');
  const [outlineCompact, setOutlineCompact] = useState(false);
  const [buildingPipeline, setBuildingPipeline] = useState(false);
  const [stageGenerating, setStageGenerating] = useState<'brief' | 'story' | 'script' | 'variations' | 'consistency' | 'refine' | null>(null);
  const [refineSuggestion, setRefineSuggestion] = useState<IdeaRefinementResult | null>(null);
  const [editingRefinedManually, setEditingRefinedManually] = useState(false);
  const [manualRefinedDraft, setManualRefinedDraft] = useState('');
  const [translateOnRefine, setTranslateOnRefine] = useState(false);
  const [rawInputDraft, setRawInputDraft] = useState<string>(() => project.originalIdea || project.ideaNotes || '');
  const [autoSceneCountMode, setAutoSceneCountMode] = useState<'auto' | number>('auto');
  const [autoCharacterCountMode, setAutoCharacterCountMode] = useState<'auto' | number>('auto');
  const [consistencyNotes, setConsistencyNotes] = useState<string | null>(null);
  const [pendingTemplate, setPendingTemplate] = useState<(typeof TEMPLATE_LIBRARY)[number] | null>(null);
  const [rewriting, setRewriting] = useState<'expand' | 'shorten' | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [confirmDeleteSceneId, setConfirmDeleteSceneId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const attachRef = useRef<HTMLInputElement | null>(null);

  const stageValidation = useMemo(() => evaluateStageValidation(project, 'brainstorm'), [project]);

  const flashNotice = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice((cur) => (cur === msg ? null : cur)), 3200);
  };

  useEffect(() => {
    setConfirmDeleteSceneId(null);
    setRawInputDraft(project.originalIdea || project.ideaNotes || '');
  }, [project.id]);

  const updateBrief = (patch: Partial<CreativeBrief>) => {
    updateProjectMeta({ creativeBrief: { ...brief, ...patch } });
  };

  const toggleToneTag = (tag: string) => {
    const exists = brief.toneTags.includes(tag);
    const next = exists
      ? brief.toneTags.filter((t) => t !== tag)
      : [...brief.toneTags, tag].slice(0, 5);
    updateBrief({ toneTags: next });
  };

  const wordCount = useMemo(() => {
    const src =
      activeTab === 'script'
        ? project.storyScript
        : activeTab === 'story'
        ? `${project.logline} ${project.storyScript}`
        : project.ideaNotes;
    return src.trim() ? src.trim().split(/\s+/).length : 0;
  }, [activeTab, project.ideaNotes, project.logline, project.storyScript]);

  const totalSceneDuration = useMemo(
    () => Math.round(project.scenes.reduce((a, s) => a + s.durationSec, 0)),
    [project.scenes]
  );

  const approvedScenesCount = useMemo(
    () => project.scenes.filter((s) => s.approvalStatus === 'approved').length,
    [project.scenes]
  );

  const filteredTemplates = useMemo(() => {
    const q = navSearch.trim().toLowerCase();
    return TEMPLATE_LIBRARY.filter((t) => {
      if (templateCategory !== 'All' && t.category !== templateCategory) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.genre.toLowerCase().includes(q) ||
        t.goal.toLowerCase().includes(q)
      );
    });
  }, [navSearch, templateCategory]);

  const handleSaveCurrentToBoard = () => {
    const notes = project.ideaNotes.trim() || rawInputDraft.trim();
    if (!notes && !project.logline.trim() && !project.storyScript.trim()) {
      flashNotice('Write an idea or story first before saving to the Idea Board.');
      return;
    }
    const created = addIdeaBoardItem({
      title: project.title.trim() || `Idea ${(project.ideaBoard ?? []).length + 1}`,
      format: project.genre || brief.platform || 'Short Film',
      logline: project.logline,
      ideaNotes: notes,
      storyScript: project.storyScript,
      targetDurationSec: brief.targetDurationSec,
      estimatedScenes: project.scenes.length || undefined,
      status: 'developing',
      tags: brief.toneTags,
    });
    flashNotice(`Saved "${created.title}" to Project Idea Board.`);
  };

  const handleLoadBoardItem = (item: IdeaBoardItem) => {
    const activeNotes = project.ideaNotes.trim();
    const alreadySaved = (project.ideaBoard ?? []).some(
      (b) => b.id !== item.id && b.ideaNotes.trim() === activeNotes && activeNotes.length > 0
    );
    if (activeNotes && !alreadySaved) {
      addIdeaBoardItem({
        title: `${project.title || 'Previous Idea'} (Auto-Saved)`,
        format: project.genre || 'Short Film',
        logline: project.logline,
        ideaNotes: project.ideaNotes,
        storyScript: project.storyScript,
        targetDurationSec: brief.targetDurationSec,
        estimatedScenes: project.scenes.length || undefined,
        status: 'developing',
        tags: brief.toneTags,
      });
    }
    updateProjectMeta({
      logline: item.logline || item.title,
      ideaNotes: item.ideaNotes,
      originalIdea: item.ideaNotes,
      storyScript: item.storyScript ?? '',
      genre: item.format || project.genre,
      creativeBrief: {
        ...brief,
        targetDurationSec: item.targetDurationSec ?? brief.targetDurationSec,
      },
    });
    setRawInputDraft(item.ideaNotes);
    setActiveTab('idea');
    flashNotice(`Loaded "${item.title}" onto active Idea canvas.`);
  };

  const versions = project.storyVersions ?? [];
  const filteredVersions = useMemo(() => {
    const q = navSearch.trim().toLowerCase();
    if (!q) return versions;
    return versions.filter(
      (v) =>
        v.label.toLowerCase().includes(q) ||
        v.ideaNotes.toLowerCase().includes(q)
    );
  }, [versions, navSearch]);

  const applyTemplateNow = (tpl: (typeof TEMPLATE_LIBRARY)[number], mode: 'replace' | 'merge') => {
    if (project.ideaNotes.trim() || project.storyScript.trim()) {
      saveStoryVersion(`Auto-backup before ${tpl.name}`, 'draft');
    }
    const nextIdea =
      mode === 'merge' && project.ideaNotes.trim()
        ? `${project.ideaNotes.trim()}\n\n[${tpl.name} Template]\n${tpl.idea}`
        : tpl.idea;
    updateProjectMeta({
      genre: tpl.genre,
      aspectRatio: tpl.aspect,
      ideaNotes: nextIdea,
      logline: mode === 'merge' && project.logline.trim() ? project.logline : tpl.idea,
      creativeBrief: {
        ...brief,
        goal: tpl.goal,
        platform: tpl.platform,
        toneTags: tpl.toneTags,
        targetDurationSec: tpl.durationSec,
      },
    });
    setPendingTemplate(null);
    setActiveTab('idea');
    flashNotice(`Applied "${tpl.name}" (${mode}) — prior draft saved in Version History.`);
  };

  const handleApplyTemplate = (tpl: (typeof TEMPLATE_LIBRARY)[number]) => {
    if (project.ideaNotes.trim().length > 12) {
      setPendingTemplate(tpl);
      return;
    }
    applyTemplateNow(tpl, 'replace');
  };

  const handleDistinctStageGenerate = async (stage: 'brief' | 'story' | 'script') => {
    if (stageGenerating || buildingPipeline) return;
    const baseIdea = project.ideaNotes.trim() || project.logline.trim();
    if (!baseIdea) {
      flashNotice('Enter your video idea first to continue.');
      return;
    }
    setStageGenerating(stage);
    saveStoryVersion(`Before Generate ${stage}`, 'draft');
    const labelMap = {
      brief: 'Generate Creative Brief',
      story: 'Generate Story Treatment',
      script: 'Generate Screenplay Script',
    };
    const taskId = addGenerationTask({
      workspace: 'brainstorm',
      label: labelMap[stage],
      status: 'processing',
      model: 'OpenRouter Free (Story)',
      promptSnapshot: baseIdea.slice(0, 120),
    });
    try {
      const prompt =
        stage === 'brief'
          ? `Create a concise, actionable creative production brief goal & visual style direction for a ${brief.targetDurationSec}s ${project.genre} video (${project.aspectRatio}, Tone: ${brief.toneTags.join(', ')}).\nIdea: ${baseIdea}\nReturn 2 short paragraphs: Goal and Visual Style Reference.`
          : stage === 'story'
          ? `Write a compelling 3-act story treatment (Beginning, Middle, Climax, Ending) for a ${brief.targetDurationSec}s ${project.genre} film.\nIdea: ${baseIdea}\nGoal: ${brief.goal}\nTone: ${brief.toneTags.join(', ')}`
          : `Write a clean, formatted screenplay/voiceover script with scene headings (INT./EXT.), visual action, and crisp dialogue/VO for a ${brief.targetDurationSec}s ${project.genre} video.\nIdea: ${baseIdea}\nLogline: ${project.logline}`;
      const res = await runStudioAgent({
        agentId: 'story-architect',
        skill: stage === 'brief' ? 'brief-builder' : stage === 'story' ? 'story-arc' : 'screenplay-writer',
        prompt,
        systemOverride: 'You are the Lead Story Architect Agent. Output only clean, ready-to-edit production text.',
        settings: engineSettings,
      });
      const text = res.text;
      if (stage === 'brief') {
        const parts = text.split(/\n\n+/);
        updateBrief({
          goal: parts[0]?.trim() || text.trim(),
          styleRef: parts[1]?.trim() || brief.styleRef,
        });
        setActiveTab('brief');
      } else if (stage === 'story') {
        updateProjectMeta({ ideaNotes: text.trim() });
        setActiveTab('story');
      } else {
        updateProjectMeta({ storyScript: text.trim() });
        setActiveTab('script');
      }
      updateGenerationTask(taskId, { status: 'completed' });
      flashNotice(`${labelMap[stage]} complete (prior version preserved).`);
    } catch (err) {
      updateGenerationTask(taskId, {
        status: 'failed',
        error: err instanceof Error ? err.message : 'Generation failed',
      });
      flashNotice(`${labelMap[stage]} failed. Check AI engine settings.`);
    } finally {
      setStageGenerating(null);
    }
  };

  const handleRewriteText = async (mode: 'expand' | 'shorten') => {
    if (rewriting) return;
    const isScript = activeTab === 'script';
    const currentText = isScript ? project.storyScript : project.ideaNotes || project.logline;
    if (!currentText.trim()) {
      flashNotice('Enter an idea or script first.');
      return;
    }
    setRewriting(mode);
    saveStoryVersion(`Before ${mode === 'expand' ? 'Expand' : 'Shorten'}`, 'draft');
    const taskId = addGenerationTask({
      workspace: 'brainstorm',
      label: `${mode === 'expand' ? 'Expand' : 'Shorten'} ${isScript ? 'Script' : 'Idea'}`,
      status: 'processing',
      model: engineSettings.ollamaModel || 'AI Director',
      promptSnapshot: currentText.slice(0, 120),
    });
    try {
      const prompt =
        mode === 'expand'
          ? `Expand and enrich the following ${isScript ? 'screenplay script' : 'film concept'} for a ${brief.targetDurationSec}s ${project.genre} project (Tone: ${brief.toneTags.join(', ')}). Keep it crisp, visual, and production-ready:\n\n${currentText}`
          : `Tighten and shorten the following ${isScript ? 'screenplay script' : 'film concept'} into a sharper, punchier version without losing core dramatic beats:\n\n${currentText}`;
      const res = await runStudioAgent({
        agentId: 'quick-assist',
        skill: 'expand-shorten',
        prompt,
        systemOverride: 'You are the Quick Assist Agent. Output only the revised text without markdown chatter.',
        settings: engineSettings,
      });
      const text = res.text;
      if (isScript) {
        updateProjectMeta({ storyScript: text.trim() });
      } else {
        updateProjectMeta({ ideaNotes: text.trim() });
      }
      updateGenerationTask(taskId, { status: 'completed' });
      flashNotice(
        mode === 'expand'
          ? 'Expanded non-destructively (prior version saved).'
          : 'Shortened non-destructively (prior version saved).'
      );
    } catch (err) {
      updateGenerationTask(taskId, {
        status: 'failed',
        error: err instanceof Error ? err.message : 'Rewrite failed',
      });
      flashNotice('Rewrite failed. Check AI engine settings.');
    } finally {
      setRewriting(null);
    }
  };

  const handleGenerateScriptAndScenes = async (opts?: {
    ideaOverride?: string;
    sceneCountOverride?: number | 'auto';
    characterCountOverride?: number | 'auto';
    genreOverride?: string;
    originalIdeaOverride?: string;
    refinement?: IdeaRefinementResult;
  }) => {
    const idea =
      (opts?.ideaOverride || project.ideaNotes.trim() || rawInputDraft.trim() || project.logline.trim()).trim();
    if (!idea) {
      flashNotice('Enter your story idea or brief input first to activate AI Agents.');
      return;
    }
    if (buildingPipeline) return;
    const originalIdea = (opts?.originalIdeaOverride || project.originalIdea || rawInputDraft || idea).trim();
    const ref = opts?.refinement;
    setBuildingPipeline(true);
    saveStoryVersion(`Pre-generation snapshot`, 'draft');
    const targetScenes: number | 'auto' =
      opts?.sceneCountOverride ??
      (autoSceneCountMode === 'auto'
        ? 'auto'
        : Math.max(2, Math.min(12, autoSceneCountMode)));
    const targetCharacters: number | 'auto' =
      opts?.characterCountOverride ??
      (autoCharacterCountMode === 'auto'
        ? 'auto'
        : Math.max(1, Math.min(4, autoCharacterCountMode)));
    const taskId = addGenerationTask({
      workspace: 'brainstorm',
      label:
        targetScenes === 'auto'
          ? 'Auto-Plan Complete Production Blueprint'
          : `Auto-Plan ${targetScenes} Shots & ${targetCharacters === 'auto' ? 'Cast' : `${targetCharacters} Cast`}`,
      status: 'processing',
      model: engineSettings.ollamaModel || 'AI Production Planner',
      promptSnapshot: idea.slice(0, 140),
    });
    try {
      const output = await generateFullFlowPipeline(
        {
          idea,
          originalIdea,
          refinedMode: ref ? 'refined' : project.productionBlueprint?.refinedMode ?? 'original-kept',
          sceneCount: targetScenes,
          characterCount: targetCharacters,
          targetDurationSec: brief.targetDurationSec,
          stylePreset: opts?.genreOverride || project.genre,
          subgenre: ref?.suggestedSubgenre || brief.subgenre,
          aspectRatio: project.aspectRatio,
          fps: project.fps,
          tone: brief.toneTags.join(', ') || 'Cinematic',
          audience: brief.audience,
          platform: brief.platform,
          language: ref?.languageDetected || brief.language,
          narrativeStructure: brief.narrativeStructure,
          cinematicRefs: brief.cinematicRefs,
          detectedCorrections: ref?.detectedCorrections,
          suggestedImprovements: ref?.suggestedImprovements,
          ambiguities: ref?.ambiguities,
          assumptions: ref?.assumptions,
        },
        engineSettings
      );
      applyGeneratedPipeline({
        title: output.title,
        logline: output.logline,
        genre: output.genre,
        aspectRatio: project.aspectRatio,
        ideaNotes: idea,
        originalIdea,
        storyScript: output.storyScript,
        characters: output.characters,
        scenes: output.scenes,
        audioClips: output.audioClips,
        productionBlueprint: output.productionBlueprint,
        sceneAppearances: output.sceneAppearances,
      });
      saveStoryVersion(
        `Blueprint (${output.productionBlueprint.scenePlans.length} scenes · ${output.scenes.length} shots · ${output.characters.length} cast)`,
        'draft'
      );
      updateGenerationTask(taskId, { status: 'completed' });
      setActiveTab('blueprint');
      flashNotice(
        `Planned ${output.productionBlueprint.scenePlans.length} scenes across ${output.scenes.length} shots (${output.characters.length} cast).`
      );
    } catch (err) {
      updateGenerationTask(taskId, {
        status: 'failed',
        error: err instanceof Error ? err.message : 'Generation failed',
      });
      flashNotice('Auto-planning failed. Check AI engine settings.');
    } finally {
      setBuildingPipeline(false);
    }
  };

  // One-click "Approve Refined & Auto-Build": preserves originalIdea permanently and builds complete ProductionBlueprint
  const handleApplyRefinedAndBuild = async () => {
    if (!refineSuggestion || buildingPipeline) return;
    const ref = refineSuggestion;
    const activeText = (editingRefinedManually ? manualRefinedDraft : ref.refinedIdea).trim() || ref.refinedIdea;
    saveStoryVersion('Before AI Refine & Auto-Build', 'draft');
    updateProjectMeta({
      ideaNotes: activeText,
      originalIdea: ref.originalIdea || project.originalIdea || rawInputDraft,
      genre: ref.suggestedGenre || project.genre,
    });
    setAutoSceneCountMode(ref.suggestedShotCount || ref.suggestedSceneCount);
    setAutoCharacterCountMode(ref.suggestedCharacterCount);
    setRefineSuggestion(null);
    setEditingRefinedManually(false);
    flashNotice('Refined idea accepted (Original preserved) — generating Production Blueprint…');
    await handleGenerateScriptAndScenes({
      ideaOverride: activeText,
      sceneCountOverride: ref.suggestedShotCount || ref.suggestedSceneCount,
      characterCountOverride: ref.suggestedCharacterCount,
      genreOverride: ref.suggestedGenre || project.genre,
      originalIdeaOverride: ref.originalIdea || project.originalIdea || rawInputDraft,
      refinement: ref,
    });
  };

  // Applies the refined text only (preserving permanent originalIdea)
  const handleApplyRefinedOnly = () => {
    if (!refineSuggestion) return;
    const ref = refineSuggestion;
    const activeText = (editingRefinedManually ? manualRefinedDraft : ref.refinedIdea).trim() || ref.refinedIdea;
    saveStoryVersion('Before AI Idea Refine', 'draft');
    updateProjectMeta({
      ideaNotes: activeText,
      originalIdea: ref.originalIdea || project.originalIdea || rawInputDraft,
      genre: ref.suggestedGenre || project.genre,
    });
    setAutoSceneCountMode(ref.suggestedShotCount || ref.suggestedSceneCount);
    setAutoCharacterCountMode(ref.suggestedCharacterCount);
    setRefineSuggestion(null);
    setEditingRefinedManually(false);
    flashNotice('Refined idea applied (original preserved permanently).');
  };

  const handleKeepOriginalIdea = () => {
    const orig = (refineSuggestion?.originalIdea || project.originalIdea || rawInputDraft || project.ideaNotes).trim();
    if (!orig) return;
    updateProjectMeta({
      originalIdea: orig,
      ideaNotes: orig,
    });
    setRefineSuggestion(null);
    setEditingRefinedManually(false);
    flashNotice('Kept your exact original text intact.');
  };

  const handleRefineRawIdea = async (generateAlternative = false) => {
    const raw = (rawInputDraft || project.originalIdea || project.ideaNotes || project.logline).trim();
    if (!raw || stageGenerating) {
      flashNotice('Write a rough idea first before refining.');
      return;
    }
    if (!project.originalIdea) {
      updateProjectMeta({ originalIdea: raw });
    }
    setStageGenerating('refine');
    try {
      const res = await refineRawIdeaText(raw, engineSettings, {
        translateToEnglish: translateOnRefine,
        alternativeTo: generateAlternative ? refineSuggestion?.refinedIdea : undefined,
      });
      setRefineSuggestion(res);
      setManualRefinedDraft(res.refinedIdea);
      setEditingRefinedManually(false);
      flashNotice(
        generateAlternative
          ? 'Generated fresh creative alternative while preserving original text.'
          : res.needsFix
            ? `Refined (${res.languageDetected}) — review comparison & confirm.`
            : `Looks sharp (${res.languageDetected})! Suggested blueprint sizing below.`
      );
    } catch (err) {
      flashNotice(err instanceof Error ? err.message : 'Idea refinement failed.');
    } finally {
      setStageGenerating(null);
    }
  };

  const handleAttachReference = async (file: File) => {
    try {
      const { mediaId, url } = await persistImageSourceToVault(file, file.name);
      const next = [
        ...(project.ideaReferenceAttachments ?? []),
        {
          id: `att_${Math.random().toString(36).slice(2, 8)}`,
          name: file.name,
          kind: file.type.startsWith('image/') ? ('image' as const) : ('document' as const),
          mediaId,
          url,
        },
      ];
      updateProjectMeta({ ideaReferenceAttachments: next });
      flashNotice(`Attached reference "${file.name}" to IDEA.`);
    } catch {
      flashNotice('Could not attach reference file.');
    }
  };

  const handleDirectorChat = async () => {
    const q = chatInput.trim();
    if (!q || chatLoading) return;
    setChatInput('');
    addChatMessage({ role: 'user', content: q });
    setChatLoading(true);
    try {
      const res = await runStudioAgent({
        agentId: 'quick-assist',
        skill: 'fast-chat',
        prompt: `Project: ${project.title} (${project.genre}, ${brief.targetDurationSec}s, ${project.aspectRatio}).\nIdea: ${project.ideaNotes}\nTone: ${brief.toneTags.join(', ')}\nRequest: ${q}`,
        systemOverride: 'You are a concise, practical film director helping shape story structure, pacing, and visual beats.',
        settings: engineSettings,
      });
      addChatMessage({ role: 'assistant', content: res.text });
    } catch {
      addChatMessage({
        role: 'assistant',
        content: 'Could not reach AI engine. Check Settings -> Local AI Engines or API keys.',
      });
    } finally {
      setChatLoading(false);
    }
  };

  const handleGenerateVariations = async () => {
    const seedIdea = project.ideaNotes.trim() || project.logline.trim() || project.title;
    if (!seedIdea || stageGenerating) return;
    setStageGenerating('variations');
    const taskId = addGenerationTask({
      workspace: 'brainstorm',
      label: 'Generate 3 Concept Variations',
      status: 'processing',
      model: 'Master Creative Director',
      promptSnapshot: seedIdea.slice(0, 120),
    });
    try {
      const res = await runStudioAgent({
        agentId: 'master-creative-director',
        skill: 'idea-development',
        prompt: `Generate 3 distinct creative concept variations for "${project.title}" (${project.genre}, ${project.aspectRatio}, ${brief.targetDurationSec}s).\nBase premise: ${seedIdea}\nRespond ONLY as valid JSON array: [{"title":"...","logline":"...","pitch":"2 sentence pitch"}]`,
        settings: engineSettings,
      });
      const cleaned = res.text.replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
      const parsed = JSON.parse(cleaned) as Array<{ title?: string; logline?: string; pitch?: string }>;
      if (Array.isArray(parsed) && parsed.length > 0) {
        updateProjectMeta({
          conceptVariations: parsed.slice(0, 3).map((v, idx) => ({
            id: `cvar_${Date.now()}_${idx}`,
            title: String(v.title || `Concept ${idx + 1}`),
            logline: String(v.logline || ''),
            pitch: String(v.pitch || ''),
          })),
        });
        updateGenerationTask(taskId, { status: 'completed' });
        flashNotice(`Generated ${Math.min(3, parsed.length)} concept variations.`);
      }
    } catch (err) {
      updateGenerationTask(taskId, { status: 'failed', error: err instanceof Error ? err.message : 'Variations failed' });
      flashNotice('Could not generate concept variations.');
    } finally {
      setStageGenerating(null);
    }
  };

  const handleStoryConsistencyReview = async () => {
    if (stageGenerating) return;
    setStageGenerating('consistency');
    setConsistencyNotes(null);
    const localReport = evaluateStageValidation(project, 'brainstorm');
    const summaryPrefix =
      localReport.blockers.length > 0
        ? `Blockers (${localReport.blockers.length}): ${localReport.blockers.map((b) => b.title).join('; ')}`
        : localReport.warnings.length > 0
        ? `Warnings (${localReport.warnings.length}): ${localReport.warnings.map((w) => w.title).join('; ')}`
        : 'All structural metadata checks pass.';
    try {
      const res = await runStudioAgent({
        agentId: 'production-qa',
        skill: 'production-quality-control',
        prompt: `Audit consistency across Creative Brief, Logline, Screenplay, and Scene Outline for "${project.title}" (${project.genre}, ${project.aspectRatio}, ${brief.targetDurationSec}s):\nGoal: ${brief.goal}\nLogline: ${project.logline}\nScenes: ${project.scenes.map((s) => `${s.order}. ${s.title} (${s.durationSec}s)`).join(' | ')}\nScript excerpt: ${project.storyScript.slice(0, 900)}\nGive 3-4 crisp bullet findings or confirm consistency.`,
        settings: engineSettings,
      });
      setConsistencyNotes(`${summaryPrefix}\n\n${res.text}`);
    } catch {
      setConsistencyNotes(summaryPrefix);
    } finally {
      setStageGenerating(null);
    }
  };

  const handleApproveAndOpenCast = () => {
    const report = evaluateStageValidation(project, 'brainstorm');
    if (report.signal === 'RED') {
      flashNotice(`Blocked: ${report.blockers[0]?.title ?? 'Complete idea, screenplay & blueprint before approving.'}`);
      return;
    }
    saveStoryVersion('Approved Blueprint v' + (project.productionBlueprint?.version ?? 1), 'approved');
    if (project.productionBlueprint) {
      updateProjectMeta({
        productionBlueprint: {
          ...project.productionBlueprint,
          approvalMetadata: {
            status: 'approved',
            approvedAt: new Date().toISOString(),
            approvedVersion: project.productionBlueprint.version,
            staleFields: [],
          },
        },
      });
    }
    setStageApproval('brainstorm', true, `Idea & Blueprint (${project.scenes.length} shots, ${project.characters.length} cast) approved`);
    handoffToPage(
      'characters',
      `Approved Blueprint (${project.productionBlueprint?.scenePlans.length ?? project.scenes.length} scenes, ${project.scenes.length} shots, ${project.characters.length} cast) — generate Cast, Appearances & Envs`
    );
  };

  return (
    <div className="flex flex-col h-full w-full bg-transparent text-[#F4F4F5] overflow-hidden select-none">
      {/* SUB-HEADER — Responsive Frosted Glass Shell (Zero Clipping) */}
      <header className="min-h-[50px] py-1.5 shrink-0 border-b border-white/[0.06] bg-[#121212]/40 backdrop-blur-2xl px-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <button
            onClick={() => setLeftOpen((v) => !v)}
            title="Toggle Left Navigator"
            className={`p-2 rounded-lg border transition-colors cursor-pointer ${
              leftOpen
                ? 'border-white/15 bg-white/[0.08] text-[#F4F4F5]'
                : 'border-transparent text-[#A1A1AA] hover:text-[#F4F4F5]'
            }`}
          >
            <PanelLeft className="w-[18px] h-[18px]" />
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#F04B5B]/15 border border-[#F04B5B]/35 text-[#FCA5A5] shrink-0">
              01
            </span>
            <h1 className="text-[15px] font-semibold cx-hero-title truncate">Idea Studio</h1>
          </div>
          {/* Live Validation Pill */}
          <span
            title={stageValidation.blockers[0]?.title || stageValidation.warnings[0]?.title || 'Ready for Approval'}
            className={`hidden md:inline-flex items-center gap-1.5 text-[10.5px] font-mono px-2.5 py-1 rounded-md border shrink-0 ${
              stageValidation.signal === 'APPROVED'
                ? 'border-[#34D399]/40 bg-[#34D399]/10 text-[#34D399]'
                : stageValidation.signal === 'GREEN'
                ? 'border-[#34D399]/40 bg-[#34D399]/10 text-[#34D399]'
                : stageValidation.signal === 'AMBER'
                ? 'border-amber-400/40 bg-amber-400/10 text-amber-300'
                : 'border-[#F87171]/40 bg-[#F87171]/10 text-[#FCA5A5]'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            {stageValidation.signal} · {stageValidation.score}%
          </span>
          <span
            className={`hidden sm:inline-flex items-center gap-1 text-[11px] shrink-0 ${
              saveState === 'error' ? 'text-[#FCA5A5]' : 'text-[#34D399]'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {saveState === 'saving' ? 'Saving...' : saveState === 'error' ? 'Save Failed' : 'Saved'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {statusNotice && (
            <span className="hidden lg:inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-md bg-[#222222] border border-[#292929] text-[#FCA5A5] max-w-[260px] truncate">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span className="truncate">{statusNotice}</span>
            </span>
          )}
          <button
            onClick={handleSaveCurrentToBoard}
            className="h-8 px-2.5 rounded-lg border border-white/10 bg-white/[0.05] hover:bg-white/[0.1] text-[12px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
            title="Save current idea to Project Idea Board"
          >
            <BookmarkPlus className="w-3.5 h-3.5 text-amber-300" />
            <span className="hidden xl:inline">Save to Board</span>
          </button>
          <button
            onClick={() => exportIdeaAndStoryMarkdown(project)}
            className="h-8 px-2.5 rounded-lg border border-white/10 bg-white/[0.05] hover:bg-white/[0.1] text-[12px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
            title="Download full Idea, Story, Idea Board & Scenes as Markdown (.md)"
          >
            <Download className="w-3.5 h-3.5 text-[#A1A1AA]" />
            <span>.MD</span>
          </button>
          <button
            onClick={() => exportIdeaAndStoryTxt(project)}
            className="h-8 px-2.5 rounded-lg border border-white/10 bg-white/[0.05] hover:bg-white/[0.1] text-[12px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
            title="Download organized Production Plan & Scenes as Plain Text (.txt)"
          >
            <FileText className="w-3.5 h-3.5 text-[#A1A1AA]" />
            <span>.TXT</span>
          </button>
          <div className="relative">
            <button
              onClick={() => setResetConfirmOpen((v) => !v)}
              className="h-8 px-2.5 rounded-lg border border-white/10 bg-white/[0.05] hover:bg-rose-500/15 hover:border-rose-400/40 text-[12px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
              title="Reset Idea Canvas or Full Idea Workspace"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#FCA5A5]" />
              <span className="hidden xl:inline">Reset</span>
            </button>
            {resetConfirmOpen && (
              <div className="absolute right-0 top-10 z-50 w-64 p-3 rounded-xl bg-[#18191E] border border-white/15 shadow-2xl space-y-2 text-[11px]">
                <p className="font-semibold text-white">Reset Idea Workspace?</p>
                <p className="text-[#A1A1AA]">
                  A snapshot backup is saved automatically in Version History.
                </p>
                <div className="flex flex-col gap-1.5 pt-1">
                  <button
                    onClick={() => {
                      resetIdeaWorkspace({ keepIdeaBoard: true });
                      setRawInputDraft('');
                      setRefineSuggestion(null);
                      setResetConfirmOpen(false);
                      flashNotice('Active canvas reset — Idea Board & snapshot preserved.');
                    }}
                    className="w-full h-7 px-2.5 rounded-lg bg-[#222222] hover:bg-[#292929] border border-white/10 text-left text-[#F4F4F5] cursor-pointer"
                  >
                    Reset Active Draft (Keep Idea Board)
                  </button>
                  <button
                    onClick={() => {
                      resetIdeaWorkspace({ keepIdeaBoard: false });
                      setRawInputDraft('');
                      setRefineSuggestion(null);
                      setResetConfirmOpen(false);
                      flashNotice('Reset entire Idea workspace including Idea Board.');
                    }}
                    className="w-full h-7 px-2.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-left text-rose-200 cursor-pointer"
                  >
                    Reset Everything (Clear Idea Board too)
                  </button>
                </div>
              </div>
            )}
          </div>
          <button
            onClick={handleApproveAndOpenCast}
            className="cx-btn-primary h-8 px-3.5 text-[12px] inline-flex items-center gap-1.5"
          >
            <span>Approve Idea &amp; Open Cast</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => setRightOpen((v) => !v)}
            title="Toggle Brief Inspector"
            className={`p-2 rounded-lg border transition-colors cursor-pointer ${
              rightOpen
                ? 'border-[#292929] bg-[#222222] text-[#F4F4F5]'
                : 'border-transparent text-[#A1A1AA] hover:text-[#F4F4F5]'
            }`}
          >
            <PanelRight className="w-[18px] h-[18px]" />
          </button>
        </div>
      </header>

      {/* 3-COLUMN WORKSPACE BODY */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* LEFT NAVIGATOR: Templates & Version History */}
        {leftOpen && (
          <>
            <aside
              style={{ width: leftWidth }}
              className="shrink-0 bg-[#1C1C1C]/55 border-r border-white/[0.06] backdrop-blur-xl flex flex-col min-h-0 overflow-hidden"
            >
              <div className="p-3 border-b border-[#292929]">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#A1A1AA] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={navSearch}
                    onChange={(e) => setNavSearch(e.target.value)}
                    placeholder="Search templates & versions..."
                    className="w-full h-8 pl-8 pr-2.5 rounded bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] placeholder:text-[#A1A1AA]/60 focus:outline-none focus:border-[#F04B5B]"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-5">
                {/* Template Library (12 Cinema, Creator & Commercial Formats) */}
                <section>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA] flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5" />
                      Formats &amp; Templates
                    </span>
                    <span className="text-[11px] text-[#A1A1AA]">{filteredTemplates.length}</span>
                  </div>
                  <div className="flex flex-wrap gap-1 mb-2.5">
                    {(['All', 'Cinema', 'Creator', 'Commercial'] as const).map((cat) => (
                      <button
                        key={cat}
                        onClick={() => setTemplateCategory(cat)}
                        className={`px-2 py-0.5 rounded-full text-[10px] border cursor-pointer transition-colors ${
                          templateCategory === cat
                            ? 'bg-[#F04B5B]/20 border-[#F04B5B]/55 text-white font-medium'
                            : 'bg-[#222222] border-white/[0.06] text-[#A1A1AA] hover:text-white'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-1.5">
                    {filteredTemplates.map((tpl) => (
                      <button
                        key={tpl.id}
                        onClick={() => handleApplyTemplate(tpl)}
                        className="w-full text-left p-2.5 rounded-lg bg-[#222222] hover:bg-[#292929] border border-[#292929] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12px] font-medium text-[#F4F4F5] inline-flex items-center gap-1.5 min-w-0">
                            {renderTemplateIcon(tpl.id)}
                            <span className="truncate">{tpl.name}</span>
                          </span>
                          <span className="text-[10px] font-mono text-[#A1A1AA] shrink-0">
                            {tpl.durationSec >= 60
                              ? `${Math.round(tpl.durationSec / 60)}m`
                              : `${tpl.durationSec}s`}{' '}
                            · {tpl.aspect}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#A1A1AA] mt-1 line-clamp-2">{tpl.goal}</p>
                      </button>
                    ))}
                  </div>
                </section>

                {/* Non-Destructive Version History */}
                <section>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA] flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5" />
                      Version History
                    </span>
                    <button
                      onClick={() => {
                        saveStoryVersion();
                        flashNotice('Saved new version snapshot.');
                      }}
                      className="text-[11px] text-[#FCA5A5] hover:underline inline-flex items-center gap-1"
                    >
                      <Save className="w-3 h-3" />
                      Snapshot
                    </button>
                  </div>

                  {filteredVersions.length === 0 ? (
                    <div className="p-3 rounded bg-[#222222]/60 border border-dashed border-[#292929] text-[11px] text-[#A1A1AA]">
                      No saved versions yet. Click <strong>Save Version</strong> or generate a script to create a non-destructive snapshot.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {filteredVersions.map((ver) => (
                        <div
                          key={ver.id}
                          className="p-2.5 rounded bg-[#222222] border border-[#292929] space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[12px] font-medium text-[#F4F4F5] truncate">
                              v{ver.versionNo} · {ver.label}
                            </span>
                            <button
                              onClick={() =>
                                setStoryVersionStatus(
                                  ver.id,
                                  ver.status === 'approved' ? 'draft' : 'approved'
                                )
                              }
                              className={`text-[10px] px-1.5 py-0.5 rounded inline-flex items-center gap-1 border ${
                                ver.status === 'approved'
                                  ? 'border-[#34D399]/40 bg-[#34D399]/10 text-[#34D399]'
                                  : 'border-[#292929] bg-[#1C1C1C] text-[#A1A1AA]'
                              }`}
                            >
                              {ver.status === 'approved' ? (
                                <CheckCircle2 className="w-2.5 h-2.5" />
                              ) : (
                                <Clock className="w-2.5 h-2.5" />
                              )}
                              {ver.status === 'approved' ? 'Approved' : 'Draft'}
                            </button>
                          </div>
                          <p className="text-[11px] text-[#A1A1AA] line-clamp-2">
                            {ver.ideaNotes || ver.logline || 'Empty snapshot'}
                          </p>
                          <div className="flex items-center justify-between pt-1">
                            <span className="text-[10px] text-[#A1A1AA]">
                              {new Date(ver.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            <button
                              onClick={() => {
                                restoreStoryVersion(ver.id);
                                flashNotice(`Restored v${ver.versionNo} (${ver.label}).`);
                              }}
                              className="text-[11px] text-[#F4F4F5] hover:text-[#F04B5B] inline-flex items-center gap-1"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Restore
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </aside>
            <ResizeHandle
              direction="horizontal"
              onDelta={(dx) => setLeftWidth((w) => Math.max(210, Math.min(360, w + dx)))}
            />
          </>
        )}

        {/* MAIN CANVAS: 6 Spec Tabs (Idea Input | Production Blueprint | Brief | Story | Script | Cuts) */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#121212] overflow-hidden">
          {/* Simplified Clean Icon Tab Bar */}
          <div className="min-h-[44px] py-1 shrink-0 border-b border-white/[0.06] bg-[#121212]/35 backdrop-blur-xl px-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  {
                    id: 'board',
                    label: `Idea Board (${(project.ideaBoard ?? []).length})`,
                    icon: LayoutGrid,
                  },
                  { id: 'idea', label: 'Idea', icon: Lightbulb },
                  { id: 'brief', label: 'Brief', icon: ClipboardList },
                  { id: 'story', label: 'Story', icon: BookOpen },
                  { id: 'script', label: 'Script', icon: FileText },
                  {
                    id: 'blueprint',
                    label: `Blueprint (${project.productionBlueprint?.scenePlans.length ?? project.scenes.length})`,
                    icon: Layers,
                  },
                  { id: 'outline', label: `Cuts (${project.scenes.length})`, icon: Scissors },
                ] as { id: MainTab; label: string; icon: typeof Lightbulb }[]
              ).map((tab) => {
                const active = activeTab === tab.id;
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`h-8 px-2.5 rounded-lg text-[12px] font-medium border transition-all whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
                      active
                        ? 'border-[#F04B5B]/50 bg-gradient-to-r from-[#F04B5B]/26 to-[#DC2626]/20 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]'
                        : 'border-transparent text-[#A1A1AA] hover:text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#F04B5B]' : 'text-zinc-400'}`} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="text-[11px] text-[#A1A1AA] font-mono hidden sm:block">
              {wordCount} words · {totalSceneDuration}s runtime
            </div>
          </div>

          {/* Template Replace / Merge Confirmation Strip (Guide Section 4.3) */}
          {pendingTemplate && (
            <div className="shrink-0 px-4 py-2 bg-[#E7A33E]/10 border-b border-[#E7A33E]/35 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="text-[#F4F4F5]">
                Apply <strong>{pendingTemplate.name}</strong> template? You already have an active draft.
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => applyTemplateNow(pendingTemplate, 'merge')}
                  className="h-6 px-2.5 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[#F4F4F5]"
                >
                  Merge with Draft
                </button>
                <button
                  onClick={() => applyTemplateNow(pendingTemplate, 'replace')}
                  className="h-6 px-2.5 rounded bg-[#F04B5B] hover:bg-[#DC2626] text-white font-medium"
                >
                  Replace (Backup Saved)
                </button>
                <button
                  onClick={() => setPendingTemplate(null)}
                  className="h-6 px-2 text-[#A1A1AA] hover:text-[#F4F4F5]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Tab Content Area */}
          <div className="flex-1 overflow-y-auto p-5 select-text">
            {/* Director Linked Requirements Bar */}
            <div className="max-w-5xl mx-auto mb-4 px-3.5 py-2.5 rounded-xl border border-white/[0.08] bg-white/[0.03] flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-2 text-zinc-300">
                <span className="font-semibold text-white">Director Pipeline Links:</span>
                <span className="px-2 py-0.5 rounded bg-black/40 border border-white/10 font-mono">
                  Cast: {project.characters.length}/{project.productionBlueprint?.characterRequirements.length ?? project.characters.length}
                </span>
                <span className="px-2 py-0.5 rounded bg-black/40 border border-white/10 font-mono">
                  Shots: {project.scenes.length}
                </span>
                <span className="px-2 py-0.5 rounded bg-black/40 border border-white/10 font-mono">
                  Gallery: {(project.mediaLibrary ?? []).length}
                </span>
              </div>
              <button
                onClick={() => {
                  const res = useStudioStore.getState().syncPipelineAcrossPages('idea');
                  flashNotice(`Synced requirements across Cast (+${res.syncedCharacters}) & Board (${res.syncedScenes} shots updated).`);
                }}
                className="h-7 px-3 rounded-lg bg-[#F04B5B]/20 hover:bg-[#F04B5B]/30 border border-[#F04B5B]/45 text-[#FCA5A5] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Sync Requirements to Cast &amp; Board</span>
              </button>
            </div>

            {activeTab === 'idea' && (
              <div className="max-w-5xl mx-auto space-y-4">
                {/* 3-STEP GUIDED FLOW: Raw idea → AI refine → Auto blueprint → Cast */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    {
                      step: '01',
                      title: 'Write Raw Idea',
                      desc: 'Any language, typos are fine',
                      done: Boolean(refineSuggestion) || project.scenes.length > 0,
                      active: !refineSuggestion && project.scenes.length === 0,
                    },
                    {
                      step: '02',
                      title: 'AI Fix & Refine',
                      desc: 'Corrected + sized automatically',
                      done: Boolean(refineSuggestion) || project.scenes.length > 0,
                      active: Boolean(refineSuggestion),
                    },
                    {
                      step: '03',
                      title: 'Confirm Blueprint',
                      desc: 'Scenes · Angles · Cast ready',
                      done: project.scenes.length > 0,
                      active: project.scenes.length > 0 && !refineSuggestion,
                    },
                  ].map((s) => (
                    <div
                      key={s.step}
                      className={`p-2.5 rounded-lg border flex items-center gap-2.5 ${
                        s.active
                          ? 'border-[#F04B5B]/60 bg-[#F04B5B]/10'
                          : s.done
                          ? 'border-[#34D399]/35 bg-[#34D399]/[0.06]'
                          : 'border-[#292929] bg-[#1C1C1C]'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 shrink-0 rounded-full flex items-center justify-center text-[11px] font-mono font-bold ${
                          s.done
                            ? 'bg-[#34D399]/20 text-[#34D399]'
                            : s.active
                            ? 'bg-[#F04B5B] text-white'
                            : 'bg-[#222222] text-[#A1A1AA]'
                        }`}
                      >
                        {s.done ? '✓' : s.step}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[12px] font-semibold text-[#F4F4F5] truncate">{s.title}</div>
                        <div className="text-[10px] text-[#A1A1AA] truncate">{s.desc}</div>
                      </div>
                    </div>
                  ))}
                </div>

                {!project.ideaNotes.trim() && (
                  <div className="p-4 rounded-xl bg-[#1C1C1C] border border-dashed border-[#292929] space-y-2.5">
                    <p className="text-[13px] font-medium text-[#F4F4F5]">
                      Write your video idea in any language, or pick a production format:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {TEMPLATE_LIBRARY.slice(0, 8).map((tpl) => (
                        <button
                          key={tpl.id}
                          onClick={() => applyTemplateNow(tpl, 'replace')}
                          className="h-7 px-2.5 rounded-lg bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[11px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {renderTemplateIcon(tpl.id)}
                          <span>{tpl.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-medium text-[#A1A1AA] uppercase tracking-wider">
                      Project Title
                    </label>
                    <input
                      value={project.title}
                      onChange={(e) => updateProjectMeta({ title: e.target.value })}
                      className="w-full h-9 px-3 rounded bg-[#1C1C1C] border border-[#292929] text-[13px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                      placeholder="Enter project title..."
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-medium text-[#A1A1AA] uppercase tracking-wider">
                      One-Line Logline
                    </label>
                    <input
                      value={project.logline}
                      onChange={(e) => updateProjectMeta({ logline: e.target.value })}
                      className="w-full h-9 px-3 rounded bg-[#1C1C1C] border border-[#292929] text-[13px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                      placeholder="A single-sentence hook..."
                    />
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#171717]/90 backdrop-blur-xl border border-white/[0.08] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <label className="text-[11px] font-semibold text-[#F4F4F5] uppercase tracking-wider block">
                        Step 1 · Original Idea Canvas (Click Preset Dropdown or Type Naturally)
                      </label>
                      <p className="text-[11px] text-[#A1A1AA]">
                        Pick a quick story concept from the dropdown or type raw notes — AI refines grammar &amp; plans all scenes automatically.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <QuickOptionSelect
                        placeholder="✨ Click Starter Concept..."
                        options={[
                          ...TEMPLATE_LIBRARY.map((t) => ({
                            label: `${t.name} (${t.genre} · ${t.durationSec}s)`,
                            value: `${t.id}:::${t.idea}`,
                          })),
                          {
                            label: 'Bangla Rain Noir Courier Thriller',
                            value: 'bangla_courier:::Ekta bristy veja rate ekjon courier neon sohor par hoye ekta encrypted drive pouchate jacche, kintu pichone chaya chase korche.',
                          },
                          {
                            label: 'Bengali Emotional Homecoming Short Film',
                            value: 'bangla_home:::Bochor por gram er barite fire asha ekjon chitroshilpir golpo, purono chithir moddhe lukiye thaka rahosyo.',
                          },
                        ]}
                        onPick={(picked) => {
                          const [tplId, ideaText] = picked.split(':::');
                          const matchedTpl = TEMPLATE_LIBRARY.find((t) => t.id === tplId);
                          if (matchedTpl) {
                            applyTemplateNow(matchedTpl, 'replace');
                            setRawInputDraft(matchedTpl.idea);
                          } else if (ideaText) {
                            setRawInputDraft(ideaText);
                            updateProjectMeta({ originalIdea: ideaText, ideaNotes: ideaText });
                          }
                        }}
                        className="max-w-[230px]"
                      />
                      <label className="text-[11px] text-[#A1A1AA] inline-flex items-center gap-1.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={translateOnRefine}
                          onChange={(e) => setTranslateOnRefine(e.target.checked)}
                          className="accent-[#F04B5B]"
                        />
                        <span>Translate to English</span>
                      </label>
                      <input
                        ref={attachRef}
                        type="file"
                        accept="image/*,.txt,.md,.pdf"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleAttachReference(f);
                          e.target.value = '';
                        }}
                      />
                      <button
                        onClick={() => attachRef.current?.click()}
                        className="h-8 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[#F4F4F5] text-[11.5px] inline-flex items-center gap-1.5 cursor-pointer"
                        title="Attach reference moodboard or document"
                      >
                        <ImagePlus className="w-4 h-4 text-[#A1A1AA]" />
                        <span>Attach Ref ({(project.ideaReferenceAttachments ?? []).length})</span>
                      </button>
                      <button
                        onClick={() => void handleRefineRawIdea(false)}
                        disabled={stageGenerating !== null || buildingPipeline}
                        className="h-8 px-3.5 rounded-lg bg-[#F04B5B]/20 hover:bg-[#F04B5B]/30 border border-[#F04B5B]/45 text-[#FCA5A5] text-[11.5px] font-medium inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        {stageGenerating === 'refine' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                        <span>{stageGenerating === 'refine' ? 'Analyzing & Refining...' : 'AI Fix & Refine Idea'}</span>
                      </button>
                    </div>
                  </div>
                  <textarea
                    value={rawInputDraft}
                    onChange={(e) => {
                      const val = e.target.value;
                      setRawInputDraft(val);
                      updateProjectMeta({
                        originalIdea: project.originalIdea || val,
                        ideaNotes: project.ideaNotes === project.originalIdea || !project.ideaNotes ? val : project.ideaNotes,
                      });
                    }}
                    rows={5}
                    placeholder="Write your idea in any language (English, Bengali, Hindi, Arabic, Japanese, etc.) — AI will refine it and build your complete Production Blueprint..."
                    className="w-full p-3.5 rounded-xl bg-[#121212] border border-white/10 text-[13px] leading-relaxed text-[#F4F4F5] placeholder:text-[#A1A1AA]/50 focus:outline-none focus:border-[#F04B5B] resize-y"
                  />

                  {/* Multi-Format Upload & Deliverable Extractor (Image / Video / Story / Audio) */}
                  <IdeaUploadExtractorCard
                    rawIdeaText={rawInputDraft}
                    onNotify={flashNotice}
                  />

                  {refineSuggestion && (
                    <div className="p-4 rounded-xl bg-[#171717]/95 border border-[#F04B5B]/45 space-y-3 text-[12px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#FCA5A5]">
                          Step 2 · Original vs Refined ({refineSuggestion.languageDetected}) · {refineSuggestion.suggestedSceneCount} Scenes / {refineSuggestion.suggestedShotCount} Shots · {refineSuggestion.suggestedCharacterCount} Cast · {refineSuggestion.suggestedDurationSec}s
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            onClick={handleKeepOriginalIdea}
                            className="h-7 px-2.5 rounded-full bg-white/10 text-white/80 hover:text-white text-[11px] cursor-pointer"
                          >
                            Keep Original
                          </button>
                          <button
                            onClick={handleApplyRefinedOnly}
                            className="h-7 px-2.5 rounded-full bg-[#F04B5B]/25 hover:bg-[#F04B5B]/35 border border-[#F04B5B]/45 text-[#FCA5A5] text-[11px] font-medium cursor-pointer"
                          >
                            Use Refined Version
                          </button>
                          <button
                            onClick={() => setEditingRefinedManually((v) => !v)}
                            className="h-7 px-2.5 rounded-full bg-white/10 hover:bg-white/15 text-white/85 text-[11px] cursor-pointer"
                          >
                            {editingRefinedManually ? 'Done Editing' : 'Edit Manually'}
                          </button>
                          <button
                            onClick={() => void handleRefineRawIdea(true)}
                            disabled={stageGenerating === 'refine'}
                            className="h-7 px-2.5 rounded-full bg-white/10 hover:bg-white/15 text-white/85 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Generate Alternative</span>
                          </button>
                          {versions.length > 0 && (
                            <button
                              onClick={() => {
                                restoreStoryVersion(versions[0].id);
                                setRefineSuggestion(null);
                                flashNotice(`Restored v${versions[0].versionNo} (${versions[0].label}).`);
                              }}
                              className="h-7 px-2.5 rounded-full bg-white/10 hover:bg-white/15 text-white/85 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Restore Previous</span>
                            </button>
                          )}
                          <button
                            onClick={() => void handleApplyRefinedAndBuild()}
                            disabled={buildingPipeline}
                            className="h-7 px-3 rounded-full bg-[#34D399] hover:bg-[#28BD4D] text-black font-semibold text-[11px] inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                          >
                            {buildingPipeline ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Sparkles className="w-3 h-3" />
                            )}
                            <span>Confirm &amp; Build Blueprint</span>
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="p-2.5 rounded-lg bg-black/35 border border-white/10 space-y-1">
                          <div className="text-[10px] uppercase tracking-wider text-[#A1A1AA]">Original Idea (Preserved)</div>
                          <p className="text-[#F4F4F5]/80 leading-relaxed select-text">{refineSuggestion.originalIdea}</p>
                        </div>
                        <div className="p-2.5 rounded-lg bg-black/35 border border-[#34D399]/35 space-y-1">
                          <div className="text-[10px] uppercase tracking-wider text-[#34D399]">AI Refined Proposal</div>
                          {editingRefinedManually ? (
                            <textarea
                              value={manualRefinedDraft}
                              onChange={(e) => setManualRefinedDraft(e.target.value)}
                              rows={3}
                              className="w-full p-2 rounded bg-[#121212] border border-white/20 text-[#F4F4F5] text-[12px]"
                            />
                          ) : (
                            <p className="text-emerald-200 leading-relaxed select-text">{refineSuggestion.refinedIdea}</p>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                        {refineSuggestion.detectedCorrections.length > 0 && (
                          <div className="p-2 rounded bg-white/[0.04] border border-white/10 text-amber-200">
                            <strong className="block text-[10px] uppercase">Detected Corrections</strong>
                            {refineSuggestion.detectedCorrections.join(' · ')}
                          </div>
                        )}
                        {refineSuggestion.suggestedImprovements.length > 0 && (
                          <div className="p-2 rounded bg-white/[0.04] border border-white/10 text-[#FCA5A5]">
                            <strong className="block text-[10px] uppercase">Suggested Improvements</strong>
                            {refineSuggestion.suggestedImprovements.join(' · ')}
                          </div>
                        )}
                        {refineSuggestion.assumptions.length > 0 && (
                          <div className="p-2 rounded bg-white/[0.04] border border-white/10 text-[#A1A1AA]">
                            <strong className="block text-[10px] uppercase">Clear Assumptions</strong>
                            {refineSuggestion.assumptions.join(' · ')}
                          </div>
                        )}
                      </div>
                      {refineSuggestion.clarificationQuestion && (
                        <div className="p-2 rounded bg-amber-500/15 border border-amber-400/35 text-[11px] text-amber-200 flex items-center gap-2">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>Clarification Needed: {refineSuggestion.clarificationQuestion}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Live Production Blueprint Dashboard: Cuts / Scenes / Camera Angles / Cast / Locations */}
                <div className="p-4 rounded-xl bg-[#1C1C1C] border border-[#292929] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[12px] font-semibold text-white">
                      Step 3 · Auto-Configured Production Blueprint (Everything Planned Before Cast)
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={String(autoSceneCountMode)}
                        onChange={(e) =>
                          setAutoSceneCountMode(
                            e.target.value === 'auto' ? 'auto' : Number(e.target.value)
                          )
                        }
                        className="h-7 px-2 rounded bg-[#222222] border border-[#292929] text-[11px] text-zinc-200"
                        title="Scene Count Selection"
                      >
                        <option value="auto">Auto Cuts/Scenes</option>
                        <option value="3">3 Scenes</option>
                        <option value="4">4 Scenes</option>
                        <option value="5">5 Scenes</option>
                        <option value="6">6 Scenes</option>
                        <option value="8">8 Scenes</option>
                      </select>
                      <select
                        value={String(autoCharacterCountMode)}
                        onChange={(e) =>
                          setAutoCharacterCountMode(
                            e.target.value === 'auto' ? 'auto' : Number(e.target.value)
                          )
                        }
                        className="h-7 px-2 rounded bg-[#222222] border border-[#292929] text-[11px] text-zinc-200"
                        title="Cast Count Selection"
                      >
                        <option value="auto">Auto Cast</option>
                        <option value="1">1 Cast</option>
                        <option value="2">2 Cast</option>
                        <option value="3">3 Cast</option>
                        <option value="4">4 Cast</option>
                      </select>
                      <button
                        onClick={() => void handleGenerateScriptAndScenes()}
                        disabled={buildingPipeline || stageGenerating !== null}
                        className="h-8 px-3.5 rounded-lg bg-[#F04B5B] hover:bg-[#DC2626] text-[11.5px] font-medium text-white inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        {buildingPipeline ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Sparkles className="w-4 h-4" />
                        )}
                        <span>{project.scenes.length > 0 ? 'Re-plan Blueprint' : 'Generate Blueprint'}</span>
                      </button>
                      <button
                        onClick={() => setActiveTab('blueprint')}
                        className="h-8 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[11.5px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>Edit 12-Section Blueprint</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                    <div className="p-2.5 rounded-lg bg-[#171717] border border-[#323232]">
                      <div className="text-[#A1A1AA]">Scenes / Shots</div>
                      <div className="text-base font-bold text-white font-mono mt-0.5">
                        {project.productionBlueprint?.scenePlans.length ?? project.scenes.length} Scenes · {project.scenes.length} Shots
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#171717] border border-[#323232]">
                      <div className="text-[#A1A1AA]">Planned Characters</div>
                      <div className="text-base font-bold text-emerald-300 font-mono mt-0.5">
                        {project.characters.length} Cast
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#171717] border border-[#323232]">
                      <div className="text-[#A1A1AA]">Camera Angles Ready</div>
                      <div className="text-base font-bold text-sky-300 font-mono mt-0.5">
                        {new Set(project.scenes.map((s) => s.cameraAngle || 'Eye-Level')).size} Types
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#171717] border border-[#323232]">
                      <div className="text-[#A1A1AA]">Total Runtime</div>
                      <div className="text-base font-bold text-amber-300 font-mono mt-0.5">
                        {totalSceneDuration}s
                      </div>
                    </div>
                  </div>

                  {project.scenes.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                      {project.scenes.map((sc) => (
                        <div key={sc.id} className="p-2.5 rounded-lg bg-[#171717] border border-[#292929] text-[11px] space-y-1">
                          <div className="flex items-center justify-between gap-2 font-semibold text-white">
                            <span>S{String(sc.order).padStart(2, '0')} · {sc.title}</span>
                            <span className="font-mono text-[10px] text-amber-300">{sc.durationSec}s</span>
                          </div>
                          <div className="text-[10px] text-sky-300 font-mono truncate">
                            {sc.shotType || 'Wide Shot'} · {sc.cameraAngle || 'Eye-Level'} · {sc.cameraMove}
                          </div>
                          <div className="text-[10px] text-zinc-400 truncate">
                            Env: {sc.location || 'Primary Set'} ({sc.timeOfDay || 'Night'})
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {project.characters.length > 0 && (
                    <div className="pt-1 border-t border-[#323232] space-y-1.5">
                      <div className="text-[10px] uppercase tracking-wider text-[#A1A1AA]">
                        Cast locked from story ({project.characters.length})
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {project.characters.map((c) => (
                          <span
                            key={c.id}
                            className="text-[10px] px-2 py-0.5 rounded-full bg-[#171717] border border-[#323232] text-zinc-300"
                          >
                            <strong className="text-white">{c.name}</strong>
                            <span className="text-[#A1A1AA]"> · {c.role}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="p-3.5 rounded bg-[#1C1C1C] border border-[#292929] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      onClick={() => void handleGenerateVariations()}
                      disabled={stageGenerating !== null || buildingPipeline}
                      className="h-8 px-3 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] disabled:opacity-50 text-[12px] text-[#F4F4F5] inline-flex items-center gap-1.5"
                    >
                      {stageGenerating === 'variations' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>3 Variations</span>
                    </button>
                    <button
                      onClick={() => handleDistinctStageGenerate('brief')}
                      disabled={stageGenerating !== null || buildingPipeline}
                      className="h-8 px-3 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] disabled:opacity-50 text-[12px] text-[#F4F4F5] inline-flex items-center gap-1.5"
                    >
                      {stageGenerating === 'brief' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>1. Generate Brief</span>
                    </button>
                    <button
                      onClick={() => handleDistinctStageGenerate('story')}
                      disabled={stageGenerating !== null || buildingPipeline}
                      className="h-8 px-3 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] disabled:opacity-50 text-[12px] text-[#F4F4F5] inline-flex items-center gap-1.5"
                    >
                      {stageGenerating === 'story' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>2. Generate Story</span>
                    </button>
                    <button
                      onClick={() => handleDistinctStageGenerate('script')}
                      disabled={stageGenerating !== null || buildingPipeline}
                      className="h-8 px-3 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] disabled:opacity-50 text-[12px] text-[#F4F4F5] inline-flex items-center gap-1.5"
                    >
                      {stageGenerating === 'script' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>3. Generate Script</span>
                    </button>
                    <button
                      onClick={() => void handleStoryConsistencyReview()}
                      disabled={stageGenerating !== null}
                      className="h-8 px-3 rounded bg-[#222222] hover:bg-[#292929] border border-emerald-500/35 disabled:opacity-50 text-[12px] text-emerald-300 inline-flex items-center gap-1.5"
                    >
                      {stageGenerating === 'consistency' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>QA Review</span>
                    </button>
                  </div>
                  <button
                    onClick={() => void handleGenerateScriptAndScenes()}
                    disabled={buildingPipeline || stageGenerating !== null}
                    className="h-8 px-3.5 rounded bg-[#F04B5B] hover:bg-[#DC2626] disabled:opacity-50 text-[12px] font-medium text-white inline-flex items-center gap-1.5"
                  >
                    {buildingPipeline ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>{buildingPipeline ? 'Building Blueprint...' : project.scenes.length > 0 ? 'Rebuild Scene Blueprint' : 'Create Scene Blueprint'}</span>
                  </button>
                </div>

                {project.conceptVariations && project.conceptVariations.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    {project.conceptVariations.map((cv) => (
                      <div key={cv.id} className="p-3 rounded bg-[#1C1C1C] border border-[#292929] space-y-1.5">
                        <div className="text-[12px] font-semibold text-white">{cv.title}</div>
                        <div className="text-[11px] text-[#FCA5A5] italic">{cv.logline}</div>
                        <p className="text-[11px] text-[#A1A1AA]">{cv.pitch}</p>
                        <button
                          onClick={() => {
                            saveStoryVersion('Before Concept Variation', 'draft');
                            updateProjectMeta({ logline: cv.logline, ideaNotes: `${cv.title}\n\n${cv.pitch}` });
                            flashNotice(`Applied concept variation "${cv.title}" (prior draft backed up).`);
                          }}
                          className="h-6 px-2.5 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[10px] text-white cursor-pointer"
                        >
                          Use This Pitch
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {consistencyNotes && (
                  <div className="p-3.5 rounded bg-[#1C1C1C] border border-emerald-500/35 text-[12px] text-emerald-100 whitespace-pre-wrap select-text">
                    <div className="font-semibold text-emerald-300 mb-1">Production QA · Story Consistency Review</div>
                    {consistencyNotes}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'blueprint' && (
              <div className="max-w-5xl mx-auto">
                <ProductionBlueprintWorkspace
                  onBuildBlueprint={() => handleGenerateScriptAndScenes()}
                  buildingPipeline={buildingPipeline}
                  onNotify={flashNotice}
                />
              </div>
            )}

            {activeTab === 'brief' && (
              <div className="max-w-4xl mx-auto space-y-4">
                <div className="p-4 rounded bg-[#1C1C1C] border border-[#292929] space-y-4">
                  <div className="flex items-center justify-between border-b border-[#292929] pb-2.5">
                    <h2 className="text-[13px] font-semibold text-[#F4F4F5] flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-[#F04B5B]" />
                      Structured Creative Brief
                    </h2>
                    <span className="text-[11px] text-[#A1A1AA]">
                      Guides AI Script, Storyboard & Image Prompts
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-medium text-[#A1A1AA] uppercase tracking-wider">
                      Production Goal
                    </label>
                    <textarea
                      value={brief.goal}
                      onChange={(e) => updateBrief({ goal: e.target.value })}
                      rows={3}
                      className="w-full p-2.5 rounded bg-[#222222] border border-[#292929] text-[13px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-medium text-[#A1A1AA] uppercase tracking-wider">
                        Target Audience
                      </label>
                      <QuickOptionSelect
                        placeholder="Quick Pick Audience..."
                        options={[
                          'General digital & cinema audience',
                          'Gen-Z Shorts & YouTube creators',
                          'Bangladeshi drama & thriller viewers',
                          'Brand executives & product buyers',
                          'Global film festival & indie audience',
                        ]}
                        onPick={(val) => updateBrief({ audience: val })}
                        className="w-full"
                      />
                      <input
                        value={brief.audience}
                        onChange={(e) => updateBrief({ audience: e.target.value })}
                        className="w-full h-9 px-2.5 rounded-lg bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-medium text-[#A1A1AA] uppercase tracking-wider">
                        Delivery Platform
                      </label>
                      <QuickOptionSelect
                        placeholder="Quick Pick Platform..."
                        options={[
                          'YouTube (16:9)',
                          'Reels / TikTok / YouTube Shorts (9:16)',
                          'Cinema Scope Feature (2.39:1)',
                          'Instagram Feed / Square (1:1)',
                          'TV Commercial / Broadcast',
                        ]}
                        onPick={(val) => updateBrief({ platform: val })}
                        className="w-full"
                      />
                      <input
                        value={brief.platform}
                        onChange={(e) => updateBrief({ platform: e.target.value })}
                        className="w-full h-9 px-2.5 rounded-lg bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-medium text-[#A1A1AA] uppercase tracking-wider">
                        Language
                      </label>
                      <QuickOptionSelect
                        placeholder="Quick Pick Language..."
                        options={[
                          'English / Bengali',
                          'Bengali',
                          'Banglish (Mixed Natural)',
                          'English',
                          'Bengali Audio + English Subtitles',
                        ]}
                        onPick={(val) => updateBrief({ language: val })}
                        className="w-full"
                      />
                      <input
                        value={brief.language}
                        onChange={(e) => updateBrief({ language: e.target.value })}
                        className="w-full h-9 px-2.5 rounded-lg bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-[11px] font-medium text-[#A1A1AA] uppercase tracking-wider">
                        Visual Style Reference &amp; Lens Direction
                      </label>
                      <QuickOptionSelect
                        placeholder="Pick Style Preset..."
                        options={[
                          '35mm anamorphic lens, natural contrast, grounded textures',
                          'Cyberpunk neon noir, rain reflections, deep cyan & crimson rim light',
                          'Bright minimalist commercial studio lighting, shallow f/1.4 DOF',
                          'Warm golden hour naturalism, Kodak 2383 film grain',
                          'Stylized high-contrast anime feature film aesthetic',
                        ]}
                        onPick={(val) => updateBrief({ styleRef: val })}
                        className="max-w-[260px]"
                      />
                    </div>
                    <textarea
                      value={brief.styleRef}
                      onChange={(e) => updateBrief({ styleRef: e.target.value })}
                      rows={2}
                      className="w-full p-2.5 rounded-lg bg-[#222222] border border-[#292929] text-[13px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-medium text-[#A1A1AA] uppercase tracking-wider">
                        Subgenre &amp; Narrative Structure
                      </label>
                      <QuickOptionSelect
                        placeholder="Pick Subgenre Preset..."
                        options={[
                          'Cyberpunk Noir Thriller',
                          'Emotional Family Drama',
                          'Sci-Fi Mystery',
                          'High-Energy Product Ad',
                          'Artisan Documentary',
                          'Supernatural Suspense',
                        ]}
                        onPick={(val) => updateBrief({ subgenre: val })}
                        className="w-full"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          value={brief.subgenre ?? ''}
                          onChange={(e) => updateBrief({ subgenre: e.target.value })}
                          placeholder="Subgenre (e.g. Cyberpunk Noir)"
                          className="h-9 px-2.5 rounded-lg bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5]"
                        />
                        <select
                          value={brief.narrativeStructure ?? 'three-act'}
                          onChange={(e) =>
                            updateBrief({
                              narrativeStructure: e.target.value as CreativeBrief['narrativeStructure'],
                            })
                          }
                          className="h-9 px-2 rounded-lg bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5]"
                        >
                          <option value="three-act">3-Act Feature Arc</option>
                          <option value="heros-journey">Hero&apos;s Journey</option>
                          <option value="commercial-hook">Commercial Hook-Benefit-CTA</option>
                          <option value="documentary-arc">Documentary Investigative Arc</option>
                        </select>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-medium text-[#A1A1AA] uppercase tracking-wider">
                        Cinematic References (Films / DP Style)
                      </label>
                      <QuickOptionSelect
                        placeholder="Pick Cinematic Reference..."
                        options={[
                          'Blade Runner 2049, Roger Deakins neon silhouette lighting',
                          'In the Mood for Love, warm tungsten atmospheric framing',
                          'Dune, minimal architectural scale & golden volumetric light',
                          'Satyajit Ray, grounded human realism & natural window light',
                          'Modern Apple Keynote, sleek macro lighting & crisp slow motion',
                        ]}
                        onPick={(val) => updateBrief({ cinematicRefs: val })}
                        className="w-full"
                      />
                      <input
                        value={brief.cinematicRefs ?? ''}
                        onChange={(e) => updateBrief({ cinematicRefs: e.target.value })}
                        placeholder="e.g. Blade Runner 2049, Roger Deakins neon silhouette lighting"
                        className="w-full h-9 px-2.5 rounded-lg bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-medium text-[#A1A1AA] uppercase tracking-wider">
                        Voiceover / Narration Plan
                      </label>
                      <QuickOptionSelect
                        placeholder="Pick VO Style..."
                        options={[
                          'Intimate first-person warm baritone narration',
                          'Crisp documentary storyteller voiceover',
                          'Energetic commercial hook narration (zero lag)',
                          'Dialogue-driven scenes (no external narrator)',
                        ]}
                        onPick={(val) => updateBrief({ narrationDirection: val })}
                        className="w-full"
                      />
                      <input
                        value={brief.narrationDirection ?? ''}
                        onChange={(e) => updateBrief({ narrationDirection: e.target.value })}
                        placeholder="Intimate first-person baritone..."
                        className="w-full h-9 px-2.5 rounded-lg bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-medium text-[#A1A1AA] uppercase tracking-wider">
                        Initial Music Direction
                      </label>
                      <QuickOptionSelect
                        placeholder="Pick Music Vibe..."
                        options={[
                          '95 BPM dark analog synth pad + subtle pulse',
                          'Uplifting piano & soft orchestral strings',
                          'Punchy electronic percussion commercial beat (122 BPM)',
                          'Ambient acoustic guitar & emotional cello motif',
                        ]}
                        onPick={(val) => updateBrief({ musicDirection: val })}
                        className="w-full"
                      />
                      <input
                        value={brief.musicDirection ?? ''}
                        onChange={(e) => updateBrief({ musicDirection: e.target.value })}
                        placeholder="95 BPM dark analog synth pad..."
                        className="w-full h-9 px-2.5 rounded-lg bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-medium text-[#A1A1AA] uppercase tracking-wider">
                        Sound Design Requirements
                      </label>
                      <QuickOptionSelect
                        placeholder="Pick SFX Preset..."
                        options={[
                          'Heavy rain ambience, wet footsteps, distant thunder, sub boom',
                          'Clean studio Foley, crisp UI whooshes & risers',
                          'Quiet wind rustle, clock ticking & natural room tone',
                          'Urban city night traffic, metro pass-by & neon hum',
                        ]}
                        onPick={(val) => updateBrief({ soundDesignDirection: val })}
                        className="w-full"
                      />
                      <input
                        value={brief.soundDesignDirection ?? ''}
                        onChange={(e) => updateBrief({ soundDesignDirection: e.target.value })}
                        placeholder="Heavy rain, wet footsteps, sub boom..."
                        className="w-full h-9 px-2.5 rounded-lg bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5]"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'story' && (
              <div className="max-w-4xl mx-auto space-y-4">
                <div className="p-4 rounded bg-[#1C1C1C] border border-[#292929] space-y-3">
                  <label className="text-[11px] font-medium text-[#A1A1AA] uppercase tracking-wider block">
                    Story Premise / Logline
                  </label>
                  <textarea
                    value={project.logline}
                    onChange={(e) => updateProjectMeta({ logline: e.target.value })}
                    rows={3}
                    className="w-full p-3 rounded bg-[#222222] border border-[#292929] text-[13px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                  />
                </div>
                <div className="p-4 rounded bg-[#1C1C1C] border border-[#292929] space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-medium text-[#A1A1AA] uppercase tracking-wider">
                      Narrative Treatment
                    </label>
                    <span className="text-[11px] text-[#A1A1AA]">
                      Est. read time: {Math.max(1, Math.round(wordCount / 150))} min
                    </span>
                  </div>
                  <textarea
                    value={project.ideaNotes}
                    onChange={(e) => updateProjectMeta({ ideaNotes: e.target.value })}
                    rows={12}
                    className="w-full p-3 rounded bg-[#222222] border border-[#292929] text-[13px] leading-relaxed text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                  />
                </div>
              </div>
            )}

            {activeTab === 'script' && (
              <div className="max-w-4xl mx-auto space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-[#A1A1AA]">
                    Screenplay / Voiceover Script (Non-destructive — save snapshots anytime)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleRewriteText('expand')}
                      disabled={rewriting !== null}
                      className="h-7 px-2.5 rounded bg-[#222222] border border-[#292929] hover:bg-[#292929] text-[11px] text-[#F4F4F5] disabled:opacity-50"
                    >
                      {rewriting === 'expand' ? 'Expanding...' : 'Expand Script'}
                    </button>
                    <button
                      onClick={() => handleRewriteText('shorten')}
                      disabled={rewriting !== null}
                      className="h-7 px-2.5 rounded bg-[#222222] border border-[#292929] hover:bg-[#292929] text-[11px] text-[#F4F4F5] disabled:opacity-50"
                    >
                      {rewriting === 'shorten' ? 'Tightening...' : 'Shorten Script'}
                    </button>
                  </div>
                </div>
                <textarea
                  value={project.storyScript}
                  onChange={(e) => updateProjectMeta({ storyScript: e.target.value })}
                  rows={18}
                  placeholder="INT. STUDIO - NIGHT&#10;&#10;Write or generate your full scene-by-scene script here..."
                  className="w-full p-4 rounded bg-[#1C1C1C] border border-[#292929] font-mono text-[13px] leading-relaxed text-[#F4F4F5] placeholder:text-[#A1A1AA]/50 focus:outline-none focus:border-[#F04B5B]"
                />
              </div>
            )}

            {activeTab === 'board' && (
              <IdeaBoardGallery
                formats={TEMPLATE_LIBRARY.map((t) => t.name)}
                onSaveCurrentToBoard={handleSaveCurrentToBoard}
                onLoadToCanvas={handleLoadBoardItem}
                onNotify={flashNotice}
              />
            )}

            {activeTab === 'outline' && (
              <div className="max-w-5xl mx-auto space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[12px] text-[#A1A1AA]">
                    {project.scenes.length} Scenes · {totalSceneDuration}s Total ·{' '}
                    <span className="text-[#34D399]">{approvedScenesCount} Approved</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <div className="relative">
                      <Search className="w-3 h-3 text-[#A1A1AA] absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        value={outlineSearch}
                        onChange={(e) => setOutlineSearch(e.target.value)}
                        placeholder="Filter scenes..."
                        className="h-8 w-40 pl-7 pr-2 rounded bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                      />
                    </div>
                    <select
                      value={outlineActFilter}
                      onChange={(e) =>
                        setOutlineActFilter(e.target.value as 'all' | 'act1' | 'act2' | 'act3')
                      }
                      className="h-8 px-2 rounded bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5]"
                    >
                      <option value="all">All Acts</option>
                      <option value="act1">Act I (Setup)</option>
                      <option value="act2">Act II (Conflict)</option>
                      <option value="act3">Act III (Climax)</option>
                    </select>
                    <button
                      onClick={() => setOutlineCompact((v) => !v)}
                      className={`h-8 px-2.5 rounded border text-[11px] cursor-pointer ${
                        outlineCompact
                          ? 'bg-[#F04B5B]/20 border-[#F04B5B]/50 text-white'
                          : 'bg-[#222222] border-[#292929] text-[#A1A1AA] hover:text-white'
                      }`}
                    >
                      {outlineCompact ? 'Compact List' : 'Detailed'}
                    </button>
                    <button
                      onClick={() => {
                        for (let i = 0; i < 5; i += 1) addScene();
                        flashNotice('Added 5 new scenes for large-scale structuring.');
                      }}
                      className="h-8 px-2.5 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[11px] text-[#F4F4F5] cursor-pointer"
                    >
                      +5 Scenes
                    </button>
                    <button
                      onClick={() => addScene()}
                      className="h-8 px-3 rounded bg-[#F04B5B] hover:bg-[#DC2626] text-[12px] font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Scene</span>
                    </button>
                  </div>
                </div>

                {project.scenes.length === 0 ? (
                  <div className="p-8 rounded bg-[#1C1C1C] border border-dashed border-[#292929] text-center space-y-2">
                    <Film className="w-6 h-6 text-[#A1A1AA] mx-auto" />
                    <p className="text-[13px] text-[#F4F4F5]">No scenes in outline yet</p>
                    <p className="text-[12px] text-[#A1A1AA]">
                      Click &ldquo;Auto-Build Blueprint&rdquo; or add a scene (or batch +5 scenes) manually.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {project.scenes
                      .map((scene, idx) => ({ scene, idx }))
                      .filter(({ scene, idx }) => {
                        const actSize = Math.max(1, Math.ceil(project.scenes.length / 3));
                        if (outlineActFilter === 'act1' && idx >= actSize) return false;
                        if (outlineActFilter === 'act2' && (idx < actSize || idx >= actSize * 2)) return false;
                        if (outlineActFilter === 'act3' && idx < actSize * 2) return false;
                        const q = outlineSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          scene.title.toLowerCase().includes(q) ||
                          scene.description.toLowerCase().includes(q) ||
                          (scene.voiceoverText || '').toLowerCase().includes(q)
                        );
                      })
                      .map(({ scene, idx }) => {
                        const status = scene.approvalStatus ?? 'draft';
                        return (
                          <div
                            key={scene.id}
                            className={`${outlineCompact ? 'px-3 py-2' : 'p-3.5'} rounded bg-[#1C1C1C] border border-[#292929] space-y-2`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 flex-1 min-w-0">
                                <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[#222222] border border-[#292929] text-[#A1A1AA]">
                                  S{String(idx + 1).padStart(2, '0')}
                                </span>
                                <input
                                  value={scene.title}
                                  onChange={(e) => updateScene(scene.id, { title: e.target.value })}
                                  className="flex-1 min-w-0 bg-transparent text-[13px] font-medium text-[#F4F4F5] focus:outline-none border-b border-transparent focus:border-[#F04B5B]"
                                />
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <div className="flex items-center gap-1 bg-[#222222] border border-[#292929] rounded px-2 h-7">
                                  <Clock className="w-3 h-3 text-[#A1A1AA]" />
                                  <input
                                    type="number"
                                    min={1}
                                    max={60}
                                    value={scene.durationSec}
                                    onChange={(e) =>
                                      updateScene(scene.id, {
                                        durationSec: Math.max(1, Number(e.target.value) || 4),
                                      })
                                    }
                                    className="w-9 bg-transparent text-[11px] font-mono text-[#F4F4F5] focus:outline-none text-right"
                                  />
                                  <span className="text-[10px] text-[#A1A1AA]">s</span>
                                </div>
                                <button
                                  onClick={() =>
                                    updateScene(scene.id, {
                                      approvalStatus:
                                        status === 'approved'
                                          ? 'draft'
                                          : status === 'in_review'
                                          ? 'approved'
                                          : 'in_review',
                                    })
                                  }
                                  className={`h-7 px-2 rounded text-[11px] border inline-flex items-center gap-1 ${
                                    status === 'approved'
                                      ? 'border-[#34D399]/40 bg-[#34D399]/10 text-[#34D399]'
                                      : status === 'in_review'
                                      ? 'border-[#E7A33E]/40 bg-[#E7A33E]/10 text-[#E7A33E]'
                                      : 'border-[#292929] bg-[#222222] text-[#A1A1AA]'
                                  }`}
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  {status === 'approved'
                                    ? 'Approved'
                                    : status === 'in_review'
                                    ? 'In Review'
                                    : 'Draft'}
                                </button>
                                <button
                                  disabled={idx === 0}
                                  onClick={() => reorderScenes(idx, idx - 1)}
                                  title="Move Up"
                                  className="p-1.5 rounded bg-[#222222] border border-[#292929] text-[#A1A1AA] hover:text-[#F4F4F5] disabled:opacity-30"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  disabled={idx === project.scenes.length - 1}
                                  onClick={() => reorderScenes(idx, idx + 1)}
                                  title="Move Down"
                                  className="p-1.5 rounded bg-[#222222] border border-[#292929] text-[#A1A1AA] hover:text-[#F4F4F5] disabled:opacity-30"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                                <button
                                  onClick={() => duplicateScene(scene.id)}
                                  title="Duplicate Scene"
                                  className="p-1.5 rounded bg-[#222222] border border-[#292929] text-[#A1A1AA] hover:text-[#F4F4F5]"
                                >
                                  <Copy className="w-3 h-3" />
                                </button>
                                {confirmDeleteSceneId === scene.id ? (
                                  <button
                                    onClick={() => {
                                      deleteScene(scene.id);
                                      setConfirmDeleteSceneId(null);
                                    }}
                                    className="h-7 px-2 rounded bg-[#F87171] text-white text-[11px] font-medium"
                                  >
                                    Confirm
                                  </button>
                                ) : (
                                  <button
                                    onClick={() => setConfirmDeleteSceneId(scene.id)}
                                    title="Delete Scene"
                                    className="p-1.5 rounded bg-[#222222] border border-[#292929] text-[#A1A1AA] hover:text-[#F87171]"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {!outlineCompact && (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                <textarea
                                  value={scene.description}
                                  onChange={(e) =>
                                    updateScene(scene.id, { description: e.target.value })
                                  }
                                  rows={2}
                                  placeholder="Visual action description..."
                                  className="w-full p-2 rounded bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] placeholder:text-[#A1A1AA]/50 focus:outline-none focus:border-[#F04B5B]"
                                />
                                <textarea
                                  value={scene.voiceoverText || scene.dialogue}
                                  onChange={(e) =>
                                    updateScene(scene.id, { voiceoverText: e.target.value })
                                  }
                                  rows={2}
                                  placeholder="Dialogue or voiceover beat..."
                                  className="w-full p-2 rounded bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] placeholder:text-[#A1A1AA]/50 focus:outline-none focus:border-[#F04B5B]"
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            )}
          </div>
        </main>

        {/* RIGHT BRIEF INSPECTOR */}
        {rightOpen && (
          <>
            <ResizeHandle
              direction="horizontal"
              onDelta={(dx) => setRightWidth((w) => Math.max(250, Math.min(400, w - dx)))}
            />
            <aside
              style={{ width: rightWidth }}
              className="shrink-0 bg-[#1C1C1C]/55 border-l border-white/[0.06] backdrop-blur-xl flex flex-col min-h-0 overflow-hidden"
            >
              <div className="h-10 shrink-0 px-3 border-b border-white/[0.06] flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
                  Brief Inspector
                </span>
                <span className="text-[10px] font-mono text-[#A1A1AA]">
                  {brief.creativity.toUpperCase()}
                </span>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-4">
                {/* Genre */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium text-[#A1A1AA]">Genre / Style</label>
                  <select
                    value={project.genre}
                    onChange={(e) => updateProjectMeta({ genre: e.target.value })}
                    className="w-full h-8 px-2.5 rounded bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                  >
                    {GENRE_OPTIONS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Aspect Ratio */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium text-[#A1A1AA]">Aspect Ratio</label>
                  <div className="grid grid-cols-4 gap-1">
                    {(['16:9', '9:16', '1:1', '2.39:1'] as StudioProject['aspectRatio'][]).map(
                      (ratio) => (
                        <button
                          key={ratio}
                          onClick={() => updateProjectMeta({ aspectRatio: ratio })}
                          className={`h-7 rounded text-[11px] font-mono border transition-colors ${
                            project.aspectRatio === ratio
                              ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F4F4F5]'
                              : 'border-[#292929] bg-[#222222] text-[#A1A1AA] hover:text-[#F4F4F5]'
                          }`}
                        >
                          {ratio}
                        </button>
                      )
                    )}
                  </div>
                </div>

                {/* Target Duration */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-medium text-[#A1A1AA]">Target Duration</label>
                    <span className="text-[11px] font-mono text-[#F4F4F5]">
                      {brief.targetDurationSec}s
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {DURATION_PRESETS.map((sec) => (
                      <button
                        key={sec}
                        onClick={() => updateBrief({ targetDurationSec: sec })}
                        className={`h-7 rounded text-[11px] font-mono border transition-colors ${
                          brief.targetDurationSec === sec
                            ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F4F4F5]'
                            : 'border-[#292929] bg-[#222222] text-[#A1A1AA] hover:text-[#F4F4F5]'
                        }`}
                      >
                        {sec >= 60 ? `${sec / 60}m` : `${sec}s`}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Tone / Mood Multi-select */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium text-[#A1A1AA]">
                    Tone / Mood ({brief.toneTags.length}/5)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {TONE_OPTIONS.map((tag) => {
                      const selected = brief.toneTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          onClick={() => toggleToneTag(tag)}
                          className={`px-2 py-1 rounded text-[11px] border transition-colors ${
                            selected
                              ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F4F4F5]'
                              : 'border-[#292929] bg-[#222222] text-[#A1A1AA] hover:text-[#F4F4F5]'
                          }`}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Creativity Mode */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium text-[#A1A1AA]">Creativity</label>
                  <div className="grid grid-cols-3 gap-1">
                    {(['low', 'balanced', 'experimental'] as const).map((lvl) => (
                      <button
                        key={lvl}
                        onClick={() => updateBrief({ creativity: lvl })}
                        className={`h-7 rounded text-[11px] capitalize border transition-colors ${
                          brief.creativity === lvl
                            ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F4F4F5]'
                            : 'border-[#292929] bg-[#222222] text-[#A1A1AA] hover:text-[#F4F4F5]'
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Audience & Platform */}
                <div className="space-y-2">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[#A1A1AA]">Audience</label>
                    <input
                      value={brief.audience}
                      onChange={(e) => updateBrief({ audience: e.target.value })}
                      className="w-full h-8 px-2.5 rounded bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[#A1A1AA]">Platform</label>
                    <input
                      value={brief.platform}
                      onChange={(e) => updateBrief({ platform: e.target.value })}
                      className="w-full h-8 px-2.5 rounded bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                    />
                  </div>
                </div>

                {/* Compact AI Director Assistant */}
                <div className="pt-2 border-t border-[#292929] space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
                    <Bot className="w-3.5 h-3.5 text-[#F04B5B]" />
                    AI Story Assistant
                  </div>
                  <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                    {project.chatHistory.slice(-4).map((m) => (
                      <div
                        key={m.id}
                        className={`p-2 rounded text-[11px] leading-relaxed select-text ${
                          m.role === 'user'
                            ? 'bg-[#222222] border border-[#292929] text-[#F4F4F5]'
                            : 'bg-[#121212] border border-[#292929]/70 text-[#A1A1AA]'
                        }`}
                      >
                        {m.content}
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleDirectorChat();
                      }}
                      placeholder="Ask AI to refine plot or hook..."
                      className="flex-1 h-8 px-2.5 rounded bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] placeholder:text-[#A1A1AA]/50 focus:outline-none focus:border-[#F04B5B]"
                    />
                    <button
                      onClick={handleDirectorChat}
                      disabled={chatLoading}
                      className="h-8 w-8 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] flex items-center justify-center text-[#F4F4F5] disabled:opacity-50"
                    >
                      {chatLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </aside>
          </>
        )}
      </div>

      {/* CONTEXTUAL FOOTER (Section 2.4 & 5.4) */}
      <footer className="h-11 shrink-0 border-t border-[#292929] bg-[#1C1C1C] px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-[11px] text-[#A1A1AA]">
          <span>{project.scenes.length} Scenes</span>
          <span>·</span>
          <span>{project.characters.length} Characters</span>
          <span>·</span>
          <span>{versions.length} Versions</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => handleRewriteText('expand')}
            disabled={rewriting !== null}
            className="h-7 px-2.5 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[12px] text-[#F4F4F5] inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Wand2 className="w-3.5 h-3.5 text-[#A1A1AA]" />
            <span>{rewriting === 'expand' ? 'Expanding...' : 'Expand Idea'}</span>
          </button>
          <button
            onClick={() => handleRewriteText('shorten')}
            disabled={rewriting !== null}
            className="h-7 px-2.5 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[12px] text-[#F4F4F5] disabled:opacity-50"
          >
            {rewriting === 'shorten' ? 'Shortening...' : 'Shorten'}
          </button>
          <button
            onClick={() => {
              saveStoryVersion();
              flashNotice('Version snapshot saved.');
            }}
            className="h-7 px-2.5 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[12px] text-[#F4F4F5] inline-flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5 text-[#A1A1AA]" />
            <span>Save Version</span>
          </button>
          <button
            onClick={() => void handleGenerateScriptAndScenes()}
            disabled={buildingPipeline}
            className="h-7 px-3 rounded bg-[#F04B5B] hover:bg-[#DC2626] disabled:opacity-50 text-[12px] font-medium text-white inline-flex items-center gap-1.5"
          >
            {buildingPipeline ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>{buildingPipeline ? 'Generating...' : 'Generate Script & Scenes'}</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
