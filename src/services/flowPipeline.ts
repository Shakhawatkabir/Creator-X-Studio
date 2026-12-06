import { runStudioAgent } from './agentOrchestrator';
import type {
  AudioClipItem,
  CharacterProfile,
  EngineSettings,
  SceneItem,
} from '../types/studio';

export interface FlowGenerationRequest {
  idea: string;
  sceneCount: number | 'auto';
  stylePreset: string;
  aspectRatio: '16:9' | '9:16' | '1:1' | '2.39:1';
  tone: string;
}

export interface IdeaRefinementResult {
  originalIdea: string;
  refinedIdea: string;
  needsFix: boolean;
  issuesFound: string[];
  suggestedGenre: string;
  suggestedSceneCount: number;
  suggestedCharacterCount: number;
}

export interface FlowPipelineOutput {
  title: string;
  logline: string;
  genre: string;
  storyScript: string;
  characters: CharacterProfile[];
  scenes: SceneItem[];
  audioClips: AudioClipItem[];
  source: 'ai' | 'smart-fallback';
}

const uid = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
const nowIso = () => new Date().toISOString();

function extractJsonBlock(raw: string): unknown | null {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : raw;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}

function buildSmartFallback(req: FlowGenerationRequest): FlowPipelineOutput {
  const cleanIdea = req.idea.trim() || 'A visionary creator builds a new world';
  const count = req.sceneCount === 'auto' ? 4 : Math.max(2, Math.min(12, req.sceneCount));
  const shortTitle = cleanIdea
    .split(/\s+/)
    .slice(0, 5)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

  const leadId = uid('char');
  const characters: CharacterProfile[] = [
    {
      id: leadId,
      name: 'Lead Protagonist',
      role: 'Main Character',
      age: '27',
      appearance: `Expressive face, sharp cinematic features matching ${req.stylePreset} aesthetic`,
      facialTraits: 'Defined jawline, expressive eyes, natural micro-expressions',
      hairstyle: 'Styled dark textured hair',
      skinTone: 'Natural warm undertone',
      bodyProportions: 'Athletic medium build',
      expressionGuidelines: 'Determined focus shifting to wonder in climax',
      outfit: `Signature wardrobe tailored to ${req.stylePreset}, subtle practical details`,
      outfitVariants: [
        { id: uid('out'), name: 'Primary Signature Look', description: `Hero wardrobe tailored to ${req.stylePreset}` },
      ],
      lockLevel: 'hard',
      personality: `${req.tone}, determined, visually compelling`,
      voiceStyle: `Clear, emotive narration fitting a ${req.tone} tone`,
      visualPrompt: `${req.stylePreset} portrait of the protagonist from "${cleanIdea}", dramatic key lighting, 85mm lens, ultra detailed character reference sheet`,
      seed: Math.floor(Math.random() * 899999) + 100000,
      updatedAt: nowIso(),
    },
  ];

  const beats = [
    { name: 'The Hook', shotType: 'Establishing Wide', cameraAngle: 'Eye-Level', lens: '24mm Anamorphic', location: 'Primary Exterior World', timeOfDay: 'Blue Hour / Dusk', cam: 'Slow atmospheric dolly-in', light: 'Dramatic rim light & volumetric haze' },
    { name: 'World & Atmosphere', shotType: 'Wide Shot', cameraAngle: 'Low Angle', lens: '28mm Wide', location: 'Core Story Setting', timeOfDay: 'Night', cam: 'Wide sweeping crane shot', light: 'Rich golden/cyan contrast' },
    { name: 'Rising Tension', shotType: 'Medium Shot', cameraAngle: 'Eye-Level', lens: '50mm Prime', location: 'Dense Action Zone', timeOfDay: 'Night', cam: 'Tight handheld tracking shot', light: 'High-contrast moody shadows' },
    { name: 'The Turning Point', shotType: 'Close-Up', cameraAngle: 'Low Angle', lens: '85mm Portrait', location: 'Central Focal Point', timeOfDay: 'Night', cam: 'Dynamic push-in', light: 'Focused spotlight flare' },
    { name: 'Climax & Motion', shotType: 'Medium Close-Up', cameraAngle: 'Dutch Tilt', lens: '35mm Anamorphic', location: 'Climax Arena', timeOfDay: 'Night', cam: 'Fast kinetic orbit shot', light: 'Intense specular highlights' },
    { name: 'Emotional Payoff', shotType: 'Wide Shot', cameraAngle: 'High Angle', lens: '35mm Prime', location: 'Open Horizon', timeOfDay: 'Dawn', cam: 'Gentle pull-back reveal', light: 'Warm atmospheric glow' },
  ];

  const scenes: SceneItem[] = Array.from({ length: count }, (_, i) => {
    const beat = beats[i % beats.length];
    return {
      id: uid('scene'),
      order: i + 1,
      title: `${beat.name}`,
      shotType: beat.shotType,
      cameraAngle: beat.cameraAngle,
      lensComposition: beat.lens,
      location: beat.location,
      timeOfDay: beat.timeOfDay,
      atmosphere: `${req.tone} atmospheric haze`,
      description: `Beat ${i + 1} of "${cleanIdea}" — focusing on ${beat.name.toLowerCase()} in ${req.stylePreset} style.`,
      visualPrompt: `${req.stylePreset}, ${beat.shotType}, ${beat.cameraAngle}, ${cleanIdea}, ${beat.name.toLowerCase()}, ${beat.light}, ${beat.cam}, cinematic composition`,
      cameraMove: beat.cam,
      lighting: beat.light,
      durationSec: 5,
      characterIds: [leadId],
      dialogue: '',
      voiceoverText:
        i === 0
          ? `Every unforgettable story begins with a single spark.`
          : i === count - 1
            ? `And from that moment on, nothing would ever look the same.`
            : `Step ${i + 1}: the stakes rise as the world responds.`,
      sfxCues: i === 0 ? 'Atmospheric ambient swell, subtle wind' : 'Cinematic transition whoosh, tactile foley',
      musicMood: `${req.tone} ${req.stylePreset} score`,
      startFrame: {
        prompt: `Start frame (${req.stylePreset}, ${beat.shotType}, ${beat.cameraAngle}): Opening composition of ${beat.name} for "${cleanIdea}", ${beat.light}`,
        status: 'idle',
      },
      endFrame: {
        prompt: `End frame (${req.stylePreset}, ${beat.shotType}): Climactic closing frame of ${beat.name} for "${cleanIdea}", ${beat.cam}`,
        status: 'idle',
      },
      videoStatus: 'idle',
      transition: i === count - 1 ? 'fade-black' : 'crossfade',
      trimStartSec: 0,
      trimEndSec: 5,
    };
  });

  const totalSec = scenes.reduce((a, s) => a + s.durationSec, 0);
  const audioClips: AudioClipItem[] = [
    ...scenes
      .filter((s) => s.voiceoverText)
      .map((s, idx) => ({
        id: uid('aud'),
        name: `VO — S${s.order} ${s.title}`,
        type: 'voiceover' as const,
        sceneId: s.id,
        promptOrText: s.voiceoverText,
        startTimeSec: idx * 5,
        durationSec: s.durationSec,
        volume: 92,
        muted: false,
        solo: false,
      })),
    {
      id: uid('aud'),
      name: `Music — ${req.stylePreset} Main Theme`,
      type: 'music',
      promptOrText: `${req.tone} cinematic soundtrack for "${cleanIdea}", ${req.stylePreset} vibe`,
      startTimeSec: 0,
      durationSec: totalSec,
      volume: 68,
      muted: false,
      solo: false,
    },
    {
      id: uid('aud'),
      name: 'SFX — Master Ambience Bed',
      type: 'sfx',
      promptOrText: scenes[0]?.sfxCues || 'Cinematic ambient atmosphere',
      startTimeSec: 0,
      durationSec: totalSec,
      volume: 55,
      muted: false,
      solo: false,
    },
  ];

  return {
    title: shortTitle,
    logline: `${cleanIdea} — crafted in ${req.stylePreset} (${req.tone}) across ${count} cinematic scenes.`,
    genre: req.stylePreset,
    storyScript: scenes
      .map((s) => `SCENE ${s.order} — ${s.title.toUpperCase()} [${s.shotType} · ${s.cameraAngle}]\n${s.description}\nVO: "${s.voiceoverText}"\n`)
      .join('\n'),
    characters,
    scenes,
    audioClips,
    source: 'smart-fallback',
  };
}

