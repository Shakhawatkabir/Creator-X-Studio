import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookOpen,
  BookmarkPlus,
  CheckCircle2,
  ChevronDown,
  Clapperboard,
  ClipboardList,
  Clock,
  Copy,
  Download,
  FileText,
  Film,
  Globe,
  History,
  Layers,
  LayoutGrid,
  Lightbulb,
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
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { runStudioAgent } from '../services/agentOrchestrator';
import { evaluateStageValidation } from '../services/approvalEngine';
import { generateFullFlowPipeline } from '../services/flowPipeline';
import { exportIdeaAndStoryMarkdown, exportIdeaAndStoryTxt } from '../utils/exporters';
import { ResizeHandle } from '../components/ui/ResizeHandle';
import { QuickOptionSelect } from '../components/ui/QuickOptionSelect';
import { ProductionBlueprintWorkspace } from '../components/idea/ProductionBlueprintWorkspace';
import { IdeaBoardGallery } from '../components/idea/IdeaBoardGallery';
import { IdeaAssetExplorer } from '../components/idea/IdeaAssetExplorer';
import { IdeaLabWorkspace } from '../components/idea/IdeaLabWorkspace';
import { BreakdownWorkspace } from '../components/idea/BreakdownWorkspace';
import { ScreenplayEditor } from '../components/idea/ScreenplayEditor';
import { DirectorsVisionWorkspace } from '../components/idea/DirectorsVisionWorkspace';
import { IdeaStudioCockpit } from '../components/idea/IdeaStudioCockpit';
import {
  ImportTreatmentModal,
  NewConceptModal,
  VersionHistoryModal,
  type StagedTreatmentImport,
} from '../components/idea/IdeaStudioModals';
import type {
  CreativeBrief,
  IdeaAssetDocument,
  IdeaBoardItem,
  IdeaLabWorkspaceState,
  StudioProject,
} from '../types/studio';

