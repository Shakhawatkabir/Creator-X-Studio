import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Copy,
  Download,
  Film,
  History,
  Layers,
  Loader2,
  Lock,
  MapPin,
  Maximize2,
  PanelLeft,
  PanelRight,
  Plus,
  RefreshCw,
  RotateCcw,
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
  formatGenerationError,
  generateAIImage,
  upscaleImageLocal,
  type FormattedGenerationError,
  type ImageReferenceInput,
} from '../services/aiEngine';
import { GenerationErrorBanner } from '../components/ui/GenerationErrorBanner';
import { evaluateStageValidation } from '../services/approvalEngine';
import { runPromptDoctorRepair, validatePromptRequest } from '../services/promptDoctor';
import { persistImageSourceToVault } from '../utils/mediaDb';
import { exportCharacterBibleJson } from '../utils/exporters';
import { ResizeHandle } from '../components/ui/ResizeHandle';
import { QuickOptionSelect } from '../components/ui/QuickOptionSelect';
import { StudioModal } from '../design';
import { characterGraphId, getShotSyncStatus, sceneGraphId, shotGraphId } from '../services/projectGraph';
import { MediaLightboxModal } from '../components/ui/MediaLightboxModal';
import { SceneAppearancesGallery } from '../components/cast/SceneAppearancesGallery';
import type { CharacterProfile, CharacterTraitLocks } from '../types/studio';

type CharFilter = 'all' | 'incomplete' | 'approved';
type CharSort = 'recent' | 'name' | 'used';
type TurnaroundSlot = 'fullBody' | 'front' | 'side' | 'threeQuarter' | 'back' | 'expressions';
type CastWorkspaceTab = 'cast' | 'appearances' | 'outfits' | 'environments';

const TRAIT_LOCK_ITEMS: { key: keyof CharacterTraitLocks; label: string; hint: string }[] = [
  { key: 'faceLock', label: 'Face', hint: 'Facial bone structure, eyes, nose, age marks' },
  { key: 'hairLock', label: 'Hair', hint: 'Hairstyle silhouette, length, color & part' },
  { key: 'wardrobeLock', label: 'Wardrobe', hint: 'Primary outfit cut & garment continuity' },
  { key: 'paletteLock', label: 'Color Palette', hint: 'Signature garment & skin/lighting tones' },
  { key: 'proportionLock', label: 'Proportions', hint: 'Build, height & shoulder silhouette' },
  { key: 'accessoriesLock', label: 'Accessories', hint: 'Glasses, jewelry, satchel, badges' },
  { key: 'featureLock', label: 'Features', hint: 'Scars, tattoos, freckles & distinct marks' },
];

function resolveTraitLocks(char: CharacterProfile): CharacterTraitLocks {
  const isHard = (char.lockLevel ?? 'hard') === 'hard';
  const isUnlocked = char.lockLevel === 'unlocked';
  return {
    faceLock: char.traitLocks?.faceLock ?? !isUnlocked,
    hairLock: char.traitLocks?.hairLock ?? !isUnlocked,
    wardrobeLock: char.traitLocks?.wardrobeLock ?? isHard,
    paletteLock: char.traitLocks?.paletteLock ?? !isUnlocked,
    proportionLock: char.traitLocks?.proportionLock ?? isHard,
    accessoriesLock: char.traitLocks?.accessoriesLock ?? false,
    featureLock: char.traitLocks?.featureLock ?? !isUnlocked,
  };
}

