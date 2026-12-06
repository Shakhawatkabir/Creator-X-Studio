import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, RefreshCw, Search, X, XCircle } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { UPSCAYL_MODELS } from '../../services/upscaylEngine';
import {
  checkLocalBridge,
  fetchLiveOpenRouterFreeModels,
  resolveOpenRouterKey,
  testOpenRouterConnection,
  type BridgeHealth,
  type OpenRouterKeyStatus,
} from '../../services/aiEngine';
import {
  DEFAULT_OPENROUTER_TASK_MODELS,
  OPENROUTER_FREE_MODELS,
  TASK_ROUTING_META,
  type AITaskKind,
  type OpenRouterModelInfo,
} from '../../data/openrouterModels';
import {
  STUDIO_AGENTS,
  resolveAgentPowerTier,
  runAgentHealthSuite,
  runStudioAgent,
  runStudioSkill,
} from '../../services/agentOrchestrator';
import { STUDIO_SKILLS } from '../../services/skillRegistry';
import type {
  AgentPowerTier,
  EngineSettings,
  StudioAgentId,
  SystemPreferences,
  UIPreferences,
} from '../../types/studio';
import type { ResolveShortcutEntry } from '../../data/resolveShortcuts';
import { SystemPrefsSections, type SystemSectionId } from './settings/SystemPrefsSections';
import { UserPrefsSections, type UserSectionId } from './settings/UserPrefsSections';
import { LocalSetupPanel } from './settings/LocalSetupPanel';

const SYSTEM_SECTIONS: { id: SystemSectionId; label: string; keywords: string }[] = [
  { id: 'local_setup', label: 'Local Setup & Models', keywords: 'local setup comfyui models download update auto-update background intel arc gpu' },
  { id: 'agents', label: 'AI Agents & Power', keywords: 'ai agents skills subagent power tier' },
  { id: 'cloud', label: 'OpenRouter & Keys', keywords: 'openrouter api key models routing gemini groq' },
  { id: 'engines', label: 'Local AI Engines', keywords: 'bridge ollama comfyui upscayl ffmpeg' },
  { id: 'memory', label: 'Memory and GPU', keywords: 'memory ram gpu vram opencl cuda vulkan intel arc' },
  { id: 'storage', label: 'Media Storage', keywords: 'storage disk vault indexeddb proxy scratch' },
  { id: 'decode', label: 'Decode Options', keywords: 'decode codec hardware acceleration raw frames' },
  { id: 'io', label: 'Video and Audio I/O', keywords: 'speaker monitor sample rate khz buffer bit depth asio' },
  { id: 'vplugins', label: 'Video Plugins', keywords: 'video plugins fx lut openfx' },
  { id: 'aplugins', label: 'Audio Plugins', keywords: 'audio plugins vst fairlight eq compressor' },
  { id: 'sys_panels', label: 'Control Panels', keywords: 'midi speed editor control panel sensitivity' },
  { id: 'general', label: 'General', keywords: 'general bridge poll updates analytics' },
  { id: 'tasks', label: 'Background Tasks', keywords: 'background tasks concurrency parallel queue workers' },
  { id: 'accounts', label: 'Internet Accounts', keywords: 'internet accounts youtube vimeo frame.io cloud' },
  { id: 'advanced', label: 'Advanced', keywords: 'advanced diagnostics loopback security reset preferences' },
];

const USER_SECTIONS: { id: UserSectionId; label: string; keywords: string }[] = [
  { id: 'ui', label: 'UI Settings', keywords: 'ui language startup vertical focus font gray viewer square aspect delay playhead 2d scroll scale' },
  { id: 'lang', label: 'Language and Spelling', keywords: 'language spelling dictionary spell check bengali english' },
  { id: 'save', label: 'Project Save and Load', keywords: 'save load live save backup autosave revisions' },
  { id: 'cache', label: 'Cache Management', keywords: 'cache management proxy render background clean purge' },
  { id: 'editing', label: 'Editing', keywords: 'editing duration transition ripple wheel zoom timeline' },
  { id: 'color', label: 'Color', keywords: 'color science davinci yrgb aces gamut wheel sensitivity' },
  { id: 'fairlight', label: 'Fairlight', keywords: 'fairlight audio format wav crossfade loudness lufs auto duck' },
  { id: 'playback', label: 'Playback Settings', keywords: 'playback dropped frame scrub audio pause' },
  { id: 'usr_panels', label: 'Control Panels', keywords: 'control panels jog scrub contrast sensitivity' },
  { id: 'metadata', label: 'Metadata', keywords: 'metadata author copyright camera preset export' },
  { id: 'shortcuts', label: 'Keyboard Shortcuts', keywords: 'keyboard shortcuts keymap hotkeys resolve' },
];

function detectWebGlGpu(): string {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    if (!gl) return 'Integrated / Software GPU';
    const webgl = gl as WebGLRenderingContext;
    const ext = webgl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const renderer = webgl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      if (typeof renderer === 'string' && renderer.trim()) return renderer;
    }
    return 'WebGL Hardware GPU';
  } catch {
    return 'WebGL Hardware GPU';
  }
}

