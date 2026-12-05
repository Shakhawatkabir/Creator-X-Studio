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
    <div className="relative shrink-0 bg-[#14151a] border-t border-[#282b36] px-3 py-1.5 select-none">
      {/* Floating compact AI response pill when full drawer is closed */}
      {toastReply && !drawerOpen && (
        <div className="absolute bottom-full left-3 right-3 mb-1.5 z-30 flex justify-center pointer-events-none">
          <div className="pointer-events-auto max-w-2xl bg-[#1d2029]/95 backdrop-blur-md border border-cyan-400/35 rounded-lg px-3.5 py-2 shadow-2xl flex items-start gap-2.5 text-xs text-zinc-100">
            <Sparkles className="w-3.5 h-3.5 text-cyan-300 shrink-0 mt-0.5" />
            <div className="flex-1 whitespace-pre-wrap line-clamp-3 leading-relaxed">
              {toastReply}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                onClick={() => {
                  setToastReply(null);
                  onToggleDrawer();
                }}
                className="text-[10px] text-cyan-300 hover:text-cyan-200 px-1.5 py-0.5 rounded bg-cyan-500/10 cursor-pointer"
              >
                Open Chat
              </button>
              <button
                onClick={() => setToastReply(null)}
                className="text-zinc-500 hover:text-white p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Always-On Universal AI Bar */}
      <div className="flex items-center gap-2 min-w-0">
        {/* Page-Aware AI Pill */}
        <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gradient-to-r from-cyan-500/15 to-violet-500/15 border border-cyan-400/30 text-[10px] font-bold uppercase tracking-wider text-cyan-200 shrink-0">
          <Sparkles className="w-3 h-3 text-cyan-300" />
          <span>{activePage} AI</span>
        </div>

        {/* Main Chat Input */}
        <div className="flex-1 min-w-[180px] relative flex items-center">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            placeholder={`Talk to AI on ${activePage} page — edit clips, color grade, generate frames, add SFX, export...`}
            className="w-full studio-input rounded-full pl-3.5 pr-9 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500"
          />
          <button
            onClick={handleVoiceDictate}
            className={`absolute right-1.5 p-1 rounded-full transition-colors cursor-pointer ${
              listening
                ? 'bg-[#e5484d] text-white animate-pulse'
                : 'text-zinc-500 hover:text-zinc-200'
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
              className="btn-studio btn-secondary btn-pill px-2.5 py-1 text-[10px]"
            >
              {chip}
            </button>
          ))}
        </div>

        {/* Send & History Drawer Toggle */}
        <button
          onClick={() => submit()}
          disabled={busy || !input.trim()}
          className="btn-studio btn-ai btn-pill px-3.5 py-1.5 text-xs shrink-0"
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          <span className="hidden md:inline">Ask AI</span>
        </button>

        <button
          onClick={onToggleDrawer}
          className={`btn-studio btn-pill px-2.5 py-1.5 text-[11px] shrink-0 ${
            drawerOpen ? 'btn-primary' : 'btn-secondary'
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
