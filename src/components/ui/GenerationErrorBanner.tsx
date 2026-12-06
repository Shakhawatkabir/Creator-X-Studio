import { useEffect, useState } from 'react';
import { AlertTriangle, Clock, RefreshCw, Settings, X } from 'lucide-react';
import type { FormattedGenerationError } from '../../services/aiEngine';
import { useStudioStore } from '../../store/useStudioStore';

export function GenerationErrorBanner({
  error,
  onRetry,
  onDismiss,
}: {
  error: FormattedGenerationError | null;
  onRetry?: () => void;
  onDismiss: () => void;
}) {
  const setSettingsOpen = useStudioStore((s) => s.setSettingsOpen);
  const [secondsLeft, setSecondsLeft] = useState<number>(error?.retryAfterSec ?? 0);

  useEffect(() => {
    setSecondsLeft(error?.retryAfterSec ?? 0);
  }, [error]);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const t = window.setInterval(() => {
      setSecondsLeft((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [secondsLeft]);

  if (!error) return null;

  const isRateLimit = error.code === 'RATE_LIMITED';

  return (
    <div
      role="alert"
      className={`rounded-xl border p-3.5 text-xs backdrop-blur-xl shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
        isRateLimit
          ? 'bg-amber-500/12 border-amber-400/45 text-amber-100'
          : 'bg-[#F04B5B]/12 border-[#F04B5B]/45 text-rose-100'
      }`}
    >
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <div
          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
            isRateLimit
              ? 'bg-amber-500/20 border-amber-400/40 text-amber-300'
              : 'bg-[#F04B5B]/20 border-[#F04B5B]/40 text-[#FCA5A5]'
          }`}
        >
          {isRateLimit ? <Clock className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
        </div>
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-white">{error.title}</span>
            <span className="px-1.5 py-0.5 rounded bg-black/45 border border-white/10 font-mono text-[10px] text-zinc-300">
              {error.provider}
            </span>
          </div>
          <p className="text-[11.5px] text-zinc-200 leading-snug">{error.message}</p>
          <p className="text-[10.5px] text-zinc-400 leading-snug">{error.hint}</p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {onRetry && (
          <button
            type="button"
            disabled={secondsLeft > 0}
            onClick={onRetry}
            className="h-8 px-3 rounded-lg bg-[#F04B5B] hover:bg-[#e13c4d] disabled:opacity-55 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{secondsLeft > 0 ? `Retry in ${secondsLeft}s` : 'Retry'}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="h-8 px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <Settings className="w-3.5 h-3.5" />
          <span>AI Settings</span>
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss error"
          className="w-8 h-8 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
