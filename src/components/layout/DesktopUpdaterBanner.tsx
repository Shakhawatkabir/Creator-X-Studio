import { useEffect, useState } from 'react';
import { BrandWordmark } from '../ui/AppLogo';
import { APP_SEMVER, isNewerVersion } from '../../utils/updaterUtils';

interface UpdateStatusPayload {
  state: 'checking' | 'available' | 'up-to-date' | 'downloading' | 'downloaded' | 'error' | 'dev-mode';
  version?: string;
  percent?: number;
  message?: string;
  releaseUrl?: string;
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
    if (api?.onUpdateStatus) {
      return api.onUpdateStatus((payload) => {
        setStatus(payload);
        setDismissed(false);
      });
    }

    // Online release check when running in web mode (on startup + Help -> Check for Updates...)
    let cancelled = false;
    const controller = new AbortController();

    const runOnlineCheck = async () => {
      try {
        const res = await fetch(
          'https://api.github.com/repos/Shakhawatkabir/Creator-X-Studio/releases/latest',
          {
            headers: { Accept: 'application/vnd.github+json' },
            signal: controller.signal,
          }
        );
        if (!res.ok) return;
        const data = (await res.json()) as { tag_name?: string; html_url?: string };
        const latestTag = data.tag_name?.trim();
        if (!cancelled && latestTag && isNewerVersion(APP_SEMVER, latestTag)) {
          setStatus({
            state: 'available',
            version: latestTag.replace(/^v/i, ''),
            releaseUrl:
              data.html_url || 'https://github.com/Shakhawatkabir/Creator-X-Studio/releases/latest',
          });
          setDismissed(false);
        }
      } catch {
        // Ignore offline / API rate-limit failures silently in web mode
      }
    };

    const timer = window.setTimeout(() => {
      void runOnlineCheck();
    }, 2800);

    const onManualCheck = () => {
      void runOnlineCheck();
    };
    window.addEventListener('creatorx:check-updates', onManualCheck);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener('creatorx:check-updates', onManualCheck);
      controller.abort();
    };
  }, []);

  if (!status || dismissed) return null;
  if (status.state === 'checking' || status.state === 'up-to-date' || status.state === 'dev-mode') {
    return null;
  }

  const api = getDesktopBridge();
  const displayVersion = (status.version || '').replace(/^v/i, '').trim();

  const headingLabel =
    status.state === 'downloading'
      ? 'Downloading Update...'
      : status.state === 'downloaded'
        ? 'Update Ready to Install!'
        : status.state === 'error'
          ? 'Update Check Issue'
          : 'Update Available!';

  const handlePrimaryAction = () => {
    if (status.state === 'available') {
      if (api?.downloadUpdate) {
        void api.downloadUpdate();
      } else if (status.releaseUrl) {
        window.open(status.releaseUrl, '_blank', 'noopener,noreferrer');
      }
      return;
    }
    if (status.state === 'downloaded') {
      void api?.installUpdate?.();
      return;
    }
    if (status.state === 'error') {
      void api?.checkForUpdates?.();
    }
  };

  const primaryLabel =
    status.state === 'downloading'
      ? 'Downloading...'
      : status.state === 'downloaded'
        ? 'Install & Restart'
        : status.state === 'error'
          ? 'Retry'
          : 'Download';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Software Update"
      className="fixed inset-0 z-[180] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 select-none"
    >
      <div className="w-full max-w-[660px] rounded-lg overflow-hidden bg-[#18191E] border border-white/[0.12] shadow-[0_28px_80px_rgba(0,0,0,0.85)]">
        {/* Top Title Strip matching DaVinci Resolve Software Update Modal */}
        <div className="h-9 bg-[#1E1F25] border-b border-white/[0.08] flex items-center justify-center px-4">
          <span className="text-[12px] font-semibold tracking-wide text-zinc-200">
            Software Update
          </span>
        </div>

        {/* Visual Backdrop + Left Text + Bottom-Right Action Pills */}
        <div className="relative min-h-[224px] px-9 py-8 flex flex-col justify-between overflow-hidden">
          <img
            src="./update-bg.svg"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover object-center opacity-70"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(95deg, #15161B 0%, rgba(21,22,27,0.94) 44%, rgba(21,22,27,0.58) 76%, rgba(16,17,22,0.45) 100%)',
            }}
          />

          <div className="relative space-y-2 max-w-[460px] pt-2">
            <p className="text-[14px] font-normal text-zinc-200 tracking-wide">
              {headingLabel}
            </p>
            <h2 className="text-[26px] sm:text-[30px] font-normal tracking-tight text-white leading-tight flex items-center gap-2">
              <BrandWordmark markSize={26} />
              {displayVersion && <span>{displayVersion}</span>}
            </h2>
            {status.message && (
              <p className="text-[12px] text-zinc-300/90 leading-snug pt-1">
                {status.message}
              </p>
            )}
            {status.state === 'downloading' && (
              <div className="pt-2 space-y-1 max-w-[320px]">
                <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full bg-[#E05A47] transition-all duration-300"
                    style={{ width: `${Math.max(4, Math.min(100, status.percent ?? 0))}%` }}
                  />
                </div>
                <p className="text-[11px] font-mono text-zinc-300">
                  {Math.round(status.percent ?? 0)}% complete
                </p>
              </div>
            )}
          </div>

          <div className="relative flex items-center justify-end gap-3 pt-6">
            <button
              type="button"
              onClick={() => setDismissed(true)}
              className="min-w-[116px] h-9 px-6 rounded-full border border-zinc-400/45 bg-black/35 hover:bg-white/10 text-[13px] font-medium text-zinc-200 hover:text-white transition-colors cursor-pointer"
            >
              Skip
            </button>
            <button
              type="button"
              disabled={status.state === 'downloading'}
              onClick={handlePrimaryAction}
              className="min-w-[124px] h-9 px-6 rounded-full border-[1.5px] border-[#E05A47] bg-black/45 hover:bg-[#E05A47]/20 text-[13px] font-medium text-white transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              {primaryLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
