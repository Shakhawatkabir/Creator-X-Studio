export type AITaskKind = 'story' | 'storyboard' | 'visual' | 'reasoning' | 'chat';

export interface OpenRouterModelInfo {
  id: string;
  name: string;
  contextK: number;
  specialty: string;
  bestFor: AITaskKind[];
}

export const OPENROUTER_FREE_MODELS: OpenRouterModelInfo[] = [
  {
    id: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    name: 'NVIDIA Nemotron 3 Ultra 550B (Free)',
    contextK: 1000,
    specialty: 'Flagship 550B creative storytelling, screenplay & deep direction',
    bestFor: ['story', 'reasoning'],
  },
  {
    id: 'google/gemma-4-31b-it:free',
    name: 'Google Gemma 4 31B (Free)',
    contextK: 262,
    specialty: 'Clean instruction following, structured JSON & scene breakdown',
    bestFor: ['storyboard', 'story'],
  },
  {
    id: 'nvidia/nemotron-3.5-super-vl:free',
    name: 'NVIDIA Nemotron 3.5 Super VL (Free)',
    contextK: 1000,
    specialty: 'Vision-language specialist for visual prompts, framing & motion',
    bestFor: ['visual', 'storyboard'],
  },
  {
    id: 'nvidia/nemotron-3.5-lightning:free',
    name: 'NVIDIA Nemotron 3.5 Lightning (Free)',
    contextK: 1000,
    specialty: 'Ultra-fast low-latency Director Chat & instant rewrites',
    bestFor: ['chat'],
  },
  {
    id: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
    name: 'NVIDIA Nemotron 3 Nano Omni Reasoning (Free)',
    contextK: 256,
    specialty: 'Step-by-step plot logic, continuity audit & pacing checks',
    bestFor: ['reasoning'],
  },
  {
    id: 'google/gemma-4-26b-a4b-it:free',
    name: 'Google Gemma 4 26B A4B (Free)',
    contextK: 262,
    specialty: 'Fast MoE model for crisp dialogue & visual descriptions',
    bestFor: ['visual', 'chat'],
  },
  {
    id: 'scaledown/toolcall:free',
    name: 'ScaleDown Toolcall (Free)',
    contextK: 1000,
    specialty: 'Strict JSON & structured pipeline generation',
    bestFor: ['storyboard'],
  },
  {
    id: 'baidu/ernie-5.5-flash-preview:free',
    name: 'Baidu ERNIE 5.5 Flash (Free)',
    contextK: 1024,
    specialty: 'Fast multilingual (English / Bengali) responses',
    bestFor: ['chat', 'story'],
  },
  {
    id: '~recursive/flint-latest:free',
    name: 'Recursive Flint Latest (Free)',
    contextK: 262,
    specialty: 'Latest creative writing, story beats & brainstorming',
    bestFor: ['story', 'chat'],
  },
  {
    id: 'recursive/flint-v1.1:free',
    name: 'Recursive Flint 1.1 (Free)',
    contextK: 262,
    specialty: 'Creative writing, narrative arcs & brainstorming',
    bestFor: ['story'],
  },
  {
    id: 'particle-ai/particle-1:free',
    name: 'Particle 1 (Free)',
    contextK: 1048,
    specialty: 'Long-context script review & worldbuilding',
    bestFor: ['reasoning', 'story'],
  },
  {
    id: 'liquid/lfm-3-1.7b:free',
    name: 'LiquidAI LFM3 1.7B (Free)',
    contextK: 262,
    specialty: 'Lightweight ultra-fast helper',
    bestFor: ['chat'],
  },
  {
    id: 'openrouter/free',
    name: 'OpenRouter Auto Free Router',
    contextK: 200,
    specialty: 'Automatic failover across all active free models',
    bestFor: ['story', 'storyboard', 'visual', 'reasoning', 'chat'],
  },
];

export const DEFAULT_OPENROUTER_TASK_MODELS: Record<AITaskKind, string> = {
  story: 'nvidia/nemotron-3-ultra-550b-a55b:free',
  storyboard: 'google/gemma-4-31b-it:free',
  visual: 'nvidia/nemotron-3.5-super-vl:free',
  reasoning: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
  chat: 'nvidia/nemotron-3.5-lightning:free',
};

export const TASK_ROUTING_META: {
  key: AITaskKind;
  label: string;
  desc: string;
  fallbacks: string[];
}[] = [
  {
    key: 'story',
    label: 'Story, Script & Brainstorm',
    desc: 'Best for creative plots, screenplays, Expand/Shorten rewrites',
    fallbacks: ['google/gemma-4-31b-it:free', '~recursive/flint-latest:free', 'recursive/flint-v1.1:free', 'openrouter/free'],
  },
  {
    key: 'storyboard',
    label: 'Storyboard & Scene JSON Pipeline',
    desc: 'Best for structured multi-scene breakdown & character sheets',
    fallbacks: ['google/gemma-4-31b-it:free', 'scaledown/toolcall:free', 'openrouter/free'],
  },
  {
    key: 'visual',
    label: 'Visual, Image & Motion Prompts',
    desc: 'Best for cinematic framing, lighting & camera direction',
    fallbacks: ['nvidia/nemotron-3-ultra-550b-a55b:free', 'google/gemma-4-26b-a4b-it:free', 'openrouter/free'],
  },
  {
    key: 'reasoning',
    label: 'Continuity & Plot Reasoning',
    desc: 'Best for consistency checks, pacing & narrative logic',
    fallbacks: ['nvidia/nemotron-3-ultra-550b-a55b:free', 'particle-ai/particle-1:free', 'openrouter/free'],
  },
  {
    key: 'chat',
    label: 'Fast AI Director Chat',
    desc: 'Best for low-latency interactive studio assistant',
    fallbacks: ['nvidia/nemotron-3-ultra-550b-a55b:free', 'baidu/ernie-5.5-flash-preview:free', 'openrouter/free'],
  },
];
