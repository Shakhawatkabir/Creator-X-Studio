import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Maximize2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  ThumbsDown,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { runStudioAgent } from '../../services/agentOrchestrator';

export interface LightboxVersion {
  id: string;
  label: string;
  url: string;
  prompt?: string;
  model?: string;
}

export interface MediaLightboxProps {
  open: boolean;
  onClose: () => void;
  title: string;
  mediaType: 'image' | 'video';
  mediaUrl: string;
  prompt: string;
  approved?: boolean;
  versions?: LightboxVersion[];
  onPromptChange?: (nextPrompt: string) => void;
  onSelectVersion?: (ver: LightboxVersion) => void;
  onApprove?: () => void;
  onReject?: () => void;
  onRegenerate?: (promptToUse: string) => Promise<void> | void;
}

export function MediaLightboxModal({
  open,
  onClose,
  title,
  mediaType,
  mediaUrl,
  prompt,
  approved,
  versions = [],
  onPromptChange,
  onSelectVersion,
  onApprove,
  onReject,
  onRegenerate,
}: MediaLightboxProps) {
  const { engineSettings } = useStudioStore();
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [editPrompt, setEditPrompt] = useState(prompt);
  const [showPromptFix, setShowPromptFix] = useState(false);
  const [autoFixing, setAutoFixing] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [rejectedState, setRejectedState] = useState(false);

  useEffect(() => {
    setEditPrompt(prompt);
  }, [prompt, open]);

  useEffect(() => {
    if (!open) return;
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setRejectedState(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === '+' || e.key === '=') setZoom((z) => Math.min(5, Number((z + 0.25).toFixed(2))));
      if (e.key === '-') setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))));
      if (e.key === '0') {
        setZoom(1);
        setPan({ x: 0, y: 0 });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleAutoFixPrompt = async () => {
    if (autoFixing) return;
    setAutoFixing(true);
    try {
      const res = await runStudioAgent({
        agentId: mediaType === 'video' ? 'motion-audio' : 'visual-prompt',
        skill: mediaType === 'video' ? 'motion-director' : 'keyframe-prompt',
        prompt: `Improve and fix this ${mediaType} generation prompt so it produces clean, sharp, cinematic, consistent output with zero artifacts. Output ONLY the improved prompt text:\n\n${editPrompt || title}`,
        settings: engineSettings,
      });
      setEditPrompt(res.text);
      onPromptChange?.(res.text);
      setShowPromptFix(true);
    } finally {
      setAutoFixing(false);
    }
  };

  const handleRegenerateClick = async () => {
    if (!onRegenerate || regenerating) return;
    setRegenerating(true);
    setRejectedState(false);
    try {
      onPromptChange?.(editPrompt);
      await onRegenerate(editPrompt);
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-2xl flex flex-col p-4 md:p-6 select-none"
    >
      {/* Top Apple Frosted Glass Bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="h-12 px-4 rounded-2xl bg-[#181A20]/85 backdrop-blur-xl border border-white/10 flex items-center justify-between gap-3 shrink-0 shadow-2xl"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              approved
                ? 'bg-[#30D158] shadow-[0_0_8px_#30D158]'
                : rejectedState
                ? 'bg-[#FF453A] shadow-[0_0_8px_#FF453A]'
                : 'bg-white/40'
            }`}
          />
          <h2 className="text-[13px] font-semibold text-white truncate">{title}</h2>
          <span className="text-[11px] font-mono text-white/50 hidden sm:inline">
            {Math.round(zoom * 100)}%
          </span>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-1 bg-white/5 border border-white/10 rounded-full px-1.5 py-1">
          <button
            onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
            title="Zoom Out (-)"
            className="p-1 rounded-full text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            title="Reset Zoom (0)"
            className="px-2 text-[11px] font-mono text-white/80 hover:text-white cursor-pointer"
          >
            Fit
          </button>
          <button
            onClick={() => setZoom((z) => Math.min(5, Number((z + 0.25).toFixed(2))))}
            title="Zoom In (+)"
            className="p-1 rounded-full text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
        </div>

        {/* Decision Controls: Approve / Reject / Regenerate / Close */}
        <div className="flex items-center gap-2">
          {onApprove && (
            <button
              onClick={() => {
                setRejectedState(false);
                onApprove();
              }}
              className={`h-8 px-3.5 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                approved
                  ? 'bg-[#30D158] text-black'
                  : 'bg-[#30D158]/20 hover:bg-[#30D158]/30 border border-[#30D158]/40 text-[#30D158]'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{approved ? 'Approved' : 'Approve'}</span>
            </button>
          )}
          {onReject && (
            <button
              onClick={() => {
                setRejectedState(true);
                setShowPromptFix(true);
                onReject();
              }}
              className="h-8 px-3 rounded-full bg-[#FF453A]/15 hover:bg-[#FF453A]/25 border border-[#FF453A]/40 text-[#FF453A] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ThumbsDown className="w-3.5 h-3.5" />
              <span>Reject</span>
            </button>
          )}
          {onRegenerate && (
            <button
              onClick={handleRegenerateClick}
              disabled={regenerating}
              className="h-8 px-3.5 rounded-full bg-white text-black hover:bg-white/90 disabled:opacity-50 text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              {regenerating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>{regenerating ? 'Generating...' : 'Regenerate'}</span>
            </button>
          )}
          <button
            onClick={onClose}
            aria-label="Close full-screen preview"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Zoomable Full-Screen Viewport */}
      <div
        onClick={(e) => e.stopPropagation()}
        onWheel={(e) => {
          e.preventDefault();
          const delta = e.deltaY < 0 ? 0.2 : -0.2;
          setZoom((z) => Math.max(0.5, Math.min(5, Number((z + delta).toFixed(2)))));
        }}
        onPointerDown={(e) => {
          if (zoom <= 1) return;
          setDragging(true);
          setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
        }}
        onPointerMove={(e) => {
          if (!dragging) return;
          setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
        }}
        onPointerUp={() => setDragging(false)}
        onPointerLeave={() => setDragging(false)}
        className={`flex-1 min-h-0 my-3 rounded-2xl bg-[#0D0F14]/90 border border-white/10 overflow-hidden flex items-center justify-center relative ${
          zoom > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
        }`}
      >
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transition: dragging ? 'none' : 'transform 120ms ease-out',
          }}
          className="max-w-full max-h-full flex items-center justify-center"
        >
          {mediaType === 'video' ? (
            <video
              src={mediaUrl}
              controls
              autoPlay
              loop
              playsInline
              className="max-h-[70vh] max-w-[88vw] rounded-xl shadow-2xl"
            />
          ) : (
            <img
              src={mediaUrl}
              alt={title}
              draggable={false}
              className="max-h-[70vh] max-w-[88vw] object-contain rounded-xl shadow-2xl"
            />
          )}
        </div>

        <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/10 text-[10px] text-white/70 inline-flex items-center gap-1.5 pointer-events-none">
          <Maximize2 className="w-3 h-3" />
          <span>Scroll to zoom · Drag to pan · Esc to close</span>
        </div>
      </div>

      {/* Bottom Frosted Glass Bar: Version History + Manual / AI Auto-Fix Prompt */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="rounded-2xl bg-[#181A20]/85 backdrop-blur-xl border border-white/10 p-3 space-y-2.5 shrink-0 shadow-2xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Version Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto">
            <span className="text-[11px] text-white/60 mr-1">Versions:</span>
            {versions.length === 0 ? (
              <span className="text-[11px] text-white/40">Current version</span>
            ) : (
              versions.map((ver) => (
                <button
                  key={ver.id}
                  onClick={() => onSelectVersion?.(ver)}
                  className={`h-7 px-2.5 rounded-full text-[11px] font-mono border inline-flex items-center gap-1 cursor-pointer transition-colors ${
                    mediaUrl === ver.url
                      ? 'border-white bg-white/15 text-white'
                      : 'border-white/10 bg-white/5 text-white/65 hover:text-white'
                  }`}
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{ver.label}</span>
                </button>
              ))
            )}
          </div>

          {/* Prompt Fix Toggles */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowPromptFix((v) => !v)}
              className="h-7 px-3 rounded-full bg-white/10 hover:bg-white/15 border border-white/10 text-[11px] text-white cursor-pointer"
            >
              {showPromptFix ? 'Hide Prompt' : 'Edit Prompt'}
            </button>
            <button
              onClick={handleAutoFixPrompt}
              disabled={autoFixing}
              className="h-7 px-3 rounded-full bg-[#0A84FF]/20 hover:bg-[#0A84FF]/30 border border-[#0A84FF]/40 text-[#64B5FF] text-[11px] font-medium inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              {autoFixing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{autoFixing ? 'Fixing Prompt...' : 'Auto-Fix Prompt (AI)'}</span>
            </button>
          </div>
        </div>

        {showPromptFix && (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
            <textarea
              value={editPrompt}
              onChange={(e) => {
                setEditPrompt(e.target.value);
                onPromptChange?.(e.target.value);
              }}
              rows={2}
              placeholder="Manually edit prompt or click Auto-Fix Prompt (AI)..."
              className="flex-1 p-2.5 rounded-xl bg-black/40 border border-white/15 text-[12px] text-white placeholder:text-white/40 focus:outline-none focus:border-[#0A84FF] select-text"
            />
            {onRegenerate && (
              <button
                onClick={handleRegenerateClick}
                disabled={regenerating}
                className="h-10 px-4 rounded-xl bg-[#F04B5B] hover:bg-[#DC3D4D] text-white text-[12px] font-medium inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
              >
                {regenerating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>Apply &amp; Regenerate</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