export function SettingsModal({
  initialTab = 'system',
  initialSection,
}: {
  initialTab?: 'system' | 'user';
  initialSection?: string;
}) {
  const {
    settingsOpen,
    setSettingsOpen,
    engineSettings,
    updateEngineSettings,
    systemPreferences,
    uiPreferences,
    replaceAllPreferences,
    setLocalBridgeOnline,
    agentRunLogs,
    clearAgentLogs,
    project,
    toggleAgentEnabled,
    removeCustomAgent,
  } = useStudioStore();

  const [topTab, setTopTab] = useState<'system' | 'user'>(initialTab);
  const [sysSection, setSysSection] = useState<SystemSectionId>('agents');
  const [testingAgentId, setTestingAgentId] = useState<StudioAgentId | null>(null);
  const [testingAllAgents, setTestingAllAgents] = useState(false);
  const [testingSkillId, setTestingSkillId] = useState<string | null>(null);
  const [agentTestResult, setAgentTestResult] = useState<string | null>(null);
  const [showSkillRegistry, setShowSkillRegistry] = useState(false);
  const [userSection, setUserSection] = useState<UserSectionId>('ui');
  const [search, setSearch] = useState('');
  const [shortcutPage, setShortcutPage] = useState<'All' | ResolveShortcutEntry['page']>('All');
  const [checking, setChecking] = useState(false);
  const [health, setHealth] = useState<BridgeHealth | null>(null);
  const [orTesting, setOrTesting] = useState(false);
  const [orStatus, setOrStatus] = useState<OpenRouterKeyStatus | null>(null);
  const [orSyncing, setOrSyncing] = useState(false);
  const [freeModels, setFreeModels] = useState<OpenRouterModelInfo[]>(OPENROUTER_FREE_MODELS);
  const snapshotRef = useRef<{
    eng: EngineSettings;
    sys: SystemPreferences;
    ui: UIPreferences;
  } | null>(null);

  const gpuName = useMemo(() => (typeof window !== 'undefined' ? detectWebGlGpu() : 'GPU'), []);
  const cpuCores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 8 : 8;
  const deviceMem =
    typeof navigator !== 'undefined'
      ? (navigator as unknown as { deviceMemory?: number }).deviceMemory || 16
      : 16;

  useEffect(() => {
    if (!settingsOpen) {
      snapshotRef.current = null;
      return;
    }
    if (!snapshotRef.current) {
      snapshotRef.current = {
        eng: { ...useStudioStore.getState().engineSettings },
        sys: { ...useStudioStore.getState().systemPreferences },
        ui: { ...useStudioStore.getState().uiPreferences },
      };
    }
    setTopTab(initialTab);
    if (initialSection === 'shortcuts') {
      setTopTab('user');
      setUserSection('shortcuts');
    } else if (initialSection === 'hardware' || initialSection === 'memory') {
      setTopTab('system');
      setSysSection('memory');
    } else if (initialSection && SYSTEM_SECTIONS.some((s) => s.id === initialSection)) {
      setTopTab('system');
      setSysSection(initialSection as SystemSectionId);
    } else if (initialSection && USER_SECTIONS.some((u) => u.id === initialSection)) {
      setTopTab('user');
      setUserSection(initialSection as UserSectionId);
    }
    void testOpenRouterConnection(engineSettings).then(setOrStatus).catch(() => {});
  }, [settingsOpen, initialTab, initialSection]);

  useEffect(() => {
    const onOpenSection = (ev: Event) => {
      const detail = (ev as CustomEvent<{ tab?: 'system' | 'user'; section?: string }>).detail;
      if (detail?.tab) setTopTab(detail.tab);
      if (detail?.section && SYSTEM_SECTIONS.some((s) => s.id === detail.section)) {
        setTopTab('system');
        setSysSection(detail.section as SystemSectionId);
      }
      setSettingsOpen(true);
    };
    window.addEventListener('creatorx:open-settings-section', onOpenSection);
    return () => window.removeEventListener('creatorx:open-settings-section', onOpenSection);
  }, [setSettingsOpen]);

  if (!settingsOpen) return null;

  const handleCancel = () => {
    if (snapshotRef.current) {
      replaceAllPreferences({
        engineSettings: snapshotRef.current.eng,
        systemPreferences: snapshotRef.current.sys,
        uiPreferences: snapshotRef.current.ui,
      });
    }
    snapshotRef.current = null;
    setSettingsOpen(false);
  };

  const handleSave = () => {
    snapshotRef.current = null;
    setSettingsOpen(false);
  };

  const filteredSysSections = SYSTEM_SECTIONS.filter((item) =>
    !search.trim() || `${item.label} ${item.keywords}`.toLowerCase().includes(search.toLowerCase())
  );
  const filteredUserSections = USER_SECTIONS.filter((item) =>
    !search.trim() || `${item.label} ${item.keywords}`.toLowerCase().includes(search.toLowerCase())
  );
  const activeTitle =
    topTab === 'system'
      ? SYSTEM_SECTIONS.find((s) => s.id === sysSection)?.label ?? 'System Preferences'
      : USER_SECTIONS.find((u) => u.id === userSection)?.label ?? 'User Preferences';

  const handleTestBridge = async () => {
    setChecking(true);
    const res = await checkLocalBridge(engineSettings);
    setHealth(res);
    setLocalBridgeOnline(res.online);
    setChecking(false);
  };

  const handleTestOpenRouter = async () => {
    setOrTesting(true);
    const res = await testOpenRouterConnection(engineSettings);
    setOrStatus(res);
    setOrTesting(false);
  };

  const handleSyncFreeModels = async () => {
    setOrSyncing(true);
    try {
      const live = await fetchLiveOpenRouterFreeModels();
      if (live.length > 0) {
        const mergedMap = new Map<string, OpenRouterModelInfo>();
        OPENROUTER_FREE_MODELS.forEach((m) => mergedMap.set(m.id, m));
        live.forEach((m) => {
          if (!mergedMap.has(m.id)) mergedMap.set(m.id, m);
        });
        setFreeModels(Array.from(mergedMap.values()));
      }
    } catch {
      // keep built-in catalog
    } finally {
      setOrSyncing(false);
    }
  };

  const updateTaskModel = (task: AITaskKind, modelId: string) => {
    updateEngineSettings({
      openrouterTaskModels: {
        ...DEFAULT_OPENROUTER_TASK_MODELS,
        ...(engineSettings.openrouterTaskModels ?? {}),
        [task]: modelId,
      },
    });
  };

  const resolvedOr = resolveOpenRouterKey(engineSettings);

  const handleTestAgent = async (agentId: StudioAgentId) => {
    if (testingAgentId || testingAllAgents) return;
    setTestingAgentId(agentId);
    setAgentTestResult(null);
    try {
      const ag = STUDIO_AGENTS.find((a) => a.id === agentId);
      const res = await runStudioAgent({
        agentId,
        skill: ag?.skills[0] ?? 'health-check',
        prompt: 'Reply in 1 short sentence confirming your studio role is ready.',
        settings: engineSettings,
      });
      const reasonInfo = res.reasoningTokens ? ` · ${res.reasoningTokens}r` : '';
      setAgentTestResult(`${res.agentName} (${res.tier.toUpperCase()} · ${res.modelUsed}${reasonInfo} · ${res.durationMs}ms): "${res.text.slice(0, 120)}"`);
    } catch (err) {
      setAgentTestResult(`Agent failed: ${err instanceof Error ? err.message : 'Check API key'}`);
    } finally {
      setTestingAgentId(null);
    }
  };

  const handleTestSkill = async (skillId: string) => {
    if (testingSkillId || testingAllAgents) return;
    setTestingSkillId(skillId);
    setAgentTestResult(null);
    try {
      const res = await runStudioSkill({
        skillId,
        prompt: `Run smoke test for skill "${skillId}" inside "${project.title}" (${project.genre}). Return a 1-sentence sample output.`,
        settings: engineSettings,
      });
      setAgentTestResult(`Skill "${skillId}" via ${res.agentName} (${res.modelUsed} · ${res.durationMs}ms): "${res.text.slice(0, 130)}"`);
    } catch (err) {
      setAgentTestResult(`Skill "${skillId}" failed: ${err instanceof Error ? err.message : 'Check AI setup'}`);
    } finally {
      setTestingSkillId(null);
    }
  };

  const handleRunAllAgents = async () => {
    if (testingAllAgents || testingAgentId) return;
    setTestingAllAgents(true);
    setAgentTestResult('Running diagnostics across all enabled Studio Agents...');
    try {
      const summary = await runAgentHealthSuite(engineSettings, (done, total, last) => {
        setAgentTestResult(`Checking agents ${done}/${total}: ${last ?? ''}...`);
      });
      setAgentTestResult(
        `Agent Health Suite: ${summary.passed}/${summary.total} passed${
          summary.failed > 0 ? ` (${summary.failed} failed)` : ' — All AI agents ready!'
        }`
      );
    } catch (err) {
      setAgentTestResult(`Suite aborted: ${err instanceof Error ? err.message : 'Error'}`);
    } finally {
      setTestingAllAgents(false);
    }
  };

  const setAgentOverride = (agentId: StudioAgentId, value: string) => {
    const next = { ...(engineSettings.agentPowerOverrides ?? {}) };
    if (value === 'auto') {
      delete next[agentId];
    } else {
      next[agentId] = value as AgentPowerTier;
    }
    updateEngineSettings({ agentPowerOverrides: next });
  };

  return (
    <div
      onClick={handleCancel}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xl flex items-center justify-center p-4 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl h-[650px] max-h-[90vh] lg-glass rounded-xl shadow-2xl flex flex-col overflow-hidden text-xs"
      >
        {/* Title Bar */}
        <div className="h-11 bg-black/45 border-b border-white/[0.08] px-5 flex items-center justify-between shrink-0">
          <span className="font-semibold text-white">{activeTitle}</span>
          <button
            onClick={handleCancel}
            className="lg-circle-btn w-8 h-8 text-white/75 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Centered System | User Liquid Glass Capsule Toggle */}
        <div className="py-2.5 bg-white/[0.02] flex justify-center border-b border-white/[0.08] shrink-0">
          <div className="inline-flex rounded-lg p-1 border border-white/15 bg-white/[0.05] shadow-inner gap-1">
            <button
              onClick={() => setTopTab('system')}
              className={`px-9 py-1.5 rounded-md text-xs transition-all cursor-pointer ${topTab === 'system'
                  ? 'lg-glass-pill-active text-white font-semibold'
                  : 'text-white/60 hover:text-white'
                }`}
            >
              System
            </button>
            <button
              onClick={() => setTopTab('user')}
              className={`px-9 py-1.5 rounded-md text-xs transition-all cursor-pointer ${topTab === 'user'
                  ? 'lg-glass-pill-active text-white font-semibold'
                  : 'text-white/60 hover:text-white'
                }`}
            >
              User
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left Category Sidebar */}
          <aside className="w-56 shrink-0 bg-black/35 border-r border-white/[0.08] p-3 flex flex-col gap-3 overflow-hidden">
            <div className="relative shrink-0">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-white/45" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search"
                className="w-full studio-input rounded-lg px-3 pl-9 py-1.5 text-xs text-zinc-200"
              />
            </div>

            <div className="flex-1 overflow-y-auto pr-0.5 space-y-0.5">
              {topTab === 'system' ? (
                <>
                  {filteredSysSections.map((item, idx) => (
                    <div key={item.id}>
                      {idx === 3 && !search.trim() && (
                        <div className="my-1.5 border-t border-white/[0.08]" />
                      )}
                      <button
                        onClick={() => setSysSection(item.id)}
                        className={`w-full text-right px-3.5 py-2 rounded-lg transition-all cursor-pointer ${
                          sysSection === item.id
                            ? 'lg-glass-pill-active text-white font-semibold border-r-2 !border-r-[#F04B5B]'
                            : 'text-white/60 hover:text-white hover:bg-white/[0.06]'
                        }`}
                      >
                        {item.label}
                      </button>
                    </div>
                  ))}
                  {filteredSysSections.length === 0 && (
                    <div className="px-3 py-4 text-center text-[11px] text-zinc-500">
                      No matching System categories
                    </div>
                  )}
                </>
              ) : (
                <>
                  {filteredUserSections.map((item, idx) => (
                    <div key={item.id}>
                      {idx === 10 && !search.trim() && (
                        <div className="my-1.5 border-t border-white/[0.08]" />
                      )}
                      <button
                        onClick={() => setUserSection(item.id)}
                        className={`w-full text-right px-3.5 py-2 rounded-lg transition-all cursor-pointer ${
                          userSection === item.id
                            ? 'lg-glass-pill-active text-white font-semibold border-r-2 !border-r-[#F04B5B]'
                            : 'text-white/60 hover:text-white hover:bg-white/[0.06]'
                        }`}
                      >
                        {item.label}
                      </button>
                    </div>
                  ))}
                  {filteredUserSections.length === 0 && (
                    <div className="px-3 py-4 text-center text-[11px] text-zinc-500">
                      No matching User categories
                    </div>
                  )}
                </>
              )}
            </div>
          </aside>

          {/* Right Panel Content */}
          <section className="flex-1 overflow-y-auto p-5 bg-white/[0.015] space-y-4">
            {topTab === 'system' && sysSection !== 'engines' && sysSection !== 'agents' && sysSection !== 'cloud' && (
              <SystemPrefsSections
                section={sysSection}
                gpuName={gpuName}
                cpuCores={cpuCores}
                deviceMem={deviceMem}
                onJumpToCloud={() => setSysSection('cloud')}
              />
            )}

            {topTab === 'system' && sysSection === 'engines' && (
              <div className="space-y-3">
                <div className="p-4 rounded border border-[#292929] bg-[#1C1C1C] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-zinc-100">
                        Local Bridge Server (Free Open-Source Hardware Engines)
                      </div>
                      <p className="text-zinc-400 mt-0.5 text-[11px]">
                        Run <code className="text-cyan-300 bg-[#171717] px-1.5 py-0.5 rounded">npm.cmd run bridge</code> to connect Ollama, ComfyUI, Upscayl-NCNN Vulkan, Local Audio & FFmpeg.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {health && !health.online && (
                        <button
                          onClick={() => setSysSection('local_setup')}
                          className="px-3 py-1.5 rounded-full border border-white/15 bg-black/35 hover:bg-white/10 text-zinc-200 text-[11px] cursor-pointer"
                        >
                          Open Local Setup
                        </button>
                      )}
                      <button
                        onClick={handleTestBridge}
                        disabled={checking}
                        className="btn-studio btn-ai btn-pill px-3.5 py-1.5 text-[11px]"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
                        Test Connection
                      </button>
                    </div>
                  </div>

                  {health && (
                    <div className="flex flex-wrap gap-1.5">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] ${health.online ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}`}>
                        {health.online ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                        Bridge {health.online ? 'Online' : 'Offline'}
                      </span>
                      {health.services &&
                        Object.entries(health.services).map(([name, ok]) => (
                          <span
                            key={name}
                            className={`px-2 py-0.5 rounded-full uppercase text-[10px] ${ok ? 'bg-emerald-500/15 text-emerald-300' : 'bg-[#171717] text-zinc-500'
                              }`}
                          >
                            {name}: {ok ? 'OK' : 'OFF'}
                          </span>
                        ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <label className="space-y-1">
                      <span className="text-zinc-400">Local Bridge URL</span>
                      <input value={engineSettings.localBridgeUrl} onChange={(e) => updateEngineSettings({ localBridgeUrl: e.target.value })} className="w-full studio-input rounded px-2.5 py-1.5 text-zinc-100" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-400">Ollama URL (LLM)</span>
                      <input value={engineSettings.ollamaUrl} onChange={(e) => updateEngineSettings({ ollamaUrl: e.target.value })} className="w-full studio-input rounded px-2.5 py-1.5 text-zinc-100" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-400">Ollama Model</span>
                      <input value={engineSettings.ollamaModel} onChange={(e) => updateEngineSettings({ ollamaModel: e.target.value })} className="w-full studio-input rounded px-2.5 py-1.5 text-zinc-100" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-400">ComfyUI URL (Flux / Wan 2.2 / LTX)</span>
                      <input value={engineSettings.comfyUiUrl} onChange={(e) => updateEngineSettings({ comfyUiUrl: e.target.value })} className="w-full studio-input rounded px-2.5 py-1.5 text-zinc-100" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-400">Local Audio URL (Kokoro / ACE-Step)</span>
                      <input value={engineSettings.localAudioUrl} onChange={(e) => updateEngineSettings({ localAudioUrl: e.target.value })} className="w-full studio-input rounded px-2.5 py-1.5 text-zinc-100" />
                    </label>
                  </div>
                </div>

                {/* Upscayl-NCNN Vulkan Upscaler (github.com/upscayl) */}
                <div className="p-4 rounded-xl border border-white/[0.08] bg-white/[0.02] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-zinc-100">
                        Upscayl-NCNN AI Image Upscaler (Vulkan)
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        Auto-detects Upscayl Desktop / upscayl-bin. Falls back to crisp browser upscaling if local Vulkan binary is offline.
                      </p>
                    </div>
                    <a
                      href="https://github.com/upscayl"
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] text-[#F04B5B] hover:underline"
                    >
                      github.com/upscayl ↗
                    </a>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
                    <label className="space-y-1">
                      <span className="text-zinc-400">Upscayl Model (-n)</span>
                      <select
                        value={engineSettings.upscaylModel}
                        onChange={(e) => updateEngineSettings({ upscaylModel: e.target.value })}
                        className="w-full studio-input rounded-lg px-2.5 py-1.5 text-zinc-100"
                      >
                        {UPSCAYL_MODELS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label} ({m.id})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-400">Scale Factor (-s) &amp; Format (-f)</span>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={engineSettings.upscaylScale ?? 4}
                          onChange={(e) =>
                            updateEngineSettings({
                              upscaylScale: Number(e.target.value) as 2 | 3 | 4,
                            })
                          }
                          className="studio-input rounded-lg px-2.5 py-1.5 text-zinc-100 font-mono"
                        >
                          <option value={2}>2x Scale</option>
                          <option value={3}>3x Scale</option>
                          <option value={4}>4x Scale</option>
                        </select>
                        <select
                          value={engineSettings.upscaylFormat ?? 'png'}
                          onChange={(e) =>
                            updateEngineSettings({
                              upscaylFormat: e.target.value as 'png' | 'jpg' | 'webp',
                            })
                          }
                          className="studio-input rounded-lg px-2.5 py-1.5 text-zinc-100 uppercase font-mono"
                        >
                          <option value="png">PNG</option>
                          <option value="webp">WEBP</option>
                          <option value="jpg">JPG</option>
                        </select>
                      </div>
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-400">Upscayl Binary Path (upscayl-bin)</span>
                      <input
                        value={engineSettings.upscaylBinaryPath}
                        onChange={(e) =>
                          updateEngineSettings({ upscaylBinaryPath: e.target.value })
                        }
                        placeholder="upscayl-bin (auto-detected)"
                        className="w-full studio-input rounded-lg px-2.5 py-1.5 text-zinc-100 font-mono"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-400">Custom Models Folder (-m, optional)</span>
                      <input
                        value={engineSettings.upscaylModelsPath ?? ''}
                        onChange={(e) =>
                          updateEngineSettings({ upscaylModelsPath: e.target.value })
                        }
                        placeholder="Auto-detect Upscayl resources/models"
                        className="w-full studio-input rounded-lg px-2.5 py-1.5 text-zinc-100 font-mono"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-400">Tile Size (-t, VRAM safety)</span>
                      <select
                        value={engineSettings.upscaylTileSize ?? 0}
                        onChange={(e) =>
                          updateEngineSettings({ upscaylTileSize: Number(e.target.value) })
                        }
                        className="w-full studio-input rounded-lg px-2.5 py-1.5 text-zinc-100 font-mono"
                      >
                        <option value={0}>0 — Auto (Recommended)</option>
                        <option value={400}>400 — High VRAM (8GB+)</option>
                        <option value={256}>256 — Balanced (6GB)</option>
                        <option value={128}>128 — Low VRAM (4GB)</option>
                        <option value={64}>64 — Safe Mode</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-400">GPU ID (-g) &amp; TTA Quality (-x)</span>
                      <div className="flex items-center gap-2">
                        <input
                          value={engineSettings.upscaylGpuId ?? 'auto'}
                          onChange={(e) =>
                            updateEngineSettings({ upscaylGpuId: e.target.value })
                          }
                          placeholder="auto or 0"
                          className="w-24 studio-input rounded-lg px-2.5 py-1.5 text-zinc-100 font-mono"
                        />
                        <label className="flex items-center gap-2 text-zinc-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(engineSettings.upscaylTta)}
                            onChange={(e) =>
                              updateEngineSettings({ upscaylTta: e.target.checked })
                            }
                            className="resolve-check"
                          />
                          Enable TTA (-x)
                        </label>
                      </div>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {topTab === 'system' && sysSection === 'local_setup' && <LocalSetupPanel />}

            {topTab === 'system' && sysSection === 'agents' && (
              <div className="space-y-4">
                {/* Global Agent Power Tier */}
                <div className="p-4 rounded border border-[#292929] bg-[#1C1C1C] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-zinc-100">
                        Global Studio Agent Power Level
                      </div>
                      <p className="text-zinc-400 text-[11px] mt-0.5">
                        Small/regular tasks automatically use lightweight fast agents; heavy creative tasks scale up based on your chosen power tier.
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        {
                          id: 'eco',
                          title: 'Eco · Fast',
                          desc: 'Lightweight models for maximum speed & quota savings',
                        },
                        {
                          id: 'balanced',
                          title: 'Balanced · Auto',
                          desc: 'Smart mix: small agents for quick edits, strong agents for story/board',
                        },
                        {
                          id: 'ultra',
                          title: 'Ultra · Max Power',
                          desc: 'Flagship 550B & VL models for heavy full-production quality',
                        },
                      ] as const
                    ).map((lvl) => {
                      const active = (engineSettings.agentPowerTier ?? 'balanced') === lvl.id;
                      return (
                        <button
                          key={lvl.id}
                          onClick={() => updateEngineSettings({ agentPowerTier: lvl.id })}
                          className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${active
                              ? 'border-[#F04B5B]/75 bg-[#F04B5B]/15 text-white shadow-[0_6px_18px_-8px_rgba(239,68,68,0.65)]'
                              : 'border-white/10 bg-black/35 text-zinc-300 hover:border-white/25'
                            }`}
                        >
                          <div className="font-semibold text-[12px]">{lvl.title}</div>
                          <div className="text-[10px] text-zinc-400 mt-0.5 leading-snug">
                            {lvl.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {agentTestResult && (
                    <div
                      className={`p-2.5 rounded border text-[11px] select-text ${
                        agentTestResult.includes('failed') || agentTestResult.includes('aborted')
                          ? 'bg-amber-950/30 border-amber-500/35 text-amber-200'
                          : agentTestResult.includes('All AI agents ready') || agentTestResult.includes('passed')
                            ? 'bg-emerald-950/30 border-emerald-500/35 text-emerald-200'
                            : 'bg-[#171717] border-[#292929] text-sky-300'
                      }`}
                    >
                      {agentTestResult}
                    </div>
                  )}
                </div>

                {/* Specialized Studio Agents & Skills */}
                <div className="p-4 rounded border border-[#292929] bg-[#1C1C1C] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-zinc-100">
                        Specialist Agents ({STUDIO_AGENTS.length}) · Skill Registry ({STUDIO_SKILLS.length})
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={handleRunAllAgents}
                        disabled={testingAllAgents || testingAgentId !== null}
                        className="text-[10px] px-2.5 py-0.5 rounded-full bg-white/[0.08] border border-white/15 text-white hover:bg-white/[0.15] disabled:opacity-40 cursor-pointer"
                      >
                        {testingAllAgents ? 'Checking Agents...' : 'Test All Agents'}
                      </button>
                      <button
                        onClick={() => setShowSkillRegistry((v) => !v)}
                        className="text-[10px] text-emerald-400 hover:underline cursor-pointer"
                      >
                        {showSkillRegistry ? 'Hide Skills' : `Browse ${STUDIO_SKILLS.length} Skills`}
                      </button>
                      <button
                        onClick={() => updateEngineSettings({ agentPowerOverrides: {} })}
                        className="text-[10px] text-sky-400 hover:underline cursor-pointer"
                      >
                        Reset Overrides
                      </button>
                    </div>
                  </div>

                  {showSkillRegistry && (
                    <div className="p-2.5 rounded-2xl bg-black/40 border border-white/10 max-h-52 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {STUDIO_SKILLS.map((sk) => (
                        <div key={sk.id} className="px-2.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 flex flex-col justify-between gap-1">
                          <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                            <span className="text-sky-300 truncate">{sk.id}</span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-zinc-500 uppercase">{sk.outputFormat}</span>
                              <button
                                onClick={() => handleTestSkill(sk.id)}
                                disabled={testingSkillId !== null || testingAllAgents}
                                className="px-2 py-0.5 rounded-full bg-white/[0.08] hover:bg-white/[0.18] text-white text-[9px] disabled:opacity-40 cursor-pointer"
                              >
                                {testingSkillId === sk.id ? '...' : 'Run'}
                              </button>
                            </div>
                          </div>
                          <p className="text-[10px] text-zinc-400 truncate">{sk.description}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                    {STUDIO_AGENTS.map((ag) => {
                      const effectiveTier = resolveAgentPowerTier(ag.id, engineSettings);
                      const overrideVal = engineSettings.agentPowerOverrides?.[ag.id] ?? 'auto';
                      const activeModel = ag.tierModels[effectiveTier]?.[0] ?? 'openrouter/free';
                      const isDisabled = engineSettings.disabledAgents?.includes(ag.id) ?? false;
                      return (
                        <div
                          key={ag.id}
                          className={`p-3 rounded bg-[#171717] border border-[#292929] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${isDisabled ? 'opacity-50' : ''
                            }`}
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-zinc-100">{ag.name}</span>
                              <span
                                className={`text-[9px] uppercase font-mono px-1.5 py-0.5 rounded border ${ag.sizeClass === 'heavy'
                                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                                    : ag.sizeClass === 'medium'
                                      ? 'border-sky-500/40 bg-sky-500/10 text-sky-300'
                                      : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                                  }`}
                              >
                                {ag.sizeClass}
                              </span>
                              <span className="text-[10px] font-mono text-zinc-400 truncate max-w-[230px]">
                                {activeModel}
                              </span>
                            </div>
                            <p className="text-[11px] text-zinc-400">{ag.role}</p>
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {ag.skills.map((sk) => (
                                <span
                                  key={sk}
                                  className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#222222] border border-[#323232] text-zinc-300"
                                >
                                  {sk}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              onClick={() => toggleAgentEnabled(ag.id, isDisabled)}
                              className={`h-7 px-2 rounded border text-[10px] font-mono cursor-pointer ${isDisabled
                                  ? 'bg-[#222222] border-[#292929] text-zinc-400'
                                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                                }`}
                            >
                              {isDisabled ? 'Off' : 'On'}
                            </button>
                            <select
                              value={overrideVal}
                              onChange={(e) => setAgentOverride(ag.id, e.target.value)}
                              className="h-7 px-2 rounded bg-[#222222] border border-[#292929] text-[11px] text-zinc-100"
                            >
                              <option value="auto">Auto ({engineSettings.agentPowerTier ?? 'balanced'})</option>
                              <option value="eco">Small (Fast)</option>
                              <option value="balanced">Medium</option>
                              <option value="ultra">Heavy (Max)</option>
                            </select>
                            <button
                              onClick={() => handleTestAgent(ag.id)}
                              disabled={testingAgentId !== null || isDisabled}
                              className="h-7 px-2.5 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[11px] text-zinc-100 disabled:opacity-40 cursor-pointer"
                            >
                              {testingAgentId === ag.id ? 'Testing...' : 'Test'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Custom Specialist Agents (Master Problem Solver Safe Templates) */}
                {(project.customAgents?.length || project.problemSolverLogs?.length) ? (
                  <div className="p-4 rounded border border-[#292929] bg-[#1C1C1C] space-y-2.5">
                    <span className="font-semibold text-zinc-100 block">
                      Master Problem Solver · Custom Specialists ({project.customAgents?.length ?? 0}) &amp; Recovery Logs ({project.problemSolverLogs?.length ?? 0})
                    </span>
                    {project.customAgents?.map((ca) => (
                      <div key={ca.id} className="p-2.5 rounded bg-[#171717] border border-[#292929] flex items-center justify-between gap-2 text-[11px]">
                        <div className="min-w-0">
                          <div className="font-medium text-amber-200 truncate">{ca.name}</div>
                          <div className="text-[10px] text-zinc-400 truncate">{ca.description}</div>
                        </div>
                        <button
                          onClick={() => removeCustomAgent(ca.id)}
                          className="h-6 px-2 rounded bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[10px] shrink-0 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                    {project.problemSolverLogs?.slice(0, 4).map((ps) => (
                      <div key={ps.id} className="p-2 rounded bg-[#171717] border border-[#222222] text-[10px] space-y-0.5">
                        <div className="text-amber-300 font-medium">{ps.issueSummary}</div>
                        <div className="text-zinc-400">Cause: {ps.rootCause}</div>
                        <div className="text-emerald-300">Fix: {ps.resolution}</div>
                      </div>
                    ))}
                  </div>
                ) : null}

                {/* Live Agent Activity Log */}
                <div className="p-4 rounded border border-[#292929] bg-[#1C1C1C] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-zinc-100">
                      Recent Agent Executions ({agentRunLogs.length})
                    </span>
                    {agentRunLogs.length > 0 && (
                      <button
                        onClick={clearAgentLogs}
                        className="text-[10px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                      >
                        Clear Log
                      </button>
                    )}
                  </div>
                  {agentRunLogs.length === 0 ? (
                    <p className="text-[11px] text-zinc-500">
                      No agent runs yet. Generate a brief, script, storyboard, or click Test above.
                    </p>
                  ) : (
                    <div className="space-y-1 max-h-36 overflow-y-auto">
                      {agentRunLogs.slice(0, 10).map((log) => (
                        <div
                          key={log.id}
                          className="px-2.5 py-1.5 rounded bg-[#171717] border border-[#222222] flex items-center justify-between gap-2 text-[10px] font-mono"
                        >
                          <span className="text-zinc-200 truncate">
                            {log.agentName} · <span className="text-zinc-400">{log.skill}</span>
                            {log.model ? <span className="text-zinc-500"> · {log.model}</span> : null}
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            {log.reasoningTokens ? (
                              <span className="text-sky-300">{log.reasoningTokens}r</span>
                            ) : null}
                            <span className="text-zinc-400 uppercase">{log.tier}</span>
                            {log.durationMs && (
                              <span className="text-zinc-500">{log.durationMs}ms</span>
                            )}
                            <span
                              className={
                                log.status === 'completed'
                                  ? 'text-emerald-400'
                                  : log.status === 'failed'
                                    ? 'text-rose-400'
                                    : 'text-sky-400'
                              }
                            >
                              {log.status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {topTab === 'system' && sysSection === 'cloud' && (
              <div className="space-y-4">
                {/* OpenRouter Free Models & Smart Task Routing */}
                <div className="p-4 rounded border border-[#292929] bg-[#1C1C1C] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-zinc-100 flex items-center gap-2">
                        <span>OpenRouter (@openrouter/sdk) — Free Models &amp; Task Routing</span>
                        {(resolvedOr.source === 'server' || orStatus?.source === 'server') && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">
                            Server Key Active (.env.local / Vercel)
                          </span>
                        )}
                      </div>
                      <p className="text-zinc-400 text-[11px] mt-0.5">
                        Automatically routes each studio task to its best free OpenRouter model with instant failover.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={handleTestOpenRouter}
                        disabled={orTesting}
                        className="btn-studio btn-ai btn-pill px-3 py-1 text-[11px]"
                      >
                        <RefreshCw className={`w-3 h-3 ${orTesting ? 'animate-spin' : ''}`} />
                        Test Key
                      </button>
                      <button
                        onClick={handleSyncFreeModels}
                        disabled={orSyncing}
                        className="btn-studio btn-secondary btn-pill px-3 py-1 text-[11px]"
                      >
                        <RefreshCw className={`w-3 h-3 ${orSyncing ? 'animate-spin' : ''}`} />
                        Sync Free ({freeModels.length})
                      </button>
                    </div>
                  </div>

                  {orStatus && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full ${orStatus.ok
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-rose-500/20 text-rose-300'
                          }`}
                      >
                        {orStatus.ok ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <XCircle className="w-3 h-3" />
                        )}
                        {orStatus.ok
                          ? `Connected (${orStatus.label ?? 'OpenRouter'})`
                          : orStatus.error}
                      </span>
                      {orStatus.ok && typeof orStatus.remainingDaily === 'number' && (
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] ${
                            orStatus.rateLimited
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-400/35'
                              : 'bg-[#171717] text-zinc-300'
                          }`}
                        >
                          Free Quota: {orStatus.remainingDaily}/{orStatus.dailyLimit} left today
                          {orStatus.rateLimited ? ' · Auto-Fallback Active' : ''}
                        </span>
                      )}
                    </div>
                  )}

                  <label className="block space-y-1">
                    <span className="text-zinc-400">
                      OpenRouter Session Key{' '}
                      {resolvedOr.source === 'server'
                        ? '(Server key active via /api/ai — session override only, never saved to localStorage)'
                        : '(Session-only in memory — use .env.local for server persistence)'}
                    </span>
                    <input
                      type="password"
                      value={engineSettings.openrouterApiKey ?? ''}
                      onChange={(e) => updateEngineSettings({ openrouterApiKey: e.target.value })}
                      placeholder={
                        resolvedOr.source === 'server'
                          ? 'Server-managed proxy active (/api/ai/chat)'
                          : 'sk-or-v1-... (session override)'
                      }
                      className="w-full studio-input rounded px-2.5 py-1.5 text-zinc-100 font-mono"
                    />
                  </label>

                  {/* Task-to-Model Smart Routing */}
                  <div className="pt-2 border-t border-[#222222] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-zinc-200">
                        Best Free Model per Studio Task
                      </span>
                      <button
                        onClick={() =>
                          updateEngineSettings({
                            openrouterTaskModels: { ...DEFAULT_OPENROUTER_TASK_MODELS },
                          })
                        }
                        className="text-[10px] text-sky-400 hover:underline cursor-pointer"
                      >
                        Reset to Recommended
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {TASK_ROUTING_META.map((task) => {
                        const selectedId =
                          engineSettings.openrouterTaskModels?.[task.key] ||
                          DEFAULT_OPENROUTER_TASK_MODELS[task.key];
                        return (
                          <label key={task.key} className="space-y-1 block">
                            <span className="text-zinc-200 font-medium block">{task.label}</span>
                            <span className="text-zinc-500 text-[10px] block">{task.desc}</span>
                            <select
                              value={selectedId}
                              onChange={(e) => updateTaskModel(task.key, e.target.value)}
                              className="w-full studio-input rounded px-2 py-1.5 text-[11px] text-zinc-100"
                            >
                              {freeModels.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.name} ({m.contextK}K)
                                </option>
                              ))}
                            </select>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Other Optional Cloud Keys */}
                <div className="p-4 rounded border border-[#292929] bg-[#1C1C1C] space-y-3">
                  <div className="font-semibold text-zinc-100">Additional Optional Free-Tier Keys</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="space-y-1">
                      <span className="text-zinc-400">Gemini API Key</span>
                      <input type="password" value={engineSettings.geminiApiKey} onChange={(e) => updateEngineSettings({ geminiApiKey: e.target.value })} placeholder="Optional" className="w-full studio-input rounded px-2.5 py-1.5 text-zinc-100" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-400">Groq API Key</span>
                      <input type="password" value={engineSettings.groqApiKey} onChange={(e) => updateEngineSettings({ groqApiKey: e.target.value })} placeholder="Optional" className="w-full studio-input rounded px-2.5 py-1.5 text-zinc-100" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-400">Hugging Face Token</span>
                      <input type="password" value={engineSettings.huggingfaceToken} onChange={(e) => updateEngineSettings({ huggingfaceToken: e.target.value })} placeholder="Optional" className="w-full studio-input rounded px-2.5 py-1.5 text-zinc-100" />
                    </label>
                  </div>
                </div>
              </div>
            )}

            {topTab === 'user' && (
              <UserPrefsSections
                section={userSection}
                search={search}
                shortcutPage={shortcutPage}
                onChangeShortcutPage={setShortcutPage}
              />
            )}
          </section>
        </div>

        {/* Bottom Footer (Cancel + Iconic Resolve 21 Coral-Outlined Save) */}
        <footer className="h-12 bg-[#1C1C1C] border-t border-[#292929] px-4 flex items-center justify-end gap-2.5 shrink-0">
          <button
            onClick={handleCancel}
            className="btn-studio btn-secondary btn-pill px-6 py-1.5 text-xs"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="btn-studio btn-resolve-save px-7 py-1.5 text-xs"
          >
            Save
          </button>
        </footer>
      </div>
    </div>
  );
}
