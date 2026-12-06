import { useEffect } from 'react';
import {
  ClipboardCopy,
  ClipboardPaste,
  Copy,
  Diamond,
  Flag,
  Gauge,
  Palette,
  Scissors,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CLIP_COLOR_TAGS } from '../../utils/colorFilter';
import type { ClipColorTag } from '../../types/studio';

export type TimelineContextTarget =
  | { kind: 'v1'; sceneId: string; x: number; y: number }
  | { kind: 'v2'; overlayId: string; x: number; y: number }
  | { kind: 'st1'; subtitleId: string; x: number; y: number }
  | { kind: 'audio'; audioId: string; x: number; y: number };

export function EditContextMenu({
  target,
  hasCopiedAttrs,
  isAudioMuted,
  isSceneFlagged,
  onClose,
  onSplitScene,
  onDuplicateScene,
  onCopyAttrs,
  onPasteAttrs,
  onSetSpeed,
  onToggleFlag,
  onSetColorTag,
  onAddKeyframe,
  onOpenColor,
  onDeleteScene,
  onDeleteOverlay,
  onDeleteSubtitle,
  onToggleAudioMute,
  onAutoDuckMusic,
  onDeleteAudio,
}: {
  target: TimelineContextTarget | null;
  hasCopiedAttrs: boolean;
  isAudioMuted?: boolean;
  isSceneFlagged?: boolean;
  onClose: () => void;
  onSplitScene: (sceneId: string) => void;
  onDuplicateScene: (sceneId: string) => void;
  onCopyAttrs: (sceneId: string) => void;
  onPasteAttrs: (sceneId: string) => void;
  onSetSpeed: (sceneId: string, speed: number) => void;
  onToggleFlag: (sceneId: string) => void;
  onSetColorTag: (sceneId: string, tag: ClipColorTag) => void;
  onAddKeyframe: (sceneId: string) => void;
  onOpenColor: (sceneId: string) => void;
  onDeleteScene: (sceneId: string) => void;
  onDeleteOverlay: (overlayId: string) => void;
  onDeleteSubtitle: (subtitleId: string) => void;
  onToggleAudioMute: (audioId: string) => void;
  onAutoDuckMusic: () => void;
  onDeleteAudio: (audioId: string) => void;
}) {
  useEffect(() => {
    if (!target) return;
    const dismiss = () => onClose();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('pointerdown', dismiss);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', dismiss);
      window.removeEventListener('keydown', onKey);
    };
  }, [target, onClose]);

  if (!target) return null;

  const left = Math.min(window.innerWidth - 236, Math.max(8, target.x));
  const top = Math.min(window.innerHeight - 310, Math.max(8, target.y));

  return (
    <div
      style={{ left: `${left}px`, top: `${top}px` }}
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed z-[120] w-56 rounded-md resolve-menu-dropdown py-1 text-[11px] text-zinc-200 select-none"
    >
      {target.kind === 'v1' && (
        <>
          <button
            onClick={() => {
              onSplitScene(target.sceneId);
              onClose();
            }}
            className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#F87171] hover:text-white cursor-pointer"
          >
            <span className="flex items-center gap-2"><Scissors className="w-3.5 h-3.5" /> Split Clip</span>
            <span className="text-[9px] opacity-65 font-mono">Ctrl+\</span>
          </button>
          <button
            onClick={() => {
              onDuplicateScene(target.sceneId);
              onClose();
            }}
            className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-[#F87171] hover:text-white cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" /> Duplicate Clip
          </button>

          <div className="my-1 border-t border-[#282B33]" />

          <button
            onClick={() => {
              onCopyAttrs(target.sceneId);
              onClose();
            }}
            className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#F87171] hover:text-white cursor-pointer"
          >
            <span className="flex items-center gap-2"><ClipboardCopy className="w-3.5 h-3.5" /> Copy Attributes</span>
            <span className="text-[9px] opacity-65 font-mono">Alt+C</span>
          </button>
          <button
            disabled={!hasCopiedAttrs}
            onClick={() => {
              onPasteAttrs(target.sceneId);
              onClose();
            }}
            className={`w-full px-3 py-1.5 flex items-center justify-between ${
              hasCopiedAttrs
                ? 'hover:bg-[#F87171] hover:text-white cursor-pointer'
                : 'opacity-40 cursor-not-allowed'
            }`}
          >
            <span className="flex items-center gap-2"><ClipboardPaste className="w-3.5 h-3.5" /> Paste Attributes</span>
            <span className="text-[9px] opacity-65 font-mono">Alt+V</span>
          </button>
          <button
            onClick={() => {
              onAddKeyframe(target.sceneId);
              onClose();
            }}
            className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-[#F87171] hover:text-white cursor-pointer"
          >
            <Diamond className="w-3.5 h-3.5 text-amber-400" /> Add Keyframe at Playhead
          </button>

          <div className="my-1 border-t border-[#282B33]" />

          <div className="px-3 py-1 flex items-center justify-between gap-1 text-[10px] text-zinc-400">
            <span className="flex items-center gap-1.5"><Gauge className="w-3 h-3" /> Speed</span>
            <div className="flex gap-1">
              {[0.5, 1, 1.5, 2].map((sp) => (
                <button
                  key={sp}
                  onClick={() => {
                    onSetSpeed(target.sceneId, sp);
                    onClose();
                  }}
                  className="px-1.5 py-0.5 rounded bg-[#1B2438] hover:bg-[#F87171] text-zinc-200 font-mono text-[9px] cursor-pointer"
                >
                  {sp}x
                </button>
              ))}
            </div>
          </div>

          <div className="px-3 py-1.5 flex items-center justify-between">
            <span className="text-[10px] text-zinc-400">Clip Color</span>
            <div className="flex items-center gap-1">
              {CLIP_COLOR_TAGS.map((tag) => (
                <button
                  key={tag.id}
                  onClick={() => {
                    onSetColorTag(target.sceneId, tag.id);
                    onClose();
                  }}
                  title={tag.label}
                  className={`w-3.5 h-3.5 rounded-full ${tag.dot} hover:scale-125 transition-transform cursor-pointer`}
                />
              ))}
            </div>
          </div>

          <button
            onClick={() => {
              onToggleFlag(target.sceneId);
              onClose();
            }}
            className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-[#F87171] hover:text-white cursor-pointer"
          >
            <Flag className="w-3.5 h-3.5 text-amber-400" /> {isSceneFlagged ? 'Remove Flag' : 'Flag Clip'}
          </button>
          <button
            onClick={() => {
              onOpenColor(target.sceneId);
              onClose();
            }}
            className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-[#F87171] hover:text-white cursor-pointer"
          >
            <Palette className="w-3.5 h-3.5 text-cyan-400" /> Grade in Color Page
          </button>

          <div className="my-1 border-t border-[#282B33]" />

          <button
            onClick={() => {
              onDeleteScene(target.sceneId);
              onClose();
            }}
            className="w-full px-3 py-1.5 flex items-center justify-between text-rose-300 hover:bg-rose-600 hover:text-white cursor-pointer"
          >
            <span className="flex items-center gap-2"><Trash2 className="w-3.5 h-3.5" /> Ripple Delete</span>
            <span className="text-[9px] opacity-65 font-mono">Del</span>
          </button>
        </>
      )}

      {target.kind === 'v2' && (
        <button
          onClick={() => {
            onDeleteOverlay(target.overlayId);
            onClose();
          }}
          className="w-full px-3 py-1.5 flex items-center gap-2 text-rose-300 hover:bg-rose-600 hover:text-white cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" /> Delete V2 Overlay
        </button>
      )}

      {target.kind === 'st1' && (
        <button
          onClick={() => {
            onDeleteSubtitle(target.subtitleId);
            onClose();
          }}
          className="w-full px-3 py-1.5 flex items-center gap-2 text-rose-300 hover:bg-rose-600 hover:text-white cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" /> Delete Subtitle Cue
        </button>
      )}

      {target.kind === 'audio' && (
        <>
          <button
            onClick={() => {
              onToggleAudioMute(target.audioId);
              onClose();
            }}
            className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-[#F87171] hover:text-white cursor-pointer"
          >
            {isAudioMuted ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            {isAudioMuted ? 'Unmute Audio Clip' : 'Mute Audio Clip'}
          </button>
          <button
            onClick={() => {
              onAutoDuckMusic();
              onClose();
            }}
            className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-[#F87171] hover:text-white cursor-pointer"
          >
            <Diamond className="w-3.5 h-3.5 text-amber-400" /> Auto-Duck Music Under VO
          </button>
          <div className="my-1 border-t border-[#282B33]" />
          <button
            onClick={() => {
              onDeleteAudio(target.audioId);
              onClose();
            }}
            className="w-full px-3 py-1.5 flex items-center gap-2 text-rose-300 hover:bg-rose-600 hover:text-white cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete Audio Clip
          </button>
        </>
      )}
    </div>
  );
}
