import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { AppLogo, BrandWordmark } from '../ui/AppLogo';
import { APP_DISPLAY_VERSION, APP_SEMVER, SPLASH_BOOT_PHASES } from '../../utils/updaterUtils';

interface SplashScreenProps {
  mode?: 'loading' | 'about';
  onComplete: () => void;
}

export function SplashScreen({ mode = 'loading', onComplete }: SplashScreenProps) {
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    if (mode === 'about') {
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') onComplete();
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }

    const stepMs = 420;
    const totalSteps = SPLASH_BOOT_PHASES.length;
    let current = 0;

    const intervalId = window.setInterval(() => {
      current += 1;
      if (current < totalSteps) {
        setPhaseIdx(current);
      } else {
        window.clearInterval(intervalId);
      }
    }, stepMs);

    const fadeTimer = window.setTimeout(() => {
      setFadingOut(true);
    }, stepMs * totalSteps);

    const doneTimer = window.setTimeout(() => {
      onComplete();
    }, stepMs * totalSteps + 320);

    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [mode, onComplete]);

  const progressPct = Math.round(((phaseIdx + 1) / SPLASH_BOOT_PHASES.length) * 100);

  return (
    <div
      role={mode === 'about' ? 'dialog' : 'status'}
      aria-modal={mode === 'about' ? true : undefined}
      aria-live={mode === 'loading' ? 'polite' : undefined}
      aria-label={mode === 'about' ? 'About Creator X Studio' : 'Loading Creator X Studio'}
      onClick={mode === 'about' ? onComplete : undefined}
      className={`fixed inset-0 z-[200] bg-[#09090C]/90 backdrop-blur-xs flex items-center justify-center p-4 select-none transition-opacity duration-300 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div
        onClick={(e) => {
          if (mode === 'about') e.stopPropagation();
        }}
        className="w-full max-w-[920px] aspect-[16/8.6] rounded-md overflow-hidden relative shadow-[0_32px_90px_rgba(0,0,0,0.85)] border border-white/[0.10] bg-[#141418]"
      >
        {/* Editorial Dark Workstation Artwork */}
        <img
          src="./splash-hero.svg"
          alt="Creator X Studio Workstation"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />

        {/* Matte Charcoal Editorial Gradients (clean left typography zone) */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(108deg, #131418 0%, rgba(19,20,24,0.95) 38%, rgba(19,20,24,0.58) 58%, rgba(10,11,14,0.22) 100%)',
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/30" />

        {/* Top-Right Studio Brand Mark (+ Close button in About mode) */}
        <div className="absolute top-6 right-7 flex items-center gap-3">
          <div className="flex items-center gap-2.5">
            <BrandWordmark
              markSize={24}
              showStudio={false}
              className="text-[15px] font-light tracking-tight text-white/90"
            />
            <AppLogo size={32} />
          </div>
          {mode === 'about' && (
            <button
              type="button"
              onClick={onComplete}
              aria-label="Close About Creator X Studio"
              title="Close (Esc)"
              className="w-7 h-7 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 text-zinc-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Left Center Hero Title */}
        <div className="relative h-full flex flex-col justify-between px-9 py-8 max-w-[60%]">
          <div />

          <div className="space-y-1.5">
            <h1 className="text-[32px] sm:text-[38px] font-bold tracking-tight text-white leading-[1.08]">
              <BrandWordmark markSize={44} />
            </h1>
            <p className="text-[18px] sm:text-[21px] font-light tracking-[0.26em] text-zinc-200 uppercase">
              STUDIO {APP_DISPLAY_VERSION}
            </p>
          </div>

          {/* Bottom-Left Boot Phase or Version Info + Copyright */}
          <div className="space-y-2.5">
            {mode === 'about' ? (
              <p className="text-[11px] font-medium tracking-[0.14em] text-zinc-100 uppercase">
                VERSION {APP_SEMVER} · STUDIO {APP_DISPLAY_VERSION}
              </p>
            ) : (
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium tracking-[0.14em] text-zinc-100 uppercase">
                  {SPLASH_BOOT_PHASES[phaseIdx]}
                </p>
                <div className="w-56 h-[2px] rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full bg-[#F04B5B] transition-all duration-300 shadow-[0_0_8px_rgba(240,75,91,0.85)]"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            )}

            <div className="space-y-0.5 pt-1">
              <p className="text-[9.5px] font-semibold tracking-[0.06em] text-zinc-300 uppercase">
                © 2026 CREATOR X STUDIO. ALL RIGHTS RESERVED.
              </p>
              <p className="text-[7.5px] leading-[1.35] tracking-[0.03em] text-zinc-400/75 uppercase max-w-[390px]">
                AI WORKFORCE ENGINE, STORY ARCHITECT, CAST CONTINUITY BIBLE, MULTI-LAYER NLE TIMELINE,
                FAIRLIGHT AUDIO BUS, NEURAL COLOR ENGINE, UPSCAYL NCNN GPU &amp; ONLINE DESKTOP UPDATER.
              </p>
            </div>
          </div>
        </div>

        {/* Bottom-Right Subtle Workstation Label */}
        <div className="absolute bottom-5 right-7">
          <span className="text-[9.5px] font-medium tracking-[0.18em] text-zinc-200/80 uppercase">
            CREATOR X STUDIO WORKSTATION
          </span>
        </div>
      </div>
    </div>
  );
}
