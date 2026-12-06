import { useState } from 'react';
import {
  ChevronUp,
  Loader2,
  MessageSquareText,
  Mic,
  MicOff,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { PAGE_AI_CHIPS, runStudioAICommand } from '../../services/aiStudioActions';

export function AIChatBar({
  drawerOpen,
  onToggleDrawer,
}: {
  drawerOpen: boolean;
  onToggleDrawer: () => void;
}) {
  const { activePage } = useStudioStore();
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [toastReply, setToastReply] = useState<string | null>(null);

  const chips = PAGE_AI_CHIPS[activePage] ?? PAGE_AI_CHIPS.edit;

  const submit = async (override?: string) => {
    const text = (override ?? input).trim();
    if (!text || busy) return;
    if (!override) setInput('');
    setBusy(true);
    try {
      const reply = await runStudioAICommand(text);
      if (!drawerOpen && reply) {
        setToastReply(reply);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVoiceDictate = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setToastReply('Voice dictation requires Chrome/Edge. You can type directly in the AI bar.');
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
        submit(transcript);
      }
    };
    rec.start();
  };

  return (
    <div className="relative shrink-0 lg-glass-soft border-t border-white/[0.08] px-3.5 py-2 select-none">
      {/* Floating compact AI response pill when full drawer is closed */}
      {toastReply && !drawerOpen && (
        <div className="absolute bottom-full left-3 right-3 mb-2 z-30 flex justify-center pointer-events-none">
          <div className="pointer-events-auto max-w-2xl lg-glass rounded-2xl px-4 py-2.5 shadow-2xl flex items-start gap-2.5 text-xs text-white/95">
            <Sparkles className="w-3.5 h-3.5 text-[#F04B5B] shrink-0 mt-0.5" />
            <div className="flex-1 whitespace-pre-wrap line-clamp-3 leading-relaxed">
              {toastReply}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => {
                  setToastReply(null);
                  onToggleDrawer();
                }}
                className="text-[10.5px] text-white/90 hover:text-white px-2.5 py-1 rounded-full bg-white/[0.10] border border-white/15 cursor-pointer"
              >
                Open Chat
              </button>
              <button
                onClick={() => setToastReply(null)}
                className="lg-circle-btn w-6 h-6 text-white/60 hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Always-On Universal AI Bar */}
      <div className="flex items-center gap-2 min-w-0">
        {/* Page-Aware AI Pill */}
        <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.07] border border-white/14 text-[10px] font-semibold uppercase tracking-wider text-white/90 shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
          <Sparkles className="w-3 h-3 text-[#F04B5B]" />
          <span>{activePage} AI</span>
        </div>

        {/* Main Chat Input */}
        <div className="flex-1 min-w-[180px] relative flex items-center">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            placeholder={`Ask AI on ${activePage} page — edit clips, color grade, generate frames, add SFX, export...`}
            className="w-full studio-input !rounded-full pl-4 pr-9 py-1.5 text-xs text-zinc-100 placeholder:text-white/40"
          />
          <button
            onClick={handleVoiceDictate}
            className={`absolute right-1.5 w-6 h-6 rounded-full flex items-center justify-center transition-all cursor-pointer ${listening
                ? 'bg-[#EF4444] text-white animate-pulse shadow-[0_0_10px_rgba(239,68,68,0.65)]'
                : 'text-white/55 hover:text-white hover:bg-white/[0.08]'
              }`}
            title="Speak command to AI"
          >
            {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Auto-Aligning Quick AI Action Chips (hide smoothly on narrower viewports) */}
        <div className="hidden xl:flex items-center gap-1.5 shrink-0">
          {chips.slice(0, 3).map((chip) => (
            <button
              key={chip}
              onClick={() => submit(chip)}
              disabled={busy}
              className="btn-studio btn-secondary btn-pill px-3 py-1.5 text-[10.5px]"
            >
              {chip}
            </button>
          ))}
        </div>

        {/* Send & History Drawer Toggle */}
        <button
          onClick={() => submit()}
          disabled={busy || !input.trim()}
          className="h-8 px-3.5 rounded-full bg-gradient-to-b from-[#F04B5B] to-[#DC2626] hover:brightness-110 text-white font-semibold text-xs inline-flex items-center gap-1.5 disabled:opacity-35 transition-all cursor-pointer shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_6px_18px_-6px_rgba(239,68,68,0.65)]"
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          <span className="hidden md:inline">Ask AI</span>
        </button>

        <button
          onClick={onToggleDrawer}
          className={`h-8 px-2.5 rounded-full text-[11px] inline-flex items-center gap-1 transition-all cursor-pointer shrink-0 ${drawerOpen
              ? 'bg-gradient-to-b from-[#F04B5B] to-[#DC2626] text-white border border-white/25'
              : 'lg-glass-soft text-white/75 hover:text-white'
            }`}
          title="Toggle full AI Chat History panel (Ctrl+J)"
        >
          <MessageSquareText className="w-3.5 h-3.5" />
          <ChevronUp
            className={`w-3 h-3 transition-transform ${drawerOpen ? 'rotate-90' : '-rotate-90'}`}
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