const TURNAROUND_SLOTS: { key: TurnaroundSlot; label: string; promptHint: string }[] = [
  { key: 'fullBody', label: 'Full-Body Ref', promptHint: 'full-body standing character design sheet, head-to-toe proportions and silhouette, neutral studio backdrop' },
  { key: 'front', label: 'Front View', promptHint: 'front-facing portrait, neutral studio lighting, clear symmetrical facial features' },
  { key: 'side', label: 'Side Profile', promptHint: 'clean side profile view, consistent hairstyle and outfit silhouette, studio backdrop' },
  { key: 'threeQuarter', label: '3/4 View', promptHint: 'three-quarter angle cinematic character sheet shot, balanced key light' },
  { key: 'back', label: 'Back View', promptHint: 'rear back-facing turnaround view showing back hairstyle, coat collar, seams and full back silhouette, neutral studio backdrop' },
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
    appendCharacterReferenceVersion,
    updateScene,
    updateProjectMeta,
    addBlueprintChangeRequest,
    resyncShotCharacters,
    addGenerationTask,
    updateGenerationTask,
    setStageApproval,
    handoffToPage,
  } = useStudioStore();

  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);
  const [showAllTurnarounds, setShowAllTurnarounds] = useState(false);
  const [compareLookVersion, setCompareLookVersion] = useState<number | null>(null);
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
  const [slotLightbox, setSlotLightbox] = useState<
    | { kind: 'turnaround'; slot: TurnaroundSlot; label: string; url: string }
    | { kind: 'outfit'; outfitId: string; label: string; url: string }
    | null
  >(null);
  const [envLightboxSceneId, setEnvLightboxSceneId] = useState<string | null>(null);
  const [generationError, setGenerationError] = useState<FormattedGenerationError | null>(null);
  const retryFnRef = useRef<(() => void) | null>(null);
  const [fixingPrompt, setFixingPrompt] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const uploadTargetRef = useRef<'primary' | TurnaroundSlot>('primary');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stageValidation = useMemo(() => evaluateStageValidation(project, 'characters'), [project]);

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
    if (t?.fullBody) count++;
    if (t?.front) count++;
    if (t?.side) count++;
    if (t?.threeQuarter) count++;
    if (t?.expressions) count++;
    return count;
  }, [selectedChar]);

  const buildBasePrompt = (char: CharacterProfile) =>
    char.visualPrompt.trim() ||
    `Character sheet portrait of ${char.name}, ${char.age}yo ${char.role}, ${char.appearance}, wearing ${char.outfit}. ${char.continuityRules ?? ''}`;

  const handleGenerateImage = async (
    target: 'primary' | TurnaroundSlot,
    charOverride?: CharacterProfile
  ) => {
    const char = charOverride ?? selectedChar;
    if (!char || busySlot) return;
    setGenerationError(null);
    retryFnRef.current = () => void handleGenerateImage(target, char);
    setBusySlot(target);
    const slotInfo = TURNAROUND_SLOTS.find((s) => s.key === target);
    const prompt =
      target === 'primary'
        ? `${buildBasePrompt(char)}, hero character portrait, studio lighting, ultra detailed`
        : `${buildBasePrompt(char)}, ${slotInfo?.promptHint ?? target}`;

    const taskId = addGenerationTask({
      workspace: 'characters',
      label: `${char.name} · ${slotInfo?.label ?? 'Primary Reference'}`,
      status: 'processing',
      model: engineSettings.mode === 'local' ? 'ComfyUI' : 'Studio Image AI',
      promptSnapshot: prompt.slice(0, 140),
    });

    try {
      const charRef: ImageReferenceInput[] =
        target !== 'primary' &&
        (char.upscaledMediaId ||
          char.referenceMediaId ||
          char.upscaledImageUrl ||
          char.referenceImageUrl)
          ? [
              {
                mediaId: char.upscaledMediaId || char.referenceMediaId,
                url: char.upscaledImageUrl || char.referenceImageUrl,
                role: 'character',
                weight: (char.lockLevel ?? 'hard') === 'hard' ? 0.9 : 0.72,
                label: char.name,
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
          seed: char.seed,
        },
        engineSettings
      );
      const { mediaId, url } = await persistImageSourceToVault(
        genRes.imageUrl,
        `${char.name}-${target}-${genRes.seedUsed}.png`
      );
      if (target === 'primary') {
        if (char.referenceImageUrl) {
          appendCharacterReferenceVersion(char.id, {
            slot: 'primary',
            url: char.referenceImageUrl,
            mediaId: char.referenceMediaId,
            prompt,
            seed: char.seed,
            model: 'Archived Approved/Prior',
            approved: char.approvalStatus === 'approved',
            source: 'generated',
          });
        }
        appendCharacterReferenceVersion(char.id, {
          slot: 'primary',
          url,
          mediaId,
          prompt,
          seed: genRes.seedUsed,
          model: 'Studio Character AI',
          source: 'generated',
        });
        updateCharacter(char.id, {
          referenceImageUrl: url,
          referenceMediaId: mediaId,
          upscaledImageUrl: undefined,
          upscaledMediaId: undefined,
        });
      } else {
        const mediaField = `${target}MediaId` as const;
        appendCharacterReferenceVersion(char.id, {
          slot: target,
          url,
          mediaId,
          prompt,
          seed: genRes.seedUsed,
          model: 'Studio Character AI',
          source: 'generated',
        });
        updateCharacter(char.id, {
          turnaround: {
            ...(char.turnaround ?? {}),
            [target]: url,
            [mediaField]: mediaId,
          },
        });
      }
      updateGenerationTask(taskId, { status: 'completed' });
      setGenerationError(null);
      flash(`Generated ${slotInfo?.label ?? 'Primary Portrait'} for ${char.name} (Seed ${char.seed}).`);
    } catch (err) {
      const formatted = formatGenerationError(err);
      setGenerationError(formatted);
      updateGenerationTask(taskId, {
        status: 'failed',
        error: formatted.message,
      });
      flash(formatted.title);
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
    setGenerationError(null);
    retryFnRef.current = () => void handleGenerateOutfitPreview(outfitId);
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
      setGenerationError(null);
      flash(`Generated wardrobe look "${variant.name}" for ${selectedChar.name}.`);
    } catch (err) {
      const formatted = formatGenerationError(err);
      setGenerationError(formatted);
      flash(formatted.title);
    } finally {
      setBusySlot(null);
    }
  };

  const handleGenerateAllOutfitLooks = async () => {
    if (!selectedChar || busySlot) return;
    const variants = selectedChar.outfitVariants ?? [];
    const missing = variants.filter((v) => !v.imageUrl);
    if (missing.length === 0) {
      flash('All wardrobe looks already have generated previews.');
      return;
    }
    for (const v of missing) {
      await handleGenerateOutfitPreview(v.id);
    }
  };

  // Reads the persisted Idea blueprint (scene appearances, locations, time of day,
  // wardrobe/continuity rules) and auto-creates one wardrobe look per assigned scene.
  const handleAutoBuildWardrobes = () => {
    if (!selectedChar) return;
    const sceneLooks = new Map<
      string,
      { description: string; sceneIds: string[]; colorsAndMaterials?: string; accessories?: string }
    >();
    const appearances = (project.sceneAppearances ?? []).filter(
      (a) => a.characterId === selectedChar.id
    );

    appearances.forEach((a) => {
      const sc = project.scenes.find((s) => s.id === a.sceneId);
      if (!sc) return;
      const name = `S${String(sc.order).padStart(2, '0')} · ${sc.location || 'Set'} · ${
        sc.timeOfDay || 'Day'
      }`.slice(0, 52);
      const details = [
        a.outfit,
        a.clothingColorsAndMaterials,
        a.accessories,
        a.hairState,
        a.weatherOrDamageState,
        a.emotionalExpression ? `Expression: ${a.emotionalExpression}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      const prev = sceneLooks.get(name);
      sceneLooks.set(name, {
        description: details || a.outfit || `Scene ${sc.order} continuity look`,
        sceneIds: [...(prev?.sceneIds ?? []), a.sceneId],
        colorsAndMaterials: a.clothingColorsAndMaterials || prev?.colorsAndMaterials,
        accessories: a.accessories || prev?.accessories,
      });
    });

    if (sceneLooks.size === 0) {
      // Fallback: derive looks directly from assigned scenes.
      project.scenes.forEach((sc) => {
        if (!sc.characterIds.includes(selectedChar.id)) return;
        const name = `S${String(sc.order).padStart(2, '0')} · ${sc.location || 'Set'} · ${
          sc.timeOfDay || 'Day'
        }`.slice(0, 52);
        if (sceneLooks.has(name)) return;
        sceneLooks.set(name, {
          description: `Scene ${sc.order} "${sc.title}" — ${sc.location || 'primary set'} at ${
            sc.timeOfDay || 'day'
          }. ${sc.atmosphere || ''} ${sc.lighting || ''}`.trim(),
          sceneIds: [sc.id],
        });
      });
    }

    if (sceneLooks.size === 0) {
      flash('Assign this character to scenes in Idea/Board first, then auto-build wardrobes.');
      return;
    }

    const existing = new Set((selectedChar.outfitVariants ?? []).map((o) => o.name));
    const next = [...(selectedChar.outfitVariants ?? [])];
    let added = 0;
    for (const [name, look] of sceneLooks) {
      if (existing.has(name)) continue;
      next.push({
        id: `out_${Math.random().toString(36).slice(2, 8)}`,
        name,
        description: `${selectedChar.outfit ? `${selectedChar.outfit}. ` : ''}${look.description} Wardrobe tailored to this scene's location, time of day and mood.`,
        sceneIds: look.sceneIds,
        colorsAndMaterials: look.colorsAndMaterials,
        accessories: look.accessories,
      });
      added += 1;
    }

    if (added === 0) {
      flash('Wardrobe already covers every assigned scene.');
      return;
    }
    updateCharacter(selectedChar.id, { outfitVariants: next });
    flash(`Created ${added} scene-based wardrobe look(s) from the Idea blueprint.`);
  };

  const handleGenerateSceneEnvPlate = async (sceneId: string) => {
    const scene = project.scenes.find((s) => s.id === sceneId);
    if (!scene || busySlot) return;
    setGenerationError(null);
    retryFnRef.current = () => void handleGenerateSceneEnvPlate(sceneId);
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
      setGenerationError(null);
      flash(`Generated Environment & Angle plate for S${String(scene.order).padStart(2, '0')}.`);
    } catch (err) {
      const formatted = formatGenerationError(err);
      setGenerationError(formatted);
      updateGenerationTask(taskId, {
        status: 'failed',
        error: formatted.message,
      });
      flash(formatted.title);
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
    for (const ch of missingChars) {
      await handleGenerateImage('primary', ch);
    }
    flash(
      `Finished: ${missingEnvs.length} environment plate(s) + ${missingChars.length} cast portrait(s) generated.`
    );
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

  const handleSyncCastFromBlueprint = () => {
    const bp = project.productionBlueprint;
    if (!bp || bp.characterRequirements.length === 0) {
      flash('No character requirements listed in current IDEA blueprint.');
      return;
    }
    const existingById = new Set(project.characters.map((c) => c.id));
    const existingByName = new Set(project.characters.map((c) => c.name.toLowerCase()));
    const additions: CharacterProfile[] = [];
    for (const cr of bp.characterRequirements) {
      if (existingById.has(cr.id) || existingByName.has(cr.name.toLowerCase())) continue;
      additions.push({
        id: cr.id,
        name: cr.name,
        role: cr.role,
        age: cr.age,
        appearance: cr.appearanceSummary,
        facialTraits: cr.physicalCharacteristics,
        outfit: cr.wardrobeSummary,
        personality: cr.personality,
        voiceStyle: cr.voiceDirection,
        lockLevel: 'hard',
        continuityRules: 'Extracted from Stage 01 IDEA ProductionBlueprint.',
        visualPrompt: `${project.genre} portrait of ${cr.name} (${cr.age}yo ${cr.role}), ${cr.appearanceSummary}, wearing ${cr.wardrobeSummary}`,
        seed: Math.floor(Math.random() * 899999) + 100000,
        approvalStatus: 'draft',
        updatedAt: new Date().toISOString(),
      });
    }
    const res = useStudioStore.getState().syncPipelineAcrossPages('cast');
    if (additions.length === 0 && res.syncedCharacters === 0 && res.syncedScenes === 0) {
      flash('All IDEA blueprint character requirements & scene links are already synced.');
      return;
    }
    updateProjectMeta({ characters: [...project.characters, ...additions] });
    if (additions[0]) setSelectedCharacterId(additions[0].id);
    flash(`Synced ${additions.length + res.syncedCharacters} cast member(s) from IDEA and linked ${res.syncedScenes} storyboard shot(s).`);
  };

  const handleAutoFixCharacterPrompt = async () => {
    if (!selectedChar || fixingPrompt) return;
    setFixingPrompt(true);
    try {
      const fix = await runPromptDoctorRepair({
        prompt: selectedChar.visualPrompt || buildBasePrompt(selectedChar),
        taskKind: 'character',
        project,
        character: selectedChar,
        settings: engineSettings,
      });
      updateCharacter(selectedChar.id, { visualPrompt: fix.correctedPrompt });
      flash(`Auto-Fixed character prompt (${fix.diagnosis}).`);
    } finally {
      setFixingPrompt(false);
    }
  };

  return (
    <div className="flex flex-col h-full w-full bg-transparent text-[#F4F4F5] overflow-hidden select-none">
      {/* STUDIO HEADER — Matte Charcoal + Restrained Crimson */}
      <header className="min-h-[52px] py-2 shrink-0 border-b border-[#303036] bg-[#101012] px-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setLeftOpen((v) => !v)}
            title="Toggle Character Library"
            className={`p-1.5 rounded-[6px] border transition-colors cursor-pointer ${
              leftOpen
                ? 'border-[#303036] bg-[#1C1C20] text-[#F4F4F5]'
                : 'border-transparent text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1C1C20]'
            }`}
          >
            <PanelLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-[11px] font-mono uppercase px-2 py-0.5 rounded-[6px] bg-[#1C1C20] border border-[#303036] text-[#F04B5B] shrink-0">
              02
            </span>
            <h1 className="text-[20px] leading-tight font-semibold tracking-tight text-[#F4F4F5] truncate">
              Cast Studio — Character Bible
            </h1>
            <span className="text-[#303036]">/</span>
            <span className="text-[12px] text-[#A1A1AA] truncate max-w-[180px]">
              {project.title}
            </span>
          </div>
          <span
            title={stageValidation.blockers[0]?.title || stageValidation.warnings[0]?.title || 'CAST ready'}
            className={`hidden md:inline-flex items-center gap-1.5 text-[10.5px] font-mono px-2.5 py-1 rounded-md border shrink-0 ${
              stageValidation.signal === 'APPROVED' || stageValidation.signal === 'GREEN'
                ? 'border-[#34D399]/40 bg-[#34D399]/10 text-[#34D399]'
                : stageValidation.signal === 'AMBER'
                ? 'border-amber-400/40 bg-amber-400/10 text-amber-300'
                : 'border-[#F87171]/40 bg-[#F87171]/10 text-[#FCA5A5]'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            {stageValidation.signal} · {stageValidation.score}%
          </span>
          <span
            className={`hidden sm:inline-flex items-center gap-1 text-[11px] shrink-0 ${
              saveState === 'error' ? 'text-[#F87171]' : 'text-[#34D399]'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {saveState === 'saving' ? 'Saving...' : saveState === 'error' ? 'Save Failed' : 'Saved'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {notice && (
            <span className="hidden lg:inline-flex text-[11px] px-2.5 py-1 rounded-md bg-[#222222] border border-[#292929] text-[#FCA5A5] max-w-[260px] truncate">
              {notice}
            </span>
          )}
          <button
            type="button"
            onClick={() => exportCharacterBibleJson(project)}
            className="h-8 px-3 rounded-[6px] border border-[#303036] bg-[#1C1C20] hover:bg-[#25252B] text-[12px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#A1A1AA]" />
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
                  selectedChar.turnaround?.backMediaId,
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
            className="cx-btn-primary h-8 px-3.5 text-[12px] inline-flex items-center gap-1.5"
          >
            <span>Approve Cast &amp; Open Board</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => setRightOpen((v) => !v)}
            title="Toggle Identity Inspector"
            className={`p-2 rounded-lg border transition-colors cursor-pointer ${
              rightOpen
                ? 'border-[#292929] bg-[#222222] text-[#F4F4F5]'
                : 'border-transparent text-[#A1A1AA] hover:text-[#F4F4F5]'
            }`}
          >
            <PanelRight className="w-[18px] h-[18px]" />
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
              className="shrink-0 bg-[#151518] border-r border-[#303036] flex flex-col min-h-0 overflow-hidden"
            >
              <div className="p-3 border-b border-[#292929] space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#A1A1AA] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search characters..."
                    className="w-full h-8 pl-8 pr-2.5 rounded bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] placeholder:text-[#A1A1AA]/60 focus:outline-none focus:border-[#F04B5B]"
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
                            ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F4F4F5]'
                            : 'border-[#292929] bg-[#222222] text-[#A1A1AA]'
                        }`}
                      >
                        {f === 'incomplete' ? 'Draft' : f}
                      </button>
                    ))}
                  </div>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as CharSort)}
                    className="h-6 px-1.5 rounded bg-[#222222] border border-[#292929] text-[10px] text-[#A1A1AA]"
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
                          ? 'border-[#F04B5B] bg-[#222222]'
                          : 'border-[#292929] bg-[#1C1C1C] hover:bg-[#222222]/70'
                      }`}
                    >
                      <div className="w-10 h-10 rounded bg-[#121212] border border-[#292929] overflow-hidden shrink-0 flex items-center justify-center">
                        {ch.referenceImageUrl ? (
                          <img
                            src={ch.referenceImageUrl}
                            alt={ch.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="w-4 h-4 text-[#A1A1AA]/50" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[12px] font-medium text-[#F4F4F5] truncate">
                            {ch.name}
                          </span>
                          {isHard ? (
                            <Lock className="w-3 h-3 text-[#34D399] shrink-0" />
                          ) : (
                            <Unlock className="w-3 h-3 text-[#E7A33E] shrink-0" />
                          )}
                        </div>
                        <p className="text-[11px] text-[#A1A1AA] truncate">{ch.role}</p>
                        <div className="flex items-center justify-between mt-1 text-[10px]">
                          <span className="text-[#A1A1AA] font-mono">{usedCount} scenes</span>
                          <span
                            className={
                              ch.approvalStatus === 'approved'
                                ? 'text-[#34D399]'
                                : 'text-[#A1A1AA]'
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

              <div className="p-2.5 border-t border-[#292929]">
                <button
                  onClick={() => addCharacter()}
                  className="w-full h-8 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[12px] font-medium text-[#F4F4F5] inline-flex items-center justify-center gap-1.5"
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

        {/* CENTER CHARACTER STUDIO + STAGE 02 CAST/APPEARANCE/OUTFIT/ENV TABS */}
        <main className="flex-1 overflow-y-auto p-4 bg-[#0D0D10] min-w-0 space-y-4">
          {/* Mockup #2 Cast Studio Sub-Header */}
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2.5 pb-2 border-b border-white/[0.06]">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                <span className="text-[#F04B5B] font-semibold">&quot;CAST&quot;</span>
                <span>Character Consistency &amp; Wardrobe Bible</span>
              </div>
              <h2 className="text-[15px] font-semibold text-white truncate mt-0.5">
                Cast Studio — {project.scenes[0] ? `SCN-${String(project.scenes[0].order).padStart(2, '0')}: ` : ''}Character Consistency &amp; Wardrobe Bible
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => addCharacter()}
                className="h-8 px-3 rounded-lg bg-[#18181D] hover:bg-[#222229] border border-[#2E2E36] text-[11.5px] font-medium text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Character</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  uploadTargetRef.current = 'primary';
                  fileInputRef.current?.click();
                }}
                className="h-8 px-3 rounded-lg bg-[#18181D] hover:bg-[#222229] border border-[#2E2E36] text-[11.5px] font-medium text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import Reference</span>
              </button>
              <button
                type="button"
                onClick={handleSyncCastFromBlueprint}
                className="h-8 px-3 rounded-lg bg-[#18181D] hover:bg-[#222229] border border-[#2E2E36] text-[11.5px] font-medium text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#F04B5B]" />
                <span>Sync to Board</span>
              </button>
            </div>
          </div>

          {/* Requirements Bar from Stage 01 Idea + Segmented Tabs */}
          <div className="max-w-6xl mx-auto rounded-[8px] bg-[#151518] border border-[#303036] p-2 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-[6px] bg-[#09090B] border border-[#303036]">
              <button
                onClick={() => setCastTab('cast')}
                className={`h-7 px-3 rounded-lg text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  castTab === 'cast'
                    ? 'bg-white/[0.1] text-[#F4F4F5] border border-white/15'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                }`}
              >
                <User className="w-3.5 h-3.5 text-[#F04B5B]" />
                <span>Cast &amp; Refs ({project.characters.length})</span>
              </button>
              <button
                onClick={() => setCastTab('appearances')}
                className={`h-7 px-3 rounded-lg text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  castTab === 'appearances'
                    ? 'bg-white/[0.1] text-[#F4F4F5] border border-white/15'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-[#34D399]" />
                <span>Scene Appearances ({(project.sceneAppearances ?? []).length})</span>
              </button>
              <button
                onClick={() => setCastTab('outfits')}
                className={`h-7 px-3 rounded-lg text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  castTab === 'outfits'
                    ? 'bg-white/[0.1] text-[#F4F4F5] border border-white/15'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                }`}
              >
                <Shirt className="w-3.5 h-3.5 text-[#FCA5A5]" />
                <span>Wardrobe Study</span>
              </button>
              <button
                onClick={() => setCastTab('environments')}
                className={`h-7 px-3 rounded-lg text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  castTab === 'environments'
                    ? 'bg-white/[0.1] text-[#F4F4F5] border border-white/15'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                }`}
              >
                <MapPin className="w-3.5 h-3.5 text-amber-300" />
                <span>Env &amp; Camera Alignment ({project.scenes.length})</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#A1A1AA]">
              <button
                onClick={handleSyncCastFromBlueprint}
                className="h-7 px-2.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[11px] text-[#FCA5A5] inline-flex items-center gap-1 cursor-pointer"
                title="Extract any missing cast requirements from Stage 01 IDEA Blueprint"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Sync Cast from IDEA</span>
              </button>
              <button
                onClick={handleGenerateAllMissingRefs}
                disabled={busySlot !== null}
                className="h-7 px-3 rounded-full bg-[#F04B5B] hover:bg-[#DC2626] text-white text-[11px] font-medium inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Generate Missing Cast &amp; Envs</span>
              </button>
            </div>
          </div>

          {/* Live Idea Requirements -> Cast Sync Strip */}
          <div className="mb-4 max-w-5xl mx-auto px-3.5 py-2 rounded-xl border border-white/[0.08] bg-white/[0.03] flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-2 text-zinc-300">
              <span className="font-semibold text-white">Idea Requirements:</span>
              <span className="px-2 py-0.5 rounded bg-black/40 border border-white/10">
                {project.genre} · {project.aspectRatio}
              </span>
              {(project.creativeBrief?.toneTags?.length ?? 0) > 0 && (
                <span className="px-2 py-0.5 rounded bg-black/40 border border-white/10">
                  Mood: {project.creativeBrief?.toneTags.join(', ')}
                </span>
              )}
              <span className="px-2 py-0.5 rounded bg-black/40 border border-white/10 font-mono">
                Cast Ready: {project.characters.length}/{project.productionBlueprint?.characterRequirements.length ?? project.characters.length}
              </span>
            </div>
            <span className="text-[10.5px] text-emerald-300">
              Auto-Linked to Storyboard, Image &amp; Video
            </span>
          </div>

          {generationError && (
            <div className="mb-4 max-w-5xl mx-auto">
              <GenerationErrorBanner
                error={generationError}
                onRetry={retryFnRef.current ?? undefined}
                onDismiss={() => setGenerationError(null)}
              />
            </div>
          )}

          {castTab === 'appearances' ? (
            <SceneAppearancesGallery onNotify={flash} />
          ) : castTab === 'environments' ? (
            <div className="max-w-5xl mx-auto space-y-4">
              <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[14px] font-semibold text-[#F4F4F5] flex items-center gap-2">
                    <Camera className="w-4 h-4 text-[#34D399]" />
                    Scene Environments, Camera Angles &amp; Shot Prep (From 01 Idea)
                  </h2>
                  <p className="text-[11px] text-[#A1A1AA] mt-0.5">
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
                      className="rounded-xl bg-white/[0.03] border border-white/[0.07] overflow-hidden flex flex-col"
                    >
                      <div className="px-3.5 py-2.5 border-b border-[#292929] bg-[#222222] flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[#222222] border border-[#292929] text-[#F4F4F5]">
                            S{String(sc.order).padStart(2, '0')}
                          </span>
                          <span className="text-[13px] font-semibold text-[#F4F4F5] truncate">
                            {sc.title}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-[#A1A1AA]">
                          {sc.durationSec}s · {sc.shotType || 'Medium'}
                        </span>
                      </div>

                      <div className="p-3.5 space-y-3">
                        <div className="aspect-video rounded-lg bg-[#121212] border border-[#292929] overflow-hidden relative flex items-center justify-center">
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
                              <span className="absolute top-2 left-2 text-[10px] px-2 py-0.5 rounded-full bg-[#121212]/85 border border-[#34D399]/40 text-[#34D399]">
                                Env &amp; Angle Ready
                              </span>
                            </>
                          ) : (
                            <div className="text-center text-[#A1A1AA]/50 space-y-1">
                              <MapPin className="w-6 h-6 mx-auto" />
                              <span className="text-[11px] block">No Environment Plate Yet</span>
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <label className="text-[10px] uppercase tracking-wider text-[#A1A1AA] block">Environment &amp; Props Styling</label>
                            <QuickOptionSelect
                              placeholder="Pick Location..."
                              options={[
                                'Rain-slicked neon cyber alley',
                                'Old Dhaka rooftop overlooking city lights',
                                'Warm sunlit minimalist cafe interior',
                                'High-tech laboratory with holographic screens',
                                'Misty dense monsoon forest path',
                                'Minimalist cyclorama studio stage',
                              ]}
                              onPick={(val) => updateScene(sc.id, { location: val })}
                              className="w-full h-7 text-[11px]"
                            />
                            <input
                              value={sc.location ?? ''}
                              onChange={(e) => updateScene(sc.id, { location: e.target.value })}
                              placeholder="Wet neon alley, Rooftop..."
                              className="w-full h-7 px-2 rounded-md bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] uppercase tracking-wider text-[#A1A1AA] block">Foreground / Bg Details</label>
                            <QuickOptionSelect
                              placeholder="Pick Props / Depth..."
                              options={[
                                'Wet cobblestones, flickering neon signage, shallow steam',
                                'Foreground wooden desk, warm bokeh lamps behind',
                                'Concrete railing, distant skyscraper bokeh',
                                'Glass reflections, rain droplets on lens',
                              ]}
                              onPick={(val) => updateScene(sc.id, { environmentDetails: val })}
                              className="w-full h-7 text-[11px]"
                            />
                            <input
                              value={sc.environmentDetails ?? ''}
                              onChange={(e) => updateScene(sc.id, { environmentDetails: e.target.value })}
                              placeholder="Wet cobblestones, distant billboards..."
                              className="w-full h-7 px-2 rounded-md bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] uppercase tracking-wider text-[#FCA5A5]">IDEA Camera Lock (Angle / Framing)</label>
                            <div className="mt-1 h-7 px-2 rounded-md bg-[#121212] border border-white/10 text-[11px] font-mono text-[#FCA5A5] flex items-center justify-between gap-1">
                              <span className="truncate">{sc.shotType || 'Medium'} · {sc.cameraAngle || 'Eye-Level'}</span>
                              <button
                                onClick={() => {
                                  addBlueprintChangeRequest({
                                    fromStage: 'characters',
                                    sceneId: sc.id,
                                    shotId: sc.sourceShotPlanId || sc.id,
                                    targetField: 'cameraAngle',
                                    requestedValue: sc.cameraAngle === 'Low Angle' ? 'Eye-Level' : 'Low Angle',
                                    reason: `CAST requested framing adjustment on S${sc.order} environment alignment`,
                                  });
                                  flash(`Sent camera change request for S${sc.order} to Stage 01 IDEA.`);
                                }}
                                title="Send Change Request to IDEA instead of mutating camera plan directly"
                                className="text-[10px] text-amber-300 hover:underline shrink-0 cursor-pointer"
                              >
                                Req Change
                              </button>
                            </div>
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] uppercase tracking-wider text-[#A1A1AA] block">Character Blocking / Pose</label>
                            <QuickOptionSelect
                              placeholder="Pick Blocking Pose..."
                              options={[
                                'Standing foreground-left looking right toward city horizon',
                                'Center frame slow walk toward camera with determined gaze',
                                'Over-shoulder dialogue stance facing table lamp',
                                'Seated low angle leaning forward in tense focus',
                              ]}
                              onPick={(val) => updateScene(sc.id, { characterBlocking: val })}
                              className="w-full h-7 text-[11px]"
                            />
                            <input
                              value={sc.characterBlocking ?? ''}
                              onChange={(e) => updateScene(sc.id, { characterBlocking: e.target.value })}
                              placeholder="Hero foreground-left looking right..."
                              className="w-full h-7 px-2 rounded-md bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <div className="flex flex-wrap gap-1">
                            {assignedCast.length > 0 ? (
                              assignedCast.map((c) => (
                                <span
                                  key={c.id}
                                  className="text-[10px] px-1.5 py-0.5 rounded bg-[#222222] border border-[#292929] text-[#A1A1AA]"
                                >
                                  {c.name}
                                </span>
                              ))
                            ) : (
                              <span className="text-[10px] text-[#A1A1AA]/70">Establishing / No cast assigned</span>
                            )}
                          </div>
                          <button
                            onClick={() => handleGenerateSceneEnvPlate(sc.id)}
                            disabled={busySlot !== null}
                            className="h-7 px-2.5 rounded bg-[#F04B5B] hover:bg-[#DC2626] text-[11px] font-medium text-white inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0"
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
              <User className="w-8 h-8 text-[#A1A1AA]" />
              <p className="text-[14px] font-medium text-[#F4F4F5]">No character selected</p>
              <button
                onClick={() => addCharacter()}
                className="h-8 px-3.5 rounded bg-[#F04B5B] hover:bg-[#DC2626] text-[12px] font-medium text-white inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Create First Character
              </button>
            </div>
          ) : (
            <div className="max-w-6xl mx-auto space-y-5">
              {castTab === 'cast' && (() => {
                const locks = resolveTraitLocks(selectedChar);
                const lockedCount = Object.values(locks).filter(Boolean).length;
                const primaryTurnarounds: {
                  slot: TurnaroundSlot | 'primary';
                  label: string;
                  url?: string;
                }[] = [
                  {
                    slot: 'front',
                    label: 'Front View',
                    url: selectedChar.turnaround?.front || selectedChar.upscaledImageUrl || selectedChar.referenceImageUrl,
                  },
                  {
                    slot: 'side',
                    label: 'Side View',
                    url: selectedChar.turnaround?.side,
                  },
                  {
                    slot: 'back',
                    label: 'Back View',
                    url: selectedChar.turnaround?.back,
                  },
                  {
                    slot: 'expressions',
                    label: 'Close-up Portrait',
                    url: selectedChar.turnaround?.expressions || selectedChar.turnaround?.threeQuarter || selectedChar.referenceImageUrl,
                  },
                ];

                return (
                  <div className="grid grid-cols-1 lg:grid-cols-[270px_1fr] gap-4 items-start">
                    {/* LEFT COLUMN: Character Roster + Visual Consistency Lock Status */}
                    <div className="space-y-3">
                      <section className="rounded-xl bg-[#131317] border border-[#27272E] p-3 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[12.5px] font-semibold text-white">Character Roster</span>
                          <span className="text-[10px] font-mono text-zinc-400">{project.characters.length}</span>
                        </div>
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Filter cast..."
                            className="w-full h-7 pl-7 pr-2 rounded-md bg-[#0B0B0E] border border-white/[0.08] text-[11px] text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-[#F04B5B]"
                          />
                        </div>
                        <div className="space-y-1.5 max-h-[300px] overflow-y-auto pr-0.5">
                          {filteredCharacters.map((ch) => {
                            const active = selectedChar.id === ch.id;
                            const isHardLocked = (ch.lockLevel ?? 'hard') === 'hard';
                            return (
                              <button
                                type="button"
                                key={ch.id}
                                onClick={() => setSelectedCharacterId(ch.id)}
                                className={`w-full text-left p-2.5 rounded-xl border transition-colors flex items-center gap-2.5 cursor-pointer ${
                                  active
                                    ? 'bg-[#181316] border-[#F04B5B] shadow-[0_0_0_1px_rgba(240,75,91,0.2)]'
                                    : 'bg-[#0E0E12] border-[#26262E] hover:border-[#3A3A44]'
                                }`}
                              >
                                <div className="w-11 h-11 rounded-lg bg-[#1A1A20] border border-white/10 overflow-hidden shrink-0 flex items-center justify-center">
                                  {ch.upscaledImageUrl || ch.referenceImageUrl ? (
                                    <img
                                      src={ch.upscaledImageUrl || ch.referenceImageUrl}
                                      alt={ch.name}
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <User className="w-4 h-4 text-zinc-500" />
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="text-[12px] font-semibold text-white truncate">{ch.name}</div>
                                  <div className="text-[10.5px] text-zinc-400 truncate">{ch.role || 'Cast'}</div>
                                  <div className="flex flex-wrap items-center gap-1 mt-1">
                                    <span className="px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/10 text-[9.5px] text-zinc-300">
                                      {ch.role?.split(' ')[0] || 'Lead'}
                                    </span>
                                    <span
                                      className={`px-1.5 py-0.5 rounded border text-[9.5px] font-mono ${
                                        isHardLocked
                                          ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-300'
                                          : 'bg-white/[0.04] border-white/10 text-zinc-400'
                                      }`}
                                    >
                                      v{ch.version ?? 1}.0 {isHardLocked ? 'Locked' : 'Draft'}
                                    </span>
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </section>

                      {/* Visual Consistency Lock Status Card */}
                      <section className="rounded-xl bg-[#131317] border border-[#27272E] p-3 space-y-2.5">
                        <div>
                          <div className="text-[12px] font-semibold text-white">Visual Consistency Lock Status:</div>
                          <div className="text-[11px] text-emerald-400 font-medium flex items-center gap-1.5 mt-0.5">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{lockedCount}/7 Anchors Synchronized</span>
                          </div>
                        </div>
                        <div className="space-y-1.5 pt-1 border-t border-white/[0.06]">
                          {TRAIT_LOCK_ITEMS.map((item) => {
                            const checked = locks[item.key];
                            return (
                              <div key={item.key} className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="text-zinc-300 truncate" title={item.hint}>
                                  {item.label} Lock
                                </span>
                                <button
                                  type="button"
                                  role="switch"
                                  aria-checked={checked}
                                  onClick={() =>
                                    updateCharacter(selectedChar.id, {
                                      traitLocks: {
                                        ...locks,
                                        [item.key]: !checked,
                                      },
                                    })
                                  }
                                  className={`relative w-8 h-4.5 rounded-full transition-colors cursor-pointer shrink-0 ${
                                    checked ? 'bg-[#F04B5B]' : 'bg-zinc-700'
                                  }`}
                                >
                                  <span
                                    className={`absolute top-0.5 w-3.5 h-3.5 rounded-full bg-white transition-transform ${
                                      checked ? 'left-4' : 'left-0.5'
                                    }`}
                                  />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    </div>

                    {/* RIGHT MAIN CHARACTER BIBLE CARD */}
                    <section className="rounded-xl bg-[#131317] border border-[#27272E] p-4 space-y-4">
                      {/* Character Identity Header */}
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-[18px] font-bold text-white">{selectedChar.name}</h3>
                            <span className="px-2 py-0.5 rounded bg-[#F04B5B]/15 border border-[#F04B5B]/35 font-mono text-[10px] text-[#FCA5A5]">
                              {characterGraphId(project, selectedChar.id)} · v{selectedChar.version ?? 1}.0
                            </span>
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded border inline-flex items-center gap-1 ${
                                (selectedChar.lockLevel ?? 'hard') === 'hard'
                                  ? 'border-[#34D399]/40 bg-[#34D399]/10 text-[#34D399]'
                                  : 'border-amber-400/40 bg-amber-400/10 text-amber-300'
                              }`}
                            >
                              {(selectedChar.lockLevel ?? 'hard') === 'hard' ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                              {(selectedChar.lockLevel ?? 'hard') === 'hard' ? 'Locked' : 'Soft'}
                            </span>
                          </div>
                          <div className="text-[11.5px] text-zinc-400">
                            {selectedChar.role} · Age {selectedChar.age} · Seed #{selectedChar.seed}
                          </div>
                          <p className="text-[12px] text-zinc-300 leading-relaxed pt-1 select-text">
                            {selectedChar.appearance || 'Describe appearance, wardrobe, and physical traits in the Inspector.'}
                          </p>
                          <div className="text-[11px] text-zinc-400">
                            <strong className="text-zinc-200">Wardrobe:</strong> {selectedChar.outfit || 'Not set'}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleUpscalePrimary()}
                            disabled={!selectedChar.referenceImageUrl || busySlot !== null}
                            className="h-7 px-2.5 rounded-lg bg-[#1A1A20] hover:bg-[#23232B] border border-[#2E2E36] text-[11px] text-zinc-200 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                          >
                            {busySlot === 'upscale' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Wand2 className="w-3 h-3" />}
                            <span>4x HD</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setRightOpen((v) => !v)}
                            className={`h-7 px-2.5 rounded-lg border text-[11px] inline-flex items-center gap-1 cursor-pointer ${
                              rightOpen
                                ? 'bg-[#F04B5B]/20 border-[#F04B5B]/50 text-white'
                                : 'bg-[#1A1A20] hover:bg-[#23232B] border-[#2E2E36] text-zinc-200'
                            }`}
                          >
                            <PanelRight className="w-3 h-3" />
                            <span>Edit Details</span>
                          </button>
                        </div>
                      </div>

                      {/* 4-Panel Turnaround Showcase Grid (Mockup #2) */}
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
                          {primaryTurnarounds.map((panel) => {
                            const busy = busySlot === panel.slot;
                            return (
                              <div key={panel.label} className="space-y-1.5">
                                <div className="aspect-[3/4] rounded-xl bg-[#0B0B0E] border border-[#2B2B33] overflow-hidden relative group flex items-center justify-center">
                                  {panel.url ? (
                                    <>
                                      <img
                                        src={panel.url}
                                        alt={`${selectedChar.name} ${panel.label}`}
                                        onDoubleClick={() =>
                                          setSlotLightbox({
                                            kind: 'turnaround',
                                            slot: panel.slot === 'primary' ? 'front' : panel.slot,
                                            label: panel.label,
                                            url: panel.url!,
                                          })
                                        }
                                        className="w-full h-full object-cover cursor-zoom-in"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setSlotLightbox({
                                            kind: 'turnaround',
                                            slot: panel.slot === 'primary' ? 'front' : panel.slot,
                                            label: panel.label,
                                            url: panel.url!,
                                          })
                                        }
                                        className="absolute top-2 right-2 p-1.5 rounded-md bg-black/75 border border-white/15 text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                                        title={`Zoom ${panel.label}`}
                                      >
                                        <Maximize2 className="w-3 h-3" />
                                      </button>
                                    </>
                                  ) : (
                                    <div className="text-center text-zinc-500 p-3 space-y-1">
                                      <User className="w-7 h-7 mx-auto opacity-50" />
                                      <div className="text-[10.5px]">{panel.label}</div>
                                    </div>
                                  )}
                                  <div className="absolute inset-x-1.5 bottom-1.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <button
                                      type="button"
                                      onClick={() => handleGenerateImage(panel.slot)}
                                      disabled={busySlot !== null}
                                      className="flex-1 h-6 rounded bg-black/80 hover:bg-[#F04B5B] border border-white/15 text-[10px] text-white inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                                    >
                                      {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                                      <span>{panel.url ? 'Regen' : 'Generate'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        uploadTargetRef.current = panel.slot;
                                        fileInputRef.current?.click();
                                      }}
                                      className="h-6 px-2 rounded bg-black/80 hover:bg-white/20 border border-white/15 text-[10px] text-white cursor-pointer"
                                      title={`Upload ${panel.label}`}
                                    >
                                      <Upload className="w-3 h-3" />
                                    </button>
                                  </div>
                                </div>
                                <div className="text-center text-[11px] text-zinc-300 font-medium">{panel.label}</div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Expandable Full 6-Slot Turnaround Sheet (preserves Full-Body & 3/4 slots) */}
                        <div className="flex items-center justify-between pt-1">
                          <button
                            type="button"
                            onClick={() => setShowAllTurnarounds((v) => !v)}
                            className="text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                          >
                            {showAllTurnarounds ? 'Hide Full 6-Angle Sheet ▲' : 'Show All 6 Turnaround Angles (Full-Body, 3/4, Back View) ▼'}
                          </button>
                          <button
                            type="button"
                            onClick={handleGenerateAllAngles}
                            disabled={busySlot !== null}
                            className="text-[11px] text-[#FCA5A5] hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>Generate All 6 Views</span>
                          </button>
                        </div>

                        {showAllTurnarounds && (
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2">
                            {TURNAROUND_SLOTS.map((slot) => {
                              const img = selectedChar.turnaround?.[slot.key];
                              const busy = busySlot === slot.key;
                              return (
                                <div key={slot.key} className="rounded-lg bg-[#0E0E12] border border-[#27272E] overflow-hidden">
                                  <div className="aspect-video bg-[#08080A] relative flex items-center justify-center">
                                    {img ? (
                                      <img src={img} alt={slot.label} className="w-full h-full object-cover" />
                                    ) : (
                                      <span className="text-[10.5px] text-zinc-500">{slot.label}</span>
                                    )}
                                  </div>
                                  <div className="p-2 flex items-center justify-between gap-1.5">
                                    <span className="text-[10.5px] text-zinc-200 truncate">{slot.label}</span>
                                    <button
                                      type="button"
                                      onClick={() => handleGenerateImage(slot.key)}
                                      disabled={busySlot !== null}
                                      className="h-6 px-2 rounded bg-white/[0.06] hover:bg-[#F04B5B] text-[10px] text-white cursor-pointer disabled:opacity-50"
                                    >
                                      {busy ? '...' : img ? 'Regen' : 'Gen'}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Version History Strip */}
                      <div className="p-3 rounded-xl bg-[#0E0E12] border border-[#27272E] space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[12px] font-semibold text-white">Version History</span>
                          <button
                            type="button"
                            onClick={() => {
                              const firstHist = (selectedChar.lookHistory ?? [])[0];
                              if (firstHist) {
                                setCompareLookVersion(firstHist.version);
                              } else {
                                flash('Save a look revision in Version History to compare looks.');
                              }
                            }}
                            className="h-7 px-2.5 rounded-lg bg-[#1A1A20] hover:bg-[#23232B] border border-[#2E2E36] text-[11px] text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <History className="w-3.5 h-3.5 text-zinc-400" />
                            <span>Version Compare</span>
                          </button>
                        </div>

                        <div className="text-[11.5px] text-zinc-200 font-medium">
                          v1.0 (Draft) <ArrowRight className="inline w-3 h-3 mx-1 text-zinc-500" />{' '}
                          <span className="text-white">
                            v{selectedChar.version ?? 1}.0 (Active, {(selectedChar.lockLevel ?? 'hard') === 'hard' ? 'Locked' : 'Draft'})
                          </span>{' '}
                          <span className="text-zinc-400 font-normal">
                            · Updated {new Date(selectedChar.updatedAt).toLocaleDateString()}
                          </span>
                        </div>

                        {(selectedChar.lookHistory ?? []).length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {(selectedChar.lookHistory ?? []).map((snap) => (
                              <button
                                key={snap.version}
                                type="button"
                                onClick={() => setCompareLookVersion(snap.version)}
                                className="px-2 py-1 rounded bg-[#18181D] hover:bg-white/[0.08] border border-white/10 text-[10px] text-cyan-300 cursor-pointer"
                              >
                                Compare Look v{snap.version}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Scene Wardrobe & Identity Continuity Alerts */}
                      {(() => {
                        const castScenes = project.scenes.filter((sc) =>
                          sc.characterIds.includes(selectedChar.id)
                        );
                        if (castScenes.length === 0) return null;
                        const outdatedShots = castScenes.filter((sc) =>
                          getShotSyncStatus(project, sc).outdated.some(
                            (o) => o.characterId === selectedChar.id
                          )
                        );
                        if (outdatedShots.length === 0) return null;
                        return (
                          <div className="p-2.5 rounded-lg bg-amber-500/[0.08] border border-amber-400/35 space-y-1.5 text-[11px]">
                            <div className="flex items-center justify-between gap-2 text-amber-200 font-medium">
                              <span className="inline-flex items-center gap-1.5">
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                                <span>Outdated Look in {outdatedShots.length} Shot(s)</span>
                              </span>
                            </div>
                            {outdatedShots.map((sc) => (
                              <div
                                key={sc.id}
                                className="flex items-center justify-between gap-2 text-[10.5px] text-zinc-300 bg-black/30 px-2 py-1 rounded"
                              >
                                <span className="truncate">
                                  {sceneGraphId(project, sc)} · {shotGraphId(sc)} rendered with older Cast look
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    resyncShotCharacters(sc.id);
                                    flash(`Flagged ${shotGraphId(sc)} for regeneration with v${selectedChar.version ?? 1}.`);
                                  }}
                                  className="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/35 text-amber-100 text-[10px] shrink-0 cursor-pointer"
                                >
                                  Flag Re-Sync
                                </button>
                              </div>
                            ))}
                          </div>
                        );
                      })()}

                      {/* Bottom Action Bar */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            const nextHard = (selectedChar.lockLevel ?? 'hard') !== 'hard';
                            updateCharacter(selectedChar.id, { lockLevel: nextHard ? 'hard' : 'soft' });
                            flash(nextHard ? `Locked consistency anchors for ${selectedChar.name}.` : `Unlocked ${selectedChar.name} to soft lock.`);
                          }}
                          className="h-9 px-3 rounded-lg bg-[#18181D] hover:bg-[#222229] border border-[#2E2E36] text-[11.5px] font-medium text-zinc-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Lock Consistency Anchors</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setStageApproval('characters', true, `${selectedChar.name} consistency anchors synced to Board.`);
                            handoffToPage('storyboard', `Synced ${selectedChar.name} (${characterGraphId(project, selectedChar.id)} v${selectedChar.version ?? 1}) to Storyboard.`, {
                              characterId: selectedChar.id,
                            });
                          }}
                          className="h-9 px-3 rounded-lg bg-[#18181D] hover:bg-[#222229] border border-[#2E2E36] text-[11.5px] font-medium text-zinc-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5 text-[#F04B5B]" />
                          <span>Sync &amp; Push to Storyboard</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleGenerateAllAngles}
                          disabled={busySlot !== null}
                          className="h-9 px-3 rounded-lg bg-[#18181D] hover:bg-[#222229] border border-[#2E2E36] text-[11.5px] font-medium text-zinc-200 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${busySlot ? 'animate-spin' : ''}`} />
                          <span>Regenerate Turnaround (Seed: {selectedChar.seed})</span>
                        </button>
                      </div>
                    </section>
                  </div>
                );
              })()}

              {castTab === 'outfits' && (
              /* Outfit Variants Manager with Generated Look Previews */
              <section className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-[13px] font-semibold text-[#F4F4F5] flex items-center gap-2">
                      <Shirt className="w-4 h-4 text-[#FCA5A5]" />
                      Outfits &amp; Wardrobe for {selectedChar.name} ({(selectedChar.outfitVariants ?? []).length})
                    </h3>
                    <span className="text-[11px] text-[#A1A1AA]">
                      Scene outfits are auto-derived from the Idea blueprint (location + time of day), preserving face identity.
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={handleAutoBuildWardrobes}
                      className="h-7 px-2.5 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[11px] text-[#F4F4F5] inline-flex items-center gap-1.5"
                    >
                      <Layers className="w-3.5 h-3.5 text-[#FCA5A5]" />
                      <span>Auto-Build from Blueprint</span>
                    </button>
                    <button
                      onClick={() => void handleGenerateAllOutfitLooks()}
                      disabled={busySlot !== null}
                      className="h-7 px-2.5 rounded bg-[#F04B5B] hover:bg-[#DC2626] text-[11px] font-medium text-white inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Generate All Looks</span>
                    </button>
                  </div>
                </div>

                {(selectedChar.outfitVariants ?? []).length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {(selectedChar.outfitVariants ?? []).map((variant) => {
                      const busy = busySlot === `outfit_${variant.id}`;
                      return (
                        <div
                          key={variant.id}
                          className="p-3 rounded-xl bg-[#222222] border border-[#292929] flex flex-col sm:flex-row gap-3 items-start"
                        >
                          <div className="w-full sm:w-40 aspect-[4/3] shrink-0 rounded-lg bg-[#121212] border border-[#292929] overflow-hidden relative flex items-center justify-center">
                            {variant.imageUrl ? (
                              <>
                                <img
                                  src={variant.imageUrl}
                                  alt={variant.name}
                                  onDoubleClick={() =>
                                    setSlotLightbox({
                                      kind: 'outfit',
                                      outfitId: variant.id,
                                      label: variant.name,
                                      url: variant.imageUrl!,
                                    })
                                  }
                                  className="w-full h-full object-cover cursor-zoom-in"
                                />
                                <button
                                  onClick={() =>
                                    setSlotLightbox({
                                      kind: 'outfit',
                                      outfitId: variant.id,
                                      label: variant.name,
                                      url: variant.imageUrl!,
                                    })
                                  }
                                  title="Fullscreen & Zoom Look"
                                  className="absolute bottom-1.5 right-1.5 p-1 rounded-md bg-black/75 border border-white/15 text-white hover:bg-black/90 cursor-pointer"
                                >
                                  <Maximize2 className="w-3 h-3" />
                                </button>
                              </>
                            ) : (
                              <Shirt className="w-6 h-6 text-[#A1A1AA]/40" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <div className="text-[12px] font-medium text-[#F4F4F5] truncate">
                                {variant.name}
                              </div>
                              <button
                                onClick={() => handleRemoveOutfitVariant(variant.id)}
                                className="p-1 text-[#A1A1AA] hover:text-[#F87171]"
                                title="Remove outfit variant"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <p className="text-[11px] text-[#A1A1AA] mt-0.5 line-clamp-2">{variant.description}</p>
                            <button
                              onClick={() => handleGenerateOutfitPreview(variant.id)}
                              disabled={busySlot !== null}
                              className="mt-2 h-6 px-2.5 rounded bg-[#1C1C1C] hover:bg-[#292929] border border-[#292929] text-[10px] font-medium text-[#F4F4F5] inline-flex items-center gap-1 disabled:opacity-50"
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
                    className="h-8 px-2.5 rounded bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                  />
                  <input
                    value={newOutfitDesc}
                    onChange={(e) => setNewOutfitDesc(e.target.value)}
                    placeholder="Outfit details (fabric, colors, accessories)..."
                    className="h-8 px-2.5 rounded bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                  />
                  <button
                    onClick={handleAddOutfitVariant}
                    disabled={!newOutfitName.trim()}
                    className="h-8 px-3 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[12px] text-[#F4F4F5] disabled:opacity-40 inline-flex items-center gap-1"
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
              className="shrink-0 bg-[#151518] border-l border-[#303036] flex flex-col min-h-0 overflow-hidden"
            >
              <div className="h-10 shrink-0 px-3 border-b border-[#303036] flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
                  Identity Inspector
                </span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => duplicateCharacter(selectedChar.id)}
                    title="Duplicate Character"
                    className="p-1 rounded text-[#A1A1AA] hover:text-[#F4F4F5]"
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
                      className="px-2 py-0.5 rounded bg-[#F87171] text-white text-[10px] font-medium"
                    >
                      Delete ({sceneUsageMap[selectedChar.id] ?? 0} scenes)?
                    </button>
                  ) : (
                    <button
                      onClick={() => setConfirmDeleteId(selectedChar.id)}
                      title="Delete Character"
                      className="p-1 rounded text-[#A1A1AA] hover:text-[#F87171]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-3 select-text">
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#A1A1AA]">Name</label>
                    <input
                      value={selectedChar.name}
                      onChange={(e) => updateCharacter(selectedChar.id, { name: e.target.value })}
                      className="w-full h-8 px-2.5 rounded-lg bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#A1A1AA]">Age</label>
                    <QuickOptionSelect
                      placeholder="Pick Age..."
                      options={['8', '16', '22', '28', '35', '45', '60']}
                      onPick={(val) => updateCharacter(selectedChar.id, { age: val })}
                      className="w-full h-7 text-[11px]"
                    />
                    <input
                      value={selectedChar.age}
                      onChange={(e) => updateCharacter(selectedChar.id, { age: e.target.value })}
                      className="w-full h-8 px-2.5 rounded-lg bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-[#A1A1AA]">Role / Archetype</label>
                  <QuickOptionSelect
                    placeholder="Pick Character Role..."
                    options={[
                      'Protagonist / Hero',
                      'Antagonist / Villain',
                      'Mentor / Veteran',
                      'Investigator / Courier',
                      'Tech Specialist / Hacker',
                      'Supporting Ally',
                      'Narrator / Host',
                    ]}
                    onPick={(val) => updateCharacter(selectedChar.id, { role: val })}
                    className="w-full"
                  />
                  <input
                    value={selectedChar.role}
                    onChange={(e) => updateCharacter(selectedChar.id, { role: e.target.value })}
                    className="w-full h-8 px-2.5 rounded-lg bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-[#A1A1AA]">Face, Hair &amp; Appearance Summary</label>
                  <textarea
                    value={selectedChar.appearance}
                    onChange={(e) =>
                      updateCharacter(selectedChar.id, { appearance: e.target.value })
                    }
                    rows={2}
                    className="w-full p-2 rounded-lg bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                  />
                </div>

                {/* Structured Character Bible Details with Click-First Dropdowns */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <QuickOptionSelect
                      placeholder="Facial Traits..."
                      options={['Sharp jawline, intense dark eyes', 'Warm expressive eyes, soft features', 'Weathered stubble, subtle brow scar', 'Clean symmetrical features']}
                      onPick={(val) => updateCharacter(selectedChar.id, { facialTraits: val })}
                      className="w-full h-7 text-[11px]"
                    />
                    <input
                      value={selectedChar.facialTraits ?? ''}
                      onChange={(e) => updateCharacter(selectedChar.id, { facialTraits: e.target.value })}
                      placeholder="Facial features"
                      className="w-full h-7 px-2 rounded-md bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5]"
                    />
                  </div>
                  <div className="space-y-1">
                    <QuickOptionSelect
                      placeholder="Hairstyle..."
                      options={['Textured messy black undercut', 'Sleek shoulder-length dark hair', 'Classic side-parted wavy brown', 'Short tactical buzzcut', 'Silver-streaked swept back']}
                      onPick={(val) => updateCharacter(selectedChar.id, { hairstyle: val })}
                      className="w-full h-7 text-[11px]"
                    />
                    <input
                      value={selectedChar.hairstyle ?? ''}
                      onChange={(e) => updateCharacter(selectedChar.id, { hairstyle: e.target.value })}
                      placeholder="Hairstyle & color"
                      className="w-full h-7 px-2 rounded-md bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5]"
                    />
                  </div>
                  <div className="space-y-1">
                    <QuickOptionSelect
                      placeholder="Skin Tone..."
                      options={['Warm South Asian brown tone', 'Medium olive warm complexion', 'Deep rich melanin complexion', 'Fair natural porcelain tone']}
                      onPick={(val) => updateCharacter(selectedChar.id, { skinTone: val })}
                      className="w-full h-7 text-[11px]"
                    />
                    <input
                      value={selectedChar.skinTone ?? ''}
                      onChange={(e) => updateCharacter(selectedChar.id, { skinTone: e.target.value })}
                      placeholder="Skin tone"
                      className="w-full h-7 px-2 rounded-md bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5]"
                    />
                  </div>
                  <div className="space-y-1">
                    <QuickOptionSelect
                      placeholder="Build & Height..."
                      options={['Lean athletic 5\'10" posture', 'Slim graceful 5\'6" silhouette', 'Broad-shouldered muscular 6\'1"', 'Average natural build 5\'8"']}
                      onPick={(val) => updateCharacter(selectedChar.id, { bodyProportions: val })}
                      className="w-full h-7 text-[11px]"
                    />
                    <input
                      value={selectedChar.bodyProportions ?? ''}
                      onChange={(e) => updateCharacter(selectedChar.id, { bodyProportions: e.target.value })}
                      placeholder="Body build"
                      className="w-full h-7 px-2 rounded-md bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5]"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <QuickOptionSelect
                    placeholder="Pick Expression Guidelines..."
                    options={['Calm, stoic focus with subtle intensity', 'Warm approachable smile & sparkling eyes', 'Guarded, suspicious squint', 'Relentless fierce determination']}
                    onPick={(val) => updateCharacter(selectedChar.id, { expressionGuidelines: val })}
                    className="w-full h-7 text-[11px]"
                  />
                  <input
                    value={selectedChar.expressionGuidelines ?? ''}
                    onChange={(e) =>
                      updateCharacter(selectedChar.id, { expressionGuidelines: e.target.value })
                    }
                    placeholder="Expression guidelines (calm, fierce, stoic gaze...)"
                    className="w-full h-7 px-2.5 rounded-md bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5]"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] text-[#A1A1AA]">Primary Wardrobe</label>
                    <QuickOptionSelect
                      placeholder="Pick Wardrobe..."
                      options={[
                        'Matte dark waterproof trench coat with crimson tech stitching',
                        'Tailored charcoal blazer over crisp black turtleneck',
                        'Traditional embroidered cotton panjabi / sari in jewel tone',
                        'Tactical sci-fi flight jacket with weathered patches',
                        'Minimalist oversized streetwear hoodie & cargo pants',
                      ]}
                      onPick={(val) => updateCharacter(selectedChar.id, { outfit: val })}
                      className="max-w-[175px] h-7 text-[11px]"
                    />
                  </div>
                  <textarea
                    value={selectedChar.outfit}
                    onChange={(e) => updateCharacter(selectedChar.id, { outfit: e.target.value })}
                    rows={2}
                    className="w-full p-2 rounded-lg bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-[#A1A1AA]">Voice Style &amp; Delivery Notes</label>
                  <QuickOptionSelect
                    placeholder="Pick Voice Delivery..."
                    options={[
                      'Deep calm baritone, measured noir cadence',
                      'Warm articulate female narrator',
                      'Crisp confident commercial host',
                      'Expressive Bengali conversational tone',
                    ]}
                    onPick={(val) => updateCharacter(selectedChar.id, { voiceStyle: val })}
                    className="w-full h-7 text-[11px]"
                  />
                  <input
                    value={selectedChar.voiceStyle}
                    onChange={(e) =>
                      updateCharacter(selectedChar.id, { voiceStyle: e.target.value })
                    }
                    className="w-full h-8 px-2.5 rounded-lg bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                  />
                </div>

                {/* Consistency Lock Model + 7 Independent Trait Anchors */}
                <div className="pt-2 border-t border-[#292929] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
                      Consistency Lock Model
                    </label>
                    <span className="text-[10px] font-mono text-emerald-300">
                      {Object.values(resolveTraitLocks(selectedChar)).filter(Boolean).length}/7 Traits
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        updateCharacter(selectedChar.id, {
                          lockLevel: 'unlocked',
                          traitLocks: {
                            faceLock: false,
                            hairLock: false,
                            wardrobeLock: false,
                            paletteLock: false,
                            proportionLock: false,
                            accessoriesLock: false,
                            featureLock: false,
                          },
                        })
                      }
                      className={`h-8 rounded text-[10px] border inline-flex items-center justify-center gap-1 cursor-pointer ${
                        selectedChar.lockLevel === 'unlocked'
                          ? 'border-[#FCA5A5] bg-[#FCA5A5]/15 text-[#FCA5A5]'
                          : 'border-[#292929] bg-[#222222] text-[#A1A1AA]'
                      }`}
                    >
                      <Unlock className="w-3 h-3" />
                      Unlocked
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateCharacter(selectedChar.id, {
                          lockLevel: 'soft',
                          traitLocks: {
                            faceLock: true,
                            hairLock: true,
                            wardrobeLock: false,
                            paletteLock: true,
                            proportionLock: false,
                            accessoriesLock: false,
                            featureLock: true,
                          },
                        })
                      }
                      className={`h-8 rounded text-[10px] border inline-flex items-center justify-center gap-1 cursor-pointer ${
                        selectedChar.lockLevel === 'soft'
                          ? 'border-[#E7A33E] bg-[#E7A33E]/15 text-[#E7A33E]'
                          : 'border-[#292929] bg-[#222222] text-[#A1A1AA]'
                      }`}
                    >
                      <Unlock className="w-3 h-3" />
                      Soft Lock
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateCharacter(selectedChar.id, {
                          lockLevel: 'hard',
                          traitLocks: {
                            faceLock: true,
                            hairLock: true,
                            wardrobeLock: true,
                            paletteLock: true,
                            proportionLock: true,
                            accessoriesLock: true,
                            featureLock: true,
                          },
                        })
                      }
                      className={`h-8 rounded text-[10px] border inline-flex items-center justify-center gap-1 cursor-pointer ${
                        (selectedChar.lockLevel ?? 'hard') === 'hard'
                          ? 'border-[#34D399] bg-[#34D399]/15 text-[#34D399]'
                          : 'border-[#292929] bg-[#222222] text-[#A1A1AA]'
                      }`}
                    >
                      <Lock className="w-3 h-3" />
                      Hard Lock
                    </button>
                  </div>

                  {/* 7 Independent Trait Locks */}
                  <div className="grid grid-cols-2 gap-1.5">
                    {TRAIT_LOCK_ITEMS.map((item) => {
                      const locks = resolveTraitLocks(selectedChar);
                      const active = locks[item.key];
                      return (
                        <button
                          type="button"
                          key={item.key}
                          title={item.hint}
                          onClick={() =>
                            updateCharacter(selectedChar.id, {
                              traitLocks: { ...locks, [item.key]: !active },
                            })
                          }
                          className={`h-7 px-2 rounded text-[10px] border flex items-center justify-between gap-1 cursor-pointer transition-colors ${
                            active
                              ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-200'
                              : 'border-[#292929] bg-[#16161B] text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          <span className="truncate">{item.label}</span>
                          {active ? <Lock className="w-2.5 h-2.5 shrink-0" /> : <Unlock className="w-2.5 h-2.5 shrink-0 opacity-60" />}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-[#A1A1AA]">
                    {selectedChar.lockLevel === 'unlocked'
                      ? 'Early exploration: free to vary identity fields across scenes.'
                      : selectedChar.lockLevel === 'soft'
                      ? 'Approved base identity is default; scene-specific outfit/style overrides allowed.'
                      : 'Identity-critical traits fixed in all generation prompts; override requires unlock.'}
                  </p>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#A1A1AA]">
                      Continuity Rules (Must Keep / Never Change)
                    </label>
                    <textarea
                      value={selectedChar.continuityRules ?? ''}
                      onChange={(e) =>
                        updateCharacter(selectedChar.id, { continuityRules: e.target.value })
                      }
                      rows={2}
                      placeholder="Always keep scar on left brow, matte black collar..."
                      className="w-full p-2 rounded bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] placeholder:text-[#A1A1AA]/50 focus:outline-none focus:border-[#F04B5B]"
                    />
                  </div>
                </div>

                {/* Seed & Master Visual Prompt */}
                <div className="pt-2 border-t border-[#292929] space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] text-[#A1A1AA]">Consistency Seed</label>
                    <button
                      onClick={() =>
                        updateCharacter(selectedChar.id, {
                          seed: Math.floor(Math.random() * 900000) + 100000,
                        })
                      }
                      className="text-[10px] text-[#FCA5A5] hover:underline inline-flex items-center gap-1"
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
                    className="w-full h-8 px-2.5 rounded bg-[#222222] border border-[#292929] text-[12px] font-mono text-[#F4F4F5]"
                  />
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] text-[#A1A1AA]">Master Visual Prompt</label>
                      <button
                        onClick={() => void handleAutoFixCharacterPrompt()}
                        disabled={fixingPrompt}
                        className="text-[10px] text-[#FCA5A5] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Wand2 className="w-2.5 h-2.5" />
                        {fixingPrompt ? 'Fixing...' : 'Auto-Fix Prompt'}
                      </button>
                    </div>
                    <textarea
                      value={selectedChar.visualPrompt}
                      onChange={(e) =>
                        updateCharacter(selectedChar.id, { visualPrompt: e.target.value })
                      }
                      rows={3}
                      className="w-full p-2 rounded bg-[#222222] border border-[#292929] text-[11px] font-mono text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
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
                <div className="pt-2 border-t border-[#292929] space-y-1.5">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA] flex items-center gap-1.5">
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
                              ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F4F4F5]'
                              : 'border-[#292929] bg-[#222222] text-[#A1A1AA]'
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
      <footer className="h-10 shrink-0 border-t border-[#303036] bg-[#101012] px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-[11px] text-[#A1A1AA]">
          <span>{project.characters.length} Cast Members</span>
          {selectedChar && (
            <>
              <span>·</span>
              <span>{refCount}/6 References Ready</span>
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
                ? 'border-[#34D399]/40 bg-[#34D399]/15 text-[#34D399]'
                : 'border-[#292929] bg-[#222222] hover:bg-[#292929] text-[#F4F4F5]'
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

      {selectedChar && slotLightbox && (
        <MediaLightboxModal
          open={true}
          onClose={() => setSlotLightbox(null)}
          title={`${selectedChar.name} · ${slotLightbox.label}`}
          mediaType="image"
          mediaUrl={slotLightbox.url}
          prompt={selectedChar.visualPrompt || buildBasePrompt(selectedChar)}
          approved={selectedChar.approvalStatus === 'approved'}
          onPromptChange={(next) => updateCharacter(selectedChar.id, { visualPrompt: next })}
          onRegenerate={async () => {
            if (slotLightbox.kind === 'turnaround') {
              await handleGenerateImage(slotLightbox.slot);
            } else {
              await handleGenerateOutfitPreview(slotLightbox.outfitId);
            }
          }}
        />
      )}

      {/* Look Version Side-by-Side Diff Compare Modal */}
      {selectedChar && compareLookVersion !== null && (() => {
        const snap = (selectedChar.lookHistory ?? []).find((h) => h.version === compareLookVersion);
        if (!snap) return null;
        const rows: { label: string; prev?: string; curr?: string }[] = [
          { label: 'Appearance', prev: snap.appearance, curr: selectedChar.appearance },
          { label: 'Primary Outfit', prev: snap.outfit, curr: selectedChar.outfit },
          { label: 'Facial Traits', prev: snap.facialTraits, curr: selectedChar.facialTraits },
          { label: 'Hairstyle', prev: snap.hairstyle, curr: selectedChar.hairstyle },
          { label: 'Visual Prompt', prev: snap.visualPrompt, curr: selectedChar.visualPrompt },
        ];
        return (
          <StudioModal
            open={true}
            onClose={() => setCompareLookVersion(null)}
            title={`${characterGraphId(project, selectedChar.id)} · Compare Look v${snap.version} vs Active v${selectedChar.version ?? 1}`}
            maxWidthClass="max-w-3xl"
            footer={
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCompareLookVersion(null)}
                  className="h-8 px-3 rounded bg-white/[0.06] hover:bg-white/[0.12] text-[12px] text-zinc-200 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateCharacter(selectedChar.id, {
                      appearance: snap.appearance,
                      outfit: snap.outfit,
                      visualPrompt: snap.visualPrompt,
                      facialTraits: snap.facialTraits,
                      hairstyle: snap.hairstyle,
                      referenceImageUrl: snap.referenceImageUrl,
                      referenceMediaId: snap.referenceMediaId,
                    });
                    setCompareLookVersion(null);
                    flash(`Restored ${characterGraphId(project, selectedChar.id)} look from v${snap.version}.`);
                  }}
                  className="h-8 px-3 rounded bg-[#F04B5B] hover:bg-[#DC2626] text-[12px] font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore v{snap.version}</span>
                </button>
              </div>
            }
          >
            <div className="space-y-4 text-[12px]">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-2.5 rounded-lg bg-[#09090B] border border-white/[0.08] space-y-2">
                  <div className="text-[11px] font-mono text-cyan-300">
                    Archived Snapshot v{snap.version} · {new Date(snap.createdAt).toLocaleString()}
                  </div>
                  {snap.referenceImageUrl ? (
                    <img
                      src={snap.referenceImageUrl}
                      alt={`v${snap.version}`}
                      className="w-full h-36 object-cover rounded border border-white/10"
                    />
                  ) : (
                    <div className="h-24 rounded bg-black/50 flex items-center justify-center text-zinc-500 text-[11px]">
                      No portrait stored
                    </div>
                  )}
                </div>
                <div className="p-2.5 rounded-lg bg-[#09090B] border border-[#F04B5B]/35 space-y-2">
                  <div className="text-[11px] font-mono text-emerald-300">
                    Active Current Look v{selectedChar.version ?? 1}
                  </div>
                  {selectedChar.referenceImageUrl ? (
                    <img
                      src={selectedChar.referenceImageUrl}
                      alt="current"
                      className="w-full h-36 object-cover rounded border border-white/10"
                    />
                  ) : (
                    <div className="h-24 rounded bg-black/50 flex items-center justify-center text-zinc-500 text-[11px]">
                      No portrait stored
                    </div>
                  )}
                </div>
              </div>
              <div className="space-y-2">
                {rows.map((r) => {
                  const changed = (r.prev ?? '').trim() !== (r.curr ?? '').trim();
                  return (
                    <div
                      key={r.label}
                      className={`p-2 rounded border ${
                        changed
                          ? 'bg-amber-500/[0.07] border-amber-400/35'
                          : 'bg-[#09090B] border-white/[0.06]'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10.5px] font-mono uppercase text-zinc-400">
                          {r.label}
                        </span>
                        {changed && (
                          <span className="text-[9.5px] font-mono text-amber-300">Changed</span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div className="text-zinc-400">{r.prev || '—'}</div>
                        <div className="text-zinc-100">{r.curr || '—'}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </StudioModal>
        );
      })()}
    </div>
  );
}
