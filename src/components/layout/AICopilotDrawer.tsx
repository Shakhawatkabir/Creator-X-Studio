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
      className="shrink-0 bg-[#17181d] border-l border-[#292c36] flex flex-col h-full shadow-2xl z-20 min-w-[260px] max-w-[580px]"
    >
      {/* Header */}
      <div className="resolve-panel-header h-9 px-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-md bg-gradient-to-br from-cyan-500/25 to-violet-500/25 border border-cyan-400/35 flex items-center justify-center shrink-0">
            <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-zinc-100 leading-tight truncate">
              AI Director History
            </div>
            <div className="text-[10px] text-zinc-400 capitalize truncate">
              Context: <span className="text-cyan-300">{activePage}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={clearChat}
            className="btn-studio btn-ghost p-1.5"
            title="Clear Chat History"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onClose}
            className="btn-studio btn-ghost p-1.5"
            title="Close Panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
        {project.chatHistory.slice(-30).map((msg) => (
          <div
            key={msg.id}
            className={`flex gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            {msg.role !== 'user' && (
              <div className="w-6 h-6 rounded-md bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center shrink-0 mt-0.5">
                <Bot className="w-3.5 h-3.5 text-cyan-300" />
              </div>
            )}
            <div
              className={`max-w-[85%] rounded-lg px-3 py-2 leading-relaxed whitespace-pre-wrap ${
                msg.role === 'user'
                  ? 'bg-[#252a38] border border-cyan-500/30 text-zinc-100'
                  : 'bg-[#1d2029] border border-[#2d313e] text-zinc-200'
              }`}
            >
              {msg.content}
            </div>
            {msg.role === 'user' && (
              <div className="w-6 h-6 rounded-md bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0 mt-0.5">
                <User className="w-3.5 h-3.5 text-amber-300" />
              </div>
            )}
          </div>
        ))}
        {loading && (
          <div className="flex items-center gap-1.5 text-cyan-300 pl-8">
            <Loader2 className="w-3.5 h-3.5 animate-spin" /> AI Director working...
          </div>
        )}
      </div>

      {/* Quick Chips + Input */}
      <div className="p-2.5 border-t border-[#292c36] bg-[#131419] space-y-2">
        <div className="flex flex-wrap gap-1.5">
          {chips.map((chip) => (
            <button
              key={chip}
              onClick={() => handleSend(chip)}
              disabled={loading}
              className="btn-studio btn-secondary btn-pill px-2.5 py-1 text-[10px]"
            >
              <Wand2 className="w-2.5 h-2.5 text-cyan-400" />
              {chip}
            </button>
          ))}
        </div>

        <div className="flex gap-1.5">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder={`Ask AI on ${activePage}...`}
            className="flex-1 studio-input rounded-lg px-3 py-1.5 text-xs text-zinc-100"
          />
          <button
            onClick={() => handleSend()}
            disabled={loading || !input.trim()}
            className="btn-studio btn-ai px-3 py-1.5 text-xs"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
