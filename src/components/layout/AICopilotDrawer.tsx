import { useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Cpu,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  User,
  Wand2,
  X,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import {
  AI_CONTROL_GROUPS,
  PAGE_AI_CHIPS,
  runStudioAICommand,
} from '../../services/aiStudioActions';

export function AICopilotDrawer({
  open,
  width,
  onClose,
}: {
  open: boolean;
  width: number;
  onClose: () => void;
}) {
  const { activePage, project, aiControlStatus, clearChat, undo, past } = useStudioStore();
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const chips = PAGE_AI_CHIPS[activePage] ?? PAGE_AI_CHIPS.edit;
  const isBusy = loading || aiControlStatus.busy;

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || isBusy) return;
    if (!overrideText) setInput('');
    setLoading(true);
    try {
      await runStudioAICommand(text);
    } finally {
      setLoading(false);
    }
  };

  return (
    <aside
      style={{ width: `${width}px` }}
      className="shrink-0 lg-glass border-l border-white/[0.08] flex flex-col h-full shadow-2xl z-20 min-w-[280px] max-w-[580px]"
    >
      {/* Header */}
      <div className="resolve-panel-header min-h-[48px] px-3.5 py-1.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-white/[0.08] border border-white/15 flex items-center justify-center shrink-0">
            <Sparkles className="w-[18px] h-[18px] text-[#F04B5B]" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white leading-tight truncate">
              AI UI Controller &amp; Log
            </div>
            <div className="text-[11px] text-white/60 capitalize truncate">
              Active Stage: <span className="text-white font-medium">{activePage}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {past.length > 0 && (
            <button
              onClick={undo}
              className="lg-circle-btn w-8 h-8 text-amber-300 hover:text-white cursor-pointer"
              title="Undo Last Studio Change"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={clearChat}
            className="lg-circle-btn w-8 h-8 text-white/70 hover:text-white cursor-pointer"
            title="Clear Chat History"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            onClick={onClose}
            className="lg-circle-btn w-8 h-8 text-white/70 hover:text-white cursor-pointer"
            title="Close Panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Live Execution Visibility Box inside Drawer */}
      {(aiControlStatus.busy || aiControlStatus.executedActions.length > 0) && (
        <div className="px-3.5 py-2.5 border-b border-white/[0.08] bg-white/[0.03] space-y-1.5 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-white">
              {aiControlStatus.busy ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#F04B5B]" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[#22C55E]" />
              )}
              <span>{aiControlStatus.busy ? 'Executing UI Task' : 'Last UI Actions Applied'}</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] text-[#FCA5A5]">
              <Cpu className="w-3.5 h-3.5" />
              {aiControlStatus.activeAgent || 'AI Director'}
            </span>
          </div>
          {aiControlStatus.currentStep && (
            <div className="text-zinc-300">{aiControlStatus.currentStep}</div>
          )}
          {aiControlStatus.executedActions.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {aiControlStatus.executedActions.map((act, i) => (
                <span
                  key={`${act}_${i}`}
                  className="px-2 py-0.5 rounded-md bg-[#22C55E]/15 border border-[#22C55E]/35 text-emerald-200 text-[10.5px]"
                >
                  ✓ {act}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
        {project.chatHistory.slice(-30).map((msg) => (
          <div
            key={msg.id}
            className={`flex gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            {msg.role !== 'user' && (
              <div className="w-7 h-7 rounded-md bg-white/[0.08] border border-white/15 flex items-center justify-center shrink-0 mt-0.5">
                <Bot className="w-4 h-4 text-[#F04B5B]" />
              </div>
            )}
            <div
              className={`max-w-[85%] rounded-lg px-3.5 py-2.5 leading-relaxed whitespace-pre-wrap break-words ${
                msg.role === 'user'
                  ? 'bg-white/[0.11] border border-white/18 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]'
                  : 'bg-white/[0.045] border border-white/[0.08] text-zinc-200'
              }`}
            >
              {msg.content}
            </div>
            {msg.role === 'user' && (
              <div className="w-7 h-7 rounded-md bg-[#F04B5B]/20 border border-[#F04B5B]/35 flex items-center justify-center shrink-0 mt-0.5">
                <User className="w-4 h-4 text-[#FCA5A5]" />
              </div>
            )}
          </div>
        ))}
        {isBusy && (
          <div className="flex items-center gap-2 text-white/80 pl-9">
            <Loader2 className="w-4 h-4 animate-spin text-[#F04B5B]" /> AI Director controlling Studio UI...
          </div>
        )}
      </div>

      {/* Click-First Dropdown + Quick Chips + Input */}
      <div className="p-3 border-t border-white/[0.08] bg-black/45 backdrop-blur-xl space-y-2.5">
        <select
          aria-label="Run Quick AI Action from Drawer"
          value=""
          disabled={isBusy}
          onChange={(e) => {
            if (e.target.value) void handleSend(e.target.value);
          }}
          className="w-full h-9 px-2.5 rounded-lg bg-white/[0.08] border border-white/15 text-xs text-zinc-100 focus:outline-none focus:border-[#F04B5B] cursor-pointer"
        >
          <option value="">⚡ Select Task for AI to Execute Now...</option>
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

        <div className="flex flex-wrap gap-1.5">
          {chips.map((chip) => (
            <button
              key={chip}
              onClick={() => void handleSend(chip)}
              disabled={isBusy}
              className="btn-studio btn-secondary px-2.5 py-1.5 text-[11px]"
            >
              <Wand2 className="w-3.5 h-3.5 text-[#F04B5B]" />
              {chip}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void handleSend()}
            placeholder={`Ask AI to edit/control ${activePage}...`}
            className="flex-1 h-9 studio-input rounded-lg px-3 text-xs text-zinc-100"
          />
          <button
            onClick={() => void handleSend()}
            disabled={isBusy || !input.trim()}
            className="lg-circle-btn w-9 h-9 !bg-gradient-to-b from-[#F04B5B] to-[#DC2626] !border-white/25 text-white disabled:opacity-35 cursor-pointer shrink-0"
            title="Send"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
