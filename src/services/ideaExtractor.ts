import { runStudioAgent } from './agentOrchestrator';
import type {
  EngineSettings,
  IdeaReferenceAttachment,
  StudioProject,
} from '../types/studio';

export type IdeaDeliverableId =
  | 'script'
  | 'prompts'
  | 'scenes'
  | 'characters'
  | 'image'
  | 'voice'
  | 'music'
  | 'sfx'
  | 'audio';

export interface IdeaDeliverableOption {
  id: IdeaDeliverableId;
  label: string;
  shortDesc: string;
}

export const IDEA_DELIVERABLE_OPTIONS: IdeaDeliverableOption[] = [
  { id: 'script', label: 'Script & Story', shortDesc: 'Full story arc, logline & screenplay beats' },
  { id: 'prompts', label: 'Video & AI Prompts', shortDesc: 'Ready-to-run motion & visual prompts' },
  { id: 'scenes', label: 'Scenes & Shots', shortDesc: 'Shot list with camera move & duration' },
  { id: 'image', label: 'Image Frame Ideas', shortDesc: 'Start/end keyframe compositions & lighting' },
  { id: 'characters', label: 'Cast & Characters', shortDesc: 'Character profiles, wardrobe & look' },
  { id: 'voice', label: 'Voiceover Script', shortDesc: 'Spoken narration lines, tone & pacing' },
  { id: 'music', label: 'Music Direction', shortDesc: 'Score genre, BPM, instruments & mood' },
  { id: 'sfx', label: 'SFX & Sound Design', shortDesc: 'Foley, risers, ambience & hit cues' },
  { id: 'audio', label: 'Audio & Mix Plan', shortDesc: 'A1/A2/A3 track balance & loudness target' },
];

export interface ExtractedSceneDraft {
  title: string;
  shotType: string;
  cameraMove: string;
  durationSec: number;
  imagePrompt: string;
  videoPrompt: string;
  voiceover: string;
  music: string;
  sfx: string;
}

export interface ExtractedIdeaPackage {
  summary: string;
  logline: string;
  script?: string;
  visualPrompts?: string[];
  imageIdeas?: string[];
  scenes?: ExtractedSceneDraft[];
  characters?: { name: string; role: string; look: string; voice: string }[];
  voiceoverPlan?: string;
  musicPlan?: string;
  sfxCues?: string[];
  audioMixPlan?: string;
  deliverablesIncluded: IdeaDeliverableId[];
  engineUsed: string;
}

export function detectAttachmentKind(
  file: Pick<File, 'name' | 'type'>
): IdeaReferenceAttachment['kind'] {
  const mime = (file.type || '').toLowerCase();
  const ext = file.name.toLowerCase().split('.').pop() || '';
  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].includes(ext)) {
    return 'image';
  }
  if (mime.startsWith('video/') || ['mp4', 'webm', 'mov', 'mkv', 'm4v'].includes(ext)) {
    return 'video';
  }
  if (mime.startsWith('audio/') || ['mp3', 'wav', 'm4a', 'ogg', 'flac', 'aac'].includes(ext)) {
    return 'audio';
  }
  return 'document';
}

