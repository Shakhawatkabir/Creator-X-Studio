import { useStudioStore } from '../store/useStudioStore';
import { generateAIText, resolveOpenRouterKey } from './aiEngine';
import { bridgeFetch } from '../utils/bridgeClient';
import type { AITaskKind } from '../data/openrouterModels';
import type { AgentPowerTier, EngineSettings, StudioAgentId } from '../types/studio';

export interface StudioAgentDefinition {
  id: StudioAgentId;
  name: string;
  sizeClass: 'small' | 'medium' | 'heavy';
  role: string;
  skills: string[];
  taskKind: AITaskKind;
  systemPrompt: string;
  tierModels: Record<AgentPowerTier, string[]>;
}

export const STUDIO_AGENTS: StudioAgentDefinition[] = [
  {
    id: 'story-architect',
    name: 'Story Architect Agent',
    sizeClass: 'heavy',
    role: 'Heavy creative agent for story arcs, screenplays, and full production narratives.',
    skills: ['brief-builder', 'story-arc', 'screenplay-writer', 'scene-splitter'],
    taskKind: 'story',
    systemPrompt:
      'You are the Lead Story Architect Agent in Creator X Studio. Craft vivid, cinematic, emotionally resonant briefs, 3-act stories, and formatted screenplays ready for film production.',
    tierModels: {
      eco: ['google/gemma-4-26b-a4b-it:free', 'baidu/ernie-5.5-flash-preview:free', 'openrouter/free'],
      balanced: ['google/gemma-4-31b-it:free', 'recursive/flint-v1.1:free', 'openrouter/free'],
      ultra: ['nvidia/nemotron-3-ultra-550b-a55b:free', 'google/gemma-4-31b-it:free', 'openrouter/free'],
    },
  },
  {
    id: 'director-shot',
    name: 'Director & Shot Planner Agent',
    sizeClass: 'heavy',
    role: 'Structured agent for shot lists, camera blocking, JSON pipelines, and continuity audits.',
    skills: ['shot-blocking', 'camera-planner', 'continuity-auditor', 'json-pipeline'],
    taskKind: 'storyboard',
    systemPrompt:
      'You are the Director & Shot Planner Agent in Creator X Studio. Design precise shot-by-shot visual plans with camera angles, lens/movement choices, pacing, and strict continuity.',
    tierModels: {
      eco: ['scaledown/toolcall:free', 'google/gemma-4-26b-a4b-it:free', 'openrouter/free'],
      balanced: ['google/gemma-4-31b-it:free', 'scaledown/toolcall:free', 'openrouter/free'],
      ultra: [
        'nvidia/nemotron-3-ultra-550b-a55b:free',
        'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
        'google/gemma-4-31b-it:free',
        'openrouter/free',
      ],
    },
  },
  {
    id: 'character-designer',
    name: 'Character Designer Agent',
    sizeClass: 'medium',
    role: 'Builds consistent character bibles, 4-angle turnaround prompts, and wardrobe variants.',
    skills: ['character-bible', 'turnaround-prompts', 'wardrobe-variants'],
    taskKind: 'visual',
    systemPrompt:
      'You are the Character Designer Agent in Creator X Studio. Maintain strict facial, wardrobe, and silhouette consistency across all scenes and turnaround angles.',
    tierModels: {
      eco: ['google/gemma-4-26b-a4b-it:free', 'openrouter/free'],
      balanced: ['nvidia/nemotron-3.5-super-vl:free', 'google/gemma-4-26b-a4b-it:free', 'openrouter/free'],
      ultra: ['nvidia/nemotron-3.5-super-vl:free', 'nvidia/nemotron-3-ultra-550b-a55b:free', 'openrouter/free'],
    },
  },
  {
    id: 'visual-prompt',
    name: 'Visual Prompt Engineer Agent',
    sizeClass: 'medium',
    role: 'Crafts photorealistic keyframe prompts, lighting recipes, and negative prompts.',
    skills: ['keyframe-prompt', 'negative-prompt', 'style-consistency'],
    taskKind: 'visual',
    systemPrompt:
      'You are the Visual Prompt Engineer Agent in Creator X Studio. Translate scene direction into razor-sharp, cinematography-accurate image prompts with consistent lighting and lens aesthetics.',
    tierModels: {
      eco: ['google/gemma-4-26b-a4b-it:free', 'baidu/ernie-5.5-flash-preview:free', 'openrouter/free'],
      balanced: ['nvidia/nemotron-3.5-super-vl:free', 'google/gemma-4-26b-a4b-it:free', 'openrouter/free'],
      ultra: ['nvidia/nemotron-3.5-super-vl:free', 'google/gemma-4-31b-it:free', 'openrouter/free'],
    },
  },
  {
    id: 'motion-audio',
    name: 'Motion & Sound Agent',
    sizeClass: 'medium',
    role: 'Directs video motion prompts, voiceover scripts, SFX cues, and music mood.',
    skills: ['motion-director', 'voiceover-script', 'sfx-music-cue'],
    taskKind: 'visual',
    systemPrompt:
      'You are the Motion & Sound Director Agent in Creator X Studio. Write clear subject motion, fixed-element constraints, camera trajectories, and synchronized voiceover/SFX/music cues.',
    tierModels: {
      eco: ['nvidia/nemotron-3.5-lightning:free', 'google/gemma-4-26b-a4b-it:free', 'openrouter/free'],
      balanced: ['nvidia/nemotron-3.5-super-vl:free', 'nvidia/nemotron-3.5-lightning:free', 'openrouter/free'],
      ultra: ['nvidia/nemotron-3-ultra-550b-a55b:free', 'nvidia/nemotron-3.5-super-vl:free', 'openrouter/free'],
    },
  },
  {
    id: 'quick-assist',
    name: 'Quick Assist Agent',
    sizeClass: 'small',
    role: 'Lightweight, ultra-fast agent for regular tasks: chat, rewrites, titles & short edits.',
    skills: ['quick-rewrite', 'expand-shorten', 'title-polish', 'fast-chat'],
    taskKind: 'chat',
    systemPrompt:
      'You are the Quick Assist Agent in Creator X Studio. Give fast, concise, directly usable creative edits and answers without filler.',
    tierModels: {
      eco: ['liquid/lfm-3-1.7b:free', 'baidu/ernie-5.5-flash-preview:free', 'openrouter/free'],
      balanced: ['nvidia/nemotron-3.5-lightning:free', 'baidu/ernie-5.5-flash-preview:free', 'openrouter/free'],
      ultra: ['google/gemma-4-26b-a4b-it:free', 'nvidia/nemotron-3.5-lightning:free', 'openrouter/free'],
    },
  },
];

