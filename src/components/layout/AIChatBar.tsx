import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Loader2,
  MessageSquareText,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { AI_CONTROL_GROUPS, runStudioAICommand } from '../../services/aiStudioActions';
import { OPENROUTER_FREE_MODELS } from '../../data/openrouterModels';

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onresult: ((e: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null;
  start: () => void;
}

const FEATURED_AI_MODELS = OPENROUTER_FREE_MODELS.filter((m) =>
  [
    'nvidia/nemotron-3-ultra-550b-a55b:free',
    'google/gemma-4-31b-it:free',
    'nvidia/nemotron-3.5-super-vl:free',
    'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
    'openrouter/free',
  ].includes(m.id)
);

export function AIChatBar({
  drawerOpen,
  onToggleDrawer,
}: {
  drawerOpen: boolean;
  onToggleDrawer: () => void;
}) {
  const {
    activePage,
    project,
    engineSettings,
    updateEngineSettings,
    aiControlStatus,
    clearAiControlStatus,
    undo,
    past,
  } = useStudioStore();

  const [input, setInput] = useState('');
  const [selectedQuickCmd, setSelectedQuickCmd] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [copied, setCopied] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);

  const isBusy = busy || aiControlStatus.busy;

  const activeModelId =
    engineSettings.openrouterTaskModels?.chat || 'nvidia/nemotron-3-ultra-550b-a55b:free';
  const activeModelName =
    FEATURED_AI_MODELS.find((m) => m.id === activeModelId)?.name.replace(' (Free)', '') ||
    'Nemotron 3 Ultra 550B';

  const latestAssistantMsg = [...project.chatHistory]
    .reverse()
    .find((m) => m.role === 'assistant');

  const displayReply =
    aiControlStatus.lastSummary || latestAssistantMsg?.content || '';

  const steps = aiControlStatus.steps ?? [];
  const doneStepsCount = steps.filter((s) => s.status === 'done').length;
  const pct = isBusy
    ? Math.max(12, Math.min(96, aiControlStatus.progressPercent ?? 30))
    : displayReply
      ? 100
      : 0;

  const submit = async (override?: string) => {
    const text = (override ?? input).trim();
    if (!text || isBusy) return;
    if (!override) setInput('');
    setBusy(true);
    try {
      await runStudioAICommand(text);
    } finally {
      setBusy(false);
    }
  };

  const handleVoiceDictate = () => {
    const SpeechRec =
      (
        window as unknown as {
          SpeechRecognition?: new () => SpeechRecognitionLike;
          webkitSpeechRecognition?: new () => SpeechRecognitionLike;
        }
      ).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike })
        .webkitSpeechRecognition;

    if (!SpeechRec) {
      useStudioStore.getState().setAiControlStatus({
        busy: false,
        lastSummary: 'Voice dictation requires Chrome/Edge. Use Quick Actions or type directly.',
        executedActions: [],
        progressPercent: 0,
        steps: [],
        canUndo: false,
      });
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript;
      if (transcript) {
        setInput(transcript);
        void submit(transcript);
      }
    };
    rec.start();
  };

  const handleCopyReply = () => {
    if (!displayReply || !navigator.clipboard) return;
    navigator.clipboard.writeText(displayReply).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const showFloatingSteps = isBusy || (detailsOpen && Boolean(displayReply));

  return (
    <div className="relative shrink-0 lg-glass-soft border-t border-white/[0.08] px-3 py-1.5 space-y-1.5 select-none">
      {/* Compact Live Step-by-Step Progress Strip (auto-shows during run or when Details is expanded) */}
      {showFloatingSteps && (
        <div
          className={`rounded-lg border px-3 py-2 space-y-1.5 text-[11px] transition-all ${
            isBusy
              ? 'bg-[#171214]/95 border-[#F04B5B]/40'
              : 'bg-[#141418]/95 border-white/[0.1]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              {steps.map((step, idx) => (
                <span
                  key={step.id}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] ${
                    step.status === 'done'
                      ? 'bg-[#22C55E]/12 border-[#22C55E]/35 text-emerald-200'
                      : step.status === 'running'
                        ? 'bg-[#F04B5B]/15 border-[#F04B5B]/45 text-white font-medium'
                        : step.status === 'error'
                          ? 'bg-rose-500/15 border-rose-400/40 text-rose-200'
                          : 'bg-white/[0.03] border-white/[0.07] text-zinc-400'
                  }`}
                >
                  {step.status === 'done' ? (
                    <Check className="w-2.5 h-2.5 text-[#22C55E]" />
                  ) : step.status === 'running' ? (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#F04B5B] animate-pulse" />
                  ) : (
                    <span className="font-mono text-zinc-500">{idx + 1}.</span>
                  )}
                  <span className="truncate max-w-[160px]">{step.label}</span>
                </span>
              ))}
            </div>
            {!isBusy && (
              <button
                type="button"
                onClick={() => setDetailsOpen(false)}
                className="text-[10px] text-zinc-400 hover:text-white cursor-pointer"
              >
                Hide Steps
              </button>
            )}
          </div>

          {!isBusy && displayReply && (
            <p className="text-zinc-200 text-[11.5px] leading-snug whitespace-pre-wrap break-words max-h-20 overflow-y-auto">
              {displayReply}
            </p>
          )}
        </div>
      )}

      {/* Split Command Row: Controls + Compact Input (Section 1) | Dedicated Progress & Result Zone (Section 2) */}
      <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 min-w-0">
        {/* Compact Flagship Model Selector */}
        <div className="hidden xl:flex items-center gap-1.5 px-2 h-9 rounded-lg bg-white/[0.05] border border-white/[0.1] shrink-0">
          <Sparkles className="w-3.5 h-3.5 text-[#F04B5B] shrink-0" />
          <select
            aria-label="AI Model"
            value={activeModelId}
            onChange={(e) =>
              updateEngineSettings({
                openrouterTaskModels: {
                  ...engineSettings.openrouterTaskModels,
                  chat: e.target.value,
                  story: e.target.value,
                },
              })
            }
            className="bg-transparent text-[11px] font-medium text-zinc-100 focus:outline-none cursor-pointer max-w-[138px]"
          >
            {FEATURED_AI_MODELS.map((m) => (
              <option key={m.id} value={m.id} className="bg-[#141417] text-zinc-100">
                {m.name.replace(' (Free)', '')}
              </option>
            ))}
          </select>
        </div>

        {/* Compact Quick Actions Dropdown */}
        <select
          aria-label="Quick AI Action"
          value={selectedQuickCmd}
          disabled={isBusy}
          onChange={(e) => {
            const cmd = e.target.value;
            setSelectedQuickCmd('');
            if (cmd) void submit(cmd);
          }}
          className="h-9 px-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.1] text-[11px] font-medium text-zinc-200 cursor-pointer shrink-0 max-w-[132px]"
        >
          <option value="" className="bg-[#141417] text-zinc-200">
            Quick Actions
          </option>
          {AI_CONTROL_GROUPS.map((grp) => (
            <optgroup key={grp.group} label={grp.group} className="bg-[#141417] text-zinc-300">
              {grp.options.map((item) => (
                <option key={item.command} value={item.command} className="bg-[#141417] text-zinc-100">
                  {item.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>

        {/* SECTION 1: Compact Prompt Input + Run Button */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          className="w-full sm:w-[290px] lg:w-[320px] xl:w-[360px] shrink-0 flex items-center gap-1.5"
        >
          <div className="relative flex-1 min-w-0">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={isBusy}
              placeholder={`Ask ${activeModelName.split(' ')[0]} on ${activePage}...`}
              className="w-full h-9 studio-input rounded-lg pl-3 pr-8 text-[11.5px] text-white placeholder:text-zinc-500"
            />
            <button
              type="button"
              onClick={handleVoiceDictate}
              disabled={isBusy}
              title="Voice Command"
              className={`absolute right-1 top-1/2 -translate-y-1/2 w-7 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                listening
                  ? 'bg-[#F04B5B] text-white animate-pulse'
                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.08]'
              }`}
            >
              {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            </button>
          </div>

          <button
            type="submit"
            disabled={isBusy || !input.trim()}
            className="h-9 px-3 rounded-lg bg-[#F04B5B] hover:bg-[#e13c4d] disabled:opacity-45 text-white text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 shadow-lg shadow-[#F04B5B]/20 transition-colors"
          >
            {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>{isBusy ? 'Working' : 'Run'}</span>
          </button>
        </form>

        {/* SECTION 2: Dedicated Live Progress Bar & Simple Result Zone */}
        <div
          className={`flex-1 min-w-[240px] h-9 px-2.5 rounded-lg border flex items-center justify-between gap-2 overflow-hidden transition-colors ${
            isBusy
              ? 'bg-[#F04B5B]/10 border-[#F04B5B]/40'
              : displayReply
                ? 'bg-black/45 border-white/[0.12]'
                : 'bg-white/[0.03] border-white/[0.07]'
          }`}
        >
          {isBusy ? (
            <div className="flex-1 min-w-0 flex items-center gap-2.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F04B5B] shrink-0" />
              <span className="text-[10.5px] font-mono text-amber-200 shrink-0">
                {steps.length > 0 ? `Step ${Math.min(steps.length, doneStepsCount + 1)}/${steps.length}` : 'Working'}
              </span>
              <span className="text-[11px] text-white truncate flex-1 min-w-0">
                {aiControlStatus.currentStep || aiControlStatus.activeTask || 'Executing task...'}
              </span>
              <div className="w-24 sm:w-32 h-1.5 rounded-full bg-white/10 overflow-hidden shrink-0">
                <div
                  className="h-full bg-gradient-to-r from-[#F04B5B] via-amber-400 to-[#22C55E] transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="text-[10px] font-mono text-zinc-300 shrink-0">{pct}%</span>
            </div>
          ) : displayReply ? (
            <>
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#22C55E] shrink-0" />
                <span
                  className="text-[11px] text-zinc-100 truncate cursor-pointer hover:text-white"
                  onClick={() => setDetailsOpen((v) => !v)}
                  title={displayReply}
                >
                  {displayReply}
                </span>
                {aiControlStatus.executedActions.length > 0 && (
                  <span className="hidden md:inline-flex px-1.5 py-0.5 rounded bg-[#22C55E]/15 border border-[#22C55E]/35 text-[9.5px] font-mono text-emerald-200 shrink-0">
                    ✓ {aiControlStatus.executedActions.length} live update{aiControlStatus.executedActions.length > 1 ? 's' : ''}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setDetailsOpen((v) => !v)}
                  className="h-6 px-1.5 rounded bg-white/[0.06] hover:bg-white/[0.12] text-[10px] text-zinc-200 inline-flex items-center gap-0.5 cursor-pointer"
                  title="Show step-by-step details"
                >
                  <span>Steps</span>
                  <ChevronDown className={`w-3 h-3 transition-transform ${detailsOpen ? 'rotate-180' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={handleCopyReply}
                  className="h-6 w-6 rounded bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 inline-flex items-center justify-center cursor-pointer"
                  title="Copy result"
                >
                  {copied ? <Check className="w-3 h-3 text-[#22C55E]" /> : <Copy className="w-3 h-3" />}
                </button>
                {aiControlStatus.canUndo && past.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      undo();
                      clearAiControlStatus();
                    }}
                    className="h-6 px-1.5 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 text-[10px] inline-flex items-center gap-0.5 cursor-pointer"
                    title="Undo AI change (Ctrl+Z)"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Undo</span>
                  </button>
                )}
                {aiControlStatus.lastSummary && (
                  <button
                    type="button"
                    onClick={() => {
                      setDetailsOpen(false);
                      clearAiControlStatus();
                    }}
                    aria-label="Clear AI result"
                    className="h-6 w-6 rounded bg-white/[0.05] hover:bg-white/[0.12] text-zinc-400 hover:text-white inline-flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between w-full text-[11px] text-zinc-400">
              <span className="truncate">AI Ready · Live progress &amp; real-time screen results appear here</span>
              <span className="hidden sm:inline font-mono text-[10px] text-zinc-500 shrink-0">
                {activeModelName}
              </span>
            </div>
          )}
        </div>

        {/* Toggle Full Copilot Chat Drawer */}
        <button
          type="button"
          onClick={onToggleDrawer}
          title={drawerOpen ? 'Hide AI Chat Drawer' : 'Open AI Chat Drawer'}
          className={`h-9 px-2.5 rounded-lg border inline-flex items-center gap-1 text-xs cursor-pointer shrink-0 transition-colors ${
            drawerOpen
              ? 'bg-[#F04B5B]/18 border-[#F04B5B]/45 text-white'
              : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.1] text-zinc-300 hover:text-white'
          }`}
        >
          <MessageSquareText className="w-4 h-4" />
          <ChevronUp className={`w-3.5 h-3.5 transition-transform ${drawerOpen ? 'rotate-180' : ''}`} />
        </button>
      </div>
    </div>
  );
}
