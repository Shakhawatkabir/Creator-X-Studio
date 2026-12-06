import { useState } from 'react';
import {
  CheckCircle2,
  ChevronUp,
  Cpu,
  Loader2,
  MessageSquareText,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import {
  AI_CONTROL_GROUPS,
  PAGE_AI_CHIPS,
  runStudioAICommand,
} from '../../services/aiStudioActions';

export function AIChatBar({
  drawerOpen,
  onToggleDrawer,
}: {
  drawerOpen: boolean;
  onToggleDrawer: () => void;
}) {
  const {
    activePage,
    aiControlStatus,
    clearAiControlStatus,
    undo,
    past,
  } = useStudioStore();
  const [input, setInput] = useState('');
  const [selectedQuickCmd, setSelectedQuickCmd] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);

  const chips = PAGE_AI_CHIPS[activePage] ?? PAGE_AI_CHIPS.edit;
  const isBusy = busy || aiControlStatus.busy;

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
        lastSummary: 'Voice dictation requires Chrome/Edge. Use the Quick Task Dropdown or type directly.',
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

  const showLiveVisibility = Boolean(aiControlStatus.busy || aiControlStatus.lastSummary);

  return (
    <div className="relative shrink-0 lg-glass-soft border-t border-white/[0.08] px-3.5 py-2 space-y-2 select-none">
      {/* LIVE AI CONTROL VISIBILITY STRIP — Shows Active Agent, Step & Executed UI Changes */}
      {showLiveVisibility && (
        <div
          className={`rounded-lg border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11.5px] transition-all ${
            aiControlStatus.busy
              ? 'bg-[#F04B5B]/12 border-[#F04B5B]/45 text-white'
              : 'bg-white/[0.045] border-white/15 text-zinc-100'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
            {aiControlStatus.busy ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#F04B5B] shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" />
            )}
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/[0.08] border border-white/15 text-[10.5px] font-semibold text-[#FCA5A5] shrink-0">
              <Cpu className="w-3.5 h-3.5" />
              {aiControlStatus.activeAgent || 'AI Director'}
            </span>
            <span className="text-zinc-100 leading-snug break-words min-w-0">
              {aiControlStatus.busy
                ? `${aiControlStatus.currentStep || aiControlStatus.activeTask}`
                : aiControlStatus.lastSummary}
            </span>
            {!aiControlStatus.busy && aiControlStatus.executedActions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {aiControlStatus.executedActions.map((act, idx) => (
                  <span
                    key={`${act}_${idx}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#22C55E]/14 border border-[#22C55E]/35 text-[10.5px] font-medium text-emerald-200 whitespace-nowrap"
                  >
                    ✓ {act}
                  </span>
                ))}
              </div>
            )}
          </div>

          {!aiControlStatus.busy && (
            <div className="flex items-center gap-1.5 shrink-0">
              {aiControlStatus.canUndo && past.length > 0 && (
                <button
                  onClick={() => {
                    undo();
                    clearAiControlStatus();
                  }}
                  className="h-7 px-2.5 rounded-md bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                  title="Undo last AI UI mutation (Ctrl+Z)"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Undo AI Change</span>
                </button>
              )}
              <button
                onClick={onToggleDrawer}
                className="h-7 px-2.5 rounded-md bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-[11px] text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <MessageSquareText className="w-3.5 h-3.5" />
                <span>View History</span>
              </button>
              <button
                onClick={clearAiControlStatus}
                aria-label="Dismiss AI status"
                className="lg-circle-btn w-7 h-7 text-white/65 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Always-On Universal AI Bar: Page Badge + Click-First AI Task Dropdown + Prompt Input + Quick Chips */}
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        {/* Page-Aware AI Indicator */}
        <div className="hidden sm:flex items-center gap-1.5 px-3 h-9 rounded-lg bg-white/[0.07] border border-white/14 text-[11px] font-semibold uppercase tracking-wider text-white/90 shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
          <Sparkles className="w-4 h-4 text-[#F04B5B] shrink-0" />
          <span className="whitespace-nowrap">{activePage} AI</span>
        </div>

        {/* Click-First Categorized AI Command Dropdown (Control UI & Complete Tasks in 1 Click!) */}
        <div className="relative shrink-0">
          <select
            aria-label="Quick AI UI Action"
            value={selectedQuickCmd}
            disabled={isBusy}
            onChange={(e) => {
              const cmd = e.target.value;
              setSelectedQuickCmd('');
              if (cmd) void submit(cmd);
            }}
            className="h-9 px-3 pr-7 rounded-lg bg-white/[0.08] hover:bg-white/[0.12] border border-white/16 text-xs font-medium text-zinc-100 focus:outline-none focus:border-[#F04B5B] cursor-pointer max-w-[230px]"
            title="Select any UI control or workflow completion task for AI to run immediately"
          >
            <option value="">⚡ Click AI Action (No Typing)...</option>
            {AI_CONTROL_GROUPS.map((grp) => (
              <optgroup key={grp.group} label={grp.group}>
                {grp.options.map((opt) => (
                  <option key={opt.command} value={opt.command}>
                    {opt.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        {/* Main Chat Input */}
        <div className="flex-1 min-w-[200px] relative flex items-center">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void submit()}
            placeholder={`Tell AI what to do on ${activePage} (e.g. 'set low angle', 'go to board', 'approve idea')...`}
            className="w-full h-9 studio-input rounded-lg pl-3.5 pr-10 text-xs text-zinc-100 placeholder:text-white/45"
          />
          <button
            onClick={handleVoiceDictate}
            className={`absolute right-1.5 w-7 h-7 rounded-md flex items-center justify-center transition-all cursor-pointer ${
              listening
                ? 'bg-[#EF4444] text-white animate-pulse shadow-[0_0_10px_rgba(239,68,68,0.65)]'
                : 'text-white/60 hover:text-white hover:bg-white/[0.08]'
            }`}
            title="Speak command to AI"
          >
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
        </div>

        {/* Contextual Quick Action Buttons */}
        <div className="hidden xl:flex items-center gap-1.5 shrink-0">
          {chips.slice(0, 2).map((chip) => (
            <button
              key={chip}
              onClick={() => void submit(chip)}
              disabled={isBusy}
              className="btn-studio btn-secondary h-9 px-3 text-[11px]"
            >
              <Wand2 className="w-3.5 h-3.5 text-[#FCA5A5] shrink-0" />
              <span>{chip}</span>
            </button>
          ))}
        </div>

        {/* Send & History Drawer Toggle */}
        <button
          onClick={() => void submit()}
          disabled={isBusy || !input.trim()}
          className="h-9 px-3.5 rounded-lg bg-gradient-to-b from-[#F04B5B] to-[#DC2626] hover:brightness-110 text-white font-semibold text-xs inline-flex items-center gap-1.5 disabled:opacity-35 transition-all cursor-pointer shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_6px_18px_-6px_rgba(239,68,68,0.65)]"
        >
          {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          <span className="hidden sm:inline">Run AI</span>
        </button>

        <button
          onClick={onToggleDrawer}
          className={`h-9 px-3 rounded-lg text-xs inline-flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
            drawerOpen
              ? 'bg-gradient-to-b from-[#F04B5B] to-[#DC2626] text-white border border-white/25'
              : 'lg-glass-soft text-white/85 hover:text-white'
          }`}
          title="Toggle full AI Chat History panel (Ctrl+J)"
        >
          <MessageSquareText className="w-4 h-4" />
          <ChevronUp
            className={`w-4 h-4 transition-transform ${drawerOpen ? 'rotate-180' : ''}`}
          />
        </button>
      </div>
    </div>
  );
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  onstart: () => void;
  onend: () => void;
  onresult: (event: { results?: { [idx: number]: { [idx: number]: { transcript?: string } } } }) => void;
  start: () => void;
}