export function getAgentDefinition(agentId: StudioAgentId): StudioAgentDefinition {
  return STUDIO_AGENTS.find((a) => a.id === agentId) ?? STUDIO_AGENTS[0];
}

export function resolveAgentPowerTier(
  agentId: StudioAgentId,
  settings: EngineSettings
): AgentPowerTier {
  return settings.agentPowerOverrides?.[agentId] ?? settings.agentPowerTier ?? 'balanced';
}

export interface RunAgentOptions {
  agentId: StudioAgentId;
  skill: string;
  prompt: string;
  systemOverride?: string;
  settings: EngineSettings;
}

export interface RunAgentResult {
  text: string;
  agentId: StudioAgentId;
  agentName: string;
  tier: AgentPowerTier;
  modelUsed: string;
  durationMs: number;
}

/**
 * Executes a specialized studio agent with automatic power-tier model selection,
 * secure backend bridge routing (when online), and multi-model failover cascade.
 */
export async function runStudioAgent(opts: RunAgentOptions): Promise<RunAgentResult> {
  const agent = getAgentDefinition(opts.agentId);
  const tier = resolveAgentPowerTier(opts.agentId, opts.settings);
  const candidateModels = agent.tierModels[tier] ?? agent.tierModels.balanced;
  const systemPrompt = opts.systemOverride || agent.systemPrompt;
  const startedAt = Date.now();

  const store = useStudioStore.getState();
  const logId = store.logAgentRun({
    agentId: agent.id,
    agentName: agent.name,
    skill: opts.skill,
    tier,
    model: candidateModels[0] ?? 'openrouter/free',
    status: 'running',
  });

  try {
    // 1. Try secure backend Bridge `/api/agent/run` first (server-side API key + retry)
    if (store.localBridgeOnline && opts.settings.localBridgeUrl) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 45000);
        const res = await bridgeFetch(opts.settings.localBridgeUrl, '/api/agent/run', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            agentId: agent.id,
            skill: opts.skill,
            tier,
            models: candidateModels,
            system: systemPrompt,
            prompt: opts.prompt,
          }),
        });
        clearTimeout(timer);
        if (res.ok) {
          const data = await res.json();
          if (data?.text) {
            const durationMs = Date.now() - startedAt;
            store.updateAgentRun(logId, {
              status: 'completed',
              model: data.modelUsed || candidateModels[0],
              durationMs,
            });
            return {
              text: String(data.text).trim(),
              agentId: agent.id,
              agentName: agent.name,
              tier,
              modelUsed: data.modelUsed || candidateModels[0],
              durationMs,
            };
          }
        }
      } catch {
        // seamlessly fall through to direct OpenRouter / fallback cascade
      }
    }

    // 2. Direct OpenRouter cascade using this agent's power-tier model list
    const { key: orKey } = resolveOpenRouterKey(opts.settings);
    if (orKey) {
      for (const modelId of candidateModels) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 35000);
          const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            signal: controller.signal,
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${orKey}`,
              'HTTP-Referer':
                typeof window !== 'undefined'
                  ? window.location.origin
                  : 'https://creator-x-studio.vercel.app',
              'X-Title': `Creator X Studio (${agent.name})`,
            },
            body: JSON.stringify({
              model: modelId,
              messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: opts.prompt },
              ],
            }),
          });
          clearTimeout(timer);
          if (res.ok) {
            const data = await res.json();
            const content = data?.choices?.[0]?.message?.content;
            if (typeof content === 'string' && content.trim()) {
              const durationMs = Date.now() - startedAt;
              store.updateAgentRun(logId, {
                status: 'completed',
                model: modelId,
                durationMs,
              });
              return {
                text: content.trim(),
                agentId: agent.id,
                agentName: agent.name,
                tier,
                modelUsed: modelId,
                durationMs,
              };
            }
          }
        } catch {
          // try next model in tier list
        }
      }
    }

    // 3. Universal resilient fallback (Gemini / Groq / Local Ollama / Pollinations)
    const fallbackText = await generateAIText(
      opts.prompt,
      systemPrompt,
      opts.settings,
      agent.taskKind
    );
    const durationMs = Date.now() - startedAt;
    store.updateAgentRun(logId, {
      status: 'completed',
      model: 'Universal Fallback',
      durationMs,
    });
    return {
      text: fallbackText.trim(),
      agentId: agent.id,
      agentName: agent.name,
      tier,
      modelUsed: 'Universal Fallback',
      durationMs,
    };
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    store.updateAgentRun(logId, {
      status: 'failed',
      durationMs,
      error: err instanceof Error ? err.message : 'Agent execution failed',
    });
    throw err;
  }
}