function sampleCanvasMood(ctx: CanvasRenderingContext2D, w: number, h: number): {
  palette: string[];
  lightingHint: string;
} {
  try {
    const data = ctx.getImageData(0, 0, w, h).data;
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let lumSum = 0;
    let count = 0;
    const step = Math.max(4, Math.floor((w * h) / 400) * 4);
    for (let i = 0; i < data.length; i += step) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      rSum += r;
      gSum += g;
      bSum += b;
      lumSum += 0.299 * r + 0.587 * g + 0.114 * b;
      count += 1;
    }
    if (count === 0) return { palette: [], lightingHint: 'Balanced natural lighting' };
    const rAvg = Math.round(rSum / count);
    const gAvg = Math.round(gSum / count);
    const bAvg = Math.round(bSum / count);
    const lumAvg = lumSum / count;
    const hex = `#${[rAvg, gAvg, bAvg].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    const warmth = rAvg - bAvg > 22 ? 'warm golden' : bAvg - rAvg > 22 ? 'cool cyan-blue' : 'neutral balanced';
    const key = lumAvg < 75 ? 'low-key moody night' : lumAvg > 175 ? 'bright high-key daylight' : 'mid-key cinematic';
    return {
      palette: [hex],
      lightingHint: `${key}, ${warmth} tones`,
    };
  } catch {
    return { palette: [], lightingHint: 'Cinematic balanced lighting' };
  }
}

/**
 * Extracts real client-side metadata (dimensions, duration, video thumbnail, dominant lighting,
 * or text content) from an uploaded image, video, audio, or story document.
 */
export async function analyzeUploadedIdeaFile(
  file: File,
  persistedUrl?: string
): Promise<Partial<IdeaReferenceAttachment>> {
  const kind = detectAttachmentKind(file);

  if (kind === 'document') {
    try {
      const rawText = await file.text();
      const cleaned = rawText.replace(/\r\n/g, '\n').trim().slice(0, 12000);
      const words = cleaned ? cleaned.split(/\s+/).length : 0;
      const estSec = Math.max(5, Math.round((words / 140) * 60));
      return {
        kind,
        textContent: cleaned,
        durationSec: words > 0 ? estSec : undefined,
        note: `${words} words extracted (~${estSec}s spoken)`,
      };
    } catch {
      return { kind, note: `Document attached (${Math.round(file.size / 1024)} KB)` };
    }
  }

  if (typeof document === 'undefined' || !persistedUrl) {
    return { kind, note: `${kind.toUpperCase()} (${Math.round(file.size / 1024)} KB)` };
  }

  if (kind === 'image') {
    return await new Promise<Partial<IdeaReferenceAttachment>>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const c = document.createElement('canvas');
        c.width = Math.min(160, Math.max(1, w));
        c.height = Math.min(160, Math.max(1, h));
        const ctx = c.getContext('2d');
        let mood = { palette: [] as string[], lightingHint: 'Balanced cinematic lighting' };
        if (ctx) {
          ctx.drawImage(img, 0, 0, c.width, c.height);
          mood = sampleCanvasMood(ctx, c.width, c.height);
        }
        resolve({
          kind,
          dimensions: `${w}x${h}`,
          palette: mood.palette,
          lightingHint: mood.lightingHint,
          thumbnailUrl: persistedUrl,
          note: `${w}×${h} · ${mood.lightingHint}`,
        });
      };
      img.onerror = () => resolve({ kind, thumbnailUrl: persistedUrl, note: 'Image reference' });
      img.src = persistedUrl;
    });
  }

  if (kind === 'video') {
    return await new Promise<Partial<IdeaReferenceAttachment>>((resolve) => {
      const vid = document.createElement('video');
      vid.preload = 'metadata';
      vid.muted = true;
      vid.playsInline = true;
      const done = (meta: Partial<IdeaReferenceAttachment>) => {
        vid.src = '';
        resolve(meta);
      };
      vid.onloadeddata = () => {
        const w = vid.videoWidth || 1920;
        const h = vid.videoHeight || 1080;
        const dur = Number.isFinite(vid.duration) ? Math.round(vid.duration) : 10;
        const c = document.createElement('canvas');
        c.width = Math.min(320, Math.max(1, w));
        c.height = Math.min(180, Math.max(1, h));
        const ctx = c.getContext('2d');
        let thumb: string | undefined;
        let mood = { palette: [] as string[], lightingHint: 'Cinematic motion reference' };
        if (ctx) {
          try {
            ctx.drawImage(vid, 0, 0, c.width, c.height);
            mood = sampleCanvasMood(ctx, c.width, c.height);
            thumb = c.toDataURL('image/jpeg', 0.72);
          } catch {
            // ignore canvas capture failure
          }
        }
        done({
          kind,
          durationSec: dur,
          dimensions: `${w}x${h}`,
          palette: mood.palette,
          lightingHint: mood.lightingHint,
          thumbnailUrl: thumb,
          note: `${w}×${h} · ${dur}s · ${mood.lightingHint}`,
        });
      };
      vid.onerror = () => done({ kind, note: `Video reference (${Math.round(file.size / 1024)} KB)` });
      vid.src = persistedUrl;
    });
  }

  // Audio metadata
  return await new Promise<Partial<IdeaReferenceAttachment>>((resolve) => {
    const audio = document.createElement('audio');
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      const dur = Number.isFinite(audio.duration) ? Math.round(audio.duration) : 10;
      audio.src = '';
      resolve({ kind, durationSec: dur, note: `Audio reference · ${dur}s` });
    };
    audio.onerror = () => resolve({ kind, note: `Audio reference (${Math.round(file.size / 1024)} KB)` });
    audio.src = persistedUrl;
  });
}

export function buildSourceDigestForExtraction(
  attachments: IdeaReferenceAttachment[],
  rawIdeaText: string,
  userGoal: string
): string {
  const parts: string[] = [];
  if (userGoal.trim()) parts.push(`USER REQUEST / GOAL:\n${userGoal.trim()}`);
  if (rawIdeaText.trim()) parts.push(`CURRENT IDEA NOTES:\n${rawIdeaText.trim()}`);
  if (attachments.length > 0) {
    const fileLines = attachments.map((a, idx) => {
      const meta = [
        a.kind.toUpperCase(),
        a.dimensions ? `Resolution: ${a.dimensions}` : '',
        a.durationSec ? `Duration: ${a.durationSec}s` : '',
        a.lightingHint ? `Visual mood: ${a.lightingHint}` : '',
        a.palette?.length ? `Color tone: ${a.palette.join(', ')}` : '',
      ]
        .filter(Boolean)
        .join(' | ');
      const excerpt = a.textContent
        ? `\n  Text Excerpt: ${a.textContent.slice(0, 1200)}`
        : '';
      return `${idx + 1}. "${a.name}" (${meta})${excerpt}`;
    });
    parts.push(`UPLOADED REFERENCE FILES (${attachments.length}):\n${fileLines.join('\n')}`);
  }
  return parts.join('\n\n');
}

function buildDeterministicFallbackPackage(opts: {
  attachments: IdeaReferenceAttachment[];
  rawIdeaText: string;
  userGoal: string;
  deliverables: IdeaDeliverableId[];
  project: StudioProject;
}): ExtractedIdeaPackage {
  const { attachments, rawIdeaText, userGoal, deliverables, project } = opts;
  const docText = attachments
    .map((a) => a.textContent || '')
    .filter(Boolean)
    .join('\n\n')
    .trim();
  const primaryVisual = attachments.find((a) => a.kind === 'image' || a.kind === 'video');
  const lighting = primaryVisual?.lightingHint || 'cinematic high-contrast lighting';
  const baseTopic =
    userGoal.trim() ||
    rawIdeaText.trim() ||
    docText.slice(0, 180) ||
    attachments.map((a) => a.name.replace(/\.[^.]+$/, '')).join(', ') ||
    project.title ||
    'Cinematic Visual Production';

  const cleanTopic = baseTopic.replace(/\s+/g, ' ').trim();
  const videoRef = attachments.find((a) => a.kind === 'video');
  const totalSec = videoRef?.durationSec ? Math.max(9, Math.min(45, videoRef.durationSec)) : 15;
  const perScene = Math.max(3, Math.round(totalSec / 3));
  const want = new Set(deliverables);

  const scenes: ExtractedSceneDraft[] = [
    {
      title: 'Hook & Establishing Beat',
      shotType: 'Wide Establishing',
      cameraMove: 'Slow dolly-in',
      durationSec: perScene,
      imagePrompt: `Cinematic wide establishing shot inspired by ${cleanTopic}, ${lighting}, ultra-detailed ${project.aspectRatio} composition, 24mm anamorphic lens`,
      videoPrompt: `Smooth slow dolly-in across the establishing environment of ${cleanTopic}, natural atmospheric motion, ${lighting}, ${project.fps}fps cinematic cadence`,
      voiceover: `Every unforgettable visual story begins with a single spark — ${cleanTopic.slice(0, 90)}.`,
      music: 'Atmospheric intro pad building subtle tension (96 BPM)',
      sfx: 'Room tone ambience + soft sub-bass swell',
    },
    {
      title: 'Core Subject & Action Focus',
      shotType: 'Medium Close-Up',
      cameraMove: 'Orbiting tracking shot',
      durationSec: perScene,
      imagePrompt: `Hero medium close-up highlighting key subject from ${cleanTopic}, crisp edge lighting, ${lighting}, shallow depth of field 50mm lens`,
      videoPrompt: `Dynamic tracking orbit around the central subject of ${cleanTopic}, crisp micro-motion, controlled lens flare, ${lighting}`,
      voiceover: 'Watch the details come alive as every frame locks into rhythm and precision.',
      music: 'Rhythmic percussive pulse entering with warm synth bass',
      sfx: 'Crisp whoosh transition + tactile foley accents',
    },
    {
      title: 'Climax & Signature Reveal',
      shotType: 'Hero Macro / Pull-Back',
      cameraMove: 'Controlled pull-back reveal',
      durationSec: perScene,
      imagePrompt: `Signature hero finale frame for ${cleanTopic}, dramatic rim lighting, ${lighting}, studio color grade ready for title overlay`,
      videoPrompt: `Clean pull-back hero reveal for ${cleanTopic}, dramatic lighting peak, smooth settle for end card`,
      voiceover: 'Crafted frame by frame — ready for the final cut.',
      music: 'Full cinematic swell resolving cleanly on final beat',
      sfx: 'Impact hit + airy tail decay',
    },
  ];

  return {
    summary: `Extracted actionable production plan from ${attachments.length} uploaded file(s) and your brief (${deliverables.length} deliverable types).`,
    logline: `${cleanTopic.slice(0, 160)} — crafted in ${project.aspectRatio} (${project.fps}fps) with ${lighting}.`,
    script: want.has('script')
      ? docText ||
        `SCENE 1 — ESTABLISHING\n${scenes[0].imagePrompt}\nVO: "${scenes[0].voiceover}"\n\nSCENE 2 — CORE ACTION\n${scenes[1].imagePrompt}\nVO: "${scenes[1].voiceover}"\n\nSCENE 3 — SIGNATURE REVEAL\n${scenes[2].imagePrompt}\nVO: "${scenes[2].voiceover}"`
      : undefined,
    visualPrompts: want.has('prompts') ? scenes.map((s) => s.videoPrompt) : undefined,
    imageIdeas: want.has('image') ? scenes.map((s) => s.imagePrompt) : undefined,
    scenes: want.has('scenes') ? scenes : undefined,
    characters: want.has('characters')
      ? [
          {
            name: 'Lead Subject',
            role: 'Primary On-Screen Focus',
            look: `Consistent visual styling anchored to ${lighting}`,
            voice: 'Confident, clear studio narration',
          },
        ]
      : undefined,
    voiceoverPlan: want.has('voice')
      ? scenes.map((s, i) => `Scene ${i + 1}: "${s.voiceover}"`).join('\n')
      : undefined,
    musicPlan: want.has('music')
      ? `Primary Mood: Modern cinematic underscore matching ${lighting} · Target Tempo: 96–110 BPM · Structure: Ambient Intro → Driving Mid → Clean Outro.`
      : undefined,
    sfxCues: want.has('sfx') ? scenes.map((s, i) => `S0${i + 1}: ${s.sfx}`) : undefined,
    audioMixPlan: want.has('audio')
      ? 'A1 Voiceover (-14 LUFS peak, HPF 80Hz) · A2 Music auto-ducked -8dB under VO · A3 SFX accents on scene cuts · Master Bus 48 kHz Stereo.'
      : undefined,
    deliverablesIncluded: deliverables,
    engineUsed: 'Local Studio Structured Extractor',
  };
}

/**
 * Extracts actionable production info (Script, Prompts, Scenes/Shots, Images, Voiceover,
 * Music, SFX, Audio Plan) from uploaded images, videos, stories, or audio files.
 */
export async function extractActionableIdeaFromUploads(opts: {
  attachments: IdeaReferenceAttachment[];
  rawIdeaText: string;
  userGoal: string;
  deliverables: IdeaDeliverableId[];
  project: StudioProject;
  settings: EngineSettings;
}): Promise<ExtractedIdeaPackage> {
  const deliverables: IdeaDeliverableId[] =
    opts.deliverables.length > 0
      ? opts.deliverables
      : ['script', 'prompts', 'scenes', 'image', 'voice', 'music', 'sfx'];

  const fallback = buildDeterministicFallbackPackage({ ...opts, deliverables });
  const digest = buildSourceDigestForExtraction(
    opts.attachments,
    opts.rawIdeaText,
    opts.userGoal
  );

  const requestedLabels = deliverables
    .map((id) => IDEA_DELIVERABLE_OPTIONS.find((o) => o.id === id)?.label || id)
    .join(', ');

  try {
    const res = await runStudioAgent({
      agentId: 'master-creative-director',
      skill: 'storytelling',
      prompt: `Analyze the user's uploaded reference material and request below, and extract actionable production deliverables.\n\nREQUESTED DELIVERABLES: ${requestedLabels}\nPROJECT FORMAT: ${opts.project.aspectRatio} · ${opts.project.fps}fps\n\n${digest}\n\nReturn ONLY valid JSON matching this schema:\n{\n  "summary": "short overview",\n  "logline": "one-sentence logline",\n  "script": "formatted screenplay/story text",\n  "visualPrompts": ["video motion prompt 1", "..."],\n  "imageIdeas": ["keyframe image prompt 1", "..."],\n  "scenes": [{"title":"","shotType":"","cameraMove":"","durationSec":5,"imagePrompt":"","videoPrompt":"","voiceover":"","music":"","sfx":""}],\n  "characters": [{"name":"","role":"","look":"","voice":""}],\n  "voiceoverPlan": "full VO script and tone guidance",\n  "musicPlan": "music genre, mood, tempo & arrangement",\n  "sfxCues": ["S01: ..."],\n  "audioMixPlan": "A1/A2/A3 mix and loudness guidance"\n}`,
      systemOverride:
        'You are a world-class film & video creative director. Extract concrete, ready-to-shoot production information from uploaded images, videos, audio, or stories. Output strictly valid JSON with no markdown fences.',
      settings: opts.settings,
    });

    const jsonMatch = res.text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]) as Partial<ExtractedIdeaPackage>;
      const want = new Set(deliverables);
      return {
        summary: parsed.summary || fallback.summary,
        logline: parsed.logline || fallback.logline,
        script: want.has('script') ? parsed.script || fallback.script : undefined,
        visualPrompts: want.has('prompts')
          ? Array.isArray(parsed.visualPrompts) && parsed.visualPrompts.length > 0
            ? parsed.visualPrompts
            : fallback.visualPrompts
          : undefined,
        imageIdeas: want.has('image')
          ? Array.isArray(parsed.imageIdeas) && parsed.imageIdeas.length > 0
            ? parsed.imageIdeas
            : fallback.imageIdeas
          : undefined,
        scenes: want.has('scenes')
          ? Array.isArray(parsed.scenes) && parsed.scenes.length > 0
            ? parsed.scenes
            : fallback.scenes
          : undefined,
        characters: want.has('characters')
          ? Array.isArray(parsed.characters) && parsed.characters.length > 0
            ? parsed.characters
            : fallback.characters
          : undefined,
        voiceoverPlan: want.has('voice') ? parsed.voiceoverPlan || fallback.voiceoverPlan : undefined,
        musicPlan: want.has('music') ? parsed.musicPlan || fallback.musicPlan : undefined,
        sfxCues: want.has('sfx')
          ? Array.isArray(parsed.sfxCues) && parsed.sfxCues.length > 0
            ? parsed.sfxCues
            : fallback.sfxCues
          : undefined,
        audioMixPlan: want.has('audio') ? parsed.audioMixPlan || fallback.audioMixPlan : undefined,
        deliverablesIncluded: deliverables,
        engineUsed: res.modelUsed || 'Flagship Studio AI',
      };
    }
  } catch {
    // Graceful fallback to structured local extractor below
  }

  return fallback;
}
