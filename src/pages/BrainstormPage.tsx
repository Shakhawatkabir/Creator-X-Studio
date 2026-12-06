import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Bot,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileText,
  Film,
  History,
  Layers,
  Loader2,
  PanelLeft,
  PanelRight,
  Plus,
  RotateCcw,
  Save,
  Search,
  Send,
  Sparkles,
  Trash2,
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
import { exportAllPromptsTxt, exportIdeaAndStoryMarkdown } from '../utils/exporters';
import { ResizeHandle } from '../components/ui/ResizeHandle';
import type { CreativeBrief, StudioProject } from '../types/studio';

type MainTab = 'idea' | 'brief' | 'story' | 'script' | 'outline';

const GENRE_OPTIONS = [
  'Cinematic Realism',
  'Sci-Fi Noir',
  '3D Animated Film',
  'Commercial Ad',
  'Documentary',
  'Thriller / Suspense',
  'Music Video',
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

const DURATION_PRESETS = [15, 30, 60, 90, 180];

const TEMPLATE_LIBRARY: {
  id: string;
  name: string;
  category: string;
  durationSec: number;
  aspect: StudioProject['aspectRatio'];
  genre: string;
  toneTags: string[];
  platform: string;
  goal: string;
  idea: string;
}[] = [
  {
    id: 'tpl_short_film',
    name: 'Short Film',
    category: 'Narrative',
    durationSec: 90,
    aspect: '16:9',
    genre: 'Sci-Fi Noir',
    toneTags: ['Cinematic', 'Atmospheric', 'Tense'],
    platform: 'YouTube / Festival',
    goal: 'Deliver a tight 3-act visual narrative with strong character motivation.',
    idea: 'In a rain-drenched future city, a quiet archivist discovers an analog tape that reveals a forgotten promise before midnight.',
  },
  {
    id: 'tpl_ad',
    name: 'Advertisement',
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
    id: 'tpl_explainer',
    name: 'Explainer',
    category: 'Product',
    durationSec: 60,
    aspect: '16:9',
    genre: 'Documentary',
    toneTags: ['Uplifting', 'Minimalist'],
    platform: 'Website / LinkedIn',
    goal: 'Clarify the core user pain point and demonstrate the solution in 4 clear beats.',
    idea: 'A clean visual walkthrough showing how creative teams turn rough notes into finished films inside a unified AI studio.',
  },
  {
    id: 'tpl_music_video',
    name: 'Music Video',
    category: 'Visual Art',
    durationSec: 180,
    aspect: '2.39:1',
    genre: 'Music Video',
    toneTags: ['Atmospheric', 'Noir', 'Cinematic'],
    platform: 'YouTube / Vevo',
    goal: 'Sync rhythmic visual motifs and dramatic lighting shifts to chorus drops.',
    idea: 'A lone dancer moves through neon-lit empty transit stations as rain freezes mid-air on every beat drop.',
  },
  {
    id: 'tpl_social_reel',
    name: 'Social Reel',
    category: 'Short-Form',
    durationSec: 15,
    aspect: '9:16',
    genre: 'Commercial Ad',
    toneTags: ['Fast-Paced', 'Uplifting'],
    platform: 'Instagram Reels / TikTok / Shorts',
    goal: 'Immediate visual hook in frame 1 with punchy vertical framing and captions.',
    idea: 'Three rapid-fire visual transformations from morning coffee steam to a bustling rooftop creative studio at golden hour.',
  },
  {
    id: 'tpl_brand_story',
    name: 'Brand Story',
    category: 'Documentary',
    durationSec: 60,
    aspect: '16:9',
    genre: 'Brand Story',
    toneTags: ['Emotional', 'Cinematic', 'Uplifting'],
    platform: 'YouTube / Keynote',
    goal: 'Build emotional trust by highlighting human craft, heritage, and future vision.',
    idea: 'Behind the hands of independent artisans blending traditional craftsmanship with modern sustainable design.',
  },
];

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
  const [buildingPipeline, setBuildingPipeline] = useState(false);
  const [stageGenerating, setStageGenerating] = useState<'brief' | 'story' | 'script' | 'variations' | 'consistency' | 'refine' | null>(null);
  const [refineSuggestion, setRefineSuggestion] = useState<IdeaRefinementResult | null>(null);
  const [autoSceneCountMode, setAutoSceneCountMode] = useState<'auto' | number>('auto');
  const [consistencyNotes, setConsistencyNotes] = useState<string | null>(null);
  const [pendingTemplate, setPendingTemplate] = useState<(typeof TEMPLATE_LIBRARY)[number] | null>(null);
  const [rewriting, setRewriting] = useState<'expand' | 'shorten' | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [confirmDeleteSceneId, setConfirmDeleteSceneId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const flashNotice = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice((cur) => (cur === msg ? null : cur)), 3200);
  };

  useEffect(() => {
    setConfirmDeleteSceneId(null);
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
    if (!q) return TEMPLATE_LIBRARY;
    return TEMPLATE_LIBRARY.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.genre.toLowerCase().includes(q)
    );
  }, [navSearch]);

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
      flashNotice('আপনার ভিডিওর আইডিয়া লিখুন আগে (Enter an idea first).');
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

  const handleGenerateScriptAndScenes = async () => {
    const idea = project.ideaNotes.trim() || project.logline.trim() || project.title;
    if (!idea || buildingPipeline) return;
    setBuildingPipeline(true);
    saveStoryVersion(`Pre-generation snapshot`, 'draft');
    const targetScenes: number | 'auto' =
      autoSceneCountMode === 'auto'
        ? 'auto'
        : Math.max(2, Math.min(12, autoSceneCountMode));
    const taskId = addGenerationTask({
      workspace: 'brainstorm',
      label: targetScenes === 'auto' ? 'Auto-Plan Full Production Blueprint' : `Auto-Plan ${targetScenes} Scenes & Cast`,
      status: 'processing',
      model: engineSettings.ollamaModel || 'AI Production Planner',
      promptSnapshot: idea.slice(0, 140),
    });
    try {
      const output = await generateFullFlowPipeline(
        {
          idea,
          sceneCount: targetScenes,
          stylePreset: project.genre,
          aspectRatio: project.aspectRatio,
          tone: brief.toneTags.join(', ') || 'Cinematic',
        },
        engineSettings
      );
      applyGeneratedPipeline({
        title: output.title,
        logline: output.logline,
        genre: output.genre,
        aspectRatio: project.aspectRatio,
        ideaNotes: idea,
        storyScript: output.storyScript,
        characters: output.characters,
        scenes: output.scenes,
        audioClips: output.audioClips,
      });
      saveStoryVersion(`Auto-Planned (${output.scenes.length} cuts · ${output.characters.length} cast)`, 'draft');
      updateGenerationTask(taskId, { status: 'completed' });
      flashNotice(
        `Auto-planned ${output.scenes.length} scenes/cuts, ${output.characters.length} characters, camera angles & audio cues.`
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

  const handleRefineRawIdea = async () => {
    const raw = project.ideaNotes.trim() || project.logline.trim();
    if (!raw || stageGenerating) {
      flashNotice('আপনার raw আইডিয়া লিখুন আগে (Write a rough idea first).');
      return;
    }
    setStageGenerating('refine');
    try {
      const res = await refineRawIdeaText(raw, engineSettings);
      setRefineSuggestion(res);
      flashNotice(
        res.needsFix
          ? 'AI spotted improvements & prepared a clean refined version below.'
          : 'Your idea looks strong! AI prepared structured sizing recommendations.'
      );
    } catch (err) {
      flashNotice(err instanceof Error ? err.message : 'Idea refinement failed.');
    } finally {
      setStageGenerating(null);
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
      flashNotice(`Blocked: ${report.blockers[0]?.title ?? 'Complete idea, script & scene blueprint before approving.'}`);
      return;
    }
    saveStoryVersion('Approved Blueprint for Cast', 'approved');
    setStageApproval('brainstorm', true, `Idea & blueprint (${project.scenes.length} scenes, ${project.characters.length} cast) approved`);
    handoffToPage(
      'characters',
      `Approved Idea Blueprint (${project.scenes.length} cuts, ${project.characters.length} cast) — generate Cast, Outfits & Environment Plates`
    );
  };

  return (
    <div className="flex flex-col h-full w-full bg-[#101216] text-[#F2F4F7] overflow-hidden select-none">
      {/* SUB-HEADER (Canonical Workspace Shell — Section 2.4) */}
      <header className="h-12 shrink-0 border-b border-[#30353E] bg-[#191C21] px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => setLeftOpen((v) => !v)}
            title="Toggle Left Navigator"
            className={`p-1.5 rounded border transition-colors ${
              leftOpen
                ? 'border-[#30353E] bg-[#22262D] text-[#F2F4F7]'
                : 'border-transparent text-[#A6ADB8] hover:text-[#F2F4F7]'
            }`}
          >
            <PanelLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#22262D] border border-[#30353E] text-[#A6ADB8]">
              01
            </span>
            <h1 className="text-[14px] font-semibold text-[#F2F4F7] truncate">Idea</h1>
            <span className="text-[#30353E]">/</span>
            <span className="text-[12px] text-[#A6ADB8] truncate max-w-[220px]">{project.title}</span>
          </div>
          <span className="hidden md:inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-[#22262D] border border-[#30353E] text-[#A6ADB8]">
            {project.aspectRatio} · {project.fps}fps
          </span>
          <span
            className={`hidden sm:inline-flex items-center gap-1 text-[11px] ${
              saveState === 'error' ? 'text-[#E65A62]' : 'text-[#35B779]'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {saveState === 'saving' ? 'Saving...' : saveState === 'error' ? 'Save Failed' : 'Saved'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {statusNotice && (
            <span className="hidden lg:inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded bg-[#22262D] border border-[#30353E] text-[#69A9E8]">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              {statusNotice}
            </span>
          )}
          <button
            onClick={() => exportIdeaAndStoryMarkdown(project)}
            className="h-8 px-2.5 rounded border border-[#30353E] bg-[#22262D] hover:bg-[#2A2F38] text-[12px] text-[#F2F4F7] inline-flex items-center gap-1.5"
            title="Export Idea & Story Markdown"
          >
            <Download className="w-3.5 h-3.5 text-[#A6ADB8]" />
            <span>MD</span>
          </button>
          <button
            onClick={() => exportAllPromptsTxt(project)}
            className="h-8 px-2.5 rounded border border-[#30353E] bg-[#22262D] hover:bg-[#2A2F38] text-[12px] text-[#F2F4F7] inline-flex items-center gap-1.5"
            title="Export Prompts TXT"
          >
            <FileText className="w-3.5 h-3.5 text-[#A6ADB8]" />
            <span>TXT</span>
          </button>
          <button
            onClick={handleApproveAndOpenCast}
            className="h-8 px-3 rounded bg-[#F04B5B] hover:bg-[#DC3D4D] text-[12px] font-medium text-white inline-flex items-center gap-1.5 transition-colors"
          >
            <span>Approve Idea &amp; Open Cast</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setRightOpen((v) => !v)}
            title="Toggle Brief Inspector"
            className={`p-1.5 rounded border transition-colors ${
              rightOpen
                ? 'border-[#30353E] bg-[#22262D] text-[#F2F4F7]'
                : 'border-transparent text-[#A6ADB8] hover:text-[#F2F4F7]'
            }`}
          >
            <PanelRight className="w-4 h-4" />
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
              className="shrink-0 bg-[#191C21] border-r border-[#30353E] flex flex-col min-h-0 overflow-hidden"
            >
              <div className="p-3 border-b border-[#30353E]">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#A6ADB8] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={navSearch}
                    onChange={(e) => setNavSearch(e.target.value)}
                    placeholder="Search templates & versions..."
                    className="w-full h-8 pl-8 pr-2.5 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7] placeholder:text-[#A6ADB8]/60 focus:outline-none focus:border-[#F04B5B]"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-5">
                {/* Template Library */}
                <section>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A6ADB8] flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5" />
                      Template Library
                    </span>
                    <span className="text-[11px] text-[#A6ADB8]">{filteredTemplates.length}</span>
                  </div>
                  <div className="space-y-1.5">
                    {filteredTemplates.map((tpl) => (
                      <button
                        key={tpl.id}
                        onClick={() => handleApplyTemplate(tpl)}
                        className="w-full text-left p-2.5 rounded bg-[#22262D] hover:bg-[#2A2F38] border border-[#30353E] transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12px] font-medium text-[#F2F4F7]">{tpl.name}</span>
                          <span className="text-[10px] font-mono text-[#A6ADB8]">
                            {tpl.durationSec}s · {tpl.aspect}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#A6ADB8] mt-1 line-clamp-2">{tpl.goal}</p>
                      </button>
                    ))}
                  </div>
                </section>

                {/* Non-Destructive Version History */}
                <section>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A6ADB8] flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5" />
                      Version History
                    </span>
                    <button
                      onClick={() => {
                        saveStoryVersion();
                        flashNotice('Saved new version snapshot.');
                      }}
                      className="text-[11px] text-[#69A9E8] hover:underline inline-flex items-center gap-1"
                    >
                      <Save className="w-3 h-3" />
                      Snapshot
                    </button>
                  </div>

                  {filteredVersions.length === 0 ? (
                    <div className="p-3 rounded bg-[#22262D]/60 border border-dashed border-[#30353E] text-[11px] text-[#A6ADB8]">
                      No saved versions yet. Click <strong>Save Version</strong> or generate a script to create a non-destructive snapshot.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {filteredVersions.map((ver) => (
                        <div
                          key={ver.id}
                          className="p-2.5 rounded bg-[#22262D] border border-[#30353E] space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[12px] font-medium text-[#F2F4F7] truncate">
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
                                  ? 'border-[#35B779]/40 bg-[#35B779]/10 text-[#35B779]'
                                  : 'border-[#30353E] bg-[#191C21] text-[#A6ADB8]'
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
                          <p className="text-[11px] text-[#A6ADB8] line-clamp-2">
                            {ver.ideaNotes || ver.logline || 'Empty snapshot'}
                          </p>
                          <div className="flex items-center justify-between pt-1">
                            <span className="text-[10px] text-[#A6ADB8]">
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
                              className="text-[11px] text-[#F2F4F7] hover:text-[#F04B5B] inline-flex items-center gap-1"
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

        {/* MAIN CANVAS: 5 Spec Tabs (Idea | Creative Brief | Story | Script | Scene Outline) */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#101216] overflow-hidden">
          {/* Tab Bar */}
          <div className="h-10 shrink-0 border-b border-[#30353E] bg-[#191C21] px-4 flex items-center justify-between">
            <div className="flex items-center gap-1 h-full">
              {(
                [
                  { id: 'idea', label: 'Idea' },
                  { id: 'brief', label: 'Creative Brief' },
                  { id: 'story', label: 'Story' },
                  { id: 'script', label: 'Script' },
                  { id: 'outline', label: `Scene Outline (${project.scenes.length})` },
                ] as { id: MainTab; label: string }[]
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`h-full px-3 text-[12px] font-medium border-b-2 transition-colors ${
                      active
                        ? 'border-[#F04B5B] text-[#F2F4F7]'
                        : 'border-transparent text-[#A6ADB8] hover:text-[#F2F4F7]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
            <div className="text-[11px] text-[#A6ADB8] font-mono">
              {wordCount} words · {totalSceneDuration}s planned
            </div>
          </div>

          {/* Template Replace / Merge Confirmation Strip (Guide Section 4.3) */}
          {pendingTemplate && (
            <div className="shrink-0 px-4 py-2 bg-[#E7A33E]/10 border-b border-[#E7A33E]/35 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="text-[#F2F4F7]">
                Apply <strong>{pendingTemplate.name}</strong> template? You already have an active draft.
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => applyTemplateNow(pendingTemplate, 'merge')}
                  className="h-6 px-2.5 rounded bg-[#22262D] hover:bg-[#2A2F38] border border-[#30353E] text-[#F2F4F7]"
                >
                  Merge with Draft
                </button>
                <button
                  onClick={() => applyTemplateNow(pendingTemplate, 'replace')}
                  className="h-6 px-2.5 rounded bg-[#F04B5B] hover:bg-[#DC3D4D] text-white font-medium"
                >
                  Replace (Backup Saved)
                </button>
                <button
                  onClick={() => setPendingTemplate(null)}
                  className="h-6 px-2 text-[#A6ADB8] hover:text-[#F2F4F7]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Tab Content Area */}
          <div className="flex-1 overflow-y-auto p-5 select-text">
            {activeTab === 'idea' && (
              <div className="max-w-4xl mx-auto space-y-4">
                {!project.ideaNotes.trim() && (
                  <div className="p-4 rounded bg-[#191C21] border border-dashed border-[#30353E] space-y-2.5">
                    <p className="text-[13px] font-medium text-[#F2F4F7]">
                      আপনার ভিডিওর আইডিয়া লিখুন। চাইলে একটি starter template দিয়ে শুরু করুন।
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {TEMPLATE_LIBRARY.slice(0, 4).map((tpl) => (
                        <button
                          key={tpl.id}
                          onClick={() => applyTemplateNow(tpl, 'replace')}
                          className="h-7 px-2.5 rounded bg-[#22262D] hover:bg-[#2A2F38] border border-[#30353E] text-[11px] text-[#F2F4F7]"
                        >
                          {tpl.name} ({tpl.durationSec}s)
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-medium text-[#A6ADB8] uppercase tracking-wider">
                      Project Title
                    </label>
                    <input
                      value={project.title}
                      onChange={(e) => updateProjectMeta({ title: e.target.value })}
                      className="w-full h-9 px-3 rounded bg-[#191C21] border border-[#30353E] text-[13px] text-[#F2F4F7] focus:outline-none focus:border-[#F04B5B]"
                      placeholder="Enter project title..."
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-medium text-[#A6ADB8] uppercase tracking-wider">
                      One-Line Logline
                    </label>
                    <input
                      value={project.logline}
                      onChange={(e) => updateProjectMeta({ logline: e.target.value })}
                      className="w-full h-9 px-3 rounded bg-[#191C21] border border-[#30353E] text-[13px] text-[#F2F4F7] focus:outline-none focus:border-[#F04B5B]"
                      placeholder="A single-sentence hook..."
                    />
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#191C21] border border-[#30353E] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <label className="text-[11px] font-semibold text-[#F2F4F7] uppercase tracking-wider">
                        Step 1 · Write Your Raw Idea (Any Language / Casual Notes / Typos OK)
                      </label>
                      <p className="text-[11px] text-[#A6ADB8]">
                        AI fixes mistakes, refines your concept, and automatically calculates Scene Count, Camera Angles, Cast &amp; Environments.
                      </p>
                    </div>
                    <button
                      onClick={() => void handleRefineRawIdea()}
                      disabled={stageGenerating !== null || buildingPipeline}
                      className="h-8 px-3 rounded-full bg-[#0A84FF]/20 hover:bg-[#0A84FF]/30 border border-[#0A84FF]/45 text-[#64B5FF] text-[11px] font-medium inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      {stageGenerating === 'refine' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                      <span>{stageGenerating === 'refine' ? 'Fixing & Refining...' : 'AI Fix & Refine Idea'}</span>
                    </button>
                  </div>
                  <textarea
                    value={project.ideaNotes}
                    onChange={(e) => updateProjectMeta({ ideaNotes: e.target.value })}
                    rows={6}
                    placeholder="যেকোনো ভাষায় আপনার আইডিয়া লিখুন (ভুল বানান বা ছোট নোট হলেও চলবে) — AI ঠিক করে পুরো প্রোডাকশন প্ল্যান সেট করবে..."
                    className="w-full p-3.5 rounded-lg bg-[#101216] border border-[#30353E] text-[13px] leading-relaxed text-[#F2F4F7] placeholder:text-[#A6ADB8]/50 focus:outline-none focus:border-[#0A84FF] resize-y"
                  />

                  {refineSuggestion && (
                    <div className="p-3.5 rounded-xl bg-[#111722] border border-[#0A84FF]/40 space-y-2.5 text-[12px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#64B5FF]">
                          AI Refined Suggestion · {refineSuggestion.suggestedGenre} · Recommended {refineSuggestion.suggestedSceneCount} Scenes / {refineSuggestion.suggestedCharacterCount} Cast
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => setRefineSuggestion(null)}
                            className="h-7 px-2.5 rounded-full bg-white/10 text-white/75 hover:text-white text-[11px] cursor-pointer"
                          >
                            Keep My Original
                          </button>
                          <button
                            onClick={() => {
                              saveStoryVersion('Before AI Idea Refine', 'draft');
                              updateProjectMeta({
                                ideaNotes: refineSuggestion.refinedIdea,
                                genre: refineSuggestion.suggestedGenre || project.genre,
                              });
                              setAutoSceneCountMode(refineSuggestion.suggestedSceneCount);
                              setRefineSuggestion(null);
                              flashNotice('Applied AI-refined idea (original saved in Version History).');
                            }}
                            className="h-7 px-3 rounded-full bg-[#30D158] hover:bg-[#28BD4D] text-black font-semibold text-[11px] cursor-pointer"
                          >
                            Use Refined Version
                          </button>
                        </div>
                      </div>
                      {refineSuggestion.issuesFound.length > 0 && (
                        <div className="text-[11px] text-amber-300/90">
                          Fixed: {refineSuggestion.issuesFound.join(' · ')}
                        </div>
                      )}
                      <div className="p-2.5 rounded bg-black/35 border border-white/10 text-emerald-200 leading-relaxed">
                        {refineSuggestion.refinedIdea}
                      </div>
                    </div>
                  )}
                </div>

                {/* Live Production Blueprint Dashboard: Cuts / Scenes / Camera Angles / Cast / Locations */}
                <div className="p-4 rounded-xl bg-[#191C21] border border-[#30353E] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[12px] font-semibold text-white">
                      Step 2 · Auto-Configured Production Blueprint (Everything Planned Before Cast)
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={String(autoSceneCountMode)}
                        onChange={(e) =>
                          setAutoSceneCountMode(
                            e.target.value === 'auto' ? 'auto' : Number(e.target.value)
                          )
                        }
                        className="h-7 px-2 rounded bg-[#22262D] border border-[#30353E] text-[11px] text-zinc-200"
                        title="Scene Count Selection"
                      >
                        <option value="auto">Auto-Decide Cuts/Scenes</option>
                        <option value="3">3 Scenes</option>
                        <option value="4">4 Scenes</option>
                        <option value="5">5 Scenes</option>
                        <option value="6">6 Scenes</option>
                        <option value="8">8 Scenes</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                    <div className="p-2.5 rounded-lg bg-[#12141A] border border-[#2C313C]">
                      <div className="text-[#A6ADB8]">Total Cuts / Scenes</div>
                      <div className="text-base font-bold text-white font-mono mt-0.5">
                        {project.scenes.length} Scenes
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#12141A] border border-[#2C313C]">
                      <div className="text-[#A6ADB8]">Planned Characters</div>
                      <div className="text-base font-bold text-emerald-300 font-mono mt-0.5">
                        {project.characters.length} Cast
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#12141A] border border-[#2C313C]">
                      <div className="text-[#A6ADB8]">Camera Angles Ready</div>
                      <div className="text-base font-bold text-sky-300 font-mono mt-0.5">
                        {new Set(project.scenes.map((s) => s.cameraAngle || 'Eye-Level')).size} Types
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#12141A] border border-[#2C313C]">
                      <div className="text-[#A6ADB8]">Total Runtime</div>
                      <div className="text-base font-bold text-amber-300 font-mono mt-0.5">
                        {totalSceneDuration}s
                      </div>
                    </div>
                  </div>

                  {project.scenes.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                      {project.scenes.map((sc) => (
                        <div key={sc.id} className="p-2.5 rounded-lg bg-[#12141A] border border-[#2A2E39] text-[11px] space-y-1">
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
                </div>

                <div className="p-3.5 rounded bg-[#191C21] border border-[#30353E] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      onClick={() => void handleGenerateVariations()}
                      disabled={stageGenerating !== null || buildingPipeline}
                      className="h-8 px-3 rounded bg-[#22262D] hover:bg-[#2A2F38] border border-[#30353E] disabled:opacity-50 text-[12px] text-[#F2F4F7] inline-flex items-center gap-1.5"
                    >
                      {stageGenerating === 'variations' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>3 Variations</span>
                    </button>
                    <button
                      onClick={() => handleDistinctStageGenerate('brief')}
                      disabled={stageGenerating !== null || buildingPipeline}
                      className="h-8 px-3 rounded bg-[#22262D] hover:bg-[#2A2F38] border border-[#30353E] disabled:opacity-50 text-[12px] text-[#F2F4F7] inline-flex items-center gap-1.5"
                    >
                      {stageGenerating === 'brief' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>1. Generate Brief</span>
                    </button>
                    <button
                      onClick={() => handleDistinctStageGenerate('story')}
                      disabled={stageGenerating !== null || buildingPipeline}
                      className="h-8 px-3 rounded bg-[#22262D] hover:bg-[#2A2F38] border border-[#30353E] disabled:opacity-50 text-[12px] text-[#F2F4F7] inline-flex items-center gap-1.5"
                    >
                      {stageGenerating === 'story' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>2. Generate Story</span>
                    </button>
                    <button
                      onClick={() => handleDistinctStageGenerate('script')}
                      disabled={stageGenerating !== null || buildingPipeline}
                      className="h-8 px-3 rounded bg-[#22262D] hover:bg-[#2A2F38] border border-[#30353E] disabled:opacity-50 text-[12px] text-[#F2F4F7] inline-flex items-center gap-1.5"
                    >
                      {stageGenerating === 'script' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>3. Generate Script</span>
                    </button>
                    <button
                      onClick={() => void handleStoryConsistencyReview()}
                      disabled={stageGenerating !== null}
                      className="h-8 px-3 rounded bg-[#22262D] hover:bg-[#2A2F38] border border-emerald-500/35 disabled:opacity-50 text-[12px] text-emerald-300 inline-flex items-center gap-1.5"
                    >
                      {stageGenerating === 'consistency' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>QA Review</span>
                    </button>
                  </div>
                  <button
                    onClick={handleGenerateScriptAndScenes}
                    disabled={buildingPipeline || stageGenerating !== null}
                    className="h-8 px-3.5 rounded bg-[#F04B5B] hover:bg-[#DC3D4D] disabled:opacity-50 text-[12px] font-medium text-white inline-flex items-center gap-1.5"
                  >
                    {buildingPipeline ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>{buildingPipeline ? 'Building Outline...' : 'Create Scene Outline'}</span>
                  </button>
                </div>

                {project.conceptVariations && project.conceptVariations.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    {project.conceptVariations.map((cv) => (
                      <div key={cv.id} className="p-3 rounded bg-[#191C21] border border-[#30353E] space-y-1.5">
                        <div className="text-[12px] font-semibold text-white">{cv.title}</div>
                        <div className="text-[11px] text-[#69A9E8] italic">{cv.logline}</div>
                        <p className="text-[11px] text-[#A6ADB8]">{cv.pitch}</p>
                        <button
                          onClick={() => {
                            saveStoryVersion('Before Concept Variation', 'draft');
                            updateProjectMeta({ logline: cv.logline, ideaNotes: `${cv.title}\n\n${cv.pitch}` });
                            flashNotice(`Applied concept variation "${cv.title}" (prior draft backed up).`);
                          }}
                          className="h-6 px-2.5 rounded bg-[#22262D] hover:bg-[#2A2F38] border border-[#30353E] text-[10px] text-white cursor-pointer"
                        >
                          Use This Pitch
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {consistencyNotes && (
                  <div className="p-3.5 rounded bg-[#151A22] border border-emerald-500/35 text-[12px] text-emerald-100 whitespace-pre-wrap select-text">
                    <div className="font-semibold text-emerald-300 mb-1">Production QA · Story Consistency Review</div>
                    {consistencyNotes}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'brief' && (
              <div className="max-w-4xl mx-auto space-y-4">
                <div className="p-4 rounded bg-[#191C21] border border-[#30353E] space-y-4">
                  <div className="flex items-center justify-between border-b border-[#30353E] pb-2.5">
                    <h2 className="text-[13px] font-semibold text-[#F2F4F7] flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-[#F04B5B]" />
                      Structured Creative Brief
                    </h2>
                    <span className="text-[11px] text-[#A6ADB8]">
                      Guides AI Script, Storyboard & Image Prompts
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-medium text-[#A6ADB8] uppercase tracking-wider">
                      Production Goal
                    </label>
                    <textarea
                      value={brief.goal}
                      onChange={(e) => updateBrief({ goal: e.target.value })}
                      rows={3}
                      className="w-full p-2.5 rounded bg-[#22262D] border border-[#30353E] text-[13px] text-[#F2F4F7] focus:outline-none focus:border-[#F04B5B]"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-medium text-[#A6ADB8] uppercase tracking-wider">
                        Target Audience
                      </label>
                      <input
                        value={brief.audience}
                        onChange={(e) => updateBrief({ audience: e.target.value })}
                        className="w-full h-9 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7] focus:outline-none focus:border-[#F04B5B]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-medium text-[#A6ADB8] uppercase tracking-wider">
                        Delivery Platform
                      </label>
                      <input
                        value={brief.platform}
                        onChange={(e) => updateBrief({ platform: e.target.value })}
                        className="w-full h-9 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7] focus:outline-none focus:border-[#F04B5B]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-medium text-[#A6ADB8] uppercase tracking-wider">
                        Language
                      </label>
                      <input
                        value={brief.language}
                        onChange={(e) => updateBrief({ language: e.target.value })}
                        className="w-full h-9 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7] focus:outline-none focus:border-[#F04B5B]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-medium text-[#A6ADB8] uppercase tracking-wider">
                      Visual Style Reference &amp; Lens Direction
                    </label>
                    <textarea
                      value={brief.styleRef}
                      onChange={(e) => updateBrief({ styleRef: e.target.value })}
                      rows={2}
                      className="w-full p-2.5 rounded bg-[#22262D] border border-[#30353E] text-[13px] text-[#F2F4F7] focus:outline-none focus:border-[#F04B5B]"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-medium text-[#A6ADB8] uppercase tracking-wider">
                        Subgenre &amp; Narrative Structure
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          value={brief.subgenre ?? ''}
                          onChange={(e) => updateBrief({ subgenre: e.target.value })}
                          placeholder="Subgenre (e.g. Cyberpunk Noir)"
                          className="h-9 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7]"
                        />
                        <select
                          value={brief.narrativeStructure ?? 'three-act'}
                          onChange={(e) =>
                            updateBrief({
                              narrativeStructure: e.target.value as CreativeBrief['narrativeStructure'],
                            })
                          }
                          className="h-9 px-2 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7]"
                        >
                          <option value="three-act">3-Act Feature Arc</option>
                          <option value="heros-journey">Hero&apos;s Journey</option>
                          <option value="commercial-hook">Commercial Hook-Benefit-CTA</option>
                          <option value="documentary-arc">Documentary Investigative Arc</option>
                        </select>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-medium text-[#A6ADB8] uppercase tracking-wider">
                        Cinematic References (Films / DP Style)
                      </label>
                      <input
                        value={brief.cinematicRefs ?? ''}
                        onChange={(e) => updateBrief({ cinematicRefs: e.target.value })}
                        placeholder="e.g. Blade Runner 2049, Roger Deakins neon silhouette lighting"
                        className="w-full h-9 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-medium text-[#A6ADB8] uppercase tracking-wider">
                        Voiceover / Narration Plan
                      </label>
                      <input
                        value={brief.narrationDirection ?? ''}
                        onChange={(e) => updateBrief({ narrationDirection: e.target.value })}
                        placeholder="Intimate first-person baritone..."
                        className="w-full h-9 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-medium text-[#A6ADB8] uppercase tracking-wider">
                        Initial Music Direction
                      </label>
                      <input
                        value={brief.musicDirection ?? ''}
                        onChange={(e) => updateBrief({ musicDirection: e.target.value })}
                        placeholder="95 BPM dark analog synth pad..."
                        className="w-full h-9 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-medium text-[#A6ADB8] uppercase tracking-wider">
                        Sound Design Requirements
                      </label>
                      <input
                        value={brief.soundDesignDirection ?? ''}
                        onChange={(e) => updateBrief({ soundDesignDirection: e.target.value })}
                        placeholder="Heavy rain, wet footsteps, sub boom..."
                        className="w-full h-9 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7]"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'story' && (
              <div className="max-w-4xl mx-auto space-y-4">
                <div className="p-4 rounded bg-[#191C21] border border-[#30353E] space-y-3">
                  <label className="text-[11px] font-medium text-[#A6ADB8] uppercase tracking-wider block">
                    Story Premise / Logline
                  </label>
                  <textarea
                    value={project.logline}
                    onChange={(e) => updateProjectMeta({ logline: e.target.value })}
                    rows={3}
                    className="w-full p-3 rounded bg-[#22262D] border border-[#30353E] text-[13px] text-[#F2F4F7] focus:outline-none focus:border-[#F04B5B]"
                  />
                </div>
                <div className="p-4 rounded bg-[#191C21] border border-[#30353E] space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-medium text-[#A6ADB8] uppercase tracking-wider">
                      Narrative Treatment
                    </label>
                    <span className="text-[11px] text-[#A6ADB8]">
                      Est. read time: {Math.max(1, Math.round(wordCount / 150))} min
                    </span>
                  </div>
                  <textarea
                    value={project.ideaNotes}
                    onChange={(e) => updateProjectMeta({ ideaNotes: e.target.value })}
                    rows={12}
                    className="w-full p-3 rounded bg-[#22262D] border border-[#30353E] text-[13px] leading-relaxed text-[#F2F4F7] focus:outline-none focus:border-[#F04B5B]"
                  />
                </div>
              </div>
            )}

            {activeTab === 'script' && (
              <div className="max-w-4xl mx-auto space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-[#A6ADB8]">
                    Screenplay / Voiceover Script (Non-destructive — save snapshots anytime)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleRewriteText('expand')}
                      disabled={rewriting !== null}
                      className="h-7 px-2.5 rounded bg-[#22262D] border border-[#30353E] hover:bg-[#2A2F38] text-[11px] text-[#F2F4F7] disabled:opacity-50"
                    >
                      {rewriting === 'expand' ? 'Expanding...' : 'Expand Script'}
                    </button>
                    <button
                      onClick={() => handleRewriteText('shorten')}
                      disabled={rewriting !== null}
                      className="h-7 px-2.5 rounded bg-[#22262D] border border-[#30353E] hover:bg-[#2A2F38] text-[11px] text-[#F2F4F7] disabled:opacity-50"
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
                  className="w-full p-4 rounded bg-[#191C21] border border-[#30353E] font-mono text-[13px] leading-relaxed text-[#F2F4F7] placeholder:text-[#A6ADB8]/50 focus:outline-none focus:border-[#F04B5B]"
                />
              </div>
            )}

            {activeTab === 'outline' && (
              <div className="max-w-5xl mx-auto space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-[12px] text-[#A6ADB8]">
                    {project.scenes.length} Scenes · {totalSceneDuration}s Total ·{' '}
                    <span className="text-[#35B779]">{approvedScenesCount} Approved</span>
                  </div>
                  <button
                    onClick={() => addScene()}
                    className="h-8 px-3 rounded bg-[#22262D] hover:bg-[#2A2F38] border border-[#30353E] text-[12px] font-medium text-[#F2F4F7] inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Scene</span>
                  </button>
                </div>

                {project.scenes.length === 0 ? (
                  <div className="p-8 rounded bg-[#191C21] border border-dashed border-[#30353E] text-center space-y-2">
                    <Film className="w-6 h-6 text-[#A6ADB8] mx-auto" />
                    <p className="text-[13px] text-[#F2F4F7]">No scenes in outline yet</p>
                    <p className="text-[12px] text-[#A6ADB8]">
                      Click "Generate Script & Scenes" or add a scene manually.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {project.scenes.map((scene, idx) => {
                      const status = scene.approvalStatus ?? 'draft';
                      return (
                        <div
                          key={scene.id}
                          className="p-3.5 rounded bg-[#191C21] border border-[#30353E] space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-1 min-w-0">
                              <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[#22262D] border border-[#30353E] text-[#A6ADB8]">
                                S{String(idx + 1).padStart(2, '0')}
                              </span>
                              <input
                                value={scene.title}
                                onChange={(e) => updateScene(scene.id, { title: e.target.value })}
                                className="flex-1 min-w-0 bg-transparent text-[13px] font-medium text-[#F2F4F7] focus:outline-none border-b border-transparent focus:border-[#F04B5B]"
                              />
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <div className="flex items-center gap-1 bg-[#22262D] border border-[#30353E] rounded px-2 h-7">
                                <Clock className="w-3 h-3 text-[#A6ADB8]" />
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
                                  className="w-9 bg-transparent text-[11px] font-mono text-[#F2F4F7] focus:outline-none text-right"
                                />
                                <span className="text-[10px] text-[#A6ADB8]">s</span>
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
                                    ? 'border-[#35B779]/40 bg-[#35B779]/10 text-[#35B779]'
                                    : status === 'in_review'
                                    ? 'border-[#E7A33E]/40 bg-[#E7A33E]/10 text-[#E7A33E]'
                                    : 'border-[#30353E] bg-[#22262D] text-[#A6ADB8]'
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
                                className="p-1.5 rounded bg-[#22262D] border border-[#30353E] text-[#A6ADB8] hover:text-[#F2F4F7] disabled:opacity-30"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                disabled={idx === project.scenes.length - 1}
                                onClick={() => reorderScenes(idx, idx + 1)}
                                title="Move Down"
                                className="p-1.5 rounded bg-[#22262D] border border-[#30353E] text-[#A6ADB8] hover:text-[#F2F4F7] disabled:opacity-30"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              <button
                                onClick={() => duplicateScene(scene.id)}
                                title="Duplicate Scene"
                                className="p-1.5 rounded bg-[#22262D] border border-[#30353E] text-[#A6ADB8] hover:text-[#F2F4F7]"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                              {confirmDeleteSceneId === scene.id ? (
                                <button
                                  onClick={() => {
                                    deleteScene(scene.id);
                                    setConfirmDeleteSceneId(null);
                                  }}
                                  className="h-7 px-2 rounded bg-[#E65A62] text-white text-[11px] font-medium"
                                >
                                  Confirm
                                </button>
                              ) : (
                                <button
                                  onClick={() => setConfirmDeleteSceneId(scene.id)}
                                  title="Delete Scene"
                                  className="p-1.5 rounded bg-[#22262D] border border-[#30353E] text-[#A6ADB8] hover:text-[#E65A62]"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            <textarea
                              value={scene.description}
                              onChange={(e) =>
                                updateScene(scene.id, { description: e.target.value })
                              }
                              rows={2}
                              placeholder="Visual action description..."
                              className="w-full p-2 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7] placeholder:text-[#A6ADB8]/50 focus:outline-none focus:border-[#F04B5B]"
                            />
                            <textarea
                              value={scene.voiceoverText || scene.dialogue}
                              onChange={(e) =>
                                updateScene(scene.id, { voiceoverText: e.target.value })
                              }
                              rows={2}
                              placeholder="Dialogue or voiceover beat..."
                              className="w-full p-2 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7] placeholder:text-[#A6ADB8]/50 focus:outline-none focus:border-[#F04B5B]"
                            />
                          </div>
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
              className="shrink-0 bg-[#191C21] border-l border-[#30353E] flex flex-col min-h-0 overflow-hidden"
            >
              <div className="h-10 shrink-0 px-3 border-b border-[#30353E] flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A6ADB8]">
                  Brief Inspector
                </span>
                <span className="text-[10px] font-mono text-[#A6ADB8]">
                  {brief.creativity.toUpperCase()}
                </span>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-4">
                {/* Genre */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium text-[#A6ADB8]">Genre / Style</label>
                  <select
                    value={project.genre}
                    onChange={(e) => updateProjectMeta({ genre: e.target.value })}
                    className="w-full h-8 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7] focus:outline-none focus:border-[#F04B5B]"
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
                  <label className="text-[11px] font-medium text-[#A6ADB8]">Aspect Ratio</label>
                  <div className="grid grid-cols-4 gap-1">
                    {(['16:9', '9:16', '1:1', '2.39:1'] as StudioProject['aspectRatio'][]).map(
                      (ratio) => (
                        <button
                          key={ratio}
                          onClick={() => updateProjectMeta({ aspectRatio: ratio })}
                          className={`h-7 rounded text-[11px] font-mono border transition-colors ${
                            project.aspectRatio === ratio
                              ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F2F4F7]'
                              : 'border-[#30353E] bg-[#22262D] text-[#A6ADB8] hover:text-[#F2F4F7]'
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
                    <label className="text-[11px] font-medium text-[#A6ADB8]">Target Duration</label>
                    <span className="text-[11px] font-mono text-[#F2F4F7]">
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
                            ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F2F4F7]'
                            : 'border-[#30353E] bg-[#22262D] text-[#A6ADB8] hover:text-[#F2F4F7]'
                        }`}
                      >
                        {sec >= 60 ? `${sec / 60}m` : `${sec}s`}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Tone / Mood Multi-select */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium text-[#A6ADB8]">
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
                              ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F2F4F7]'
                              : 'border-[#30353E] bg-[#22262D] text-[#A6ADB8] hover:text-[#F2F4F7]'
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
                  <label className="text-[11px] font-medium text-[#A6ADB8]">Creativity</label>
                  <div className="grid grid-cols-3 gap-1">
                    {(['low', 'balanced', 'experimental'] as const).map((lvl) => (
                      <button
                        key={lvl}
                        onClick={() => updateBrief({ creativity: lvl })}
                        className={`h-7 rounded text-[11px] capitalize border transition-colors ${
                          brief.creativity === lvl
                            ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F2F4F7]'
                            : 'border-[#30353E] bg-[#22262D] text-[#A6ADB8] hover:text-[#F2F4F7]'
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
                    <label className="text-[11px] font-medium text-[#A6ADB8]">Audience</label>
                    <input
                      value={brief.audience}
                      onChange={(e) => updateBrief({ audience: e.target.value })}
                      className="w-full h-8 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7] focus:outline-none focus:border-[#F04B5B]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[#A6ADB8]">Platform</label>
                    <input
                      value={brief.platform}
                      onChange={(e) => updateBrief({ platform: e.target.value })}
                      className="w-full h-8 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7] focus:outline-none focus:border-[#F04B5B]"
                    />
                  </div>
                </div>

                {/* Compact AI Director Assistant */}
                <div className="pt-2 border-t border-[#30353E] space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#A6ADB8]">
                    <Bot className="w-3.5 h-3.5 text-[#F04B5B]" />
                    AI Story Assistant
                  </div>
                  <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                    {project.chatHistory.slice(-4).map((m) => (
                      <div
                        key={m.id}
                        className={`p-2 rounded text-[11px] leading-relaxed select-text ${
                          m.role === 'user'
                            ? 'bg-[#22262D] border border-[#30353E] text-[#F2F4F7]'
                            : 'bg-[#101216] border border-[#30353E]/70 text-[#A6ADB8]'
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
                      className="flex-1 h-8 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7] placeholder:text-[#A6ADB8]/50 focus:outline-none focus:border-[#F04B5B]"
                    />
                    <button
                      onClick={handleDirectorChat}
                      disabled={chatLoading}
                      className="h-8 w-8 rounded bg-[#22262D] hover:bg-[#2A2F38] border border-[#30353E] flex items-center justify-center text-[#F2F4F7] disabled:opacity-50"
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
      <footer className="h-11 shrink-0 border-t border-[#30353E] bg-[#191C21] px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-[11px] text-[#A6ADB8]">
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
            className="h-7 px-2.5 rounded bg-[#22262D] hover:bg-[#2A2F38] border border-[#30353E] text-[12px] text-[#F2F4F7] inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Wand2 className="w-3.5 h-3.5 text-[#A6ADB8]" />
            <span>{rewriting === 'expand' ? 'Expanding...' : 'Expand Idea'}</span>
          </button>
          <button
            onClick={() => handleRewriteText('shorten')}
            disabled={rewriting !== null}
            className="h-7 px-2.5 rounded bg-[#22262D] hover:bg-[#2A2F38] border border-[#30353E] text-[12px] text-[#F2F4F7] disabled:opacity-50"
          >
            {rewriting === 'shorten' ? 'Shortening...' : 'Shorten'}
          </button>
          <button
            onClick={() => {
              saveStoryVersion();
              flashNotice('Version snapshot saved.');
            }}
            className="h-7 px-2.5 rounded bg-[#22262D] hover:bg-[#2A2F38] border border-[#30353E] text-[12px] text-[#F2F4F7] inline-flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5 text-[#A6ADB8]" />
            <span>Save Version</span>
          </button>
          <button
            onClick={handleGenerateScriptAndScenes}
            disabled={buildingPipeline}
            className="h-7 px-3 rounded bg-[#F04B5B] hover:bg-[#DC3D4D] disabled:opacity-50 text-[12px] font-medium text-white inline-flex items-center gap-1.5"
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