/**
 * Inspects natural / casual / Banglish / mixed-spelling user input,
 * repairs grammar/typos if needed, and suggests a clearer cinematic version + production sizing.
 */
export async function refineRawIdeaText(
  rawIdea: string,
  settings: EngineSettings
): Promise<IdeaRefinementResult> {
  const original = rawIdea.trim();
  if (!original) {
    throw new Error('Write a short story idea first before refining.');
  }

  try {
    const res = await runStudioAgent({
      agentId: 'story-architect',
      skill: 'idea-development',
      prompt: `The user wrote this raw video/film idea in casual or mixed language (possibly English/Bengali/Banglish or typos):
"${original}"

1. Correct any spelling/grammar errors and translate/clarify vague fragments into clear English creative direction (preserve all user plot intent & culturally specific setting!).
2. Recommend ideal number of scenes/cuts (3 to 10) and number of characters (1 to 4).
Respond ONLY with valid JSON:
{
  "needsFix": true,
  "issuesFound": ["short issue 1", "short issue 2"],
  "refinedIdea": "vivid clean 2-4 sentence cinematic premise",
  "suggestedGenre": "e.g. Sci-Fi Noir / Emotional Drama / Commercial Ad",
  "suggestedSceneCount": 5,
  "suggestedCharacterCount": 2
}`,
      settings,
    });
    const parsed = extractJsonBlock(res.text) as Partial<IdeaRefinementResult> | null;
    if (parsed?.refinedIdea && parsed.refinedIdea.trim().length > 10) {
      return {
        originalIdea: original,
        refinedIdea: parsed.refinedIdea.trim(),
        needsFix: Boolean(parsed.needsFix ?? parsed.refinedIdea.trim() !== original),
        issuesFound: Array.isArray(parsed.issuesFound) ? parsed.issuesFound.map(String) : [],
        suggestedGenre: String(parsed.suggestedGenre || 'Cinematic Realism'),
        suggestedSceneCount: Math.max(3, Math.min(10, Number(parsed.suggestedSceneCount) || 5)),
        suggestedCharacterCount: Math.max(1, Math.min(4, Number(parsed.suggestedCharacterCount) || 2)),
      };
    }
  } catch {
    // Deterministic cleanup fallback
  }

  const normalized = original
    .replace(/\s+/g, ' ')
    .replace(/(^|[.!?]\s+)([a-z])/g, (_, p, ch: string) => `${p}${ch.toUpperCase()}`);
  const wordCount = normalized.split(/\s+/).length;
  return {
    originalIdea: original,
    refinedIdea: wordCount < 12 ? `${normalized}. Framed with rich cinematic atmosphere, clear protagonist motivation, and cohesive 3-act visual storytelling.` : normalized,
    needsFix: wordCount < 12 || normalized !== original,
    issuesFound: wordCount < 12 ? ['Short raw premise — expanded visual & dramatic clarity'] : [],
    suggestedGenre: 'Cinematic Realism',
    suggestedSceneCount: wordCount > 45 ? 6 : 4,
    suggestedCharacterCount: 2,
  };
}

