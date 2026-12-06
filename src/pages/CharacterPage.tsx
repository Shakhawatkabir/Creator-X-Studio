import { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Copy,
  Download,
  Film,
  Layers,
  Loader2,
  Lock,
  MapPin,
  Maximize2,
  PanelLeft,
  PanelRight,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Shirt,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  User,
  Wand2,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import {
  generateAIImage,
  upscaleImageLocal,
  type ImageReferenceInput,
} from '../services/aiEngine';
import { evaluateStageValidation } from '../services/approvalEngine';
import { validatePromptRequest } from '../services/promptDoctor';
import { persistImageSourceToVault } from '../utils/mediaDb';
import { exportCharacterBibleJson } from '../utils/exporters';
import { ResizeHandle } from '../components/ui/ResizeHandle';
import { MediaLightboxModal } from '../components/ui/MediaLightboxModal';
import type { CharacterProfile } from '../types/studio';

type CharFilter = 'all' | 'incomplete' | 'approved';
type CharSort = 'recent' | 'name' | 'used';
type TurnaroundSlot = 'front' | 'side' | 'threeQuarter' | 'expressions';
type CastWorkspaceTab = 'cast' | 'outfits' | 'environments';

const TURNAROUND_SLOTS: { key: TurnaroundSlot; label: string; promptHint: string }[] = [
  { key: 'front', label: 'Front View', promptHint: 'front-facing full portrait, neutral studio lighting, clear facial features' },
  { key: 'side', label: 'Side Profile', promptHint: 'clean side profile view, consistent hairstyle and outfit silhouette, studio backdrop' },
  { key: 'threeQuarter', label: '3/4 View', promptHint: 'three-quarter angle cinematic character sheet shot, balanced key light' },
  { key: 'expressions', label: 'Expressions', promptHint: 'facial close-up expression sheet showing calm, determined, and surprised emotions' },
];

export function CharacterPage() {
  const {
    project,
    selectedCharacterId,
    engineSettings,
    saveState,
    setSelectedCharacterId,
    addCharacter,
    updateCharacter,
    duplicateCharacter,
    deleteCharacter,
    updateScene,
    addGenerationTask,
    updateGenerationTask,
    setStageApproval,
    handoffToPage,
  } = useStudioStore();

  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [leftWidth, setLeftWidth] = useState(256);
  const [rightWidth, setRightWidth] = useState(332);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<CharFilter>('all');
  const [sortBy, setSortBy] = useState<CharSort>('recent');
  const [castTab, setCastTab] = useState<CastWorkspaceTab>('cast');
  const [busySlot, setBusySlot] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [newOutfitName, setNewOutfitName] = useState('');
  const [newOutfitDesc, setNewOutfitDesc] = useState('');
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [envLightboxSceneId, setEnvLightboxSceneId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const uploadTargetRef = useRef<'primary' | TurnaroundSlot>('primary');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((cur) => (cur === msg ? null : cur)), 3200);
  };

  const sceneUsageMap = useMemo(() => {
    const map: Record<string, number> = {};
    project.scenes.forEach((s) => {
      s.characterIds.forEach((cid) => {
        map[cid] = (map[cid] ?? 0) + 1;
      });
    });
    return map;
  }, [project.scenes]);

  const filteredCharacters = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = project.characters.filter((c) => {
      if (filter === 'approved' && c.approvalStatus !== 'approved') return false;
      if (
        filter === 'incomplete' &&
        Boolean(c.referenceImageUrl && c.appearance.trim() && c.approvalStatus === 'approved')
      ) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.role.toLowerCase().includes(q) ||
        c.appearance.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'used') return (sceneUsageMap[b.id] ?? 0) - (sceneUsageMap[a.id] ?? 0);
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [project.characters, search, filter, sortBy, sceneUsageMap]);

  const selectedChar: CharacterProfile | null = useMemo(
    () =>
      project.characters.find((c) => c.id === selectedCharacterId) ??
      project.characters[0] ??
      null,
    [project.characters, selectedCharacterId]
  );

  const refCount = useMemo(() => {
    if (!selectedChar) return 0;
    let count = selectedChar.referenceImageUrl ? 1 : 0;
    const t = selectedChar.turnaround;
    if (t?.front) count++;
    if (t?.side) count++;
    if (t?.threeQuarter) count++;
    if (t?.expressions) count++;
    return count;
  }, [selectedChar]);

  const buildBasePrompt = (char: CharacterProfile) =>
    char.visualPrompt.trim() ||
    `Character sheet portrait of ${char.name}, ${char.age}yo ${char.role}, ${char.appearance}, wearing ${char.outfit}. ${char.continuityRules ?? ''}`;

  const handleGenerateImage = async (target: 'primary' | TurnaroundSlot) => {
    if (!selectedChar || busySlot) return;
    setBusySlot(target);
    const slotInfo = TURNAROUND_SLOTS.find((s) => s.key === target);
    const prompt =
      target === 'primary'
        ? `${buildBasePrompt(selectedChar)}, hero character portrait, studio lighting, ultra detailed`
        : `${buildBasePrompt(selectedChar)}, ${slotInfo?.promptHint ?? target}`;

    const taskId = addGenerationTask({
      workspace: 'characters',
      label: `${selectedChar.name} · ${slotInfo?.label ?? 'Primary Reference'}`,
      status: 'processing',
      model: engineSettings.mode === 'local' ? 'ComfyUI' : 'Studio Image AI',
      promptSnapshot: prompt.slice(0, 140),
    });

    try {
      const charRef: ImageReferenceInput[] =
        target !== 'primary' &&
        (selectedChar.upscaledMediaId ||
          selectedChar.referenceMediaId ||
          selectedChar.upscaledImageUrl ||
          selectedChar.referenceImageUrl)
          ? [
              {
                mediaId: selectedChar.upscaledMediaId || selectedChar.referenceMediaId,
                url: selectedChar.upscaledImageUrl || selectedChar.referenceImageUrl,
                role: 'character',
                weight: (selectedChar.lockLevel ?? 'hard') === 'hard' ? 0.9 : 0.72,
                label: selectedChar.name,
              },
            ]
          : [];

      const genRes = await generateAIImage(
        prompt,
        {
          model: 'FLUX.1 Dev / Local ComfyUI',
          negativePrompt: 'blurry, inconsistent face, extra limbs, distorted anatomy, watermark, text',
          referenceImages: charRef,
          aspectRatio: target === 'primary' ? '1:1' : '16:9',
          seed: selectedChar.seed,
        },
        engineSettings
      );
      const { mediaId, url } = await persistImageSourceToVault(
        genRes.imageUrl,
        `${selectedChar.name}-${target}-${genRes.seedUsed}.png`
      );
      if (target === 'primary') {
        updateCharacter(selectedChar.id, {
          referenceImageUrl: url,
          referenceMediaId: mediaId,
          upscaledImageUrl: undefined,
          upscaledMediaId: undefined,
        });
      } else {
        const mediaField = `${target}MediaId` as const;
        updateCharacter(selectedChar.id, {
          turnaround: {
            ...(selectedChar.turnaround ?? {}),
            [target]: url,
            [mediaField]: mediaId,
          },
        });
      }
      updateGenerationTask(taskId, { status: 'completed' });
      flash(`Generated ${slotInfo?.label ?? 'Primary Portrait'} (Seed ${selectedChar.seed}).`);
    } catch (err) {
      updateGenerationTask(taskId, {
        status: 'failed',
        error: err instanceof Error ? err.message : 'Generation failed',
      });
      flash('Character image generation failed.');
    } finally {
      setBusySlot(null);
    }
  };

  const handleGenerateAllAngles = async () => {
    if (!selectedChar || busySlot) return;
    for (const slot of TURNAROUND_SLOTS) {
      await handleGenerateImage(slot.key);
    }
  };

  const handleUpscalePrimary = async () => {
    if (!selectedChar?.referenceImageUrl || busySlot) return;
    setBusySlot('upscale');
    try {
      const res = await upscaleImageLocal(selectedChar.referenceImageUrl, engineSettings);
      const { mediaId, url } = await persistImageSourceToVault(
        res.upscaledUrl,
        `${selectedChar.name}-4x.png`
      );
      updateCharacter(selectedChar.id, {
        upscaledImageUrl: url,
        upscaledMediaId: mediaId,
      });
      flash('Upscaled primary portrait 4x (stored in IndexedDB).');
    } catch {
      flash('4x Upscale requires Local AI Bridge or valid image.');
    } finally {
      setBusySlot(null);
    }
  };

  const handleUploadFile = async (file: File) => {
    if (!selectedChar) return;
    try {
      const target = uploadTargetRef.current;
      const { mediaId, url } = await persistImageSourceToVault(file, file.name);
      if (target === 'primary') {
        updateCharacter(selectedChar.id, {
          referenceImageUrl: url,
          referenceMediaId: mediaId,
          upscaledImageUrl: undefined,
          upscaledMediaId: undefined,
        });
      } else {
        const mediaField = `${target}MediaId` as const;
        updateCharacter(selectedChar.id, {
          turnaround: {
            ...(selectedChar.turnaround ?? {}),
            [target]: url,
            [mediaField]: mediaId,
          },
        });
      }
      flash('Uploaded reference image to IndexedDB vault.');
    } catch {
      flash('Failed to store uploaded reference image in IndexedDB.');
    }
  };

  const handleAddOutfitVariant = () => {
    if (!selectedChar || !newOutfitName.trim()) return;
    const next = [
      ...(selectedChar.outfitVariants ?? []),
      {
        id: `out_${Math.random().toString(36).slice(2, 8)}`,
        name: newOutfitName.trim(),
        description: newOutfitDesc.trim() || selectedChar.outfit,
      },
    ];
    updateCharacter(selectedChar.id, { outfitVariants: next });
    setNewOutfitName('');
    setNewOutfitDesc('');
  };

  const handleRemoveOutfitVariant = (outfitId: string) => {
    if (!selectedChar) return;
    updateCharacter(selectedChar.id, {
      outfitVariants: (selectedChar.outfitVariants ?? []).filter((o) => o.id !== outfitId),
    });
  };

  const handleGenerateOutfitPreview = async (outfitId: string) => {
    if (!selectedChar || busySlot) return;
    const variant = (selectedChar.outfitVariants ?? []).find((o) => o.id === outfitId);
    if (!variant) return;
    setBusySlot(`outfit_${outfitId}`);
    try {
      const refs: ImageReferenceInput[] = [];
      const primaryMedia = selectedChar.upscaledMediaId || selectedChar.referenceMediaId;
      const primaryUrl = selectedChar.upscaledImageUrl || selectedChar.referenceImageUrl;
      if (primaryMedia || primaryUrl) {
        refs.push({
          mediaId: primaryMedia,
          url: primaryUrl,
          role: 'character',
          weight: 0.9,
          label: `${selectedChar.name} Identity`,
        });
      }
      const outfitPrompt = `${buildBasePrompt(selectedChar)}, wearing outfit variant "${variant.name}": ${variant.description}, full wardrobe lookbook test shot, preserve exact face identity and proportions`;
      const res = await generateAIImage(
        outfitPrompt,
        {
          model: 'Character Consistency v1',
          negativePrompt: 'blurry, inconsistent face, deformed anatomy, watermark, text',
          referenceImages: refs,
          aspectRatio: '1:1',
          seed: selectedChar.seed + 17,
        },
        engineSettings
      );
      const { mediaId, url } = await persistImageSourceToVault(
        res.imageUrl,
        `${selectedChar.name}-outfit-${variant.name}.png`
      );
      updateCharacter(selectedChar.id, {
        outfitVariants: (selectedChar.outfitVariants ?? []).map((o) =>
          o.id === outfitId ? { ...o, imageUrl: url, mediaId } : o
        ),
      });
      flash(`Generated wardrobe look "${variant.name}" for ${selectedChar.name}.`);
    } catch {
      flash('Outfit look generation failed.');
    } finally {
      setBusySlot(null);
    }
  };

  const handleGenerateSceneEnvPlate = async (sceneId: string) => {
    const scene = project.scenes.find((s) => s.id === sceneId);
    if (!scene || busySlot) return;
    setBusySlot(`env_${scene.id}`);
    const taskId = addGenerationTask({
      workspace: 'characters',
      label: `Env & Angle Plate S${String(scene.order).padStart(2, '0')} (${scene.location || scene.title})`,
      status: 'processing',
      model: engineSettings.mode === 'local' ? 'ComfyUI' : 'Studio Image AI',
      promptSnapshot: `${scene.location || scene.title} · ${scene.cameraAngle || 'Eye Level'}`.slice(0, 140),
    });
    try {
      const envPrompt = [
        `Production location & camera angle concept plate for Scene ${scene.order}: ${scene.title}`,
        `Location: ${scene.location || 'Cinematic set'}`,
        `Time & Atmosphere: ${scene.timeOfDay || 'Night'}, ${scene.atmosphere || 'Atmospheric realism'}`,
        `Shot Framing: ${scene.shotType || 'Medium'}, Camera Angle: ${scene.cameraAngle || 'Eye Level'}, Camera Move: ${scene.cameraMove || 'Static'}, Lens: ${scene.lensComposition || '35mm anamorphic'}`,
        `Lighting: ${scene.lighting || 'Cinematic key and rim lighting'}`,
        scene.description ? `Context: ${scene.description}` : '',
        'Empty location & lighting reference plate matching the exact camera angle, high detail film production scout photo',
      ]
        .filter(Boolean)
        .join('. ');

      const res = await generateAIImage(
        envPrompt,
        {
          model: 'Cinematic Photoreal v2',
          negativePrompt: 'watermark, text overlay, blurry, distorted perspective, low resolution',
          aspectRatio: project.aspectRatio,
          seed: 7000 + scene.order * 37,
        },
        engineSettings
      );
      const { mediaId, url } = await persistImageSourceToVault(
        res.imageUrl,
        `scene-${String(scene.order).padStart(2, '0')}-env.png`
      );
      updateScene(scene.id, {
        environmentRefUrl: url,
        environmentRefMediaId: mediaId,
      });
      updateGenerationTask(taskId, { status: 'completed' });
      flash(`Generated Environment & Angle plate for S${String(scene.order).padStart(2, '0')}.`);
    } catch (err) {
      updateGenerationTask(taskId, {
        status: 'failed',
        error: err instanceof Error ? err.message : 'Env generation failed',
      });
      flash('Environment plate generation failed.');
    } finally {
      setBusySlot(null);
    }
  };

  const handleGenerateAllMissingRefs = async () => {
    if (busySlot) return;
    const missingChars = project.characters.filter(
      (c) => !(c.upscaledImageUrl || c.referenceImageUrl || c.turnaround?.front)
    );
    const missingEnvs = project.scenes.filter((s) => !s.environmentRefUrl);
    if (missingChars.length === 0 && missingEnvs.length === 0) {
      flash('All Cast portraits & Scene Environment plates are already generated.');
      return;
    }
    for (const sc of missingEnvs) {
      await handleGenerateSceneEnvPlate(sc.id);
    }
    if (selectedChar && !(selectedChar.upscaledImageUrl || selectedChar.referenceImageUrl)) {
      await handleGenerateImage('primary');
    }
    flash('Finished generating missing environment & cast references.');
  };

  const toggleSceneAssignment = (sceneId: string) => {
    if (!selectedChar) return;
    const scene = project.scenes.find((s) => s.id === sceneId);
    if (!scene) return;
    const assigned = scene.characterIds.includes(selectedChar.id);
    updateScene(sceneId, {
      characterIds: assigned
        ? scene.characterIds.filter((id) => id !== selectedChar.id)
        : [...scene.characterIds, selectedChar.id],
    });
  };

  return (
    <div className="flex flex-col h-full w-full bg-[#101216] text-[#F2F4F7] overflow-hidden select-none">
      {/* SUB-HEADER */}
      <header className="h-12 shrink-0 border-b border-[#30353E] bg-[#191C21] px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => setLeftOpen((v) => !v)}
            title="Toggle Character Library"
            className={`p-1.5 rounded border transition-colors ${
              leftOpen
                ? 'border-[#30353E] bg-[#22262D] text-[#F2F4F7]'
                : 'border-transparent text-[#A6ADB8] hover:text-[#F2F4F7]'
            }`}
          >
            <PanelLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#22262D] border border-[#30353E] text-[#A6ADB8]">
              02
            </span>
            <h1 className="text-[14px] font-semibold text-[#F2F4F7] truncate">Cast &amp; Scene Prep</h1>
            <span className="text-[#30353E]">/</span>
            <span className="text-[12px] text-[#A6ADB8] truncate max-w-[200px]">
              {project.title}
            </span>
          </div>
          <span
            className={`hidden sm:inline-flex items-center gap-1 text-[11px] ${
              saveState === 'error' ? 'text-[#E65A62]' : 'text-[#35B779]'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {saveState === 'saving' ? 'Saving...' : saveState === 'error' ? 'Save Failed' : 'Saved'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {notice && (
            <span className="hidden lg:inline-flex text-[11px] px-2.5 py-1 rounded bg-[#22262D] border border-[#30353E] text-[#69A9E8]">
              {notice}
            </span>
          )}
          <button
            onClick={() => exportCharacterBibleJson(project)}
            className="h-8 px-2.5 rounded border border-[#30353E] bg-[#22262D] hover:bg-[#2A2F38] text-[12px] text-[#F2F4F7] inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 text-[#A6ADB8]" />
            <span>Bible JSON</span>
          </button>
          <button
            onClick={() => {
              const report = evaluateStageValidation(project, 'characters');
              if (report.signal === 'RED') {
                flash(`Blocked: ${report.blockers[0]?.title}`);
                return;
              }
              setStageApproval('characters', true, 'Cast, outfits & environment angle refs verified');
              if (selectedChar) {
                setSelectedCharacterId(selectedChar.id);
                const refIds = [
                  selectedChar.upscaledMediaId || selectedChar.referenceMediaId,
                  selectedChar.turnaround?.frontMediaId,
                  selectedChar.turnaround?.threeQuarterMediaId,
                  selectedChar.turnaround?.sideMediaId,
                  selectedChar.turnaround?.expressionsMediaId,
                ].filter((id): id is string => Boolean(id));
                handoffToPage(
                  'storyboard',
                  `Cast (${project.characters.length}) & ${project.scenes.filter((s) => s.environmentRefUrl).length}/${project.scenes.length} Env Plates synced to Board`,
                  {
                    characterId: selectedChar.id,
                    referenceMediaIds: refIds,
                  }
                );
              } else {
                handoffToPage('storyboard', 'Cast & Scene Prep approved & synced to Board');
              }
            }}
            className="h-8 px-3 rounded bg-[#F04B5B] hover:bg-[#DC3D4D] text-[12px] font-medium text-white inline-flex items-center gap-1.5"
          >
            <span>Approve Cast &amp; Open Board</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setRightOpen((v) => !v)}
            title="Toggle Identity Inspector"
            className={`p-1.5 rounded border transition-colors ${
              rightOpen
                ? 'border-[#30353E] bg-[#22262D] text-[#F2F4F7]'
                : 'border-transparent text-[#A6ADB8] hover:text-[#F2F4F7]'
            }`}
          >
            <PanelRight className="w-4 h-4" />
          </button>
        </div>
      </header>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleUploadFile(f);
          e.target.value = '';
        }}
      />

      {/* 3-COLUMN WORKSPACE BODY */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* LEFT CHARACTER LIBRARY */}
        {leftOpen && (
          <>
            <aside
              style={{ width: leftWidth }}
              className="shrink-0 bg-[#191C21] border-r border-[#30353E] flex flex-col min-h-0 overflow-hidden"
            >
              <div className="p-3 border-b border-[#30353E] space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#A6ADB8] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search characters..."
                    className="w-full h-8 pl-8 pr-2.5 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7] placeholder:text-[#A6ADB8]/60 focus:outline-none focus:border-[#F04B5B]"
                  />
                </div>
                <div className="flex items-center justify-between gap-1.5">
                  <div className="grid grid-cols-3 gap-1 flex-1">
                    {(['all', 'incomplete', 'approved'] as CharFilter[]).map((f) => (
                      <button
                        key={f}
                        onClick={() => setFilter(f)}
                        className={`h-6 rounded text-[10px] capitalize border ${
                          filter === f
                            ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F2F4F7]'
                            : 'border-[#30353E] bg-[#22262D] text-[#A6ADB8]'
                        }`}
                      >
                        {f === 'incomplete' ? 'Draft' : f}
                      </button>
                    ))}
                  </div>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as CharSort)}
                    className="h-6 px-1.5 rounded bg-[#22262D] border border-[#30353E] text-[10px] text-[#A6ADB8]"
                  >
                    <option value="recent">Recent</option>
                    <option value="name">Name</option>
                    <option value="used">Used</option>
                  </select>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                {filteredCharacters.map((ch) => {
                  const active = selectedChar?.id === ch.id;
                  const usedCount = sceneUsageMap[ch.id] ?? 0;
                  const isHard = (ch.lockLevel ?? 'hard') === 'hard';
                  return (
                    <div
                      key={ch.id}
                      onClick={() => setSelectedCharacterId(ch.id)}
                      className={`p-2 rounded border cursor-pointer flex items-center gap-2.5 transition-colors ${
                        active
                          ? 'border-[#F04B5B] bg-[#22262D]'
                          : 'border-[#30353E] bg-[#191C21] hover:bg-[#22262D]/70'
                      }`}
                    >
                      <div className="w-10 h-10 rounded bg-[#101216] border border-[#30353E] overflow-hidden shrink-0 flex items-center justify-center">
                        {ch.referenceImageUrl ? (
                          <img
                            src={ch.referenceImageUrl}
                            alt={ch.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="w-4 h-4 text-[#A6ADB8]/50" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[12px] font-medium text-[#F2F4F7] truncate">
                            {ch.name}
                          </span>
                          {isHard ? (
                            <Lock className="w-3 h-3 text-[#35B779] shrink-0" />
                          ) : (
                            <Unlock className="w-3 h-3 text-[#E7A33E] shrink-0" />
                          )}
                        </div>
                        <p className="text-[11px] text-[#A6ADB8] truncate">{ch.role}</p>
                        <div className="flex items-center justify-between mt-1 text-[10px]">
                          <span className="text-[#A6ADB8] font-mono">{usedCount} scenes</span>
                          <span
                            className={
                              ch.approvalStatus === 'approved'
                                ? 'text-[#35B779]'
                                : 'text-[#A6ADB8]'
                            }
                          >
                            {ch.approvalStatus === 'approved' ? 'Approved' : 'Draft'}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="p-2.5 border-t border-[#30353E]">
                <button
                  onClick={() => addCharacter()}
                  className="w-full h-8 rounded bg-[#22262D] hover:bg-[#2A2F38] border border-[#30353E] text-[12px] font-medium text-[#F2F4F7] inline-flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Character</span>
                </button>
              </div>
            </aside>
            <ResizeHandle
              direction="horizontal"
              onDelta={(dx) => setLeftWidth((w) => Math.max(210, Math.min(360, w + dx)))}
            />
          </>
        )}

        {/* CENTER CHARACTER STUDIO + STAGE 02 CAST/OUTFIT/ENV TABS */}
        <main className="flex-1 overflow-y-auto p-5 bg-[#101216] min-w-0">
          {/* Requirements Bar from Stage 01 Idea + Segmented Tabs */}
          <div className="max-w-5xl mx-auto mb-5 rounded-xl bg-[#191C21] border border-[#30353E] p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#101216] border border-[#30353E]">
              <button
                onClick={() => setCastTab('cast')}
                className={`h-7 px-3 rounded-md text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                  castTab === 'cast'
                    ? 'bg-[#22262D] text-[#F2F4F7] border border-[#30353E]'
                    : 'text-[#A6ADB8] hover:text-[#F2F4F7]'
                }`}
              >
                <User className="w-3.5 h-3.5 text-[#F04B5B]" />
                <span>Cast &amp; Turnarounds ({project.characters.length})</span>
              </button>
              <button
                onClick={() => setCastTab('outfits')}
                className={`h-7 px-3 rounded-md text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                  castTab === 'outfits'
                    ? 'bg-[#22262D] text-[#F2F4F7] border border-[#30353E]'
                    : 'text-[#A6ADB8] hover:text-[#F2F4F7]'
                }`}
              >
                <Shirt className="w-3.5 h-3.5 text-[#69A9E8]" />
                <span>Outfits &amp; Wardrobe</span>
              </button>
              <button
                onClick={() => setCastTab('environments')}
                className={`h-7 px-3 rounded-md text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                  castTab === 'environments'
                    ? 'bg-[#22262D] text-[#F2F4F7] border border-[#30353E]'
                    : 'text-[#A6ADB8] hover:text-[#F2F4F7]'
                }`}
              >
                <MapPin className="w-3.5 h-3.5 text-[#35B779]" />
                <span>Scene Env &amp; Angles ({project.scenes.length})</span>
              </button>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-[#A6ADB8]">
              <span className="px-2 py-1 rounded bg-[#22262D] border border-[#30353E] font-mono">
                Idea Req: {project.scenes.length} cuts · {project.scenes.filter((s) => s.environmentRefUrl).length}/{project.scenes.length} env plates
              </span>
              <button
                onClick={handleGenerateAllMissingRefs}
                disabled={busySlot !== null}
                className="h-7 px-2.5 rounded bg-[#22262D] hover:bg-[#2A2F38] border border-[#30353E] text-[11px] text-[#F2F4F7] inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Layers className="w-3.5 h-3.5 text-[#F04B5B]" />
                <span>Generate Missing Env &amp; Cast</span>
              </button>
            </div>
          </div>

          {castTab === 'environments' ? (
            <div className="max-w-5xl mx-auto space-y-4">
              <div className="p-4 rounded-xl bg-[#191C21] border border-[#30353E] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[14px] font-semibold text-[#F2F4F7] flex items-center gap-2">
                    <Camera className="w-4 h-4 text-[#35B779]" />
                    Scene Environments, Camera Angles &amp; Shot Prep (From 01 Idea)
                  </h2>
                  <p className="text-[11px] text-[#A6ADB8] mt-0.5">
                    Review and generate location &amp; camera angle plates for every cut planned in Idea. Stage 03 Board inherits these directly.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {project.scenes.map((sc) => {
                  const busy = busySlot === `env_${sc.id}`;
                  const assignedCast = project.characters.filter((c) => sc.characterIds.includes(c.id));
                  return (
                    <div
                      key={sc.id}
                      className="rounded-xl bg-[#191C21] border border-[#30353E] overflow-hidden flex flex-col"
                    >
                      <div className="px-3.5 py-2.5 border-b border-[#30353E] bg-[#1D2128] flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[#22262D] border border-[#30353E] text-[#F2F4F7]">
                            S{String(sc.order).padStart(2, '0')}
                          </span>
                          <span className="text-[13px] font-semibold text-[#F2F4F7] truncate">
                            {sc.title}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-[#A6ADB8]">
                          {sc.durationSec}s · {sc.shotType || 'Medium'}
                        </span>
                      </div>

                      <div className="p-3.5 space-y-3">
                        <div className="aspect-video rounded-lg bg-[#101216] border border-[#30353E] overflow-hidden relative flex items-center justify-center">
                          {sc.environmentRefUrl ? (
                            <>
                              <img
                                src={sc.environmentRefUrl}
                                alt={`${sc.title} environment plate`}
                                onDoubleClick={() => setEnvLightboxSceneId(sc.id)}
                                className="w-full h-full object-cover cursor-zoom-in"
                              />
                              <button
                                onClick={() => setEnvLightboxSceneId(sc.id)}
                                title="Zoom Environment Plate"
                                className="absolute bottom-2 right-2 p-1.5 rounded-full bg-black/60 border border-white/15 text-white hover:bg-black/80"
                              >
                                <Maximize2 className="w-3.5 h-3.5" />
                              </button>
                              <span className="absolute top-2 left-2 text-[10px] px-2 py-0.5 rounded-full bg-[#101216]/85 border border-[#35B779]/40 text-[#35B779]">
                                Env &amp; Angle Ready
                              </span>
                            </>
                          ) : (
                            <div className="text-center text-[#A6ADB8]/50 space-y-1">
                              <MapPin className="w-6 h-6 mx-auto" />
                              <span className="text-[11px] block">No Environment Plate Yet</span>
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[10px] uppercase tracking-wider text-[#A6ADB8]">Location / Environment</label>
                            <input
                              value={sc.location ?? ''}
                              onChange={(e) => updateScene(sc.id, { location: e.target.value })}
                              placeholder="Wet neon alley, Rooftop..."
                              className="mt-1 w-full h-7 px-2 rounded bg-[#22262D] border border-[#30353E] text-[11px] text-[#F2F4F7] focus:outline-none focus:border-[#F04B5B]"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] uppercase tracking-wider text-[#A6ADB8]">Camera Angle</label>
                            <input
                              value={sc.cameraAngle ?? ''}
                              onChange={(e) => updateScene(sc.id, { cameraAngle: e.target.value })}
                              placeholder="Low Angle / Eye Level"
                              className="mt-1 w-full h-7 px-2 rounded bg-[#22262D] border border-[#30353E] text-[11px] text-[#F2F4F7] focus:outline-none focus:border-[#F04B5B]"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] uppercase tracking-wider text-[#A6ADB8]">Shot Framing</label>
                            <input
                              value={sc.shotType ?? ''}
                              onChange={(e) => updateScene(sc.id, { shotType: e.target.value })}
                              placeholder="Wide Establishing / Close-Up"
                              className="mt-1 w-full h-7 px-2 rounded bg-[#22262D] border border-[#30353E] text-[11px] text-[#F2F4F7] focus:outline-none focus:border-[#F04B5B]"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] uppercase tracking-wider text-[#A6ADB8]">Lens &amp; Move</label>
                            <input
                              value={`${sc.lensComposition ?? '35mm'} · ${sc.cameraMove ?? 'Static'}`}
                              onChange={(e) => {
                                const [lens, move] = e.target.value.split('·').map((x) => x.trim());
                                updateScene(sc.id, {
                                  lensComposition: lens || sc.lensComposition,
                                  cameraMove: (move || sc.cameraMove) as any,
                                });
                              }}
                              className="mt-1 w-full h-7 px-2 rounded bg-[#22262D] border border-[#30353E] text-[11px] text-[#F2F4F7] focus:outline-none focus:border-[#F04B5B]"
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <div className="flex flex-wrap gap-1">
                            {assignedCast.length > 0 ? (
                              assignedCast.map((c) => (
                                <span
                                  key={c.id}
                                  className="text-[10px] px-1.5 py-0.5 rounded bg-[#22262D] border border-[#30353E] text-[#A6ADB8]"
                                >
                                  {c.name}
                                </span>
                              ))
                            ) : (
                              <span className="text-[10px] text-[#A6ADB8]/70">Establishing / No cast assigned</span>
                            )}
                          </div>
                          <button
                            onClick={() => handleGenerateSceneEnvPlate(sc.id)}
                            disabled={busySlot !== null}
                            className="h-7 px-2.5 rounded bg-[#F04B5B] hover:bg-[#DC3D4D] text-[11px] font-medium text-white inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0"
                          >
                            {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                            <span>{sc.environmentRefUrl ? 'Regenerate Env' : 'Generate Env Plate'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : !selectedChar ? (
            <div className="h-64 flex flex-col items-center justify-center text-center space-y-3">
              <User className="w-8 h-8 text-[#A6ADB8]" />
              <p className="text-[14px] font-medium text-[#F2F4F7]">No character selected</p>
              <button
                onClick={() => addCharacter()}
                className="h-8 px-3.5 rounded bg-[#F04B5B] hover:bg-[#DC3D4D] text-[12px] font-medium text-white inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Create First Character
              </button>
            </div>
          ) : (
            <div className="max-w-5xl mx-auto space-y-5">
              {castTab === 'cast' && (
                <>
              {/* Primary Portrait + Summary Card */}
              <section className="p-4 rounded bg-[#191C21] border border-[#30353E] grid grid-cols-1 md:grid-cols-[240px_1fr] gap-4">
                <div className="space-y-2">
                  <div className="aspect-square rounded bg-[#101216] border border-[#30353E] overflow-hidden relative flex items-center justify-center">
                    {selectedChar.upscaledImageUrl || selectedChar.referenceImageUrl ? (
                      <>
                        <img
                          src={selectedChar.upscaledImageUrl || selectedChar.referenceImageUrl}
                          alt={selectedChar.name}
                          onDoubleClick={() => setLightboxOpen(true)}
                          className="w-full h-full object-cover cursor-zoom-in"
                        />
                        <button
                          onClick={() => setLightboxOpen(true)}
                          title="Full-Screen Zoom & Review"
                          className="absolute bottom-2 right-2 p-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-white hover:bg-black/80 cursor-pointer"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      <div className="text-center text-[#A6ADB8]/50 space-y-1">
                        <User className="w-8 h-8 mx-auto" />
                        <span className="text-[11px] block">Primary Portrait</span>
                      </div>
                    )}
                    {selectedChar.upscaledImageUrl && (
                      <span className="absolute top-2 right-2 text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#101216]/90 border border-[#35B779]/50 text-[#35B779]">
                        4x HD
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => handleGenerateImage('primary')}
                      disabled={busySlot !== null}
                      className="h-8 rounded bg-[#F04B5B] hover:bg-[#DC3D4D] text-[11px] font-medium text-white inline-flex items-center justify-center gap-1 disabled:opacity-50"
                    >
                      {busySlot === 'primary' ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Sparkles className="w-3 h-3" />
                      )}
                      <span>Generate</span>
                    </button>
                    <button
                      onClick={() => {
                        uploadTargetRef.current = 'primary';
                        fileInputRef.current?.click();
                      }}
                      className="h-8 rounded bg-[#22262D] hover:bg-[#2A2F38] border border-[#30353E] text-[11px] text-[#F2F4F7] inline-flex items-center justify-center gap-1"
                    >
                      <Upload className="w-3 h-3 text-[#A6ADB8]" />
                      <span>Upload</span>
                    </button>
                  </div>
                  <button
                    onClick={handleUpscalePrimary}
                    disabled={!selectedChar.referenceImageUrl || busySlot !== null}
                    className="w-full h-7 rounded bg-[#22262D] hover:bg-[#2A2F38] border border-[#30353E] text-[11px] text-[#A6ADB8] hover:text-[#F2F4F7] inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
                  >
                    {busySlot === 'upscale' ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Wand2 className="w-3 h-3" />
                    )}
                    <span>Upscale Portrait 4x</span>
                  </button>
                </div>

                <div className="flex flex-col justify-between space-y-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="text-[18px] font-semibold text-[#F2F4F7]">
                          {selectedChar.name}
                        </h2>
                        <p className="text-[12px] text-[#A6ADB8]">
                          {selectedChar.role} · Age {selectedChar.age} · Seed #{selectedChar.seed}
                        </p>
                      </div>
                      <span
                        className={`text-[11px] px-2 py-0.5 rounded border inline-flex items-center gap-1 ${
                          (selectedChar.lockLevel ?? 'hard') === 'hard'
                            ? 'border-[#35B779]/40 bg-[#35B779]/10 text-[#35B779]'
                            : 'border-[#E7A33E]/40 bg-[#E7A33E]/10 text-[#E7A33E]'
                        }`}
                      >
                        {(selectedChar.lockLevel ?? 'hard') === 'hard' ? (
                          <Lock className="w-3 h-3" />
                        ) : (
                          <Unlock className="w-3 h-3" />
                        )}
                        {(selectedChar.lockLevel ?? 'hard') === 'hard'
                          ? 'Hard Identity Lock'
                          : 'Soft Preference'}
                      </span>
                    </div>
                    <p className="mt-3 text-[12px] text-[#F2F4F7]/90 leading-relaxed select-text">
                      {selectedChar.appearance || 'Describe facial features and silhouette in the right inspector.'}
                    </p>
                    <p className="mt-1.5 text-[12px] text-[#A6ADB8] select-text">
                      <strong className="text-[#F2F4F7]">Primary Wardrobe:</strong>{' '}
                      {selectedChar.outfit || 'Not set'}
                    </p>
                  </div>

                  {/* Continuity Banner */}
                  <div className="p-3 rounded bg-[#22262D] border border-[#30353E] text-[11px] text-[#A6ADB8] flex items-start gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#69A9E8] shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-[#F2F4F7]">Master Profile Protection:</strong> Scene-level
                      prompts inherit this character&apos;s identity without silently overwriting the master
                      profile.
                    </div>
                  </div>
                </div>
              </section>

              {/* 4-Angle Turnaround Reference Gallery */}
              <section className="p-4 rounded bg-[#191C21] border border-[#30353E] space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-[13px] font-semibold text-[#F2F4F7]">
                      4-Angle Reference Gallery
                    </h3>
                    <p className="text-[11px] text-[#A6ADB8]">
                      Consistent reference angles used by Images & Video generation
                    </p>
                  </div>
                  <button
                    onClick={handleGenerateAllAngles}
                    disabled={busySlot !== null}
                    className="h-8 px-3 rounded bg-[#22262D] hover:bg-[#2A2F38] border border-[#30353E] text-[12px] text-[#F2F4F7] inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#F04B5B]" />
                    <span>Generate All 4 Angles</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {TURNAROUND_SLOTS.map((slot) => {
                    const img = selectedChar.turnaround?.[slot.key];
                    const busy = busySlot === slot.key;
                    return (
                      <div
                        key={slot.key}
                        className="rounded bg-[#22262D] border border-[#30353E] overflow-hidden flex flex-col"
                      >
                        <div className="aspect-video bg-[#101216] relative flex items-center justify-center border-b border-[#30353E]">
                          {img ? (
                            <img
                              src={img}
                              alt={slot.label}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-[11px] text-[#A6ADB8]/50">{slot.label}</span>
                          )}
                        </div>
                        <div className="p-2 flex items-center justify-between gap-1">
                          <span className="text-[11px] font-medium text-[#F2F4F7] truncate">
                            {slot.label}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => handleGenerateImage(slot.key)}
                              disabled={busySlot !== null}
                              title={`Generate ${slot.label}`}
                              className="p-1 rounded bg-[#191C21] border border-[#30353E] text-[#F2F4F7] hover:border-[#F04B5B] disabled:opacity-40"
                            >
                              {busy ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Sparkles className="w-3 h-3 text-[#F04B5B]" />
                              )}
                            </button>
                            <button
                              onClick={() => {
                                uploadTargetRef.current = slot.key;
                                fileInputRef.current?.click();
                              }}
                              title={`Upload ${slot.label}`}
                              className="p-1 rounded bg-[#191C21] border border-[#30353E] text-[#A6ADB8] hover:text-[#F2F4F7]"
                            >
                              <Upload className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
                </>
              )}

              {castTab === 'outfits' && (
              /* Outfit Variants Manager with Generated Look Previews */
              <section className="p-4 rounded-xl bg-[#191C21] border border-[#30353E] space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-[13px] font-semibold text-[#F2F4F7] flex items-center gap-2">
                    <Shirt className="w-4 h-4 text-[#69A9E8]" />
                    Outfits &amp; Wardrobe for {selectedChar.name} ({(selectedChar.outfitVariants ?? []).length})
                  </h3>
                  <span className="text-[11px] text-[#A6ADB8]">
                    Keep face identity locked while generating wardrobe variations per scene
                  </span>
                </div>

                {(selectedChar.outfitVariants ?? []).length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {(selectedChar.outfitVariants ?? []).map((variant) => {
                      const busy = busySlot === `outfit_${variant.id}`;
                      return (
                        <div
                          key={variant.id}
                          className="p-3 rounded-lg bg-[#22262D] border border-[#30353E] flex gap-3 items-start"
                        >
                          <div className="w-20 h-20 shrink-0 rounded bg-[#101216] border border-[#30353E] overflow-hidden flex items-center justify-center">
                            {variant.imageUrl ? (
                              <img
                                src={variant.imageUrl}
                                alt={variant.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Shirt className="w-5 h-5 text-[#A6ADB8]/40" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <div className="text-[12px] font-medium text-[#F2F4F7] truncate">
                                {variant.name}
                              </div>
                              <button
                                onClick={() => handleRemoveOutfitVariant(variant.id)}
                                className="p-1 text-[#A6ADB8] hover:text-[#E65A62]"
                                title="Remove outfit variant"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <p className="text-[11px] text-[#A6ADB8] mt-0.5 line-clamp-2">{variant.description}</p>
                            <button
                              onClick={() => handleGenerateOutfitPreview(variant.id)}
                              disabled={busySlot !== null}
                              className="mt-2 h-6 px-2.5 rounded bg-[#191C21] hover:bg-[#2A2F38] border border-[#30353E] text-[10px] font-medium text-[#F2F4F7] inline-flex items-center gap-1 disabled:opacity-50"
                            >
                              {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3 text-[#F04B5B]" />}
                              <span>{variant.imageUrl ? 'Regenerate Look' : 'Generate Look'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-[180px_1fr_auto] gap-2">
                  <input
                    value={newOutfitName}
                    onChange={(e) => setNewOutfitName(e.target.value)}
                    placeholder="Variant name (e.g. Formal)"
                    className="h-8 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7] focus:outline-none focus:border-[#F04B5B]"
                  />
                  <input
                    value={newOutfitDesc}
                    onChange={(e) => setNewOutfitDesc(e.target.value)}
                    placeholder="Outfit details (fabric, colors, accessories)..."
                    className="h-8 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7] focus:outline-none focus:border-[#F04B5B]"
                  />
                  <button
                    onClick={handleAddOutfitVariant}
                    disabled={!newOutfitName.trim()}
                    className="h-8 px-3 rounded bg-[#22262D] hover:bg-[#2A2F38] border border-[#30353E] text-[12px] text-[#F2F4F7] disabled:opacity-40 inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>
              </section>
              )}
            </div>
          )}
        </main>

        {/* RIGHT IDENTITY INSPECTOR */}
        {rightOpen && selectedChar && (
          <>
            <ResizeHandle
              direction="horizontal"
              onDelta={(dx) => setRightWidth((w) => Math.max(270, Math.min(430, w - dx)))}
            />
            <aside
              style={{ width: rightWidth }}
              className="shrink-0 bg-[#191C21] border-l border-[#30353E] flex flex-col min-h-0 overflow-hidden"
            >
              <div className="h-10 shrink-0 px-3 border-b border-[#30353E] flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A6ADB8]">
                  Identity Inspector
                </span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => duplicateCharacter(selectedChar.id)}
                    title="Duplicate Character"
                    className="p-1 rounded text-[#A6ADB8] hover:text-[#F2F4F7]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  {confirmDeleteId === selectedChar.id ? (
                    <button
                      onClick={() => {
                        deleteCharacter(selectedChar.id);
                        setConfirmDeleteId(null);
                      }}
                      title={`Used in ${sceneUsageMap[selectedChar.id] ?? 0} scene(s)`}
                      className="px-2 py-0.5 rounded bg-[#E65A62] text-white text-[10px] font-medium"
                    >
                      Delete ({sceneUsageMap[selectedChar.id] ?? 0} scenes)?
                    </button>
                  ) : (
                    <button
                      onClick={() => setConfirmDeleteId(selectedChar.id)}
                      title="Delete Character"
                      className="p-1 rounded text-[#A6ADB8] hover:text-[#E65A62]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-3.5 select-text">
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#A6ADB8]">Name</label>
                    <input
                      value={selectedChar.name}
                      onChange={(e) => updateCharacter(selectedChar.id, { name: e.target.value })}
                      className="w-full h-8 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7] focus:outline-none focus:border-[#F04B5B]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#A6ADB8]">Age</label>
                    <input
                      value={selectedChar.age}
                      onChange={(e) => updateCharacter(selectedChar.id, { age: e.target.value })}
                      className="w-full h-8 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7] focus:outline-none focus:border-[#F04B5B]"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-[#A6ADB8]">Role / Archetype</label>
                  <input
                    value={selectedChar.role}
                    onChange={(e) => updateCharacter(selectedChar.id, { role: e.target.value })}
                    className="w-full h-8 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7] focus:outline-none focus:border-[#F04B5B]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-[#A6ADB8]">Face, Hair &amp; Appearance Summary</label>
                  <textarea
                    value={selectedChar.appearance}
                    onChange={(e) =>
                      updateCharacter(selectedChar.id, { appearance: e.target.value })
                    }
                    rows={2}
                    className="w-full p-2 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7] focus:outline-none focus:border-[#F04B5B]"
                  />
                </div>

                {/* Structured Character Bible Details */}
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={selectedChar.facialTraits ?? ''}
                    onChange={(e) => updateCharacter(selectedChar.id, { facialTraits: e.target.value })}
                    placeholder="Facial features (jaw, eyes, scar)"
                    className="h-7 px-2 rounded bg-[#22262D] border border-[#30353E] text-[11px] text-[#F2F4F7]"
                  />
                  <input
                    value={selectedChar.hairstyle ?? ''}
                    onChange={(e) => updateCharacter(selectedChar.id, { hairstyle: e.target.value })}
                    placeholder="Hairstyle & hair color"
                    className="h-7 px-2 rounded bg-[#22262D] border border-[#30353E] text-[11px] text-[#F2F4F7]"
                  />
                  <input
                    value={selectedChar.skinTone ?? ''}
                    onChange={(e) => updateCharacter(selectedChar.id, { skinTone: e.target.value })}
                    placeholder="Skin tone / complexion"
                    className="h-7 px-2 rounded bg-[#22262D] border border-[#30353E] text-[11px] text-[#F2F4F7]"
                  />
                  <input
                    value={selectedChar.bodyProportions ?? ''}
                    onChange={(e) => updateCharacter(selectedChar.id, { bodyProportions: e.target.value })}
                    placeholder="Body build & height"
                    className="h-7 px-2 rounded bg-[#22262D] border border-[#30353E] text-[11px] text-[#F2F4F7]"
                  />
                </div>
                <input
                  value={selectedChar.expressionGuidelines ?? ''}
                  onChange={(e) =>
                    updateCharacter(selectedChar.id, { expressionGuidelines: e.target.value })
                  }
                  placeholder="Expression guidelines (calm, fierce, stoic gaze...)"
                  className="w-full h-7 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[11px] text-[#F2F4F7]"
                />

                <div className="space-y-1">
                  <label className="text-[11px] text-[#A6ADB8]">Primary Wardrobe</label>
                  <textarea
                    value={selectedChar.outfit}
                    onChange={(e) => updateCharacter(selectedChar.id, { outfit: e.target.value })}
                    rows={2}
                    className="w-full p-2 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7] focus:outline-none focus:border-[#F04B5B]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-[#A6ADB8]">Voice Style & Delivery Notes</label>
                  <input
                    value={selectedChar.voiceStyle}
                    onChange={(e) =>
                      updateCharacter(selectedChar.id, { voiceStyle: e.target.value })
                    }
                    className="w-full h-8 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7] focus:outline-none focus:border-[#F04B5B]"
                  />
                </div>

                {/* Consistency Lock Model (Unlocked | Soft Lock | Hard Lock — Guide Section 6.5) */}
                <div className="pt-2 border-t border-[#30353E] space-y-2">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-[#A6ADB8]">
                    Consistency Lock Model
                  </label>
                  <div className="grid grid-cols-3 gap-1">
                    <button
                      onClick={() => updateCharacter(selectedChar.id, { lockLevel: 'unlocked' })}
                      className={`h-8 rounded text-[10px] border inline-flex items-center justify-center gap-1 ${
                        selectedChar.lockLevel === 'unlocked'
                          ? 'border-[#69A9E8] bg-[#69A9E8]/15 text-[#69A9E8]'
                          : 'border-[#30353E] bg-[#22262D] text-[#A6ADB8]'
                      }`}
                    >
                      <Unlock className="w-3 h-3" />
                      Unlocked
                    </button>
                    <button
                      onClick={() => updateCharacter(selectedChar.id, { lockLevel: 'soft' })}
                      className={`h-8 rounded text-[10px] border inline-flex items-center justify-center gap-1 ${
                        selectedChar.lockLevel === 'soft'
                          ? 'border-[#E7A33E] bg-[#E7A33E]/15 text-[#E7A33E]'
                          : 'border-[#30353E] bg-[#22262D] text-[#A6ADB8]'
                      }`}
                    >
                      <Unlock className="w-3 h-3" />
                      Soft Lock
                    </button>
                    <button
                      onClick={() => updateCharacter(selectedChar.id, { lockLevel: 'hard' })}
                      className={`h-8 rounded text-[10px] border inline-flex items-center justify-center gap-1 ${
                        (selectedChar.lockLevel ?? 'hard') === 'hard'
                          ? 'border-[#35B779] bg-[#35B779]/15 text-[#35B779]'
                          : 'border-[#30353E] bg-[#22262D] text-[#A6ADB8]'
                      }`}
                    >
                      <Lock className="w-3 h-3" />
                      Hard Lock
                    </button>
                  </div>
                  <p className="text-[10px] text-[#A6ADB8]">
                    {selectedChar.lockLevel === 'unlocked'
                      ? 'Early exploration: free to vary identity fields across scenes.'
                      : selectedChar.lockLevel === 'soft'
                      ? 'Approved base identity is default; scene-specific outfit/style overrides allowed.'
                      : 'Identity-critical traits fixed in all generation prompts; override requires unlock.'}
                  </p>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#A6ADB8]">
                      Continuity Rules (Must Keep / Never Change)
                    </label>
                    <textarea
                      value={selectedChar.continuityRules ?? ''}
                      onChange={(e) =>
                        updateCharacter(selectedChar.id, { continuityRules: e.target.value })
                      }
                      rows={2}
                      placeholder="Always keep scar on left brow, matte black collar..."
                      className="w-full p-2 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7] placeholder:text-[#A6ADB8]/50 focus:outline-none focus:border-[#F04B5B]"
                    />
                  </div>
                </div>

                {/* Seed & Master Visual Prompt */}
                <div className="pt-2 border-t border-[#30353E] space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] text-[#A6ADB8]">Consistency Seed</label>
                    <button
                      onClick={() =>
                        updateCharacter(selectedChar.id, {
                          seed: Math.floor(Math.random() * 900000) + 100000,
                        })
                      }
                      className="text-[10px] text-[#69A9E8] hover:underline inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-2.5 h-2.5" />
                      Randomize
                    </button>
                  </div>
                  <input
                    type="number"
                    value={selectedChar.seed}
                    onChange={(e) =>
                      updateCharacter(selectedChar.id, { seed: Number(e.target.value) || 100000 })
                    }
                    className="w-full h-8 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[12px] font-mono text-[#F2F4F7]"
                  />
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#A6ADB8]">Master Visual Prompt</label>
                    <textarea
                      value={selectedChar.visualPrompt}
                      onChange={(e) =>
                        updateCharacter(selectedChar.id, { visualPrompt: e.target.value })
                      }
                      rows={3}
                      className="w-full p-2 rounded bg-[#22262D] border border-[#30353E] text-[11px] font-mono text-[#F2F4F7] focus:outline-none focus:border-[#F04B5B]"
                    />
                    {selectedChar.lockLevel === 'hard' &&
                      validatePromptRequest({
                        prompt: selectedChar.visualPrompt,
                        taskKind: 'character',
                        characters: [selectedChar],
                      }).issues.map((iss, idx) => (
                        <div key={idx} className="text-[10px] text-amber-300 bg-amber-500/10 border border-amber-400/30 rounded px-2 py-1">
                          {iss.message}
                        </div>
                      ))}
                  </div>
                </div>

                {/* Assigned Scenes */}
                <div className="pt-2 border-t border-[#30353E] space-y-1.5">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-[#A6ADB8] flex items-center gap-1.5">
                    <Film className="w-3.5 h-3.5" />
                    Assigned Scenes ({sceneUsageMap[selectedChar.id] ?? 0})
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {project.scenes.map((sc) => {
                      const assigned = sc.characterIds.includes(selectedChar.id);
                      return (
                        <button
                          key={sc.id}
                          onClick={() => toggleSceneAssignment(sc.id)}
                          className={`px-2 py-1 rounded text-[11px] font-mono border transition-colors ${
                            assigned
                              ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F2F4F7]'
                              : 'border-[#30353E] bg-[#22262D] text-[#A6ADB8]'
                          }`}
                        >
                          S{String(sc.order).padStart(2, '0')}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </aside>
          </>
        )}
      </div>

      {/* CONTEXTUAL FOOTER */}
      <footer className="h-11 shrink-0 border-t border-[#30353E] bg-[#191C21] px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-[11px] text-[#A6ADB8]">
          <span>{project.characters.length} Cast Members</span>
          {selectedChar && (
            <>
              <span>·</span>
              <span>{refCount}/5 References Ready</span>
              <span>·</span>
              <span>{sceneUsageMap[selectedChar.id] ?? 0} Assigned Scenes</span>
            </>
          )}
        </div>

        {selectedChar && (
          <button
            onClick={() =>
              updateCharacter(selectedChar.id, {
                approvalStatus: selectedChar.approvalStatus === 'approved' ? 'draft' : 'approved',
              })
            }
            className={`h-7 px-3 rounded border text-[12px] font-medium inline-flex items-center gap-1.5 ${
              selectedChar.approvalStatus === 'approved'
                ? 'border-[#35B779]/40 bg-[#35B779]/15 text-[#35B779]'
                : 'border-[#30353E] bg-[#22262D] hover:bg-[#2A2F38] text-[#F2F4F7]'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>
              {selectedChar.approvalStatus === 'approved'
                ? 'Character Approved'
                : 'Approve Character'}
            </span>
          </button>
        )}
      </footer>

      {selectedChar && (selectedChar.upscaledImageUrl || selectedChar.referenceImageUrl) && (
        <MediaLightboxModal
          open={lightboxOpen}
          onClose={() => setLightboxOpen(false)}
          title={`${selectedChar.name} · Primary Portrait`}
          mediaType="image"
          mediaUrl={(selectedChar.upscaledImageUrl || selectedChar.referenceImageUrl)!}
          prompt={selectedChar.visualPrompt || buildBasePrompt(selectedChar)}
          approved={selectedChar.approvalStatus === 'approved'}
          onPromptChange={(next) => updateCharacter(selectedChar.id, { visualPrompt: next })}
          onApprove={() => updateCharacter(selectedChar.id, { approvalStatus: 'approved' })}
          onReject={() => updateCharacter(selectedChar.id, { approvalStatus: 'draft' })}
          onRegenerate={async () => {
            await handleGenerateImage('primary');
          }}
        />
      )}

      {(() => {
        const envScene = envLightboxSceneId
          ? project.scenes.find((s) => s.id === envLightboxSceneId)
          : null;
        if (!envScene?.environmentRefUrl) return null;
        return (
          <MediaLightboxModal
            open={true}
            onClose={() => setEnvLightboxSceneId(null)}
            title={`S${String(envScene.order).padStart(2, '0')} · ${envScene.location || envScene.title} (${envScene.cameraAngle || 'Eye Level'})`}
            mediaType="image"
            mediaUrl={envScene.environmentRefUrl}
            prompt={envScene.visualPrompt || envScene.description}
            approved={Boolean(envScene.environmentRefUrl)}
            onPromptChange={(next) => updateScene(envScene.id, { visualPrompt: next })}
            onApprove={() => setEnvLightboxSceneId(null)}
            onReject={() =>
              updateScene(envScene.id, { environmentRefUrl: undefined, environmentRefMediaId: undefined })
            }
            onRegenerate={async () => {
              await handleGenerateSceneEnvPlate(envScene.id);
            }}
          />
        );
      })()}
    </div>
  );
}
