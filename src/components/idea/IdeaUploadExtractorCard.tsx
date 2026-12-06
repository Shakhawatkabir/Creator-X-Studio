import { useRef, useState } from 'react';
import {
  Check,
  Copy,
  FileText,
  Film,
  Image as ImageIcon,
  Loader2,
  Music,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { persistImageSourceToVault } from '../../utils/mediaDb';
import {
  IDEA_DELIVERABLE_OPTIONS,
  analyzeUploadedIdeaFile,
  extractActionableIdeaFromUploads,
  type ExtractedIdeaPackage,
  type IdeaDeliverableId,
} from '../../services/ideaExtractor';
import type { IdeaReferenceAttachment } from '../../types/studio';

export function IdeaUploadExtractorCard({
  rawIdeaText,
  onNotify,
}: {
  rawIdeaText: string;
  onNotify: (msg: string) => void;
}) {
  const {
    project,
    engineSettings,
    updateProjectMeta,
    addScene,
    addCharacter,
  } = useStudioStore();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedDeliverables, setSelectedDeliverables] = useState<IdeaDeliverableId[]>([
    'script',
    'prompts',
    'scenes',
    'image',
    'voice',
    'music',
    'sfx',
  ]);
  const [userGoal, setUserGoal] = useState('');
  const [uploading, setUploading] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [extracted, setExtracted] = useState<ExtractedIdeaPackage | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const attachments = project.ideaReferenceAttachments ?? [];

  const toggleDeliverable = (id: IdeaDeliverableId) => {
    setSelectedDeliverables((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const added: IdeaReferenceAttachment[] = [];
      for (const file of Array.from(files)) {
        const isBinary =
          file.type.startsWith('image/') ||
          file.type.startsWith('video/') ||
          file.type.startsWith('audio/');
        let mediaId: string | undefined;
        let url: string | undefined;
        if (isBinary) {
          const stored = await persistImageSourceToVault(file, file.name);
          mediaId = stored.mediaId;
          url = stored.url;
        }
        const meta = await analyzeUploadedIdeaFile(file, url);
        added.push({
          id: `att_${Math.random().toString(36).slice(2, 8)}`,
          name: file.name,
          kind: meta.kind ?? 'document',
          mediaId,
          url,
          thumbnailUrl: meta.thumbnailUrl,
          textContent: meta.textContent,
          durationSec: meta.durationSec,
          dimensions: meta.dimensions,
          palette: meta.palette,
          lightingHint: meta.lightingHint,
          note: meta.note,
        });
      }
      updateProjectMeta({
        ideaReferenceAttachments: [...attachments, ...added],
      });
      onNotify(`Uploaded & analyzed ${added.length} file(s). Choose deliverables and click Extract.`);
    } catch {
      onNotify('Could not process one or more uploaded files.');
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveAttachment = (id: string) => {
    updateProjectMeta({
      ideaReferenceAttachments: attachments.filter((a) => a.id !== id),
    });
  };

  const handleExtract = async () => {
    if (extracting) return;
    if (attachments.length === 0 && !userGoal.trim() && !rawIdeaText.trim()) {
      onNotify('Upload an image, video, audio, or story file (or describe what you want) first.');
      return;
    }
    if (selectedDeliverables.length === 0) {
      onNotify('Select at least one output type to extract.');
      return;
    }
    setExtracting(true);
    try {
      const result = await extractActionableIdeaFromUploads({
        attachments,
        rawIdeaText,
        userGoal,
        deliverables: selectedDeliverables,
        project,
        settings: engineSettings,
      });
      setExtracted(result);
      onNotify(`Extracted ${result.deliverablesIncluded.length} production deliverables.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Extraction failed.');
    } finally {
      setExtracting(false);
    }
  };

  const handleCopyText = (key: string, text: string) => {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1500);
  };

  const handleApplyToProject = () => {
    if (!extracted) return;
    const nextNotes = [
      rawIdeaText.trim(),
      extracted.summary,
      extracted.audioMixPlan ? `Audio Mix Plan: ${extracted.audioMixPlan}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    updateProjectMeta({
      logline: extracted.logline || project.logline,
      ideaNotes: nextNotes || project.ideaNotes,
      storyScript: extracted.script || project.storyScript,
      creativeBrief: {
        goal: project.creativeBrief?.goal || userGoal.trim() || extracted.summary,
        audience: project.creativeBrief?.audience || 'General Video Audience',
        platform: project.creativeBrief?.platform || (project.aspectRatio === '9:16' ? 'Reels / Shorts' : 'YouTube'),
        language: project.creativeBrief?.language || 'English',
        toneTags: project.creativeBrief?.toneTags ?? ['Cinematic'],
        targetDurationSec: project.creativeBrief?.targetDurationSec ?? 30,
        styleRef: project.creativeBrief?.styleRef || '',
        creativity: project.creativeBrief?.creativity ?? 'balanced',
        narrationDirection: extracted.voiceoverPlan || project.creativeBrief?.narrationDirection,
        musicDirection: extracted.musicPlan || project.creativeBrief?.musicDirection,
        soundDesignDirection:
          extracted.sfxCues?.join(' | ') || project.creativeBrief?.soundDesignDirection,
      },
    });

    if (extracted.characters && extracted.characters.length > 0 && project.characters.length === 0) {
      for (const ch of extracted.characters) {
        addCharacter({
          name: ch.name,
          role: ch.role,
          appearance: ch.look,
          voiceStyle: ch.voice,
          visualPrompt: `${ch.name}, ${ch.role}, ${ch.look}`,
        });
      }
    }

    if (extracted.scenes && extracted.scenes.length > 0 && project.scenes.length === 0) {
      for (const sc of extracted.scenes) {
        addScene({
          title: sc.title,
          shotType: sc.shotType,
          cameraMove: sc.cameraMove,
          durationSec: sc.durationSec,
          visualPrompt: sc.videoPrompt || sc.imagePrompt,
          dialogue: '',
          voiceoverText: sc.voiceover,
          musicMood: sc.music,
          sfxCues: sc.sfx,
          startFrame: { prompt: sc.imagePrompt, status: 'idle' },
          endFrame: { prompt: sc.videoPrompt || sc.imagePrompt, status: 'idle' },
        });
      }
    }

    onNotify('Applied extracted script, prompts, scenes, audio & cast plan to your project!');
  };

  return (
    <div className="p-4 rounded-xl bg-black/45 border border-white/[0.1] space-y-3.5 text-xs">
      {/* Header + Upload Button */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold text-white flex items-center gap-2">
            <Upload className="w-4 h-4 text-[#F04B5B]" />
            Upload Reference (Image / Video / Story / Audio) &amp; Extract Production Info
          </div>
          <p className="text-[11px] text-zinc-400 mt-0.5">
            Upload any image, video clip, story document, or audio file, select what you want, and extract ready-to-use script, prompts, shots, voiceover, music &amp; SFX.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,video/*,audio/*,.txt,.md,.srt,.vtt,.json,.csv"
            className="hidden"
            onChange={(e) => {
              void handleUploadFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="h-8 px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-white font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            {uploading ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#F04B5B]" />
            ) : (
              <Upload className="w-4 h-4 text-[#F04B5B]" />
            )}
            <span>{uploading ? 'Analyzing...' : 'Upload Files'}</span>
          </button>
        </div>
      </div>

      {/* Uploaded Files Cards */}
      {attachments.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {attachments.map((att) => (
            <div
              key={att.id}
              className="p-2 rounded-lg bg-white/[0.035] border border-white/[0.09] flex items-center gap-2.5 min-w-0"
            >
              {att.thumbnailUrl || (att.kind === 'image' && att.url) ? (
                <img
                  src={att.thumbnailUrl || att.url}
                  alt={att.name}
                  className="w-10 h-10 rounded-md object-cover shrink-0 border border-white/10"
                />
              ) : (
                <div className="w-10 h-10 rounded-md bg-black/50 border border-white/10 flex items-center justify-center shrink-0 text-zinc-400">
                  {att.kind === 'video' ? (
                    <Film className="w-4 h-4 text-[#F04B5B]" />
                  ) : att.kind === 'audio' ? (
                    <Music className="w-4 h-4 text-emerald-400" />
                  ) : att.kind === 'image' ? (
                    <ImageIcon className="w-4 h-4 text-sky-400" />
                  ) : (
                    <FileText className="w-4 h-4 text-amber-300" />
                  )}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-[11.5px] font-medium text-white truncate">{att.name}</div>
                <div className="text-[10px] text-zinc-400 truncate">
                  {att.note || att.kind.toUpperCase()}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleRemoveAttachment(att.id)}
                className="p-1 rounded hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer shrink-0"
                title="Remove file"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Selectable Deliverables */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            What do you want extracted?
          </span>
          <div className="flex items-center gap-1.5 text-[10.5px]">
            <button
              type="button"
              onClick={() => setSelectedDeliverables(IDEA_DELIVERABLE_OPTIONS.map((o) => o.id))}
              className="px-2 py-0.5 rounded bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 cursor-pointer"
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setSelectedDeliverables(['script', 'prompts', 'scenes', 'image'])}
              className="px-2 py-0.5 rounded bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 cursor-pointer"
            >
              Video + Prompts
            </button>
            <button
              type="button"
              onClick={() => setSelectedDeliverables(['voice', 'music', 'sfx', 'audio'])}
              className="px-2 py-0.5 rounded bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 cursor-pointer"
            >
              Audio + VO + SFX
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {IDEA_DELIVERABLE_OPTIONS.map((opt) => {
            const active = selectedDeliverables.includes(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => toggleDeliverable(opt.id)}
                title={opt.shortDesc}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                  active
                    ? 'bg-[#F04B5B]/18 border-[#F04B5B]/55 text-white'
                    : 'bg-white/[0.03] border-white/[0.08] text-zinc-400 hover:text-white hover:border-white/20'
                }`}
              >
                {active && <Check className="w-3 h-3 text-[#F04B5B]" />}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* User Instruction + Extract Action */}
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          value={userGoal}
          onChange={(e) => setUserGoal(e.target.value)}
          placeholder="Tell AI what you want from your uploads (e.g. 'Turn this image into a 30s 9:16 commercial with energetic VO, synth music & 4 shots')..."
          className="flex-1 studio-input rounded-lg px-3 py-2 text-xs text-white placeholder:text-zinc-500"
        />
        <button
          type="button"
          onClick={() => void handleExtract()}
          disabled={extracting}
          className="h-9 px-4 rounded-lg bg-[#F04B5B] hover:bg-[#e13c4d] disabled:opacity-50 text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 shadow-lg shadow-[#F04B5B]/20 transition-colors"
        >
          {extracting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Sparkles className="w-4 h-4" />
          )}
          <span>{extracting ? 'Extracting...' : 'Extract Info'}</span>
        </button>
      </div>

      {/* Extracted Results View */}
      {extracted && (
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-[#F04B5B]/35 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-2.5">
            <div>
              <div className="text-xs font-semibold text-white">
                Extracted Production Package
              </div>
              <div className="text-[11px] text-zinc-400">
                {extracted.summary} · Engine: {extracted.engineUsed}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleApplyToProject}
                className="h-8 px-3.5 rounded-lg bg-[#22C55E] hover:bg-[#16a34a] text-black font-bold text-[11.5px] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                Apply to Project
              </button>
              <button
                type="button"
                onClick={() => setExtracted(null)}
                className="w-7 h-7 rounded-md bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11.5px]">
            {extracted.script && (
              <div className="p-3 rounded-lg bg-black/45 border border-white/[0.07] space-y-1.5 md:col-span-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#FCA5A5]">Script &amp; Story</span>
                  <button
                    type="button"
                    onClick={() => handleCopyText('script', extracted.script!)}
                    className="text-[10.5px] text-zinc-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    {copiedKey === 'script' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-zinc-200 max-h-36 overflow-y-auto leading-relaxed">
                  {extracted.script}
                </pre>
              </div>
            )}

            {extracted.scenes && extracted.scenes.length > 0 && (
              <div className="p-3 rounded-lg bg-black/45 border border-white/[0.07] space-y-1.5 md:col-span-2">
                <div className="font-semibold text-[#FCA5A5]">
                  Scenes &amp; Shots ({extracted.scenes.length})
                </div>
                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  {extracted.scenes.map((sc, i) => (
                    <div key={i} className="p-2 rounded bg-white/[0.03] border border-white/[0.06]">
                      <div className="font-medium text-white">
                        S0{i + 1}: {sc.title}{' '}
                        <span className="text-zinc-400 font-mono text-[10px]">
                          ({sc.shotType} · {sc.cameraMove} · {sc.durationSec}s)
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-300 mt-0.5">{sc.videoPrompt}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {extracted.visualPrompts && extracted.visualPrompts.length > 0 && (
              <div className="p-3 rounded-lg bg-black/45 border border-white/[0.07] space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#FCA5A5]">Video &amp; AI Prompts</span>
                  <button
                    type="button"
                    onClick={() => handleCopyText('prompts', extracted.visualPrompts!.join('\n'))}
                    className="text-[10.5px] text-zinc-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    {copiedKey === 'prompts' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <ul className="list-disc pl-4 space-y-1 text-zinc-200">
                  {extracted.visualPrompts.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>
            )}

            {extracted.imageIdeas && extracted.imageIdeas.length > 0 && (
              <div className="p-3 rounded-lg bg-black/45 border border-white/[0.07] space-y-1.5">
                <span className="font-semibold text-[#FCA5A5]">Image Frame Ideas</span>
                <ul className="list-disc pl-4 space-y-1 text-zinc-200">
                  {extracted.imageIdeas.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>
            )}

            {extracted.voiceoverPlan && (
              <div className="p-3 rounded-lg bg-black/45 border border-white/[0.07] space-y-1.5">
                <span className="font-semibold text-[#FCA5A5]">Voiceover Script &amp; Tone</span>
                <p className="text-zinc-200 whitespace-pre-wrap">{extracted.voiceoverPlan}</p>
              </div>
            )}

            {extracted.musicPlan && (
              <div className="p-3 rounded-lg bg-black/45 border border-white/[0.07] space-y-1.5">
                <span className="font-semibold text-[#FCA5A5]">Music Direction</span>
                <p className="text-zinc-200">{extracted.musicPlan}</p>
              </div>
            )}

            {extracted.sfxCues && extracted.sfxCues.length > 0 && (
              <div className="p-3 rounded-lg bg-black/45 border border-white/[0.07] space-y-1.5">
                <span className="font-semibold text-[#FCA5A5]">SFX &amp; Sound Design</span>
                <ul className="list-disc pl-4 space-y-1 text-zinc-200">
                  {extracted.sfxCues.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
            )}

            {extracted.audioMixPlan && (
              <div className="p-3 rounded-lg bg-black/45 border border-white/[0.07] space-y-1.5">
                <span className="font-semibold text-[#FCA5A5]">Audio &amp; Mix Plan</span>
                <p className="text-zinc-200">{extracted.audioMixPlan}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
