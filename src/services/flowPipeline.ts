import { runStudioAgent } from './agentOrchestrator';
import type {
  AudioClipItem,
  CharacterProfile,
  EngineSettings,
  SceneItem,
} from '../types/studio';

export interface FlowGenerationRequest {
  idea: string;
  sceneCount: number;
  stylePreset: string;
  aspectRatio: '16:9' | '9:16' | '1:1' | '2.39:1';
  tone: string;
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
      outfit: `Signature wardrobe tailored to ${req.stylePreset}, subtle practical details`,
      personality: `${req.tone}, determined, visually compelling`,
      voiceStyle: `Clear, emotive narration fitting a ${req.tone} tone`,
      visualPrompt: `${req.stylePreset} portrait of the protagonist from "${cleanIdea}", dramatic key lighting, 85mm lens, ultra detailed character reference sheet`,
      seed: Math.floor(Math.random() * 899999) + 100000,
      updatedAt: nowIso(),
    },
  ];

  const beats = [
    { name: 'The Hook', cam: 'Slow atmospheric dolly-in', light: 'Dramatic rim light & volumetric haze' },
    { name: 'World & Atmosphere', cam: 'Wide sweeping crane shot', light: 'Rich golden/cyan contrast' },
    { name: 'Rising Tension', cam: 'Tight handheld tracking shot', light: 'High-contrast moody shadows' },
    { name: 'The Turning Point', cam: 'Dynamic low-angle push-in', light: 'Focused spotlight flare' },
    { name: 'Climax & Motion', cam: 'Fast kinetic orbit shot', light: 'Intense specular highlights' },
    { name: 'Emotional Payoff', cam: 'Gentle pull-back reveal', light: 'Warm atmospheric glow' },
    { name: 'Final Visual Echo', cam: 'Locked cinema wide frame', light: 'Soft sunset/neon silhouette' },
    { name: 'End Card Beat', cam: 'Subtle macro drift', light: 'Clean studio contrast' },
  ];

  const scenes: SceneItem[] = Array.from({ length: req.sceneCount }, (_, i) => {
    const beat = beats[i % beats.length];
    return {
      id: uid('scene'),
      order: i + 1,
      title: `${beat.name}`,
      description: `Beat ${i + 1} of "${cleanIdea}" — focusing on ${beat.name.toLowerCase()} in ${req.stylePreset} style.`,
      visualPrompt: `${req.stylePreset}, ${cleanIdea}, ${beat.name.toLowerCase()}, ${beat.light}, ${beat.cam}, cinematic composition, 8k film still`,
      cameraMove: beat.cam,
      lighting: beat.light,
      durationSec: 5,
      characterIds: [leadId],
      dialogue: '',
      voiceoverText:
        i === 0
          ? `Every unforgettable story begins with a single spark.`
          : i === req.sceneCount - 1
            ? `And from that moment on, nothing would ever look the same.`
            : `Step ${i + 1}: the stakes rise as the world responds.`,
      sfxCues: i === 0 ? 'Atmospheric ambient swell, subtle wind' : 'Cinematic transition whoosh, tactile foley',
      musicMood: `${req.tone} ${req.stylePreset} score`,
      startFrame: {
        prompt: `Start frame (${req.stylePreset}): Opening composition of ${beat.name} for "${cleanIdea}", ${beat.light}`,
        status: 'idle',
      },
      endFrame: {
        prompt: `End frame (${req.stylePreset}): Climactic closing frame of ${beat.name} for "${cleanIdea}", ${beat.cam}`,
        status: 'idle',
      },
      videoStatus: 'idle',
      transition: i === req.sceneCount - 1 ? 'fade-black' : 'crossfade',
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
    logline: `${cleanIdea} — crafted in ${req.stylePreset} (${req.tone}) across ${req.sceneCount} cinematic scenes.`,
    genre: req.stylePreset,
    storyScript: scenes
      .map((s) => `SCENE ${s.order} — ${s.title.toUpperCase()}\n${s.description}\nVO: "${s.voiceoverText}"\n`)
      .join('\n'),
    characters,
    scenes,
    audioClips,
    source: 'smart-fallback',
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

  const userPrompt = `Idea: ${req.idea}
Visual Style: ${req.stylePreset}
Tone: ${req.tone}
Aspect Ratio: ${req.aspectRatio}
Number of Scenes: ${req.sceneCount}
Create 1-2 memorable characters and exactly ${req.sceneCount} connected scenes with vivid start/end frame prompts, voiceover lines, and SFX cues.`;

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