type MainTab = 'studio' | 'idea' | 'board' | 'blueprint' | 'brief' | 'story' | 'script' | 'vision' | 'breakdown' | 'outline';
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
    saveState,
    engineSettings,
    syncPipelineAcrossPages,
    updateProjectMeta,
    addScene,
    updateScene,
    duplicateScene,
    deleteScene,
    reorderScenes,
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
    updateIdeaLab,
    createScreenplay,
    setActiveScreenplay,
    activeScreenplayId,
    screenplayDocuments,
  } = useStudioStore();

  const brief: CreativeBrief = useMemo(
    () => ({ ...DEFAULT_BRIEF, ...(project.creativeBrief ?? {}) }),
    [project.creativeBrief]
  );

  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);
  const [leftWidth, setLeftWidth] = useState(280);
  const [rightWidth, setRightWidth] = useState(296);
  const [leftPanelMode, setLeftPanelMode] = useState<'assets' | 'templates'>('templates');
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [newConceptOpen, setNewConceptOpen] = useState(false);
  const [versionModalOpen, setVersionModalOpen] = useState(false);
  const [stagedTreatment, setStagedTreatment] = useState<StagedTreatmentImport | null>(null);
  const treatmentFileRef = useRef<HTMLInputElement | null>(null);
  const [generationStepIdx, setGenerationStepIdx] = useState(0);
  const generationCancelledRef = useRef(false);

  const [activeTab, setActiveTab] = useState<MainTab>('studio');
  const [navSearch, setNavSearch] = useState('');
  const [templateCategory, setTemplateCategory] = useState<TemplateCategory>('All');
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [outlineSearch, setOutlineSearch] = useState('');
  const [outlineActFilter, setOutlineActFilter] = useState<'all' | 'act1' | 'act2' | 'act3'>('all');
  const [outlineCompact, setOutlineCompact] = useState(false);
  const [buildingPipeline, setBuildingPipeline] = useState(false);
  const [stageGenerating, setStageGenerating] = useState<'brief' | 'story' | 'script' | null>(null);
  const [pendingTemplate, setPendingTemplate] = useState<(typeof TEMPLATE_LIBRARY)[number] | null>(null);
  const [rewriting, setRewriting] = useState<'expand' | 'shorten' | null>(null);
  const [confirmDeleteSceneId, setConfirmDeleteSceneId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  useEffect(() => {
    const onToggleIdeaAi = () => setLeftOpen((open) => !open);
    window.addEventListener('creatorx:toggle-idea-ai', onToggleIdeaAi);
    return () => window.removeEventListener('creatorx:toggle-idea-ai', onToggleIdeaAi);
  }, []);

  // Keyboard shortcuts: Ctrl/Cmd+S Save Concept, Escape close popovers, Ctrl/Cmd+Enter Generate
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveStoryVersion('Quick Save (Ctrl+S)', 'draft');
        flashNotice('Concept saved to Version History.');
      } else if (e.key === 'Escape') {
        setExportMenuOpen(false);
        setMoreMenuOpen(false);
        setResetConfirmOpen(false);
      } else if (mod && e.key === 'Enter' && activeTab === 'studio' && !buildingPipeline) {
        e.preventDefault();
        void handleGenerateScriptAndScenes();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, buildingPipeline, saveStoryVersion]);

  const stageValidation = useMemo(() => evaluateStageValidation(project, 'brainstorm'), [project]);

  const flashNotice = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice((cur) => (cur === msg ? null : cur)), 3200);
  };

  useEffect(() => {
    setConfirmDeleteSceneId(null);
  }, [project.id]);

  // Auto-create screenplay when Script tab is first accessed
  useEffect(() => {
    if (activeTab === 'script' && (!screenplayDocuments || screenplayDocuments.length === 0)) {
      const newScr = createScreenplay(`${project.title} Screenplay`);
      setActiveScreenplay(newScr.id);
    } else if (activeTab === 'script' && activeScreenplayId && screenplayDocuments) {
      const exists = screenplayDocuments.some((s) => s.id === activeScreenplayId);
      if (!exists && screenplayDocuments.length > 0) {
        setActiveScreenplay(screenplayDocuments[0].id);
      }
    }
  }, [activeTab, screenplayDocuments, activeScreenplayId, createScreenplay, setActiveScreenplay, project.title]);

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
    const notes = project.ideaNotes.trim() || (project.ideaLab?.originalIdea || '').trim();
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
    updateIdeaLab({ originalIdea: item.ideaNotes });
    setActiveTab('idea');
    flashNotice(`Loaded "${item.title}" onto active Idea canvas.`);
  };

  const handleOpenAssetDocument = (doc: IdeaAssetDocument) => {
    if (doc.payload) {
      try {
        const parsed = JSON.parse(doc.payload) as IdeaLabWorkspaceState;
        if (parsed && parsed.refinedIdea && parsed.masterPrompt !== undefined) {
          updateIdeaLab({ ...parsed, activeDocumentId: doc.id }, false);
          setActiveTab('idea');
          flashNotice(`Opened "${doc.title}" in Idea Lab.`);
          return;
        }
      } catch {
        // fallback to plain content
      }
    }
    if (doc.docType === 'master_prompt' || doc.docType === 'category_prompt') {
      updateIdeaLab({ masterPrompt: doc.content, activeDocumentId: doc.id }, false);
    } else {
      updateIdeaLab({ originalIdea: doc.content, activeDocumentId: doc.id }, false);
    }
    setActiveTab('idea');
    flashNotice(`Loaded "${doc.title}" into Idea Lab.`);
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
    updateIdeaLab({ originalIdea: nextIdea });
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

  const handlePullFromIdeaLab = () => {
    const lab = project.ideaLab;
    const refined = lab?.refinedIdea;
    const original = (lab?.originalIdea || '').trim();
    if (!refined && !original) {
      flashNotice('Idea Lab is empty. Describe your idea in the Idea tab first.');
      setActiveTab('idea');
      return;
    }
    saveStoryVersion('Before Sync from Idea Lab', 'draft');
    const concept = refined?.creativeConcept?.trim() || original;
    const story = refined?.storyOrSubject?.trim() || '';
    updateProjectMeta({
      ...(refined?.projectTitle?.trim() ? { title: refined.projectTitle.trim() } : {}),
      logline: concept || project.logline,
      ideaNotes: story || project.ideaNotes || original,
    });
    updateBrief({
      goal: refined?.mainObjective?.trim() || brief.goal,
      audience: refined?.targetAudience?.trim() || brief.audience,
      styleRef:
        [refined?.style, refined?.creativeDirection, refined?.moodAndAtmosphere]
          .filter((v) => v && v.trim())
          .join(' · ') || brief.styleRef,
    });
    flashNotice('Synced refined idea into Brief & Story (prior version preserved).');
  };

  const handleApproveAllScenes = () => {
    if (project.scenes.length === 0) {
      flashNotice('No scenes to approve yet.');
      return;
    }
    project.scenes.forEach((s) => {
      if (s.approvalStatus !== 'approved') updateScene(s.id, { approvalStatus: 'approved' });
    });
    flashNotice(`Approved all ${project.scenes.length} scenes.`);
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
  }) => {
    const rawDraft = project.ideaLab?.originalIdea?.trim() || '';
    const idea =
      (opts?.ideaOverride || project.ideaNotes.trim() || rawDraft || project.logline.trim()).trim();
    if (!idea) {
      flashNotice('Enter your story idea or brief input first to activate AI Agents.');
      return;
    }
    if (buildingPipeline) return;
    const originalIdea = (opts?.originalIdeaOverride || project.originalIdea || rawDraft || idea).trim();
    generationCancelledRef.current = false;
    setGenerationStepIdx(0);
    setBuildingPipeline(true);
    saveStoryVersion(`Pre-generation snapshot`, 'draft');
    const stepTimer = window.setInterval(() => {
      setGenerationStepIdx((idx) => (idx < 7 ? idx + 1 : idx));
    }, 1100);
    const targetScenes: number | 'auto' = opts?.sceneCountOverride ?? 'auto';
    const targetCharacters: number | 'auto' = opts?.characterCountOverride ?? 'auto';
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
          refinedMode: project.productionBlueprint?.refinedMode ?? 'original-kept',
          sceneCount: targetScenes,
          characterCount: targetCharacters,
          targetDurationSec: brief.targetDurationSec,
          stylePreset: opts?.genreOverride || project.genre,
          subgenre: brief.subgenre,
          aspectRatio: project.aspectRatio,
          fps: project.fps,
          tone: brief.toneTags.join(', ') || 'Cinematic',
          audience: brief.audience,
          platform: brief.platform,
          language: brief.language,
          narrativeStructure: brief.narrativeStructure,
          cinematicRefs: brief.cinematicRefs,
        },
        engineSettings
      );
      if (generationCancelledRef.current) {
        updateGenerationTask(taskId, { status: 'cancelled', error: 'Cancelled by user' });
        flashNotice('Generation cancelled — existing draft preserved.');
        return;
      }
      setGenerationStepIdx(8);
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
      if (activeTab !== 'studio') {
        setActiveTab('blueprint');
      }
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
      window.clearInterval(stepTimer);
      setBuildingPipeline(false);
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
      {/* STUDIO HEADER — Matte Charcoal + Restrained Crimson */}
      <header className="min-h-[52px] py-2 shrink-0 border-b border-[#303036] bg-[#101012] px-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setLeftOpen((v) => !v)}
            title="Toggle Templates & Idea Docs Drawer"
            className={`p-1.5 rounded-[6px] border transition-colors cursor-pointer ${
              leftOpen
                ? 'border-[#303036] bg-[#1C1C20] text-[#F4F4F5]'
                : 'border-transparent text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1C1C20]'
            }`}
          >
            <PanelLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-[11px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-[6px] bg-[#1C1C20] border border-[#303036] text-[#E8455B] shrink-0">
              01
            </span>
            <div className="min-w-0">
              <h1 className="text-[16px] leading-tight font-semibold tracking-tight text-[#F4F4F5] truncate">
                Idea Studio — Concept &amp; Script Formulation
              </h1>
              <p className="hidden xl:block text-[10.5px] text-[#71717A] truncate">
                Transform your creative idea into a complete cinematic production blueprint.
              </p>
            </div>
          </div>
          {/* Live Validation + Save Status Pills */}
          <span
            title={stageValidation.blockers[0]?.title || stageValidation.warnings[0]?.title || 'Ready for Approval'}
            className={`hidden md:inline-flex items-center gap-1.5 text-[10.5px] font-mono px-2 py-0.5 rounded-md border shrink-0 ${
              stageValidation.signal === 'APPROVED' || stageValidation.signal === 'GREEN'
                ? 'border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E]'
                : stageValidation.signal === 'AMBER'
                ? 'border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#F59E0B]'
                : 'border-[#EF4444]/40 bg-[#EF4444]/10 text-[#EF4444]'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            {stageValidation.signal} · {stageValidation.score}%
          </span>
          <span
            className={`hidden sm:inline-flex items-center gap-1 text-[10.5px] font-mono shrink-0 ${
              saveState === 'error'
                ? 'text-[#EF4444]'
                : saveState === 'saving'
                ? 'text-[#F59E0B]'
                : 'text-[#22C55E]'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            {saveState === 'saving' ? 'Saving...' : saveState === 'error' ? 'Save Error' : 'Saved'}
          </span>
          {(() => {
            const shotSum = project.scenes.reduce((sum, s) => sum + (s.durationSec || 0), 0);
            const target =
              project.productionBlueprint?.creativeDirection.targetDurationSec ??
              brief.targetDurationSec;
            if (project.scenes.length === 0 || Math.abs(shotSum - target) <= 5) return null;
            return (
              <button
                type="button"
                onClick={() => setActiveTab('blueprint')}
                title="Shot duration sum diverges from Target Duration — click to inspect Blueprint timing"
                className="hidden xl:inline-flex items-center gap-1.5 text-[10.5px] font-mono px-2.5 py-1 rounded-md border border-amber-400/40 bg-amber-500/12 text-amber-200 hover:bg-amber-500/20 cursor-pointer shrink-0"
              >
                <span>
                  Timing: {shotSum}s / {target}s
                </span>
              </button>
            );
          })()}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {statusNotice && (
            <span className="hidden lg:inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-md bg-[#09090B] border border-white/[0.08] text-[#FCA5A5] max-w-[260px] truncate">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span className="truncate">{statusNotice}</span>
            </span>
          )}
          <input
            ref={treatmentFileRef}
            type="file"
            accept=".txt,.md,.fountain,.pdf"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              try {
                const txt = await f.text();
                setStagedTreatment({
                  fileName: f.name,
                  fileType: f.name.split('.').pop()?.toUpperCase() || 'TEXT',
                  content: txt,
                  status: 'ready',
                });
              } catch {
                flashNotice(`Could not read "${f.name}".`);
              }
            }}
          />
          <button
            type="button"
            onClick={() => setNewConceptOpen(true)}
            className="h-8 px-2.5 rounded-[6px] border border-[#303036] bg-[#1C1C20] hover:bg-[#25252B] text-[11.5px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
            title="Create New Independent Concept"
          >
            <Plus className="w-3.5 h-3.5 text-[#E8455B]" />
            <span className="hidden lg:inline">New Concept</span>
          </button>
          <button
            type="button"
            onClick={() => treatmentFileRef.current?.click()}
            className="h-8 px-2.5 rounded-[6px] border border-[#303036] bg-[#1C1C20] hover:bg-[#25252B] text-[11.5px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
            title="Import Treatment (.txt, .md, .fountain)"
          >
            <Upload className="w-3.5 h-3.5 text-[#A1A1AA]" />
            <span className="hidden xl:inline">Import Treatment</span>
          </button>
          <button
            type="button"
            onClick={() => {
              saveStoryVersion('Saved Concept', 'draft');
              flashNotice('Concept saved to Version History.');
            }}
            className="h-8 px-2.5 rounded-[6px] border border-[#303036] bg-[#1C1C20] hover:bg-[#25252B] text-[11.5px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
            title="Save Concept (Ctrl+S)"
          >
            <Save className="w-3.5 h-3.5 text-[#22C55E]" />
            <span className="hidden xl:inline">Save Concept</span>
          </button>
          <button
            type="button"
            onClick={() => setVersionModalOpen(true)}
            className="h-8 px-2.5 rounded-[6px] border border-[#303036] bg-[#1C1C20] hover:bg-[#25252B] text-[11.5px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
            title="Version History (Compare, Rename, Restore)"
          >
            <History className="w-3.5 h-3.5 text-[#A1A1AA]" />
            <span className="hidden xl:inline">Versions</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const res = syncPipelineAcrossPages('idea');
              flashNotice(`Synced to Assets (+${res.syncedCharacters} cast, ${res.syncedScenes} shots).`);
            }}
            className="h-8 px-2.5 rounded-[6px] border border-[#303036] bg-[#1C1C20] hover:bg-[#25252B] text-[11.5px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
            title="Sync Idea Blueprint to Vault Assets"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#E8455B]" />
            <span className="hidden xl:inline">Generate to Assets</span>
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setExportMenuOpen((v) => !v)}
              className="h-8 px-2.5 rounded-[6px] border border-[#303036] bg-[#1C1C20] hover:bg-[#25252B] text-[12px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
              title="Export Markdown/Text, Save to Idea Board, or Reset"
            >
              <Download className="w-3.5 h-3.5 text-[#A1A1AA]" />
              <span>Actions &amp; Export</span>
            </button>
            {exportMenuOpen && (
              <div className="absolute right-0 top-10 z-50 w-56 p-1.5 rounded-[8px] bg-[#151518] border border-[#303036] shadow-2xl space-y-1 text-[11.5px]">
                <button
                  onClick={() => {
                    saveStoryVersion();
                    setExportMenuOpen(false);
                    flashNotice('Version snapshot saved.');
                  }}
                  className="w-full h-7 px-2.5 rounded-lg hover:bg-white/[0.08] text-left text-[#F4F4F5] inline-flex items-center gap-2 cursor-pointer"
                >
                  <History className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Save Version Snapshot</span>
                </button>
                <button
                  onClick={() => {
                    handleSaveCurrentToBoard();
                    setExportMenuOpen(false);
                  }}
                  className="w-full h-7 px-2.5 rounded-lg hover:bg-white/[0.08] text-left text-[#F4F4F5] inline-flex items-center gap-2 cursor-pointer"
                >
                  <BookmarkPlus className="w-3.5 h-3.5 text-amber-300" />
                  <span>Save to Idea Board</span>
                </button>
                <button
                  onClick={() => {
                    exportIdeaAndStoryMarkdown(project);
                    setExportMenuOpen(false);
                  }}
                  className="w-full h-7 px-2.5 rounded-lg hover:bg-white/[0.08] text-left text-[#F4F4F5] inline-flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Export Markdown (.MD)</span>
                </button>
                <button
                  onClick={() => {
                    exportIdeaAndStoryTxt(project);
                    setExportMenuOpen(false);
                  }}
                  className="w-full h-7 px-2.5 rounded-lg hover:bg-white/[0.08] text-left text-[#F4F4F5] inline-flex items-center gap-2 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Export Plain Text (.TXT)</span>
                </button>
                <div className="border-t border-white/10 my-1" />
                <button
                  onClick={() => {
                    setExportMenuOpen(false);
                    setResetConfirmOpen(true);
                  }}
                  className="w-full h-7 px-2.5 rounded-lg hover:bg-rose-500/15 text-left text-rose-300 inline-flex items-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Full Workspace...</span>
                </button>
              </div>
            )}
            {resetConfirmOpen && (
              <div className="absolute right-0 top-10 z-50 w-64 p-3 rounded-[8px] bg-[#151518] border border-[#303036] shadow-2xl space-y-2 text-[11px]">
                <p className="font-semibold text-white">Reset Idea Workspace?</p>
                <p className="text-[#A1A1AA]">
                  A snapshot backup is saved automatically in Version History.
                </p>
                <div className="flex flex-col gap-1.5 pt-1">
                  <button
                    onClick={() => {
                      resetIdeaWorkspace({ keepIdeaBoard: true });
                      setResetConfirmOpen(false);
                      flashNotice('Active canvas reset — Idea Board & snapshot preserved.');
                    }}
                    className="w-full h-7 px-2.5 rounded-lg bg-[#09090B] hover:bg-white/[0.06] border border-white/10 text-left text-[#F4F4F5] cursor-pointer"
                  >
                    Reset Active Draft (Keep Idea Board)
                  </button>
                  <button
                    onClick={() => {
                      resetIdeaWorkspace({ keepIdeaBoard: false });
                      setResetConfirmOpen(false);
                      flashNotice('Reset entire Idea workspace including Idea Board.');
                    }}
                    className="w-full h-7 px-2.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-left text-rose-200 cursor-pointer"
                  >
                    Reset Everything (Clear Idea Board too)
                  </button>
                  <button
                    onClick={() => setResetConfirmOpen(false)}
                    className="w-full h-6 px-2 text-center text-zinc-400 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={handleApproveAndOpenCast}
            className="btn-studio btn-primary h-8 px-3.5 text-[12px]"
          >
            <span>Approve Idea &amp; Open Cast</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setRightOpen((v) => !v)}
            title="Toggle Brief Inspector"
            className={`p-1.5 rounded-[6px] border transition-colors cursor-pointer ${
              rightOpen
                ? 'border-[#303036] bg-[#1C1C20] text-[#F4F4F5]'
                : 'border-transparent text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1C1C20]'
            }`}
          >
            <PanelRight className="w-[18px] h-[18px]" />
          </button>
        </div>
      </header>

      {/* MULTI-PANEL DESKTOP WORKSPACE BODY */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* SINGLE UNIFIED LEFT SIDEBAR: AI Agents | Assets | Templates */}
        {leftOpen && (
          <>
            <aside
              style={{ width: leftWidth }}
              className="shrink-0 bg-[#151518] border-r border-[#303036] flex flex-col min-h-0 overflow-hidden"
            >
              <div className="px-2 pt-2 pb-1.5 border-b border-white/[0.06] grid grid-cols-2 gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setLeftPanelMode('assets')}
                  className={`h-7 rounded text-[10.5px] font-semibold cursor-pointer ${
                    leftPanelMode === 'assets'
                      ? 'bg-[#F04B5B]/20 text-white border border-[#F04B5B]/45'
                      : 'bg-white/[0.03] text-zinc-400 hover:text-white'
                  }`}
                >
                  Assets ({(project.ideaAssetDocuments ?? []).length})
                </button>
                <button
                  type="button"
                  onClick={() => setLeftPanelMode('templates')}
                  className={`h-7 rounded text-[10.5px] font-semibold cursor-pointer ${
                    leftPanelMode === 'templates'
                      ? 'bg-[#F04B5B]/20 text-white border border-[#F04B5B]/45'
                      : 'bg-white/[0.03] text-zinc-400 hover:text-white'
                  }`}
                >
                  Templates
                </button>
              </div>

              {leftPanelMode === 'assets' ? (
                <IdeaAssetExplorer
                  onOpenDocument={handleOpenAssetDocument}
                  onNotify={flashNotice}
                />
              ) : (
                <>
                  <div className="p-3 border-b border-white/[0.08]">
                    <input
            ref={treatmentFileRef}
            type="file"
            accept=".txt,.md,.fountain,.pdf"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              try {
                const txt = await f.text();
                setStagedTreatment({
                  fileName: f.name,
                  fileType: f.name.split('.').pop()?.toUpperCase() || 'TEXT',
                  content: txt,
                  status: 'ready',
                });
              } catch {
                flashNotice(`Could not read "${f.name}".`);
              }
            }}
          />
          <button
            type="button"
            onClick={() => setNewConceptOpen(true)}
            className="h-8 px-2.5 rounded-[6px] border border-[#303036] bg-[#1C1C20] hover:bg-[#25252B] text-[11.5px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
            title="Create New Independent Concept"
          >
            <Plus className="w-3.5 h-3.5 text-[#E8455B]" />
            <span className="hidden lg:inline">New Concept</span>
          </button>
          <button
            type="button"
            onClick={() => treatmentFileRef.current?.click()}
            className="h-8 px-2.5 rounded-[6px] border border-[#303036] bg-[#1C1C20] hover:bg-[#25252B] text-[11.5px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
            title="Import Treatment (.txt, .md, .fountain)"
          >
            <Upload className="w-3.5 h-3.5 text-[#A1A1AA]" />
            <span className="hidden xl:inline">Import Treatment</span>
          </button>
          <button
            type="button"
            onClick={() => {
              saveStoryVersion('Saved Concept', 'draft');
              flashNotice('Concept saved to Version History.');
            }}
            className="h-8 px-2.5 rounded-[6px] border border-[#303036] bg-[#1C1C20] hover:bg-[#25252B] text-[11.5px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
            title="Save Concept (Ctrl+S)"
          >
            <Save className="w-3.5 h-3.5 text-[#22C55E]" />
            <span className="hidden xl:inline">Save Concept</span>
          </button>
          <button
            type="button"
            onClick={() => setVersionModalOpen(true)}
            className="h-8 px-2.5 rounded-[6px] border border-[#303036] bg-[#1C1C20] hover:bg-[#25252B] text-[11.5px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
            title="Version History (Compare, Rename, Restore)"
          >
            <History className="w-3.5 h-3.5 text-[#A1A1AA]" />
            <span className="hidden xl:inline">Versions</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const res = syncPipelineAcrossPages('idea');
              flashNotice(`Synced to Assets (+${res.syncedCharacters} cast, ${res.syncedScenes} shots).`);
            }}
            className="h-8 px-2.5 rounded-[6px] border border-[#303036] bg-[#1C1C20] hover:bg-[#25252B] text-[11.5px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
            title="Sync Idea Blueprint to Vault Assets"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#E8455B]" />
            <span className="hidden xl:inline">Generate to Assets</span>
          </button>
          <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[#A1A1AA] absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        value={navSearch}
                        onChange={(e) => setNavSearch(e.target.value)}
                        placeholder="Search templates & versions..."
                        className="w-full h-8 pl-8 pr-2.5 rounded bg-[#09090B] border border-white/[0.08] text-[12px] text-[#F4F4F5] placeholder:text-[#A1A1AA]/60 focus:outline-none focus:border-[#F04B5B]"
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
                            : 'bg-[#09090B] border-white/[0.06] text-[#A1A1AA] hover:text-white'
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
                        className="w-full text-left p-2.5 rounded-lg bg-[#09090B] hover:bg-white/[0.06] border border-white/[0.08] transition-colors cursor-pointer"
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
                    <div className="p-3 rounded bg-[#09090B]/60 border border-dashed border-white/[0.08] text-[11px] text-[#A1A1AA]">
                      No saved versions yet. Click <strong>Save Version</strong> or generate a script to create a non-destructive snapshot.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {filteredVersions.map((ver) => (
                        <div
                          key={ver.id}
                          className="p-2.5 rounded bg-[#09090B] border border-white/[0.08] space-y-1.5"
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
                                  : 'border-white/[0.08] bg-[#121215] text-[#A1A1AA]'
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
                </>
              )}
            </aside>
            <ResizeHandle
              direction="horizontal"
              onDelta={(dx) => setLeftWidth((w) => Math.max(240, Math.min(400, w + dx)))}
            />
          </>
        )}

        {/* MAIN CANVAS: Spec Tabs */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#101012] overflow-hidden">
          <div className="min-h-[42px] py-1 shrink-0 border-b border-[#303036] bg-[#101012] px-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'studio', label: 'Studio', icon: Sparkles },
                  { id: 'idea', label: 'Idea Lab', icon: Lightbulb },
                  { id: 'script', label: 'Script', icon: FileText },
                  {
                    id: 'vision',
                    label: `Shots (${project.productionBlueprint?.shotPlans.length ?? project.scenes.length})`,
                    icon: Clapperboard,
                  },
                ] as { id: MainTab; label: string; icon: typeof Lightbulb }[]
              ).map((tab) => {
                const active = activeTab === tab.id;
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      setMoreMenuOpen(false);
                    }}
                    className={`h-8 px-3 rounded-lg text-[12px] font-medium border transition-all whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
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

              {/* Secondary Tools Switcher (Keeps primary bar calm & minimal) */}
              <input
            ref={treatmentFileRef}
            type="file"
            accept=".txt,.md,.fountain,.pdf"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              try {
                const txt = await f.text();
                setStagedTreatment({
                  fileName: f.name,
                  fileType: f.name.split('.').pop()?.toUpperCase() || 'TEXT',
                  content: txt,
                  status: 'ready',
                });
              } catch {
                flashNotice(`Could not read "${f.name}".`);
              }
            }}
          />
          <button
            type="button"
            onClick={() => setNewConceptOpen(true)}
            className="h-8 px-2.5 rounded-[6px] border border-[#303036] bg-[#1C1C20] hover:bg-[#25252B] text-[11.5px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
            title="Create New Independent Concept"
          >
            <Plus className="w-3.5 h-3.5 text-[#E8455B]" />
            <span className="hidden lg:inline">New Concept</span>
          </button>
          <button
            type="button"
            onClick={() => treatmentFileRef.current?.click()}
            className="h-8 px-2.5 rounded-[6px] border border-[#303036] bg-[#1C1C20] hover:bg-[#25252B] text-[11.5px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
            title="Import Treatment (.txt, .md, .fountain)"
          >
            <Upload className="w-3.5 h-3.5 text-[#A1A1AA]" />
            <span className="hidden xl:inline">Import Treatment</span>
          </button>
          <button
            type="button"
            onClick={() => {
              saveStoryVersion('Saved Concept', 'draft');
              flashNotice('Concept saved to Version History.');
            }}
            className="h-8 px-2.5 rounded-[6px] border border-[#303036] bg-[#1C1C20] hover:bg-[#25252B] text-[11.5px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
            title="Save Concept (Ctrl+S)"
          >
            <Save className="w-3.5 h-3.5 text-[#22C55E]" />
            <span className="hidden xl:inline">Save Concept</span>
          </button>
          <button
            type="button"
            onClick={() => setVersionModalOpen(true)}
            className="h-8 px-2.5 rounded-[6px] border border-[#303036] bg-[#1C1C20] hover:bg-[#25252B] text-[11.5px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
            title="Version History (Compare, Rename, Restore)"
          >
            <History className="w-3.5 h-3.5 text-[#A1A1AA]" />
            <span className="hidden xl:inline">Versions</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const res = syncPipelineAcrossPages('idea');
              flashNotice(`Synced to Assets (+${res.syncedCharacters} cast, ${res.syncedScenes} shots).`);
            }}
            className="h-8 px-2.5 rounded-[6px] border border-[#303036] bg-[#1C1C20] hover:bg-[#25252B] text-[11.5px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
            title="Sync Idea Blueprint to Vault Assets"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#E8455B]" />
            <span className="hidden xl:inline">Generate to Assets</span>
          </button>
          <div className="relative">
                {(() => {
                  const secondaryTabs: { id: MainTab; label: string; icon: typeof Lightbulb }[] = [
                    { id: 'board', label: `Idea Board (${(project.ideaBoard ?? []).length})`, icon: LayoutGrid },
                    { id: 'story', label: 'Story Treatment', icon: BookOpen },
                    { id: 'brief', label: 'Creative Brief', icon: ClipboardList },
                    { id: 'breakdown', label: `Breakdown (${(project.productionElements ?? []).length})`, icon: ClipboardList },
                    { id: 'blueprint', label: `Blueprint (${project.productionBlueprint?.scenePlans.length ?? project.scenes.length})`, icon: Layers },
                    { id: 'outline', label: `Scene Cuts (${project.scenes.length})`, icon: Scissors },
                  ];
                  const activeSecondary = secondaryTabs.find((s) => s.id === activeTab);
                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => setMoreMenuOpen((v) => !v)}
                        className={`h-8 px-2.5 rounded-lg text-[12px] font-medium border transition-all whitespace-nowrap inline-flex items-center gap-1 cursor-pointer ${
                          activeSecondary
                            ? 'border-[#F04B5B]/50 bg-[#F04B5B]/15 text-white'
                            : 'border-transparent text-[#A1A1AA] hover:text-white hover:bg-white/[0.06]'
                        }`}
                      >
                        <span>{activeSecondary ? activeSecondary.label : 'More'}</span>
                        <ChevronDown className="w-3.5 h-3.5 opacity-75" />
                      </button>
                      {moreMenuOpen && (
                        <div className="absolute left-0 top-10 z-50 w-52 p-1.5 rounded-xl bg-[#151518] border border-[#303036] shadow-2xl space-y-0.5 text-[11.5px]">
                          {secondaryTabs.map((item) => {
                            const Icon = item.icon;
                            const isCur = activeTab === item.id;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  setActiveTab(item.id);
                                  setMoreMenuOpen(false);
                                }}
                                className={`w-full h-7 px-2.5 rounded-lg text-left inline-flex items-center gap-2 cursor-pointer ${
                                  isCur
                                    ? 'bg-[#F04B5B]/20 text-white'
                                    : 'text-zinc-300 hover:bg-white/[0.07] hover:text-white'
                                }`}
                              >
                                <Icon className={`w-3.5 h-3.5 ${isCur ? 'text-[#F04B5B]' : 'text-zinc-400'}`} />
                                <span>{item.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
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
                  className="h-6 px-2.5 rounded bg-[#09090B] hover:bg-white/[0.06] border border-white/[0.08] text-[#F4F4F5]"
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
          {activeTab === 'studio' ? (
            <div className="flex-1 min-h-0 overflow-hidden select-text">
              <IdeaStudioCockpit
                buildingPipeline={buildingPipeline}
                generationStepIdx={generationStepIdx}
                onGenerateFullPipeline={() => handleGenerateScriptAndScenes()}
                onCancelGeneration={() => {
                  generationCancelledRef.current = true;
                  setBuildingPipeline(false);
                }}
                onOpenTab={(t) => setActiveTab(t)}
                onNotify={flashNotice}
              />
            </div>
          ) : activeTab === 'idea' ? (
            <div className="flex-1 min-h-0 overflow-hidden select-text">
              <IdeaLabWorkspace onNotify={flashNotice} />
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto p-5 select-text">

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
                <div className="p-2.5 rounded-xl bg-[#121215] border border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[11px] text-zinc-400">
                    <span className="px-2 py-0.5 rounded-full bg-[#F04B5B]/15 border border-[#F04B5B]/30 text-[#F04B5B] font-semibold">Step 3</span>
                    <span>Lock the production brief that guides every downstream agent.</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      onClick={handlePullFromIdeaLab}
                      className="h-7 px-2.5 rounded-lg bg-[#09090B] border border-white/[0.1] hover:bg-white/[0.06] text-[11px] text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Sync from Idea Lab</span>
                    </button>
                    <button
                      onClick={() => handleDistinctStageGenerate('brief')}
                      disabled={stageGenerating !== null}
                      className="h-7 px-2.5 rounded-lg bg-[#09090B] border border-white/[0.1] hover:bg-white/[0.06] text-[11px] text-zinc-200 disabled:opacity-45 cursor-pointer"
                    >
                      {stageGenerating === 'brief' ? 'Generating...' : 'AI Generate Brief'}
                    </button>
                    <button
                      onClick={() => setActiveTab('story')}
                      className="h-7 px-3 rounded-lg bg-[#F04B5B] hover:bg-[#DC2626] text-[11px] font-medium text-white cursor-pointer"
                    >
                      Next: Story &rarr;
                    </button>
                  </div>
                </div>
                <div className="p-4 rounded bg-[#121215] border border-white/[0.08] space-y-4">
                  <div className="flex items-center justify-between border-b border-white/[0.08] pb-2.5">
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
                      className="w-full p-2.5 rounded bg-[#09090B] border border-white/[0.08] text-[13px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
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
                        className="w-full h-9 px-2.5 rounded-lg bg-[#09090B] border border-white/[0.08] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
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
                        className="w-full h-9 px-2.5 rounded-lg bg-[#09090B] border border-white/[0.08] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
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
                        className="w-full h-9 px-2.5 rounded-lg bg-[#09090B] border border-white/[0.08] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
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
                      className="w-full p-2.5 rounded-lg bg-[#09090B] border border-white/[0.08] text-[13px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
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
                          className="h-9 px-2.5 rounded-lg bg-[#09090B] border border-white/[0.08] text-[12px] text-[#F4F4F5]"
                        />
                        <select
                          value={brief.narrativeStructure ?? 'three-act'}
                          onChange={(e) =>
                            updateBrief({
                              narrativeStructure: e.target.value as CreativeBrief['narrativeStructure'],
                            })
                          }
                          className="h-9 px-2 rounded-lg bg-[#09090B] border border-white/[0.08] text-[12px] text-[#F4F4F5]"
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
                        className="w-full h-9 px-2.5 rounded-lg bg-[#09090B] border border-white/[0.08] text-[12px] text-[#F4F4F5]"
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
                        className="w-full h-9 px-2.5 rounded-lg bg-[#09090B] border border-white/[0.08] text-[12px] text-[#F4F4F5]"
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
                        className="w-full h-9 px-2.5 rounded-lg bg-[#09090B] border border-white/[0.08] text-[12px] text-[#F4F4F5]"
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
                        className="w-full h-9 px-2.5 rounded-lg bg-[#09090B] border border-white/[0.08] text-[12px] text-[#F4F4F5]"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'story' && (
              <div className="max-w-4xl mx-auto space-y-4">
                <div className="p-2.5 rounded-xl bg-[#121215] border border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[11px] text-zinc-400">
                    <span className="px-2 py-0.5 rounded-full bg-[#F04B5B]/15 border border-[#F04B5B]/30 text-[#F04B5B] font-semibold">Step 4</span>
                    <span>
                      {wordCount} words · ~{Math.max(1, Math.round(wordCount / 150))} min read
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      onClick={handlePullFromIdeaLab}
                      className="h-7 px-2.5 rounded-lg bg-[#09090B] border border-white/[0.1] hover:bg-white/[0.06] text-[11px] text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Sync from Idea Lab</span>
                    </button>
                    <button
                      onClick={() => handleRewriteText('expand')}
                      disabled={rewriting !== null}
                      className="h-7 px-2.5 rounded-lg bg-[#09090B] border border-white/[0.1] hover:bg-white/[0.06] text-[11px] text-zinc-200 disabled:opacity-45 cursor-pointer"
                    >
                      {rewriting === 'expand' ? 'Expanding...' : 'Expand'}
                    </button>
                    <button
                      onClick={() => handleRewriteText('shorten')}
                      disabled={rewriting !== null}
                      className="h-7 px-2.5 rounded-lg bg-[#09090B] border border-white/[0.1] hover:bg-white/[0.06] text-[11px] text-zinc-200 disabled:opacity-45 cursor-pointer"
                    >
                      {rewriting === 'shorten' ? 'Tightening...' : 'Shorten'}
                    </button>
                    <button
                      onClick={() => handleDistinctStageGenerate('story')}
                      disabled={stageGenerating !== null}
                      className="h-7 px-3 rounded-lg bg-[#F04B5B] hover:bg-[#DC2626] text-[11px] font-medium text-white disabled:opacity-45 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>{stageGenerating === 'story' ? 'Writing...' : 'Generate Story Treatment'}</span>
                    </button>
                  </div>
                </div>
                <div className="p-4 rounded bg-[#121215] border border-white/[0.08] space-y-3">
                  <label className="text-[11px] font-medium text-[#A1A1AA] uppercase tracking-wider block">
                    Story Premise / Logline
                  </label>
                  <textarea
                    value={project.logline}
                    onChange={(e) => updateProjectMeta({ logline: e.target.value })}
                    rows={3}
                    className="w-full p-3 rounded bg-[#09090B] border border-white/[0.08] text-[13px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                  />
                </div>
                <div className="p-4 rounded bg-[#121215] border border-white/[0.08] space-y-3">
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
                    className="w-full p-3 rounded bg-[#09090B] border border-white/[0.08] text-[13px] leading-relaxed text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                  />
                </div>
              </div>
            )}

            {activeTab === 'script' && (
              <div className="flex-1 min-h-0">
                <ScreenplayEditor
                  onNotify={flashNotice}
                  readOnly={Boolean(project.scriptLocked)}
                />
              </div>
            )}

            {activeTab === 'vision' && (
              <DirectorsVisionWorkspace onNotify={flashNotice} />
            )}

            {activeTab === 'breakdown' && (
              <BreakdownWorkspace onNotify={flashNotice} />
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
                  <div className="flex items-center gap-3 min-w-[220px]">
                    <div className="text-[12px] text-[#A1A1AA]">
                      {project.scenes.length} Scenes · {totalSceneDuration}s ·{' '}
                      <span className="text-[#34D399]">
                        {approvedScenesCount}/{project.scenes.length} Approved
                      </span>
                    </div>
                    <div className="h-1.5 w-24 rounded-full bg-white/[0.06] overflow-hidden">
                      <div
                        className="h-full bg-[#34D399] transition-all"
                        style={{
                          width: `${project.scenes.length ? Math.round((approvedScenesCount / project.scenes.length) * 100) : 0}%`,
                        }}
                      />
                    </div>
                    <button
                      onClick={handleApproveAllScenes}
                      className="h-7 px-2.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-[11px] text-emerald-200 cursor-pointer"
                    >
                      Approve All
                    </button>
                    <button
                      onClick={() =>
                        handoffToPage(
                          'storyboard',
                          `Cuts handoff: ${project.scenes.length} scenes (${approvedScenesCount} approved, ${totalSceneDuration}s)`
                        )
                      }
                      className="h-7 px-2.5 rounded-lg bg-[#09090B] border border-white/[0.1] hover:bg-white/[0.06] text-[11px] text-zinc-200 cursor-pointer"
                    >
                      Open in Storyboard &rarr;
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
            ref={treatmentFileRef}
            type="file"
            accept=".txt,.md,.fountain,.pdf"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              try {
                const txt = await f.text();
                setStagedTreatment({
                  fileName: f.name,
                  fileType: f.name.split('.').pop()?.toUpperCase() || 'TEXT',
                  content: txt,
                  status: 'ready',
                });
              } catch {
                flashNotice(`Could not read "${f.name}".`);
              }
            }}
          />
          <button
            type="button"
            onClick={() => setNewConceptOpen(true)}
            className="h-8 px-2.5 rounded-[6px] border border-[#303036] bg-[#1C1C20] hover:bg-[#25252B] text-[11.5px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
            title="Create New Independent Concept"
          >
            <Plus className="w-3.5 h-3.5 text-[#E8455B]" />
            <span className="hidden lg:inline">New Concept</span>
          </button>
          <button
            type="button"
            onClick={() => treatmentFileRef.current?.click()}
            className="h-8 px-2.5 rounded-[6px] border border-[#303036] bg-[#1C1C20] hover:bg-[#25252B] text-[11.5px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
            title="Import Treatment (.txt, .md, .fountain)"
          >
            <Upload className="w-3.5 h-3.5 text-[#A1A1AA]" />
            <span className="hidden xl:inline">Import Treatment</span>
          </button>
          <button
            type="button"
            onClick={() => {
              saveStoryVersion('Saved Concept', 'draft');
              flashNotice('Concept saved to Version History.');
            }}
            className="h-8 px-2.5 rounded-[6px] border border-[#303036] bg-[#1C1C20] hover:bg-[#25252B] text-[11.5px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
            title="Save Concept (Ctrl+S)"
          >
            <Save className="w-3.5 h-3.5 text-[#22C55E]" />
            <span className="hidden xl:inline">Save Concept</span>
          </button>
          <button
            type="button"
            onClick={() => setVersionModalOpen(true)}
            className="h-8 px-2.5 rounded-[6px] border border-[#303036] bg-[#1C1C20] hover:bg-[#25252B] text-[11.5px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
            title="Version History (Compare, Rename, Restore)"
          >
            <History className="w-3.5 h-3.5 text-[#A1A1AA]" />
            <span className="hidden xl:inline">Versions</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const res = syncPipelineAcrossPages('idea');
              flashNotice(`Synced to Assets (+${res.syncedCharacters} cast, ${res.syncedScenes} shots).`);
            }}
            className="h-8 px-2.5 rounded-[6px] border border-[#303036] bg-[#1C1C20] hover:bg-[#25252B] text-[11.5px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
            title="Sync Idea Blueprint to Vault Assets"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#E8455B]" />
            <span className="hidden xl:inline">Generate to Assets</span>
          </button>
          <div className="relative">
                      <Search className="w-3 h-3 text-[#A1A1AA] absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        value={outlineSearch}
                        onChange={(e) => setOutlineSearch(e.target.value)}
                        placeholder="Filter scenes..."
                        className="h-8 w-40 pl-7 pr-2 rounded bg-[#09090B] border border-white/[0.08] text-[11px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                      />
                    </div>
                    <select
                      value={outlineActFilter}
                      onChange={(e) =>
                        setOutlineActFilter(e.target.value as 'all' | 'act1' | 'act2' | 'act3')
                      }
                      className="h-8 px-2 rounded bg-[#09090B] border border-white/[0.08] text-[11px] text-[#F4F4F5]"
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
                          : 'bg-[#09090B] border-white/[0.08] text-[#A1A1AA] hover:text-white'
                      }`}
                    >
                      {outlineCompact ? 'Compact List' : 'Detailed'}
                    </button>
                    <button
                      onClick={() => {
                        for (let i = 0; i < 5; i += 1) addScene();
                        flashNotice('Added 5 new scenes for large-scale structuring.');
                      }}
                      className="h-8 px-2.5 rounded bg-[#09090B] hover:bg-white/[0.06] border border-white/[0.08] text-[11px] text-[#F4F4F5] cursor-pointer"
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
                  <div className="p-8 rounded bg-[#121215] border border-dashed border-white/[0.08] text-center space-y-2">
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
                            className={`${outlineCompact ? 'px-3 py-2' : 'p-3.5'} rounded bg-[#121215] border border-white/[0.08] space-y-2`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 flex-1 min-w-0">
                                <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[#09090B] border border-white/[0.08] text-[#A1A1AA]">
                                  S{String(idx + 1).padStart(2, '0')}
                                </span>
                                <input
                                  value={scene.title}
                                  onChange={(e) => updateScene(scene.id, { title: e.target.value })}
                                  className="flex-1 min-w-0 bg-transparent text-[13px] font-medium text-[#F4F4F5] focus:outline-none border-b border-transparent focus:border-[#F04B5B]"
                                />
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <div className="flex items-center gap-1 bg-[#09090B] border border-white/[0.08] rounded px-2 h-7">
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
                                      : 'border-white/[0.08] bg-[#09090B] text-[#A1A1AA]'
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
                                  className="p-1.5 rounded bg-[#09090B] border border-white/[0.08] text-[#A1A1AA] hover:text-[#F4F4F5] disabled:opacity-30"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  disabled={idx === project.scenes.length - 1}
                                  onClick={() => reorderScenes(idx, idx + 1)}
                                  title="Move Down"
                                  className="p-1.5 rounded bg-[#09090B] border border-white/[0.08] text-[#A1A1AA] hover:text-[#F4F4F5] disabled:opacity-30"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                                <button
                                  onClick={() => duplicateScene(scene.id)}
                                  title="Duplicate Scene"
                                  className="p-1.5 rounded bg-[#09090B] border border-white/[0.08] text-[#A1A1AA] hover:text-[#F4F4F5]"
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
                                    className="p-1.5 rounded bg-[#09090B] border border-white/[0.08] text-[#A1A1AA] hover:text-[#F87171]"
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
                                  className="w-full p-2 rounded bg-[#09090B] border border-white/[0.08] text-[12px] text-[#F4F4F5] placeholder:text-[#A1A1AA]/50 focus:outline-none focus:border-[#F04B5B]"
                                />
                                <textarea
                                  value={scene.voiceoverText || scene.dialogue}
                                  onChange={(e) =>
                                    updateScene(scene.id, { voiceoverText: e.target.value })
                                  }
                                  rows={2}
                                  placeholder="Dialogue or voiceover beat..."
                                  className="w-full p-2 rounded bg-[#09090B] border border-white/[0.08] text-[12px] text-[#F4F4F5] placeholder:text-[#A1A1AA]/50 focus:outline-none focus:border-[#F04B5B]"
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
          )}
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
              className="shrink-0 bg-[#151518] border-l border-[#303036] flex flex-col min-h-0 overflow-hidden"
            >
              <div className="h-10 shrink-0 px-3 border-b border-[#303036] flex items-center justify-between">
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
                    className="w-full h-8 px-2.5 rounded bg-[#09090B] border border-white/[0.08] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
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
                              : 'border-white/[0.08] bg-[#09090B] text-[#A1A1AA] hover:text-[#F4F4F5]'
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
                            : 'border-white/[0.08] bg-[#09090B] text-[#A1A1AA] hover:text-[#F4F4F5]'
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
                              : 'border-white/[0.08] bg-[#09090B] text-[#A1A1AA] hover:text-[#F4F4F5]'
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
                            : 'border-white/[0.08] bg-[#09090B] text-[#A1A1AA] hover:text-[#F4F4F5]'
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
                      className="w-full h-8 px-2.5 rounded bg-[#09090B] border border-white/[0.08] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[#A1A1AA]">Platform</label>
                    <input
                      value={brief.platform}
                      onChange={(e) => updateBrief({ platform: e.target.value })}
                      className="w-full h-8 px-2.5 rounded bg-[#09090B] border border-white/[0.08] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                    />
                  </div>
                </div>
              </div>
            </aside>
          </>
        )}
      </div>

      <NewConceptModal
        open={newConceptOpen}
        onClose={() => setNewConceptOpen(false)}
        onNotify={flashNotice}
      />
      <ImportTreatmentModal
        staged={stagedTreatment}
        onCancel={() => setStagedTreatment(null)}
        onConfirm={(mode) => {
          if (!stagedTreatment) return;
          saveStoryVersion(`Before Import (${stagedTreatment.fileName})`, 'draft');
          if (mode === 'append') {
            updateProjectMeta({
              ideaNotes: `${project.ideaNotes.trim()}\n\n${stagedTreatment.content}`.trim(),
            });
          } else {
            updateProjectMeta({
              ideaNotes: stagedTreatment.content.slice(0, 4000),
              storyScript: stagedTreatment.content,
              originalIdea: project.originalIdea || stagedTreatment.content.slice(0, 600),
            });
          }
          flashNotice(`Imported "${stagedTreatment.fileName}" (${mode}).`);
          setStagedTreatment(null);
        }}
      />
      <VersionHistoryModal
        open={versionModalOpen}
        onClose={() => setVersionModalOpen(false)}
        onNotify={flashNotice}
      />
    </div>
  );
}
