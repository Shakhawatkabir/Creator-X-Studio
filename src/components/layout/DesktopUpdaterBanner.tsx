import { useEffect, useState } from 'react';
import { Download, RefreshCw, Sparkles, X } from 'lucide-react';

interface UpdateStatusPayload {
  state: 'checking' | 'available' | 'up-to-date' | 'downloading' | 'downloaded' | 'error' | 'dev-mode';
  version?: string;
  percent?: number;
  message?: string;
}

interface CreatorXDesktopBridge {
  isDesktopApp?: boolean;
  getAppVersion?: () => Promise<string>;
  checkForUpdates?: () => Promise<unknown>;
  downloadUpdate?: () => Promise<unknown>;
  installUpdate?: () => Promise<unknown>;
  onUpdateStatus?: (cb: (payload: UpdateStatusPayload) => void) => () => void;
}

function getDesktopBridge(): CreatorXDesktopBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { creatorXDesktop?: CreatorXDesktopBridge }).creatorXDesktop;
}

export function DesktopUpdaterBanner() {
  const [status, setStatus] = useState<UpdateStatusPayload | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const api = getDesktopBridge();
    if (!api?.onUpdateStatus) return;
    return api.onUpdateStatus((payload) => {
      setStatus(payload);
      setDismissed(false);
    });
  }, []);

  if (!status || dismissed) return null;
  if (status.state === 'checking' || status.state === 'up-to-date') return null;

  const api = getDesktopBridge();

  return (
    <div className="fixed bottom-20 right-4 z-[120] w-80 rounded-xl lg-glass border border-[#F04B5B]/45 p-3.5 shadow-2xl text-xs space-y-2.5 select-none">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold text-white">
          <Sparkles className="w-4 h-4 text-[#F04B5B] shrink-0" />
          <span>
            {status.state === 'downloaded'
              ? 'Update Ready to Install'
              : status.state === 'downloading'
                ? 'Downloading Update...'
                : status.state === 'available'
                  ? `Update v${status.version || ''} Available`
                  : 'Creator X Studio Updater'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="text-zinc-400 hover:text-white cursor-pointer"
          aria-label="Dismiss update banner"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {status.message && <p className="text-[11px] text-zinc-300 leading-snug">{status.message}</p>}

      {status.state === 'downloading' && (
        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-[#F04B5B] transition-all duration-300"
            style={{ width: `${Math.max(4, Math.min(100, status.percent ?? 0))}%` }}
          />
        </div>
      )}

      <div className="flex items-center justify-end gap-2">
        {status.state === 'available' && (
          <button
            type="button"
            onClick={() => void api?.downloadUpdate?.()}
            className="px-3 py-1.5 rounded-lg bg-[#F04B5B] hover:bg-[#e13c4d] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download Now
          </button>
        )}
        {status.state === 'downloaded' && (
          <button
            type="button"
            onClick={() => void api?.installUpdate?.()}
            className="px-3 py-1.5 rounded-lg bg-[#22C55E] hover:bg-[#16a34a] text-black font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Restart &amp; Update
          </button>
        )}
      </div>
    </div>
  );
}
