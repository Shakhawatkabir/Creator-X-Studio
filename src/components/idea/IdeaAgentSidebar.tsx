import { useMemo, useState } from 'react';
import {
  Activity,
  Bot,
  Check,
  Loader2,
  MessageSquarePlus,
  Send,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { useWorkforceStore } from '../../store/useWorkforceStore';
import { STUDIO_AGENTS } from '../../services/agentOrchestrator';
import {
  createDefaultIdeaLabState,
  runIdeaAgentAssistant,
} from '../../services/ideaLabEngine';
import type { StudioAgentId } from '../../types/studio';

type AgentSidebarTab = 'chat' | 'agents' | 'activity';

const QUICK_IDEA_PROMPTS = [
  'Improve my idea clarity and hook',
  'Rewrite this master prompt with stronger cinematic detail',
  'Make the story more cinematic',
  'Add missing production requirements',
  'Change visual style to gritty neon film realism',
  'Create a concise 30-second version',
  'Identify missing details or ambiguities',
];

export function IdeaAgentSidebar({
  onApplyPromptSuggestion,
  onNotify,
}: {
  onApplyPromptSuggestion: (promptText: string) => void;
  onNotify: (msg: string) => void;
}) {
  const {
    project,
    engineSettings,
    agentRunLogs,
    addChatMessage,
    clearChat,
    updateIdeaLab,
  } = useStudioStore();
  const {
    runs: wfRuns,
    messages: wfMessages,
    setPanelOpen: setWorkforceOpen,
  } = useWorkforceStore();

  const ideaLab = project.ideaLab ?? createDefaultIdeaLabState(project);
  const activeAgentId = (ideaLab.activeAgentId || 'master-creative-director') as StudioAgentId;

  const [tab, setTab] = useState<AgentSidebarTab>('chat');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [appliedMsgId, setAppliedMsgId] = useState<string | null>(null);
  const [agentSearch, setAgentSearch] = useState('');

  const activeAgent = useMemo(
    () => STUDIO_AGENTS.find((a) => a.id === activeAgentId) ?? STUDIO_AGENTS[0],
    [activeAgentId]
  );

  const filteredAgents = useMemo(() => {
    const q = agentSearch.trim().toLowerCase();
    if (!q) return STUDIO_AGENTS;
    return STUDIO_AGENTS.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.role.toLowerCase().includes(q) ||
        a.skills.some((s) => s.toLowerCase().includes(q))
    );
  }, [agentSearch]);

  const sendMessageToAgent = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || busy) return;
    if (!overrideText) setInput('');

    addChatMessage({
      role: 'user',
      content: `[${activeAgent.name}] ${text}`,
    });

    setBusy(true);
    try {
      const res = await runIdeaAgentAssistant({
        agentId: activeAgent.id,
        userMessage: text,
        ideaLab,
        project,
        engineSettings,
      });
      addChatMessage({
        role: 'assistant',
        content: res.suggestedPrompt
          ? `${res.reply}\n\n[PROPOSED_PROMPT]\n${res.suggestedPrompt}`
          : res.reply,
        linkedAction: 'prompt-pack',
      });
    } catch (err) {
      addChatMessage({
        role: 'assistant',
        content: `Could not reach model for ${activeAgent.name}: ${
          err instanceof Error ? err.message : 'Check API or Local Bridge in Settings.'
        }`,
      });
    } finally {
      setBusy(false);
    }
  };

  const extractSuggestedPrompt = (content: string): string | null => {
    const marker = '[PROPOSED_PROMPT]\n';
    const idx = content.indexOf(marker);
    if (idx !== -1) return content.slice(idx + marker.length).trim();
    const fenced = content.match(/```(?:prompt|text)?\s*([\s\S]*?)```/i);
    return fenced?.[1]?.trim() || null;
  };

  return (
    <div className="flex flex-col h-full min-h-0 text-xs">
      {/* Agent Sidebar Header */}
      <div className="p-2.5 border-b border-white/[0.07] space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Bot className="w-3.5 h-3.5 text-[#F04B5B] shrink-0" />
            <span className="font-semibold text-[11.5px] text-white truncate">
              AI Director &amp; Workforce
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                clearChat();
                onNotify('Started fresh agent chat.');
              }}
              title="New Chat"
              className="h-6 px-2 rounded bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[10px] text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
            >
              <MessageSquarePlus className="w-3 h-3 text-[#FCA5A5]" />
              <span>New</span>
            </button>
            <button
              type="button"
              onClick={() => setWorkforceOpen(true)}
              title="Open Full Workforce Control Center"
              className="h-6 px-2 rounded bg-[#F04B5B]/15 hover:bg-[#F04B5B]/25 border border-[#F04B5B]/40 text-[10px] text-[#FCA5A5] cursor-pointer"
            >
              OS
            </button>
          </div>
        </div>

        {/* Sub-Tabs: Chat | Agents | Activity */}
        <div className="grid grid-cols-3 gap-1 p-0.5 rounded-md bg-black/40 border border-white/[0.06]">
          {(
            [
              { id: 'chat', label: 'Agent Chat' },
              { id: 'agents', label: `Agents (${STUDIO_AGENTS.length})` },
              { id: 'activity', label: `Activity (${agentRunLogs.length + wfRuns.length})` },
            ] as { id: AgentSidebarTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`h-6 rounded text-[10px] font-medium transition-colors cursor-pointer ${
                tab === t.id
                  ? 'bg-[#F04B5B]/20 text-white border border-[#F04B5B]/40'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Active Agent Selector */}
        <div className="flex items-center gap-1.5">
          <select
            value={activeAgent.id}
            onChange={(e) => updateIdeaLab({ activeAgentId: e.target.value })}
            className="flex-1 min-w-0 h-7 px-2 rounded bg-[#141418] border border-white/10 text-[11px] text-white focus:outline-none focus:border-[#F04B5B]"
          >
            {STUDIO_AGENTS.map((ag) => (
              <option key={ag.id} value={ag.id}>
                {ag.name} ({ag.role})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* TAB BODY */}
      {tab === 'chat' && (
        <>
          {/* Quick Improvement Prompts */}
          <div className="px-2.5 py-2 border-b border-white/[0.06] flex flex-wrap gap-1 shrink-0 bg-black/20">
            {QUICK_IDEA_PROMPTS.slice(0, 4).map((qp) => (
              <button
                key={qp}
                type="button"
                onClick={() => void sendMessageToAgent(qp)}
                disabled={busy}
                className="px-2 py-0.5 rounded-full bg-white/[0.05] hover:bg-[#F04B5B]/20 border border-white/10 text-[9.5px] text-zinc-300 hover:text-white cursor-pointer disabled:opacity-45 truncate max-w-full"
              >
                {qp}
              </button>
            ))}
          </div>

          {/* Conversation History */}
          <div className="flex-1 overflow-y-auto p-2.5 space-y-2 min-h-0">
            {project.chatHistory.length === 0 ? (
              <div className="p-3 rounded-lg bg-white/[0.02] border border-white/[0.06] text-[11px] text-zinc-400 space-y-1.5">
                <div className="font-semibold text-zinc-200 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#F04B5B]" />
                  <span>Connected to {activeAgent.name}</span>
                </div>
                <p>
                  Ask {activeAgent.name} to refine your idea, strengthen storytelling, fill missing specs, or rewrite your {ideaLab.selectedOutputType.toUpperCase()} prompt.
                </p>
              </div>
            ) : (
              project.chatHistory.map((msg) => {
                const suggested = msg.role === 'assistant' ? extractSuggestedPrompt(msg.content) : null;
                const displayBody = msg.content.split('[PROPOSED_PROMPT]\n')[0].trim();
                return (
                  <div
                    key={msg.id}
                    className={`p-2.5 rounded-lg border text-[11px] space-y-1.5 ${
                      msg.role === 'user'
                        ? 'bg-[#F04B5B]/12 border-[#F04B5B]/30 text-white ml-4'
                        : 'bg-[#141418] border-white/[0.08] text-zinc-200 mr-2'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[9.5px] font-mono text-zinc-400">
                      <span>{msg.role === 'user' ? 'Director' : activeAgent.name}</span>
                      <span>{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    <p className="whitespace-pre-wrap break-words leading-relaxed">{displayBody}</p>
                    {suggested && (
                      <button
                        type="button"
                        onClick={() => {
                          onApplyPromptSuggestion(suggested);
                          setAppliedMsgId(msg.id);
                          window.setTimeout(() => setAppliedMsgId(null), 2000);
                        }}
                        className="h-6 px-2 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-200 text-[10px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        {appliedMsgId === msg.id ? <Check className="w-3 h-3" /> : <Wand2 className="w-3 h-3" />}
                        <span>{appliedMsgId === msg.id ? 'Applied!' : 'Apply Prompt to Editor'}</span>
                      </button>
                    )}
                  </div>
                );
              })
            )}
            {busy && (
              <div className="p-2 rounded bg-white/[0.04] border border-white/10 text-[10.5px] text-zinc-300 flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F04B5B]" />
                <span>{activeAgent.name} is analyzing your idea...</span>
              </div>
            )}
          </div>

          {/* Chat Input */}
          <div className="p-2.5 border-t border-white/[0.07] space-y-1.5 shrink-0 bg-black/30">
            <div className="flex items-end gap-1.5">
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessageToAgent();
                  }
                }}
                placeholder={`Ask ${activeAgent.name} to improve idea or prompt...`}
                className="flex-1 px-2.5 py-1.5 rounded-md bg-[#121216] border border-white/10 text-[11px] text-white resize-none focus:outline-none focus:border-[#F04B5B]"
              />
              <button
                type="button"
                onClick={() => void sendMessageToAgent()}
                disabled={busy || !input.trim()}
                title="Send Message to Agent"
                className="h-8 w-8 rounded-md bg-[#F04B5B] hover:bg-[#DC2626] text-white flex items-center justify-center shrink-0 disabled:opacity-40 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
            {project.chatHistory.length > 0 && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => clearChat()}
                  className="text-[10px] text-zinc-500 hover:text-rose-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-2.5 h-2.5" />
                  <span>Clear Conversation</span>
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {tab === 'agents' && (
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2 min-h-0">
          <input
            value={agentSearch}
            onChange={(e) => setAgentSearch(e.target.value)}
            placeholder="Filter studio specialists..."
            className="w-full h-7 px-2.5 rounded bg-[#141418] border border-white/10 text-[11px] text-white focus:outline-none focus:border-[#F04B5B]"
          />
          {filteredAgents.map((ag) => {
            const selected = ag.id === activeAgent.id;
            return (
              <button
                key={ag.id}
                type="button"
                onClick={() => {
                  updateIdeaLab({ activeAgentId: ag.id });
                  setTab('chat');
                }}
                className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer space-y-1 ${
                  selected
                    ? 'bg-[#F04B5B]/15 border-[#F04B5B]/50 text-white'
                    : 'bg-white/[0.02] border-white/[0.07] text-zinc-300 hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[11px] truncate">{ag.name}</span>
                  <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-black/40 border border-white/10 text-zinc-400">
                    {ag.defaultPower}
                  </span>
                </div>
                <div className="text-[10px] text-zinc-400 line-clamp-2">{ag.description}</div>
              </button>
            );
          })}
        </div>
      )}

      {tab === 'activity' && (
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2 min-h-0">
          <div className="flex items-center justify-between text-[10px] font-mono uppercase text-zinc-400">
            <span>Agent Messages &amp; Task Runs</span>
            <Activity className="w-3.5 h-3.5 text-[#F04B5B]" />
          </div>

          {wfMessages.length > 0 && (
            <div className="space-y-1">
              {wfMessages.slice(0, 6).map((m) => (
                <div
                  key={m.messageId}
                  className="p-2 rounded bg-[#141418] border border-white/[0.07] text-[10px] space-y-0.5"
                >
                  <div className="font-mono text-cyan-300">
                    {m.fromAgent} -&gt; {m.toAgent}
                  </div>
                  <div className="text-zinc-300">{m.summary}</div>
                </div>
              ))}
            </div>
          )}

          {agentRunLogs.length === 0 && wfRuns.length === 0 ? (
            <p className="text-[11px] text-zinc-500 py-4 text-center">
              No agent runs recorded yet in this session.
            </p>
          ) : (
            agentRunLogs.slice(0, 12).map((log) => (
              <div
                key={log.id}
                className="p-2 rounded bg-white/[0.03] border border-white/[0.07] text-[10px] space-y-0.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-zinc-200">{log.agentName}</span>
                  <span
                    className={`font-mono ${
                      log.status === 'completed'
                        ? 'text-emerald-400'
                        : log.status === 'failed'
                          ? 'text-rose-400'
                          : 'text-amber-300'
                    }`}
                  >
                    {log.status}
                  </span>
                </div>
                <div className="text-zinc-400 truncate">{log.skill} · {log.model}</div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
