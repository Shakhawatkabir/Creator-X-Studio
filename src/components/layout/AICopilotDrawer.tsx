import { useState } from 'react';
import { Bot, Loader2, Send, Sparkles, Trash2, User, Wand2, X } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { PAGE_AI_CHIPS, runStudioAICommand } from '../../services/aiStudioActions';

export function AICopilotDrawer({
  open,
  width,
  onClose,
}: {
  open: boolean;
  width: number;
  onClose: () => void;
}) {
  const { activePage, project, clearChat } = useStudioStore();
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const chips = PAGE_AI_CHIPS[activePage] ?? PAGE_AI_CHIPS.edit;

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || loading) return;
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
      className="shrink-0 lg-glass border-l border-white/[0.08] flex flex-col h-full shadow-2xl z-20 min-w-[260px] max-w-[580px]"
    >
      {/* Header */}
      <div className="resolve-panel-header h-11 px-3.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-full bg-white/[0.09] border border-white/15 flex items-center justify-center shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
            <Sparkles className="w-3.5 h-3.5 text-white/90" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white leading-tight truncate">
              AI Director History
            </div>
            <div className="text-[10px] text-white/50 capitalize truncate">
              Context: <span className="text-white/85 font-medium">{activePage}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={clearChat}
            className="lg-circle-btn w-7 h-7 text-white/65 hover:text-white cursor-pointer"
            title="Clear Chat History"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onClose}
            className="lg-circle-btn w-7 h-7 text-white/65 hover:text-white cursor-pointer"
            title="Close Panel"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
        {project.chatHistory.slice(-30).map((msg) => (
          <div
            key={msg.id}
            className={`flex gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            {msg.role !== 'user' && (
              <div className="w-6 h-6 rounded-full bg-white/[0.08] border border-white/15 flex items-center justify-center shrink-0 mt-0.5">
                <Bot className="w-3.5 h-3.5 text-white/85" />
              </div>
            )}
            <div
              className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 leading-relaxed whitespace-pre-wrap ${
                msg.role === 'user'
                  ? 'bg-white/[0.11] border border-white/18 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]'
                  : 'bg-white/[0.045] border border-white/[0.08] text-zinc-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
              }`}
            >
              {msg.content}
            </div>
            {msg.role === 'user' && (
              <div className="w-6 h-6 rounded-full bg-white/[0.14] border border-white/25 flex items-center justify-center shrink-0 mt-0.5">
                <User className="w-3.5 h-3.5 text-white" />
              </div>
            )}
          </div>
        ))}
        {loading && (
          <div className="flex items-center gap-1.5 text-white/75 pl-8">
            <Loader2 className="w-3.5 h-3.5 animate-spin" /> AI Director working...
          </div>
        )}
      </div>

      {/* Quick Chips + Input */}
      <div className="p-3 border-t border-white/[0.08] bg-black/45 backdrop-blur-xl space-y-2.5">
        <div className="flex flex-wrap gap-1.5">
          {chips.map((chip) => (
            <button
              key={chip}
              onClick={() => handleSend(chip)}
              disabled={loading}
              className="btn-studio btn-secondary btn-pill px-2.5 py-1 text-[10px]"
            >
              <Wand2 className="w-2.5 h-2.5 text-white/75" />
              {chip}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder={`Ask AI on ${activePage}...`}
            className="flex-1 studio-input !rounded-full px-3.5 py-1.5 text-xs text-zinc-100"
          />
          <button
            onClick={() => handleSend()}
            disabled={loading || !input.trim()}
            className="lg-circle-btn w-8 h-8 !bg-white/15 hover:!bg-white/25 text-white disabled:opacity-35 cursor-pointer shrink-0"
            title="Send"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