/**
 * Google Flow-inspired Auto-Pipeline Generator:
 * Turns 1 raw idea into Characters + Multi-Scene Storyboard + Start/End Prompts + Audio Tracks.
 */
export async function generateFullFlowPipeline(
  req: FlowGenerationRequest,
  settings: EngineSettings
): Promise<FlowPipelineOutput> {
  const systemPrompt = `You are the Master Flow Pipeline Architect in Creator X Studio.
Return ONLY valid JSON (no commentary) matching this exact schema:
{
  "title": "Short cinematic title",
  "logline": "1-2 sentence compelling hook",
  "genre": "Genre string",
  "storyScript": "Formatted short script",
  "characters": [
    {
      "name": "Name",
      "role": "Protagonist/etc",
      "age": "26",
      "appearance": "Detailed visual traits",
      "outfit": "Clothing & props",
      "personality": "Traits",
      "voiceStyle": "Voice tone",
      "visualPrompt": "High-detail image generation prompt for character reference"
    }
  ],
  "scenes": [
    {
      "title": "Scene title",
      "description": "What happens visually",
      "shotType": "Establishing Wide | Wide Shot | Medium Shot | Close-Up | Extreme Close-Up | POV",
      "cameraAngle": "Eye-Level | Low Angle | High Angle | Dutch Tilt | Top-Down / Birdseye",
      "lensComposition": "e.g. 35mm anamorphic rule-of-thirds",
      "location": "Specific physical environment/location",
      "timeOfDay": "Dawn | Day | Golden Hour | Blue Hour / Dusk | Night | Interior Neutral",
      "atmosphere": "Weather, mist, particles, mood",
      "visualPrompt": "Rich cinematic image prompt in the requested style",
      "startFramePrompt": "Exact opening frame visual prompt",
      "endFramePrompt": "Exact closing frame visual prompt",
      "cameraMove": "Camera movement",
      "lighting": "Lighting description",
      "durationSec": 5,
      "voiceoverText": "Short narration line",
      "sfxCues": "Sound effects cues",
      "musicMood": "Music mood"
    }
  ]
}`;

  const sceneDirective =
    req.sceneCount === 'auto'
      ? 'Automatically decide the exact ideal number of scenes/cuts (between 3 and 8) and the exact cast count (1 to 3 characters) based on the story complexity.'
      : `Create 1-3 memorable characters and exactly ${req.sceneCount} connected scenes.`;

  const userPrompt = `Idea: ${req.idea}
Visual Style: ${req.stylePreset}
Tone: ${req.tone}
Aspect Ratio: ${req.aspectRatio}
${sceneDirective}
Include shotType, cameraAngle, lensComposition, location, timeOfDay, character bible traits, and audio cues for every single scene.`;

  try {
    const agentRes = await runStudioAgent({
      agentId: 'director-shot',
      skill: 'json-pipeline',
      prompt: userPrompt,
      systemOverride: systemPrompt,
      settings,
    });
    const raw = agentRes.text;
    const parsed = extractJsonBlock(raw) as Record<string, unknown> | null;
    if (!parsed || !Array.isArray(parsed.scenes) || parsed.scenes.length === 0) {
      return buildSmartFallback(req);
    }

    const rawChars = Array.isArray(parsed.characters) ? parsed.characters : [];
    const characters: CharacterProfile[] = rawChars.map((c: Record<string, unknown>, idx: number) => ({
      id: uid('char'),
      name: String(c.name || `Character ${idx + 1}`),
      role: String(c.role || 'Lead'),
      age: String(c.age || '26'),
      appearance: String(c.appearance || ''),
      outfit: String(c.outfit || ''),
      personality: String(c.personality || ''),
      voiceStyle: String(c.voiceStyle || ''),
      visualPrompt: String(c.visualPrompt || ''),
      seed: Math.floor(Math.random() * 899999) + 100000,
      updatedAt: nowIso(),
    }));

    const scenes: SceneItem[] = (parsed.scenes as Record<string, unknown>[]).map((s, idx, arr) => {
      const dur = Math.max(2, Math.min(20, Number(s.durationSec) || 5));
      return {
        id: uid('scene'),
        order: idx + 1,
        title: String(s.title || `Scene ${idx + 1}`),
        description: String(s.description || ''),
        shotType: String(s.shotType || (idx === 0 ? 'Establishing Wide' : 'Medium Shot')),
        cameraAngle: String(s.cameraAngle || 'Eye-Level'),
        lensComposition: String(s.lensComposition || '35mm Anamorphic'),
        location: String(s.location || 'Primary Scene Environment'),
        timeOfDay: String(s.timeOfDay || 'Night'),
        atmosphere: String(s.atmosphere || req.tone),
        visualPrompt: String(s.visualPrompt || ''),
        cameraMove: String(s.cameraMove || 'Slow cinematic push-in'),
        lighting: String(s.lighting || 'Cinematic dramatic lighting'),
        durationSec: dur,
        characterIds: characters[0] ? [characters[0].id] : [],
        dialogue: '',
        voiceoverText: String(s.voiceoverText || ''),
        sfxCues: String(s.sfxCues || ''),
        musicMood: String(s.musicMood || req.tone),
        startFrame: {
          prompt: String(s.startFramePrompt || s.visualPrompt || ''),
          status: 'idle',
        },
        endFrame: {
          prompt: String(s.endFramePrompt || s.visualPrompt || ''),
          status: 'idle',
        },
        videoStatus: 'idle',
        transition: idx === arr.length - 1 ? 'fade-black' : 'crossfade',
        trimStartSec: 0,
        trimEndSec: dur,
      };
    });

    let cursor = 0;
    const audioClips: AudioClipItem[] = [];
    for (const s of scenes) {
      if (s.voiceoverText.trim()) {
        audioClips.push({
          id: uid('aud'),
          name: `VO — S${s.order} ${s.title}`,
          type: 'voiceover',
          sceneId: s.id,
          promptOrText: s.voiceoverText,
          startTimeSec: cursor,
          durationSec: s.durationSec,
          volume: 92,
          muted: false,
          solo: false,
        });
      }
      cursor += s.durationSec;
    }

    audioClips.push({
      id: uid('aud'),
      name: `Music — ${String(parsed.title || req.stylePreset)} Score`,
      type: 'music',
      promptOrText: `${req.tone} ${req.stylePreset} cinematic score`,
      startTimeSec: 0,
      durationSec: Math.max(5, cursor),
      volume: 68,
      muted: false,
      solo: false,
    });

    if (scenes[0]?.sfxCues) {
      audioClips.push({
        id: uid('aud'),
        name: 'SFX — Atmospheric Bed',
        type: 'sfx',
        sceneId: scenes[0].id,
        promptOrText: scenes[0].sfxCues,
        startTimeSec: 0,
        durationSec: Math.max(5, cursor),
        volume: 55,
        muted: false,
        solo: false,
      });
    }

    return {
      title: String(parsed.title || 'Untitled AI Production'),
      logline: String(parsed.logline || req.idea),
      genre: String(parsed.genre || req.stylePreset),
      storyScript: String(parsed.storyScript || ''),
      characters,
      scenes,
      audioClips,
      source: 'ai',
    };
  } catch {
    return buildSmartFallback(req);
  }
}
