import { runStudioAgent } from './agentOrchestrator';
import { detectIdeaLanguage } from './flowPipeline';
import type {
  EngineSettings,
  IdeaAnalysisSummary,
  IdeaAssetFolder,
  IdeaOutputCategory,
  IdeaRequirementField,
  IdeaLabWorkspaceState,
  MasterPromptSections,
  RefinedIdeaDraft,
  StudioAgentId,
  StudioProject,
} from '../types/studio';

const uid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 8)}`;
const nowIso = () => new Date().toISOString();

export const DEFAULT_IDEA_FOLDERS: Omit<IdeaAssetFolder, 'id' | 'createdAt'>[] = [
  { name: 'Ideas', systemKey: 'ideas', parentId: null },
  { name: 'Creative Briefs', systemKey: 'briefs', parentId: null },
  { name: 'Master Prompts', systemKey: 'master_prompts', parentId: null },
  { name: 'Video Prompts', systemKey: 'video_prompts', parentId: null },
  { name: 'Image Prompts', systemKey: 'image_prompts', parentId: null },
  { name: 'Audio Prompts', systemKey: 'audio_prompts', parentId: null },
  { name: 'Reference Materials', systemKey: 'references', parentId: null },
  { name: 'Uploaded Documents', systemKey: 'uploads', parentId: null },
  { name: 'Archived Versions', systemKey: 'archived', parentId: null },
];

export const OUTPUT_CATEGORY_META: Record<
  IdeaOutputCategory,
  { label: string; shortDesc: string; deliverablesHint: string }
> = {
  video: {
    label: 'VIDEO',
    shortDesc: 'Film, animation, advertisements, cinematic videos, shorts, documentaries, etc.',
    deliverablesHint: 'Narrative beats, camera & lighting plan, timing/FPS, VO/SFX & editing style.',
  },
  image: {
    label: 'IMAGE',
    shortDesc: 'Photography, illustrations, concept art, posters, character designs, etc.',
    deliverablesHint: 'Subject silhouette, composition/lens, lighting, typography, aspect & print quality.',
  },
  audio: {
    label: 'AUDIO',
    shortDesc: 'Music, voiceover, narration, sound effects, ambient audio, etc.',
    deliverablesHint: 'Sonic mood, tempo/instrumentation, voice tone, spatial SFX & mix specs.',
  },
};

const CATEGORY_REQUIREMENT_SCHEMAS: Record<
  IdeaOutputCategory,
  { key: string; label: string; placeholder: string }[]
> = {
  video: [
    { key: 'videoObjective', label: 'Video Objective', placeholder: 'Core narrative or campaign goal' },
    { key: 'storyNarrative', label: 'Story / Narrative', placeholder: 'Beginning, conflict, resolution arc' },
    { key: 'genre', label: 'Genre', placeholder: 'e.g., Sci-Fi Drama, Commercial, Documentary' },
    { key: 'visualStyle', label: 'Visual Style', placeholder: 'Photorealistic anamorphic cinema / stylized 3D' },
    { key: 'sceneRequirements', label: 'Scene Requirements', placeholder: 'Key scenes, beat count, transitions' },
    { key: 'characterRequirements', label: 'Character Requirements', placeholder: 'Main subjects, wardrobe, emotion cues' },
    { key: 'environment', label: 'Environment', placeholder: 'Primary physical sets & atmosphere' },
    { key: 'cameraDirection', label: 'Camera Direction', placeholder: 'Shot sizes, lenses, framing angles' },
    { key: 'cameraMovement', label: 'Camera Movement', placeholder: 'Slow dolly, gimbal tracking, locked tripod' },
    { key: 'lighting', label: 'Lighting', placeholder: 'Key/fill ratio, time of day, practical lights' },
    { key: 'colorPalette', label: 'Color Palette', placeholder: 'Warm amber dusk vs cool slate shadow tones' },
    { key: 'mood', label: 'Mood', placeholder: 'Emotional tone & pacing feel' },
    { key: 'duration', label: 'Duration', placeholder: 'e.g., 60s short / 30s spot' },
    { key: 'aspectRatio', label: 'Aspect Ratio', placeholder: '16:9 / 2.39:1 / 9:16' },
    { key: 'resolution', label: 'Resolution', placeholder: '3840x2160 (4K UHD) or 1920x1080' },
    { key: 'frameRate', label: 'Frame Rate', placeholder: '24fps cinema / 30fps / 60fps' },
    { key: 'voiceover', label: 'Voiceover', placeholder: 'Narration style, cadence, or None' },
    { key: 'soundDesign', label: 'Sound Design', placeholder: 'Environmental SFX & foley cues' },
    { key: 'musicDirection', label: 'Music Direction', placeholder: 'Score instrumentation & swell timing' },
    { key: 'editingStyle', label: 'Editing Style', placeholder: 'Measured contemplative cuts / dynamic montage' },
    { key: 'platformDistribution', label: 'Platform / Distribution', placeholder: 'Festival, YouTube, Reels, OTT' },
    { key: 'restrictions', label: 'Restrictions', placeholder: 'No watermarks, no garbled text overlays' },
  ],
  image: [
    { key: 'imageObjective', label: 'Image Objective', placeholder: 'Key visual hero frame, key art, or character sheet' },
    { key: 'subject', label: 'Subject', placeholder: 'Primary focus subject & pose' },
    { key: 'composition', label: 'Composition', placeholder: 'Rule of thirds, negative space, focal depth' },
    { key: 'visualStyle', label: 'Visual Style', placeholder: 'Editorial photography, painterly concept art, product render' },
    { key: 'characterDetails', label: 'Character Details', placeholder: 'Facial traits, expression, fabrics & wear' },
    { key: 'environment', label: 'Environment', placeholder: 'Background architecture, terrain, props' },
    { key: 'cameraLensDirection', label: 'Camera / Lens Direction', placeholder: '35mm / 50mm f/1.8 / telephoto compression' },
    { key: 'lighting', label: 'Lighting', placeholder: 'Rembrandt key, rim backlight, volumetric mist' },
    { key: 'colorPalette', label: 'Color Palette', placeholder: 'Muted earth + crimson highlight accents' },
    { key: 'mood', label: 'Mood', placeholder: 'Intimate, heroic, atmospheric, minimalist' },
    { key: 'aspectRatio', label: 'Aspect Ratio', placeholder: '16:9 / 4:5 / 1:1 / 2.39:1' },
    { key: 'resolution', label: 'Resolution', placeholder: '4K / High-DPI print master' },
    { key: 'imageQuality', label: 'Image Quality', placeholder: 'Ultra-sharp texture, natural grain, clean edges' },
    { key: 'typographyRequirements', label: 'Typography Requirements', placeholder: 'Reserve clean negative space or None' },
    { key: 'referenceDirection', label: 'Reference Direction', placeholder: 'Style, era, or visual touchstones' },
    { key: 'restrictions', label: 'Restrictions', placeholder: 'No distorted hands, watermarks, or extra limbs' },
  ],
  audio: [
    { key: 'audioObjective', label: 'Audio Objective', placeholder: 'Original score, voice narration, podcast intro, or SFX bed' },
    { key: 'audioType', label: 'Audio Type', placeholder: 'Film Score / Voiceover / Soundscape / Commercial Mix' },
    { key: 'genre', label: 'Genre', placeholder: 'Ambient Electronic, Orchestral Drama, Spoken Narrative' },
    { key: 'mood', label: 'Mood', placeholder: 'Haunting, tense, warm, reflective' },
    { key: 'musicalStyle', label: 'Musical Style', placeholder: 'Sparse analog synths + intimate strings' },
    { key: 'tempo', label: 'Tempo', placeholder: 'e.g., 78 BPM slow pulse' },
    { key: 'instruments', label: 'Instruments', placeholder: 'Felt piano, bowed cello, analog pad, subtle sub-bass' },
    { key: 'voiceCharacteristics', label: 'Voice Characteristics', placeholder: 'Warm baritone / crisp conversational / breath-detailed' },
    { key: 'language', label: 'Language', placeholder: 'English / Bengali / Multilingual' },
    { key: 'narrationDirection', label: 'Narration Direction', placeholder: 'Measured intimate pacing with dramatic pauses' },
    { key: 'soundEffects', label: 'Sound Effects', placeholder: 'Wind howl, distant radio static, mechanical clicks' },
    { key: 'ambientSound', label: 'Ambient Sound', placeholder: 'Continuous room tone & atmospheric stereo bed' },
    { key: 'duration', label: 'Duration', placeholder: 'e.g., 45s cue / 90s spot' },
    { key: 'audioFormat', label: 'Audio Format', placeholder: '48kHz / 24-bit Stereo WAV (-14 LUFS)' },
    { key: 'mixingDirection', label: 'Mixing Direction', placeholder: 'Clear dialogue center, auto-duck music under speech' },
    { key: 'restrictions', label: 'Restrictions', placeholder: 'Zero clipping, no harsh sibilance, clean stems' },
  ],
};

function inferSmartValue(
  key: string,
  category: IdeaOutputCategory,
  rawIdea: string,
  project?: StudioProject
): string {
  const lower = rawIdea.toLowerCase();
  const titleHint = project?.title?.trim() || 'Untitled Production';
  const ratio = project?.aspectRatio || '16:9';
  const fps = `${project?.fps || 24}fps`;

  const hasSpace = /mars|astronaut|space|orbit|signal|planet|sci-fi|nebula/.test(lower);
  const hasCommercial = /product|ad|commercial|brand|watch|bottle|shoe|perfume/.test(lower);
  const hasDoc = /documentary|interview|history|journal|report/.test(lower);

  switch (key) {
    case 'videoObjective':
    case 'imageObjective':
    case 'audioObjective':
      return rawIdea.trim()
        ? `Produce a compelling ${category} piece capturing: ${rawIdea.trim().slice(0, 140)}`
        : `Deliver high-craft ${category} production for ${titleHint}`;
    case 'storyNarrative':
    case 'subject':
      return rawIdea.trim() || 'Primary subject framed cleanly with clear visual storytelling';
    case 'genre':
      if (hasSpace) return 'Sci-Fi Cinematic Drama';
      if (hasCommercial) return 'Commercial Brand Spot';
      if (hasDoc) return 'Documentary';
      return project?.genre || (category === 'audio' ? 'Atmospheric Score & Narrative' : 'Cinematic Realism');
    case 'visualStyle':
      return project?.creativeBrief?.styleRef || (hasSpace ? 'Anamorphic realistic sci-fi cinema with tactile surfaces' : 'Filmic realism, crisp natural textures, subtle film halation');
    case 'environment':
      return hasSpace ? 'Dusty rust-red planetary ridge & weathered visor/habitat interior' : 'Cohesive atmospheric location matching narrative context';
    case 'lighting':
      return hasSpace ? 'Low-angle harsh solar rim light paired with cool console glow' : 'Motivated directional key light, soft fill, atmospheric depth';
    case 'colorPalette':
      return hasSpace ? 'Burnt rust, obsidian shadow, cyan telemetry' : 'Deep charcoal, warm amber key, natural highlights';
    case 'mood':
      return project?.creativeBrief?.toneTags?.join(', ') || 'Atmospheric, focused, emotionally resonant';
    case 'duration':
      return `${project?.creativeBrief?.targetDurationSec || (category === 'audio' ? 45 : 60)}s`;
    case 'aspectRatio':
      return ratio;
    case 'frameRate':
      return fps;
    case 'resolution':
      return ratio === '9:16' ? '1080x1920 Vertical HD' : '3840x2160 (4K UHD)';
    case 'cameraDirection':
    case 'cameraLensDirection':
      return 'Wide establishing frame transitioning to shallow-DOF 50mm / 85mm close-up';
    case 'cameraMovement':
      return 'Slow deliberate push-in and subtle stabilized tracking shot';
    case 'composition':
      return 'Rule-of-thirds focal anchor with balanced foreground/background depth layers';
    case 'audioType':
      return /voice|narrat|podcast|speech/.test(lower) ? 'Voiceover + Atmospheric Bed' : 'Original Cinematic Score & Soundscape';
    case 'tempo':
      return '76 BPM steady atmospheric pulse';
    case 'instruments':
      return 'Warm analog synth pad, sparse felt piano, deep sub-bass, subtle metallic textures';
    case 'audioFormat':
      return '48kHz / 24-bit Stereo WAV (-14 LUFS broadcast target)';
    case 'restrictions':
      return 'No watermarks, zero illegible text overlays, no sudden unmotivated jumps or audio clipping';
    default:
      return '';
  }
}

export function getDynamicRequirementFields(
  category: IdeaOutputCategory,
  rawIdea = '',
  project?: StudioProject,
  existing: IdeaRequirementField[] = []
): IdeaRequirementField[] {
  const existingByKey = new Map(existing.filter((f) => f.category === category).map((f) => [f.key, f]));
  const schema = CATEGORY_REQUIREMENT_SCHEMAS[category];
  const baseFields: IdeaRequirementField[] = schema.map((item) => {
    const prev = existingByKey.get(item.key);
    const computed = prev?.value?.trim()
      ? prev.value
      : inferSmartValue(item.key, category, rawIdea, project);
    return {
      id: prev?.id || uid('req'),
      key: item.key,
      label: item.label,
      value: computed,
      category,
      aiSuggested: prev?.aiSuggested ?? true,
    };
  });

  // Preserve custom user-added requirement rows for this category
  const customExtras = existing.filter(
    (f) => f.category === category && !schema.some((s) => s.key === f.key)
  );
  return [...baseFields, ...customExtras];
}

export function composeMasterPromptFromSections(
  sections: MasterPromptSections,
  category: IdeaOutputCategory,
  title: string
): string {
  const header = `[${category.toUpperCase()} MASTER PROMPT] — ${title || 'Untitled Concept'}`;
  const blocks: [string, string][] = [
    ['MAIN OBJECTIVE', sections.mainObjective],
    ['CREATIVE CONTEXT', sections.creativeContext],
    ['SUBJECT DESCRIPTION', sections.subjectDescription],
    ['DETAILED REQUIREMENTS', sections.detailedRequirements],
    ['TECHNICAL SPECIFICATIONS', sections.technicalSpecs],
    ['CREATIVE DIRECTION', sections.creativeDirection],
    ['STYLE INSTRUCTIONS', sections.styleInstructions],
    ['QUALITY REQUIREMENTS', sections.qualityRequirements],
    ['NEGATIVE RESTRICTIONS', sections.negativeRestrictions],
    ['OUTPUT EXPECTATIONS', sections.outputExpectations],
  ];

  return [
    header,
    ...blocks.filter(([, v]) => v && v.trim()).map(([k, v]) => `${k}:\n${v.trim()}`),
  ].join('\n\n');
}

export function createDefaultIdeaLabState(project?: StudioProject): IdeaLabWorkspaceState {
  const rawIdea = project?.originalIdea || project?.ideaNotes || '';
  const category: IdeaOutputCategory = project?.ideaLab?.selectedOutputType || 'video';
  const title = project?.title || 'Untitled Project';
  const requirements = getDynamicRequirementFields(category, rawIdea, project, []);
  const refinedIdea: RefinedIdeaDraft = {
    projectTitle: title,
    creativeConcept: project?.logline || rawIdea.trim().slice(0, 180) || 'Focused creative concept ready for development.',
    mainObjective: inferSmartValue(`${category}Objective`, category, rawIdea, project),
    storyOrSubject: rawIdea.trim() || project?.storyScript?.slice(0, 260) || '',
    targetAudience: project?.creativeBrief?.audience || 'Global digital & festival audience',
    creativeDirection: project?.creativeBrief?.styleRef || 'Cohesive visual pacing and intentional framing',
    moodAndAtmosphere: project?.creativeBrief?.toneTags?.join(', ') || 'Atmospheric, immersive, emotionally grounded',
    style: project?.genre || 'Cinematic Realism',
    importantRequirements: 'Preserve visual continuity, crisp lighting motivation, and unified tone across outputs.',
  };

  const sections: MasterPromptSections = {
    mainObjective: refinedIdea.mainObjective,
    creativeContext: refinedIdea.creativeConcept,
    subjectDescription: refinedIdea.storyOrSubject || 'Primary hero subject and environment',
    detailedRequirements: requirements
      .filter((r) => r.value.trim())
      .slice(0, 8)
      .map((r) => `- ${r.label}: ${r.value}`)
      .join('\n'),
    technicalSpecs:
      category === 'audio'
        ? '48kHz / 24-bit Stereo WAV · -14 LUFS · Zero clipping'
        : `${project?.aspectRatio || '16:9'} · ${project?.fps || 24}fps · High-resolution master`,
    creativeDirection: refinedIdea.creativeDirection,
    styleInstructions: `${refinedIdea.style} · Mood: ${refinedIdea.moodAndAtmosphere}`,
    qualityRequirements: 'Clean anatomy/optics, consistent color grading, publication-ready detail.',
    negativeRestrictions: 'No watermarks, no distorted artifacts, no unintended text overlays.',
    outputExpectations: `Production-ready ${category.toUpperCase()} deliverable aligned with ${title}.`,
  };

  return {
    selectedOutputType: category,
    originalIdea: rawIdea,
    refinedIdea,
    productionRequirements: requirements,
    masterPrompt: composeMasterPromptFromSections(sections, category, title),
    masterPromptSections: sections,
    promptVersions: [],
    activeAgentId: 'master-creative-director',
    updatedAt: nowIso(),
  };
}

function extractJsonBlock(raw: string): Record<string, unknown> | null {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : raw;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function buildSmartFallbackAnalysis(
  rawIdea: string,
  category: IdeaOutputCategory
): IdeaAnalysisSummary {
  const clean = rawIdea.trim();
  const lang = detectIdeaLanguage(clean);
  const explicit: string[] = [];
  if (/\d+\s*(s|sec|min)/i.test(clean)) explicit.push('Duration cue specified in raw prompt');
  if (/mars|city|room|forest|studio|ocean|night|rain/i.test(clean)) {
    explicit.push('Setting & environment cues identified');
  }
  if (/cinematic|noir|anime|documentary|calm|energetic|dark/i.test(clean)) {
    explicit.push('Tone and visual/sonic style indicated');
  }
  if (explicit.length === 0) explicit.push(`Intended ${category.toUpperCase()} medium selected by creator`);

  const missing: string[] = [];
  if (!/\d+:\d+|vertical|wide|16:9|9:16|1:1/i.test(clean) && category !== 'audio') {
    missing.push('Target aspect ratio not stated (defaulted cleanly)');
  }
  if (!/\d+\s*(s|sec|min)/i.test(clean) && category !== 'image') {
    missing.push('Exact runtime duration unspecified');
  }
  if (!/audience|youtube|tiktok|film|festival|print|podcast/i.test(clean)) {
    missing.push('Distribution platform / target audience');
  }

  return {
    languageDetected: lang,
    creativeObjective: `Transform raw ${lang} idea into a structured ${category.toUpperCase()} production brief and master prompt.`,
    intendedCategory: category,
    explicitRequirements: explicit,
    missingInformation: missing.length ? missing : ['Core production specs complete — refine details if desired.'],
    ambiguities: clean.length < 40 ? ['Brief concept is short; AI expanded lighting, framing, and finish details.'] : [],
    clarityImprovements: ['Normalized phrasing into clear production-ready creative direction while preserving original intent.'],
    analyzedAt: nowIso(),
  };
}

export async function analyzeAndBuildIdeaLabPackage(opts: {
  rawIdea: string;
  category: IdeaOutputCategory;
  existingState?: IdeaLabWorkspaceState;
  mode: 'generate' | 'regenerate' | 'update';
  section?: 'analysis' | 'refined' | 'requirements' | 'prompt';
  instruction?: string;
  project?: StudioProject;
  engineSettings: EngineSettings;
}): Promise<IdeaLabWorkspaceState> {
  const rawIdea = opts.rawIdea.trim();
  const prev = opts.existingState ?? createDefaultIdeaLabState(opts.project);
  const fallbackReqs = getDynamicRequirementFields(
    opts.category,
    rawIdea,
    opts.project,
    opts.mode === 'update' ? prev.productionRequirements : []
  );
  const fallbackAnalysis = buildSmartFallbackAnalysis(rawIdea, opts.category);

  let aiParsed: Record<string, unknown> | null = null;
  if (rawIdea.length > 0 && opts.engineSettings) {
    try {
      const prompt = [
        `You are the Master Creative Director & Prompt Architect for Creator X Studio (TEXT-ONLY planning).`,
        `Output Category: ${opts.category.toUpperCase()}`,
        `Operation Mode: ${opts.mode}${opts.section ? ` (focus section: ${opts.section})` : ''}`,
        opts.instruction ? `User Refinement Instruction: ${opts.instruction}` : '',
        `Original User Idea (may contain mixed languages or rough grammar): """${rawIdea}"""`,
        opts.mode === 'update'
          ? `Preserve existing manual edits unless impacted by the changed idea/instruction. Current Title: "${prev.refinedIdea.projectTitle}"`
          : '',
        `Return ONLY valid JSON with keys:`,
        `{`,
        `  "analysis": { "creativeObjective": "", "explicitRequirements": [], "missingInformation": [], "ambiguities": [], "clarityImprovements": [] },`,
        `  "refinedIdea": { "projectTitle": "", "creativeConcept": "", "mainObjective": "", "storyOrSubject": "", "targetAudience": "", "creativeDirection": "", "moodAndAtmosphere": "", "style": "", "importantRequirements": "" },`,
        `  "requirements": { "<key>": "<concise value>" },`,
        `  "masterPromptSections": { "mainObjective": "", "creativeContext": "", "subjectDescription": "", "detailedRequirements": "", "technicalSpecs": "", "creativeDirection": "", "styleInstructions": "", "qualityRequirements": "", "negativeRestrictions": "", "outputExpectations": "" }`,
        `}`,
      ]
        .filter(Boolean)
        .join('\n');

      const res = await runStudioAgent({
        agentId: 'master-creative-director',
        skill: 'idea-development',
        prompt: `${prompt}\n\nProject: ${opts.project?.title || 'Untitled'} | Ratio: ${opts.project?.aspectRatio || '16:9'}`,
        settings: opts.engineSettings,
      });
      aiParsed = extractJsonBlock(res.text);
    } catch {
      aiParsed = null;
    }
  }

  const shouldUpdateSection = (target: 'analysis' | 'refined' | 'requirements' | 'prompt') =>
    !opts.section || opts.section === target;

  // Analysis
  const aiAnalysis = (aiParsed?.analysis ?? {}) as Record<string, unknown>;
  const nextAnalysis: IdeaAnalysisSummary = shouldUpdateSection('analysis')
    ? {
        languageDetected: fallbackAnalysis.languageDetected,
        creativeObjective:
          typeof aiAnalysis.creativeObjective === 'string' && aiAnalysis.creativeObjective.trim()
            ? aiAnalysis.creativeObjective.trim()
            : fallbackAnalysis.creativeObjective,
        intendedCategory: opts.category,
        explicitRequirements: Array.isArray(aiAnalysis.explicitRequirements)
          ? aiAnalysis.explicitRequirements.map(String).filter(Boolean)
          : fallbackAnalysis.explicitRequirements,
        missingInformation: Array.isArray(aiAnalysis.missingInformation)
          ? aiAnalysis.missingInformation.map(String).filter(Boolean)
          : fallbackAnalysis.missingInformation,
        ambiguities: Array.isArray(aiAnalysis.ambiguities)
          ? aiAnalysis.ambiguities.map(String).filter(Boolean)
          : fallbackAnalysis.ambiguities,
        clarityImprovements: Array.isArray(aiAnalysis.clarityImprovements)
          ? aiAnalysis.clarityImprovements.map(String).filter(Boolean)
          : fallbackAnalysis.clarityImprovements,
        analyzedAt: nowIso(),
      }
    : (prev.analysis ?? fallbackAnalysis);

  // Refined Idea
  const aiRef = (aiParsed?.refinedIdea ?? {}) as Record<string, unknown>;
  const pickStr = (aiVal: unknown, prevVal: string, fallbackVal: string) => {
    if (opts.mode === 'update' && prevVal.trim() && prevVal !== opts.project?.title) {
      return typeof aiVal === 'string' && aiVal.trim() ? aiVal.trim() : prevVal;
    }
    return typeof aiVal === 'string' && aiVal.trim() ? aiVal.trim() : fallbackVal;
  };
  const nextRefined: RefinedIdeaDraft = shouldUpdateSection('refined')
    ? {
        projectTitle: pickStr(
          aiRef.projectTitle,
          prev.refinedIdea.projectTitle,
          rawIdea ? rawIdea.split(/[.!?\n]/)[0].slice(0, 52).trim() || 'Untitled Production' : prev.refinedIdea.projectTitle
        ),
        creativeConcept: pickStr(
          aiRef.creativeConcept,
          prev.refinedIdea.creativeConcept,
          rawIdea || prev.refinedIdea.creativeConcept
        ),
        mainObjective: pickStr(
          aiRef.mainObjective,
          prev.refinedIdea.mainObjective,
          inferSmartValue(`${opts.category}Objective`, opts.category, rawIdea, opts.project)
        ),
        storyOrSubject: pickStr(aiRef.storyOrSubject, prev.refinedIdea.storyOrSubject, rawIdea),
        targetAudience: pickStr(
          aiRef.targetAudience,
          prev.refinedIdea.targetAudience,
          prev.refinedIdea.targetAudience || 'Film & digital streaming audience'
        ),
        creativeDirection: pickStr(
          aiRef.creativeDirection,
          prev.refinedIdea.creativeDirection,
          'Intentional framing, dramatic visual rhythm, and clean narrative clarity'
        ),
        moodAndAtmosphere: pickStr(
          aiRef.moodAndAtmosphere,
          prev.refinedIdea.moodAndAtmosphere,
          inferSmartValue('mood', opts.category, rawIdea, opts.project)
        ),
        style: pickStr(
          aiRef.style,
          prev.refinedIdea.style,
          inferSmartValue('visualStyle', opts.category, rawIdea, opts.project)
        ),
        importantRequirements: pickStr(
          aiRef.importantRequirements,
          prev.refinedIdea.importantRequirements,
          'Maintain visual & tonal consistency across all downstream scenes and assets.'
        ),
      }
    : prev.refinedIdea;

  // Dynamic Requirements
  const aiReqMap = (aiParsed?.requirements ?? {}) as Record<string, unknown>;
  const nextRequirements: IdeaRequirementField[] = shouldUpdateSection('requirements')
    ? fallbackReqs.map((field) => {
        const aiVal = aiReqMap[field.key];
        const hasManual = opts.mode === 'update' && field.value.trim().length > 0;
        const resolvedVal =
          !hasManual && typeof aiVal === 'string' && aiVal.trim()
            ? aiVal.trim()
            : field.value || (typeof aiVal === 'string' ? aiVal.trim() : '');
        return { ...field, value: resolvedVal };
      })
    : prev.productionRequirements;

  // Master Prompt Sections
  const aiSec = (aiParsed?.masterPromptSections ?? {}) as Record<string, unknown>;
  const secStr = (k: keyof MasterPromptSections, fallback: string) =>
    typeof aiSec[k] === 'string' && (aiSec[k] as string).trim() ? (aiSec[k] as string).trim() : fallback;

  const builtSections: MasterPromptSections = shouldUpdateSection('prompt')
    ? {
        mainObjective: secStr('mainObjective', nextRefined.mainObjective),
        creativeContext: secStr('creativeContext', nextRefined.creativeConcept),
        subjectDescription: secStr('subjectDescription', nextRefined.storyOrSubject || rawIdea),
        detailedRequirements: secStr(
          'detailedRequirements',
          nextRequirements
            .filter((r) => r.value.trim())
            .slice(0, 10)
            .map((r) => `- ${r.label}: ${r.value}`)
            .join('\n')
        ),
        technicalSpecs: secStr(
          'technicalSpecs',
          nextRequirements
            .filter((r) =>
              ['duration', 'aspectRatio', 'resolution', 'frameRate', 'audioFormat', 'tempo'].includes(r.key) &&
              r.value.trim()
            )
            .map((r) => `${r.label}: ${r.value}`)
            .join(' · ') || `${opts.project?.aspectRatio || '16:9'} · ${opts.project?.fps || 24}fps`
        ),
        creativeDirection: secStr('creativeDirection', nextRefined.creativeDirection),
        styleInstructions: secStr('styleInstructions', `${nextRefined.style} · ${nextRefined.moodAndAtmosphere}`),
        qualityRequirements: secStr(
          'qualityRequirements',
          'High craft detail, cohesive tone, crisp clarity, zero visual or audio glitches.'
        ),
        negativeRestrictions: secStr(
          'negativeRestrictions',
          nextRequirements.find((r) => r.key === 'restrictions')?.value ||
            'No watermarks, no garbled overlays, no unwanted artifacts.'
        ),
        outputExpectations: secStr(
          'outputExpectations',
          `Complete ${opts.category.toUpperCase()} execution blueprint for "${nextRefined.projectTitle}".`
        ),
      }
    : prev.masterPromptSections;

  return {
    selectedOutputType: opts.category,
    originalIdea: rawIdea,
    analysis: nextAnalysis,
    refinedIdea: nextRefined,
    productionRequirements: nextRequirements,
    masterPrompt: composeMasterPromptFromSections(builtSections, opts.category, nextRefined.projectTitle),
    masterPromptSections: builtSections,
    promptVersions: prev.promptVersions ?? [],
    activeDocumentId: prev.activeDocumentId ?? null,
    activeAgentId: prev.activeAgentId ?? 'master-creative-director',
    updatedAt: nowIso(),
  };
}

export async function runIdeaAgentAssistant(opts: {
  agentId: StudioAgentId;
  userMessage: string;
  ideaLab: IdeaLabWorkspaceState;
  project: StudioProject;
  engineSettings: EngineSettings;
}): Promise<{ reply: string; suggestedPrompt?: string; agentName: string }> {
  const contextSummary = [
    `Active Output Type: ${opts.ideaLab.selectedOutputType.toUpperCase()}`,
    `Project Title: ${opts.ideaLab.refinedIdea.projectTitle || opts.project.title}`,
    `Original User Idea: ${opts.ideaLab.originalIdea || '(empty)'}`,
    `Refined Concept: ${opts.ideaLab.refinedIdea.creativeConcept}`,
    `Requirements Summary: ${opts.ideaLab.productionRequirements
      .filter((r) => r.value.trim())
      .slice(0, 8)
      .map((r) => `${r.label}=${r.value}`)
      .join('; ')}`,
    `Current Master Prompt:\n${opts.ideaLab.masterPrompt.slice(0, 700)}`,
  ].join('\n');

  const res = await runStudioAgent({
    agentId: opts.agentId,
    skill: 'fast-chat',
    prompt: `${opts.userMessage}\n\nProvide clear, actionable text-only advice. If proposing a revised prompt, wrap it in \`\`\`prompt ... \`\`\`.`,
    systemOverride: `Context for Idea Lab:\n${contextSummary}`,
    settings: opts.engineSettings,
  });

  const promptMatch = res.text.match(/```(?:prompt|text)?\s*([\s\S]*?)```/i);
  return {
    reply: res.text,
    suggestedPrompt: promptMatch?.[1]?.trim(),
    agentName: res.agentName,
  };
}
