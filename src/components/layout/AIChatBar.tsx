import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronUp,
  Copy,
  Cpu,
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

const PROGRESS_STAGES = [
  'Analyzing task',
  'Running flagship AI',
  'Applying studio updates',
];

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
  const [progressStage, setProgressStage] = useState(0);
  const [copied, setCopied] = useState(false);

  const isBusy = busy || aiControlStatus.busy;

  useEffect(() => {
    if (!isBusy) {
      setProgressStage(0);
      return;
    }
    setProgressStage(0);
    const t1 = window.setTimeout(() => setProgressStage(1), 550);
    const t2 = window.setTimeout(() => setProgressStage(2), 1400);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [isBusy]);

  const activeModelId =
    engineSettings.openrouterTaskModels?.chat || 'nvidia/nemotron-3-ultra-550b-a55b:free';
  const activeModelName =
    FEATURED_AI_MODELS.find((m) => m.id === activeModelId)?.name.replace(' (Free)', '') ||
    'Nemotron 3 Ultra 550B';

  const latestAssistantMsg = [...project.chatHistory]
    .reverse()
    .find((m) => m.role === 'assistant');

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
        lastSummary: 'Voice dictation requires Chrome/Edge. Use the Actions menu or type directly.',
        executedActions: [],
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

  const displayReply =
    aiControlStatus.lastSummary || latestAssistantMsg?.content || '';
  const showResultPanel = Boolean(isBusy || aiControlStatus.lastSummary);

  const handleCopyReply = () => {
    if (!displayReply || !navigator.clipboard) return;
    navigator.clipboard.writeText(displayReply).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="relative shrink-0 lg-glass-soft border-t border-white/[0.08] px-3.5 py-2 space-y-2 select-none">
      {/* Creative Live Working Progress & Task Reply Card */}
      {showResultPanel && (
        <div
          className={`rounded-xl border p-3 space-y-2.5 text-xs transition-all shadow-xl ${
            isBusy
              ? 'bg-gradient-to-r from-[#F04B5B]/12 via-black/65 to-black/70 border-[#F04B5B]/45'
              : 'bg-black/60 border-white/[0.12]'
          }`}
        >
          {/* Top Row: Agent + Model + Status + Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {isBusy ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#F04B5B] shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" />
              )}
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white/[0.08] border border-white/12 text-[11px] font-semibold text-white">
                <Cpu className="w-3.5 h-3.5 text-[#F04B5B]" />
                {aiControlStatus.activeAgent || 'Studio AI Director'}
              </span>
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/[0.08] text-[10.5px] font-mono text-zinc-300">
                {activeModelName}
              </span>
              {aiControlStatus.lastCommand && (
                <span className="text-[11px] text-zinc-400 truncate max-w-[320px]">
                  Task: <span className="text-zinc-200">&ldquo;{aiControlStatus.lastCommand}&rdquo;</span>
                </span>
              )}
            </div>

            {!isBusy && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyReply}
                  className="h-7 px-2 rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[11px] text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                  title="Copy AI reply"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#22C55E]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
                {aiControlStatus.canUndo && past.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      undo();
                      clearAiControlStatus();
                    }}
                    className="h-7 px-2.5 rounded-md bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    title="Undo last AI change (Ctrl+Z)"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Undo</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onToggleDrawer}
                  className="h-7 px-2.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[11px] text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <MessageSquareText className="w-3.5 h-3.5" />
                  <span>Full Chat</span>
                </button>
                <button
                  type="button"
                  onClick={clearAiControlStatus}
                  aria-label="Dismiss AI reply"
                  className="w-7 h-7 rounded-md bg-white/[0.05] hover:bg-white/[0.12] flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Live Working Progress Bar & Stepper when Busy */}
          {isBusy ? (
            <div className="space-y-2">
              <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#F04B5B] via-amber-400 to-[#22C55E] transition-all duration-500"
                  style={{ width: `${Math.min(92, (progressStage + 1) * 30)}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-3">
                  {PROGRESS_STAGES.map((label, idx) => (
                    <span
                      key={label}
                      className={`inline-flex items-center gap-1.5 ${
                        idx <= progressStage ? 'text-white font-medium' : 'text-zinc-500'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          idx < progressStage
                            ? 'bg-[#22C55E]'
                            : idx === progressStage
                              ? 'bg-[#F04B5B] animate-pulse'
                              : 'bg-zinc-600'
                        }`}
                      />
                      {label}
                    </span>
                  ))}
                </div>
                <span className="text-zinc-300 truncate max-w-[360px]">
                  {aiControlStatus.currentStep || aiControlStatus.activeTask}
                </span>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-zinc-100 text-[12px] leading-relaxed whitespace-pre-wrap break-words max-h-28 overflow-y-auto pr-1">
                {displayReply}
              </p>
              {aiControlStatus.executedActions.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/[0.06]">
                  {aiControlStatus.executedActions.map((act, idx) => (
                    <span
                      key={`${act}_${idx}`}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#22C55E]/14 border border-[#22C55E]/35 text-[10.5px] font-medium text-emerald-200"
                    >
                      ✓ {act}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Sleek Single-Row Studio AI Command Bar */}
      <div className="flex items-center gap-2 min-w-0">
        {/* Compact Flagship Model Selector */}
        <div className="hidden md:flex items-center gap-1.5 px-2.5 h-9 rounded-lg bg-white/[0.05] border border-white/[0.1] shrink-0">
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
            className="bg-transparent text-[11.5px] font-medium text-zinc-100 focus:outline-none cursor-pointer max-w-[165px]"
          >
            {FEATURED_AI_MODELS.map((m) => (
              <option key={m.id} value={m.id} className="bg-[#141417] text-zinc-100">
                {m.name.replace(' (Free)', '')}
              </option>
            ))}
          </select>
        </div>

        {/* Compact Click-First Actions Dropdown */}
        <select
          aria-label="Quick AI Action"
          value={selectedQuickCmd}
          disabled={isBusy}
          onChange={(e) => {
            const cmd = e.target.value;
            setSelectedQuickCmd('');
            if (cmd) void submit(cmd);
          }}
          className="h-9 px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.1] text-[11.5px] font-medium text-zinc-200 cursor-pointer shrink-0 max-w-[155px]"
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

        {/* Clean Main Prompt Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          className="flex-1 min-w-0 flex items-center gap-1.5"
        >
          <div className="relative flex-1 min-w-0">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={isBusy}
              placeholder={`Ask ${activeModelName} to create, edit, or control ${activePage}...`}
              className="w-full h-9 studio-input rounded-lg pl-3.5 pr-9 text-xs text-white placeholder:text-zinc-500"
            />
            <button
              type="button"
              onClick={handleVoiceDictate}
              disabled={isBusy}
              title="Voice Command"
              className={`absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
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
            className="h-9 px-4 rounded-lg bg-[#F04B5B] hover:bg-[#e13c4d] disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 shadow-lg shadow-[#F04B5B]/20 transition-colors"
          >
            {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>{isBusy ? 'Working' : 'Run'}</span>
          </button>
        </form>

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
