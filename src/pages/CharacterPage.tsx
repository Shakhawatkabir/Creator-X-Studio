import { useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Copy,
  Layers,
  Loader2,
  Lock,
  Maximize2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  User,
  Users,
  Volume2,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import {
  formatGenerationError,
  generateAIImage,
  type FormattedGenerationError,
} from '../services/aiEngine';
import { GenerationErrorBanner } from '../components/ui/GenerationErrorBanner';
import { persistImageSourceToVault } from '../utils/mediaDb';
import { MediaLightboxModal } from '../components/ui/MediaLightboxModal';
import { UnifiedWorkspaceHeader } from '../components/ui/UnifiedWorkspaceHeader';
import { characterProfileToCastMember, extractFullStoryEntities } from '../services/entityExtractor';
import type {
  CastMember,
  CharacterProfile,
  CharacterTraitLocks,
  ContinuityState,
} from '../types/studio';

type CastSubView = 'studio' | 'roster' | 'lineup';
type InspectorTab = 'profile' | 'look' | 'voice';
type TurnaroundSlot = 'front' | 'threeQuarter' | 'side' | 'fullBody' | 'back' | 'expressions';

const TRAIT_LOCK_ITEMS: { key: keyof CharacterTraitLocks; label: string; hint: string }[] = [
  { key: 'faceLock', label: 'Face', hint: 'Facial bone structure, eyes, nose, age marks' },
  { key: 'hairLock', label: 'Hair', hint: 'Hairstyle silhouette, length, color & part' },
  { key: 'wardrobeLock', label: 'Wardrobe', hint: 'Primary outfit cut & garment continuity' },
  { key: 'paletteLock', label: 'Color Palette', hint: 'Signature garment & skin/lighting tones' },
  { key: 'proportionLock', label: 'Proportions', hint: 'Build, height & shoulder silhouette' },
  { key: 'accessoriesLock', label: 'Accessories', hint: 'Glasses, jewelry, satchel, badges' },
  { key: 'featureLock', label: 'Features', hint: 'Scars, tattoos, freckles & distinct marks' },
];

const TURNAROUND_SLOTS: { key: TurnaroundSlot; label: string; promptHint: string }[] = [
  { key: 'front', label: 'Front', promptHint: 'front-facing portrait, neutral studio lighting, clear symmetrical facial features' },
  { key: 'threeQuarter', label: '3/4 View', promptHint: 'three-quarter angle cinematic character sheet shot, balanced key light' },
  { key: 'side', label: 'Side Profile', promptHint: 'clean side profile view, consistent hairstyle and outfit silhouette, studio backdrop' },
  { key: 'fullBody', label: 'Full Body', promptHint: 'full-body standing character design sheet, head-to-toe proportions and silhouette, neutral studio backdrop' },
  { key: 'back', label: 'Back View', promptHint: 'rear back-facing turnaround view showing back hairstyle, coat collar, seams and full back silhouette, neutral studio backdrop' },
  { key: 'expressions', label: 'Expressions', promptHint: 'facial close-up expression sheet showing neutral, warm, tense, and panic emotions' },
];

function resolveTraitLocks(char?: CharacterProfile): CharacterTraitLocks {
  const isHard = (char?.lockLevel ?? 'hard') === 'hard';
  const isUnlocked = char?.lockLevel === 'unlocked';
  return {
    faceLock: char?.traitLocks?.faceLock ?? !isUnlocked,
    hairLock: char?.traitLocks?.hairLock ?? !isUnlocked,
    wardrobeLock: char?.traitLocks?.wardrobeLock ?? isHard,
    paletteLock: char?.traitLocks?.paletteLock ?? !isUnlocked,
    proportionLock: char?.traitLocks?.proportionLock ?? isHard,
    accessoriesLock: char?.traitLocks?.accessoriesLock ?? false,
    featureLock: char?.traitLocks?.featureLock ?? !isUnlocked,
  };
}

function cmToFeetInches(cm: number): string {
  const totalInches = Math.round(cm / 2.54);
  const feet = Math.floor(totalInches / 12);
  const inches = totalInches % 12;
  return `${feet}'${inches}"`;
}

export function CharacterPage() {
  const {
    project,
    engineSettings,
    selectedCharacterId,
    setSelectedCharacterId,
    addCharacter,
    updateCharacter,
    deleteCharacter,
    updateProjectMeta,
    syncPipelineAcrossPages,
    handoffToPage,
    setStageApproval,
  } = useStudioStore();

  const [subView, setSubView] = useState<CastSubView>('studio');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('profile');
  const [generatingSlot, setGeneratingSlot] = useState<TurnaroundSlot | 'hero' | 'sheet' | null>(null);
  const [genError, setGenError] = useState<FormattedGenerationError | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [compareVersionIdx, setCompareVersionIdx] = useState<number>(0);
  const uploadRef = useRef<HTMLInputElement | null>(null);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((c) => (c === msg ? null : c)), 3200);
  };

  // Merge legacy CharacterProfile[] and rich CastMember[] seamlessly
  const castMembers: CastMember[] = useMemo(() => {
    const existingMembers = project.castMembers ?? [];
    if (project.characters.length === 0 && existingMembers.length === 0) return [];

    const sceneBeats = project.sceneBeats ?? [];
    const props = project.heroProps ?? [];

    if (existingMembers.length > 0) {
      // Ensure every project.characters entry is represented
      const byId = new Map(existingMembers.map((m) => [m.id, m]));
      const merged = [...existingMembers];
      project.characters.forEach((c, idx) => {
        if (!byId.has(c.id)) {
          merged.push(characterProfileToCastMember(c, idx, project.ideaNotes, props, sceneBeats));
        }
      });
      return merged;
    }

    return project.characters.map((c, idx) =>
      characterProfileToCastMember(c, idx, project.ideaNotes, props, sceneBeats),
    );
  }, [project.castMembers, project.characters, project.ideaNotes, project.heroProps, project.sceneBeats]);

  const activeMember: CastMember | undefined = useMemo(() => {
    if (castMembers.length === 0) return undefined;
    return castMembers.find((m) => m.id === selectedCharacterId) || castMembers[0];
  }, [castMembers, selectedCharacterId]);

  const activeProfile: CharacterProfile | undefined = useMemo(() => {
    if (!activeMember) return undefined;
    return project.characters.find((c) => c.id === activeMember.id) || project.characters[0];
  }, [activeMember, project.characters]);

  const activeState: ContinuityState | undefined = useMemo(() => {
    if (!activeMember) return undefined;
    return (
      activeMember.continuityStates.find((s) => s.id === activeMember.activeStateId) ||
      activeMember.continuityStates[0]
    );
  }, [activeMember]);

  const traitLocks = useMemo(() => resolveTraitLocks(activeProfile), [activeProfile]);

  const updateMember = (id: string, patch: Partial<CastMember>, profilePatch?: Partial<CharacterProfile>) => {
    const nextMembers = castMembers.map((m) => (m.id === id ? { ...m, ...patch } : m));
    updateProjectMeta({ castMembers: nextMembers });
    if (profilePatch && project.characters.some((c) => c.id === id)) {
      updateCharacter(id, profilePatch);
    }
  };

  const updateActiveState = (statePatch: Partial<ContinuityState>) => {
    if (!activeMember || !activeState) return;
    const nextStates = activeMember.continuityStates.map((s) =>
      s.id === activeState.id ? { ...s, ...statePatch } : s,
    );
    updateMember(activeMember.id, { continuityStates: nextStates });
  };

  const handleSyncFromScript = () => {
    const extracted = extractFullStoryEntities({
      storyText: project.ideaNotes || '',
      scriptText: project.storyScript || '',
      dna: project.productionDNA,
      existingCharacters: project.characters,
      existingCastMembers: castMembers,
      existingLocations: project.worldLocations,
      existingProps: project.heroProps,
      existingScenes: project.scenes,
    });
    updateProjectMeta({
      castMembers: extracted.castMembers,
      characters: extracted.characters,
      worldLocations: extracted.locations,
      heroProps: extracted.props,
      sceneBeats: extracted.sceneBeats,
    });
    if (extracted.castMembers[0]) {
      setSelectedCharacterId(extracted.castMembers[0].id);
    }
    flashNotice(`Synced ${extracted.castMembers.length} characters from Idea & Script.`);
  };

  const handleAddCharacter = () => {
    const name = `Character ${castMembers.length + 1}`;
    addCharacter({ name, role: 'Supporting', age: '30' });
    const latest = useStudioStore.getState().project.characters;
    const added = latest[latest.length - 1];
    if (added) {
      const member = characterProfileToCastMember(
        added,
        castMembers.length,
        project.ideaNotes,
        project.heroProps,
        project.sceneBeats,
      );
      updateProjectMeta({ castMembers: [...castMembers, member] });
      setSelectedCharacterId(added.id);
    }
    setSubView('studio');
    flashNotice('Added new character.');
  };

  const handleGenerateImageForSlot = async (slot: TurnaroundSlot | 'hero') => {
    if (!activeMember || !activeState) return;
    setGenError(null);
    setGeneratingSlot(slot);
    try {
      const style = project.productionDNA?.visualStyle || project.creativeBrief?.styleRef || project.genre || 'Cinematic Live-Action';
      const slotHint =
        slot === 'hero'
          ? 'hero cinematic character portrait, 85mm prime, studio key light'
          : TURNAROUND_SLOTS.find((s) => s.key === slot)?.promptHint || '';
      const prompt = [
        `${style} character reference of ${activeMember.name}, age ${activeMember.age}.`,
        activeMember.physicalDNA,
        `Condition/State: ${activeState.label} (${activeState.visualNotes}).`,
        `Wardrobe: ${activeState.wardrobe}.`,
        slotHint,
      ]
        .filter(Boolean)
        .join(' ');

      const rawResult = await generateAIImage(
        prompt,
        {
          aspectRatio: slot === 'fullBody' ? '9:16' : '1:1',
          seed: activeProfile?.seed,
        },
        engineSettings,
      );

      const saved = await persistImageSourceToVault(rawResult.imageUrl, `${activeMember.name}-${slot}.png`);
      const finalUrl = saved.url || rawResult.imageUrl;

      if (slot === 'hero') {
        updateActiveState({ heroImageUrl: finalUrl });
        if (activeProfile) {
          updateCharacter(activeMember.id, { referenceImageUrl: finalUrl });
        }
      } else {
        updateActiveState({
          turnaroundUrls: { ...(activeState.turnaroundUrls || {}), [slot]: finalUrl },
          ...(slot === 'front' && !activeState.heroImageUrl ? { heroImageUrl: finalUrl } : {}),
        });
        if (activeProfile) {
          updateCharacter(activeMember.id, {
            turnaround: { ...(activeProfile.turnaround || {}), [slot]: finalUrl },
          });
        }
      }
      flashNotice(`Generated ${slot === 'hero' ? 'Hero Portrait' : slot} for ${activeMember.name}.`);
    } catch (err) {
      setGenError(formatGenerationError(err));
    } finally {
      setGeneratingSlot(null);
    }
  };

  const handleGenerateTurnaroundSheet = async () => {
    if (!activeMember) return;
    setGeneratingSlot('sheet');
    await handleGenerateImageForSlot('front');
    await handleGenerateImageForSlot('threeQuarter');
    await handleGenerateImageForSlot('side');
    setGeneratingSlot(null);
  };

  const handleUploadReference = async (file: File) => {
    if (!activeMember || !activeState) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const saved = await persistImageSourceToVault(dataUrl, `${activeMember.name}-ref.png`);
      const url = saved.url || dataUrl;
      updateActiveState({ heroImageUrl: url });
      if (activeProfile) updateCharacter(activeMember.id, { referenceImageUrl: url });
      flashNotice(`Uploaded reference for ${activeMember.name}.`);
    };
    reader.readAsDataURL(file);
  };

  const handleToggleLock = () => {
    if (!activeMember) return;
    const nextLocked = !activeMember.isLocked;
    updateMember(
      activeMember.id,
      { isLocked: nextLocked },
      {
        approvalStatus: nextLocked ? 'approved' : 'draft',
        lockLevel: nextLocked ? 'hard' : 'soft',
      },
    );
    flashNotice(
      nextLocked
        ? `Locked visual identity for ${activeMember.name}.`
        : `Unlocked ${activeMember.name} for editing.`,
    );
  };

  const handleAddContinuityState = () => {
    if (!activeMember) return;
    const idx = activeMember.continuityStates.length + 1;
    const newState: ContinuityState = {
      id: `${activeMember.id}-state-${Date.now()}`,
      label: `State ${idx}: Alternate Condition`,
      visualNotes: 'Describe injury, weather, or emotional condition',
      wardrobe: activeState?.wardrobe || 'Updated scene wardrobe',
      linkedSceneIds: (project.sceneBeats ?? []).slice(0, 1).map((b) => b.id),
    };
    updateMember(activeMember.id, {
      continuityStates: [...activeMember.continuityStates, newState],
      activeStateId: newState.id,
    });
    flashNotice(`Added continuity state "${newState.label}".`);
  };

  const handlePreviewVoice = () => {
    if (!activeMember) return;
    const line = activeMember.voiceProfile.sampleLine || `Hello, I am ${activeMember.name}.`;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(line);
      window.speechSynthesis.speak(utter);
      flashNotice(`Playing voice preview for ${activeMember.name}...`);
    } else {
      flashNotice(`Voice profile ready: ${activeMember.voiceProfile.tone}`);
    }
  };

  const handleLockCastAndOpenBoard = () => {
    const lockedMembers = castMembers.map((m) => ({ ...m, isLocked: true }));
    updateProjectMeta({ castMembers: lockedMembers });
    lockedMembers.forEach((m) => {
      if (project.characters.some((c) => c.id === m.id)) {
        updateCharacter(m.id, { approvalStatus: 'approved', lockLevel: 'hard' });
      }
    });
    setStageApproval('characters', true, `Locked ${lockedMembers.length} cast members & continuity states.`);
    syncPipelineAcrossPages('cast');
    handoffToPage(
      'storyboard',
      `Locked ${lockedMembers.length} Cast Members & Continuity States for Shot Breakdown`,
    );
  };

  const heroPreviewUrl =
    activeState?.heroImageUrl ||
    activeState?.turnaroundUrls?.front ||
    activeProfile?.referenceImageUrl ||
    activeProfile?.turnaround?.front;

  const lockedCount = castMembers.filter((m) => m.isLocked).length;

  return (
    <div className="h-full w-full flex flex-col bg-[#09090B] text-[#F4F4F5] overflow-hidden relative">
      <input
        ref={uploadRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleUploadReference(f);
        }}
      />

      {/* UNIFIED 48px WORKSPACE HEADER */}
      <UnifiedWorkspaceHeader
        tabs={[
          { id: 'studio', label: 'Character Studio' },
          { id: 'roster', label: 'Cast Roster Grid', badge: castMembers.length },
          { id: 'lineup', label: 'Lineup & Chemistry' },
        ]}
        activeTab={subView}
        onTabChange={(id) => setSubView(id as CastSubView)}
        telemetry={`${lockedCount}/${castMembers.length} Locked`}
        rightControls={
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleAddCharacter}
              className="h-8 px-2.5 rounded-md bg-[#16161A] hover:bg-white/[0.06] border border-white/[0.08] text-[12px] text-[#F4F4F5] inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5 text-[#EF4444]" />
              <span>Add Character</span>
            </button>
            <button
              type="button"
              onClick={handleSyncFromScript}
              className="h-8 px-2.5 rounded-md bg-[#16161A] hover:bg-white/[0.06] border border-white/[0.08] text-[12px] text-[#A1A1AA] hover:text-[#F4F4F5] inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Sync from Script</span>
            </button>
          </div>
        }
        primaryCtaLabel="Lock Cast & Open Board"
        onPrimaryCta={handleLockCastAndOpenBoard}
      />

      {/* QUICK-SWITCH CHARACTER PILL STRIP */}
      <div className="shrink-0 px-4 py-2 bg-[#111114] border-b border-white/[0.08] flex items-center gap-2 overflow-x-auto no-scrollbar">
        <span className="text-[11px] font-medium text-[#71717A] uppercase tracking-wider shrink-0 mr-1">
          Cast:
        </span>
        {castMembers.length === 0 ? (
          <span className="text-[12px] text-[#A1A1AA]">
            No characters yet — click Sync from Script or Add Character.
          </span>
        ) : (
          castMembers.map((member) => {
            const isSelected = activeMember?.id === member.id;
            return (
              <button
                key={member.id}
                type="button"
                onClick={() => {
                  setSelectedCharacterId(member.id);
                  if (subView !== 'studio') setSubView('studio');
                }}
                className={`h-7 px-3 rounded-full text-[12px] font-medium whitespace-nowrap inline-flex items-center gap-1.5 transition-colors border shrink-0 ${
                  isSelected
                    ? 'bg-[#EF4444]/15 border-[#EF4444]/60 text-[#F4F4F5]'
                    : 'bg-[#16161A] border-white/[0.08] text-[#A1A1AA] hover:text-[#F4F4F5]'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    member.isLocked ? 'bg-emerald-400' : 'bg-[#71717A]'
                  }`}
                />
                <span>{member.name}</span>
                <span className="text-[10.5px] opacity-75">
                  • {member.isLocked ? 'Locked' : 'Draft'}
                </span>
              </button>
            );
          })
        )}
      </div>

      {genError && (
        <div className="shrink-0 px-4 pt-3">
          <GenerationErrorBanner error={genError} onDismiss={() => setGenError(null)} />
        </div>
      )}

      {/* SUB-VIEW 1: CHARACTER STUDIO (55% Visual / 45% DNA Split) */}
      {subView === 'studio' && (
        <div className="flex-1 min-h-0 overflow-hidden">
          {!activeMember || !activeState ? (
            <div className="h-full flex flex-col items-center justify-center p-8 text-center space-y-3">
              <Users className="w-10 h-10 text-[#71717A]" />
              <h2 className="text-[15px] font-semibold text-[#F4F4F5]">No Cast Members Selected</h2>
              <p className="text-[12.5px] text-[#A1A1AA] max-w-md">
                Sync characters directly from your Idea &amp; Script or add a new character to start building visual continuity.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSyncFromScript}
                  className="h-8 px-3 rounded-md bg-[#E11D48] text-[12px] font-semibold text-[#F4F4F5]"
                >
                  Sync from Script
                </button>
                <button
                  type="button"
                  onClick={handleAddCharacter}
                  className="h-8 px-3 rounded-md bg-[#16161A] border border-white/[0.08] text-[12px] text-[#F4F4F5]"
                >
                  + Add Character
                </button>
              </div>
            </div>
          ) : (
            <div className="h-full grid grid-cols-1 lg:grid-cols-[55fr_45fr] overflow-hidden">
              {/* LEFT PANE (55%): VISUAL IDENTITY LAB */}
              <section className="flex flex-col min-h-0 border-r border-white/[0.08] bg-[#09090B] overflow-hidden">
                <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
                  {/* Hero Portrait Stage */}
                  <div className="rounded-xl bg-[#111114] border border-white/[0.08] overflow-hidden">
                    <div className="relative aspect-[16/10] bg-[#16161A] flex items-center justify-center overflow-hidden">
                      {heroPreviewUrl ? (
                        <img
                          src={heroPreviewUrl}
                          alt={activeMember.name}
                          className="w-full h-full object-contain bg-[#09090B]"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-2 text-[#71717A] p-6 text-center">
                          <User className="w-10 h-10 opacity-50" />
                          <span className="text-[12.5px]">
                            No Hero Portrait yet for <strong>{activeState.label}</strong>
                          </span>
                          <button
                            type="button"
                            disabled={generatingSlot !== null}
                            onClick={() => void handleGenerateImageForSlot('hero')}
                            className="mt-1 h-8 px-3 rounded-md bg-[#E11D48] hover:bg-[#EF4444] text-[12px] font-semibold text-[#F4F4F5] inline-flex items-center gap-1.5"
                          >
                            {generatingSlot === 'hero' ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="w-3.5 h-3.5" />
                            )}
                            <span>Generate Hero Portrait</span>
                          </button>
                        </div>
                      )}

                      {/* Overlay Controls */}
                      <div className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-[#09090B]/80 border border-white/[0.08] text-[11px] text-[#F4F4F5] backdrop-blur-sm">
                        {activeState.label}
                      </div>
                      <div className="absolute top-3 right-3 flex items-center gap-1.5">
                        {heroPreviewUrl && (
                          <button
                            type="button"
                            onClick={() => setLightboxUrl(heroPreviewUrl)}
                            className="h-7 px-2 rounded bg-[#09090B]/80 hover:bg-[#16161A] border border-white/[0.08] text-[11px] text-[#F4F4F5] inline-flex items-center gap-1"
                            title="Zoom"
                          >
                            <Maximize2 className="w-3 h-3" />
                            <span>Zoom</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={generatingSlot !== null}
                          onClick={() => void handleGenerateImageForSlot('hero')}
                          className="h-7 px-2.5 rounded bg-[#09090B]/80 hover:bg-[#16161A] border border-white/[0.08] text-[11px] text-[#F4F4F5] inline-flex items-center gap-1"
                        >
                          {generatingSlot === 'hero' ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3 h-3" />
                          )}
                          <span>Regenerate</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => uploadRef.current?.click()}
                          className="h-7 px-2 rounded bg-[#09090B]/80 hover:bg-[#16161A] border border-white/[0.08] text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5] inline-flex items-center gap-1"
                        >
                          <Upload className="w-3 h-3" />
                          <span>Upload</span>
                        </button>
                      </div>
                      <div className="absolute bottom-2.5 right-3 px-2 py-0.5 rounded bg-[#09090B]/80 border border-white/[0.08] text-[10.5px] font-mono text-[#A1A1AA]">
                        Seed: {activeProfile?.seed ?? 104200}
                      </div>
                    </div>
                  </div>

                  {/* Turnaround & Expression Strip */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[12px] font-semibold text-[#F4F4F5]">
                        Turnaround &amp; Expressions Strip
                      </h3>
                      <span className="text-[11px] text-[#A1A1AA]">Click any slot to generate</span>
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {TURNAROUND_SLOTS.map((slot) => {
                        const url = activeState.turnaroundUrls?.[slot.key];
                        const isBusy = generatingSlot === slot.key;
                        return (
                          <button
                            key={slot.key}
                            type="button"
                            disabled={generatingSlot !== null}
                            onClick={() =>
                              url ? setLightboxUrl(url) : void handleGenerateImageForSlot(slot.key)
                            }
                            className="group rounded-lg bg-[#111114] border border-white/[0.08] hover:border-[#EF4444]/50 overflow-hidden text-left transition-colors"
                          >
                            <div className="aspect-square bg-[#16161A] flex items-center justify-center relative">
                              {url ? (
                                <img src={url} alt={slot.label} className="w-full h-full object-cover" />
                              ) : isBusy ? (
                                <Loader2 className="w-4 h-4 text-[#EF4444] animate-spin" />
                              ) : (
                                <span className="text-[10.5px] text-[#71717A] group-hover:text-[#F4F4F5]">
                                  + Generate
                                </span>
                              )}
                            </div>
                            <div className="px-1.5 py-1 text-[10.5px] font-medium text-[#A1A1AA] truncate border-t border-white/[0.06]">
                              {slot.label}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Continuity / Condition States Panel */}
                  <div className="rounded-xl bg-[#111114] border border-white/[0.08] p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[12.5px] font-semibold text-[#F4F4F5] flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-[#EF4444]" />
                        Continuity / Condition States ({activeMember.continuityStates.length})
                      </h3>
                      <button
                        type="button"
                        onClick={handleAddContinuityState}
                        className="h-7 px-2.5 rounded bg-[#16161A] hover:bg-white/[0.06] border border-white/[0.08] text-[11px] text-[#F4F4F5] inline-flex items-center gap-1"
                      >
                        <Plus className="w-3 h-3 text-[#EF4444]" />
                        Add Continuity State
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {activeMember.continuityStates.map((st) => {
                        const isCur = st.id === activeState.id;
                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => updateMember(activeMember.id, { activeStateId: st.id })}
                            className={`p-2.5 rounded-lg border text-left transition-colors ${
                              isCur
                                ? 'bg-[#EF4444]/10 border-[#EF4444]/50'
                                : 'bg-[#16161A] border-white/[0.08] hover:border-white/[0.16]'
                            }`}
                          >
                            <div className="text-[12px] font-semibold text-[#F4F4F5] truncate">
                              {st.label}
                            </div>
                            <div className="text-[11px] text-[#A1A1AA] truncate mt-0.5">
                              {st.visualNotes}
                            </div>
                            <div className="flex flex-wrap gap-1 mt-1.5">
                              {st.linkedSceneIds.map((sid) => (
                                <span
                                  key={sid}
                                  className="px-1.5 py-0.5 rounded bg-[#09090B] border border-white/[0.08] text-[10px] font-mono text-[#A1A1AA]"
                                >
                                  {sid}
                                </span>
                              ))}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Bottom Visual Action Bar */}
                <div className="shrink-0 px-4 py-2.5 bg-[#111114] border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={generatingSlot !== null}
                      onClick={() => void handleGenerateTurnaroundSheet()}
                      className="h-8 px-2.5 rounded bg-[#16161A] hover:bg-white/[0.06] border border-white/[0.08] text-[11.5px] text-[#F4F4F5] inline-flex items-center gap-1.5"
                    >
                      <Camera className="w-3.5 h-3.5 text-[#EF4444]" />
                      <span>Generate Turnaround Sheet</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => uploadRef.current?.click()}
                      className="h-8 px-2.5 rounded bg-[#16161A] hover:bg-white/[0.06] border border-white/[0.08] text-[11.5px] text-[#A1A1AA] hover:text-[#F4F4F5] inline-flex items-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Ref</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCompareVersionIdx((v) => (v === 0 ? 1 : 0))}
                      className="hidden xl:inline-flex h-8 px-2.5 rounded bg-[#16161A] hover:bg-white/[0.06] border border-white/[0.08] text-[11.5px] text-[#A1A1AA] hover:text-[#F4F4F5] items-center gap-1"
                    >
                      <span>Compare Look v{compareVersionIdx + 1}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleToggleLock}
                      className={`h-8 px-3 rounded-md text-[12px] font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                        activeMember.isLocked
                          ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                          : 'bg-[#E11D48] hover:bg-[#EF4444] border-transparent text-[#F4F4F5]'
                      }`}
                    >
                      {activeMember.isLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                      <span>Lock Consistency Anchors</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleLockCastAndOpenBoard}
                      className="hidden 2xl:inline-flex h-8 px-2.5 rounded bg-[#16161A] hover:bg-white/[0.06] border border-white/[0.08] text-[11.5px] text-[#A1A1AA] hover:text-[#F4F4F5] items-center gap-1"
                    >
                      <span>Sync &amp; Push to Storyboard</span>
                    </button>
                  </div>
                </div>
              </section>

              {/* RIGHT PANE (45%): CHARACTER DNA INSPECTOR */}
              <aside className="flex flex-col min-h-0 bg-[#111114] overflow-hidden">
                {/* 3 Compact Internal Tabs */}
                <div className="shrink-0 px-4 pt-3 pb-0 border-b border-white/[0.08] flex items-center gap-1">
                  {(
                    [
                      { id: 'profile', label: 'Profile' },
                      { id: 'look', label: 'Look & Wardrobe' },
                      { id: 'voice', label: 'Voice & Audio' },
                    ] as const
                  ).map((t) => {
                    const active = inspectorTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setInspectorTab(t.id)}
                        className={`h-8 px-3 rounded-t-md text-[12px] font-medium border-b-2 transition-colors ${
                          active
                            ? 'border-[#EF4444] text-[#F4F4F5] bg-[#16161A]'
                            : 'border-transparent text-[#A1A1AA] hover:text-[#F4F4F5]'
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
                  {inspectorTab === 'profile' && (
                    <div className="space-y-3.5">
                      <div className="grid grid-cols-2 gap-3">
                        <label className="space-y-1 col-span-2">
                          <span className="text-[11px] text-[#A1A1AA]">Full Name</span>
                          <input
                            type="text"
                            value={activeMember.name}
                            onChange={(e) =>
                              updateMember(activeMember.id, { name: e.target.value }, { name: e.target.value })
                            }
                            className="w-full h-8 px-2.5 rounded bg-[#09090B] border border-white/[0.08] text-[13px] text-[#F4F4F5] focus:outline-none focus:border-[#EF4444]"
                          />
                        </label>

                        <label className="space-y-1">
                          <span className="text-[11px] text-[#A1A1AA]">Age</span>
                          <input
                            type="text"
                            value={activeMember.age}
                            onChange={(e) =>
                              updateMember(activeMember.id, { age: e.target.value }, { age: e.target.value })
                            }
                            className="w-full h-8 px-2.5 rounded bg-[#09090B] border border-white/[0.08] text-[12.5px] text-[#F4F4F5] focus:outline-none focus:border-[#EF4444]"
                          />
                        </label>

                        <label className="space-y-1">
                          <span className="text-[11px] text-[#A1A1AA]">Billing / Role</span>
                          <select
                            value={activeMember.role}
                            onChange={(e) =>
                              updateMember(activeMember.id, { role: e.target.value as CastMember['role'] })
                            }
                            className="w-full h-8 px-2 rounded bg-[#09090B] border border-white/[0.08] text-[12.5px] text-[#F4F4F5] focus:outline-none focus:border-[#EF4444]"
                          >
                            <option value="lead">Lead</option>
                            <option value="supporting">Supporting</option>
                            <option value="minor">Minor</option>
                          </select>
                        </label>

                        <label className="space-y-1 col-span-2">
                          <span className="text-[11px] text-[#A1A1AA]">Archetype</span>
                          <input
                            type="text"
                            value={activeMember.archetype}
                            onChange={(e) =>
                              updateMember(
                                activeMember.id,
                                { archetype: e.target.value },
                                { role: e.target.value },
                              )
                            }
                            className="w-full h-8 px-2.5 rounded bg-[#09090B] border border-white/[0.08] text-[12.5px] text-[#F4F4F5] focus:outline-none focus:border-[#EF4444]"
                          />
                        </label>
                      </div>

                      <label className="space-y-1 block">
                        <span className="text-[11px] text-[#A1A1AA]">Core Motivation &amp; Personality</span>
                        <textarea
                          rows={3}
                          value={activeProfile?.personality || ''}
                          onChange={(e) => {
                            if (activeProfile) updateCharacter(activeMember.id, { personality: e.target.value });
                          }}
                          className="w-full p-2.5 rounded bg-[#09090B] border border-white/[0.08] text-[12.5px] leading-relaxed text-[#F4F4F5] focus:outline-none focus:border-[#EF4444]"
                        />
                      </label>

                      <div className="space-y-1.5">
                        <span className="text-[11px] text-[#A1A1AA]">Scene Appearances</span>
                        <div className="flex flex-wrap gap-1.5">
                          {(project.sceneBeats ?? []).length > 0 ? (
                            (project.sceneBeats ?? []).map((beat) => {
                              const present = activeState.linkedSceneIds.includes(beat.id);
                              return (
                                <button
                                  key={beat.id}
                                  type="button"
                                  onClick={() => {
                                    const nextIds = present
                                      ? activeState.linkedSceneIds.filter((s) => s !== beat.id)
                                      : [...activeState.linkedSceneIds, beat.id];
                                    updateActiveState({ linkedSceneIds: nextIds });
                                  }}
                                  className={`px-2 py-1 rounded text-[11px] font-mono border ${
                                    present
                                      ? 'bg-[#EF4444]/15 border-[#EF4444]/50 text-[#F4F4F5]'
                                      : 'bg-[#09090B] border-white/[0.08] text-[#71717A]'
                                  }`}
                                >
                                  {beat.id}
                                </button>
                              );
                            })
                          ) : (
                            <span className="text-[11.5px] text-[#71717A]">
                              Build Scene Beats in Idea Studio to link scene appearances.
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {inspectorTab === 'look' && (
                    <div className="space-y-4">
                      <label className="space-y-1 block">
                        <span className="text-[11px] text-[#A1A1AA]">Physical DNA (Face, Build, Hair, Marks)</span>
                        <textarea
                          rows={3}
                          value={activeMember.physicalDNA}
                          onChange={(e) =>
                            updateMember(
                              activeMember.id,
                              { physicalDNA: e.target.value },
                              { appearance: e.target.value },
                            )
                          }
                          className="w-full p-2.5 rounded bg-[#09090B] border border-white/[0.08] text-[12.5px] leading-relaxed text-[#F4F4F5] focus:outline-none focus:border-[#EF4444]"
                        />
                      </label>

                      <div className="rounded-lg bg-[#16161A] border border-white/[0.08] p-3 space-y-2.5">
                        <div className="text-[11.5px] font-semibold text-[#F4F4F5]">
                          Active State: {activeState.label}
                        </div>
                        <label className="space-y-1 block">
                          <span className="text-[11px] text-[#A1A1AA]">State Label</span>
                          <input
                            type="text"
                            value={activeState.label}
                            onChange={(e) => updateActiveState({ label: e.target.value })}
                            className="w-full h-8 px-2.5 rounded bg-[#09090B] border border-white/[0.08] text-[12px] text-[#F4F4F5]"
                          />
                        </label>
                        <label className="space-y-1 block">
                          <span className="text-[11px] text-[#A1A1AA]">Visual Condition Notes</span>
                          <input
                            type="text"
                            value={activeState.visualNotes}
                            onChange={(e) => updateActiveState({ visualNotes: e.target.value })}
                            className="w-full h-8 px-2.5 rounded bg-[#09090B] border border-white/[0.08] text-[12px] text-[#F4F4F5]"
                          />
                        </label>
                        <label className="space-y-1 block">
                          <span className="text-[11px] text-[#A1A1AA]">Wardrobe Description</span>
                          <textarea
                            rows={2}
                            value={activeState.wardrobe}
                            onChange={(e) => updateActiveState({ wardrobe: e.target.value })}
                            className="w-full p-2 rounded bg-[#09090B] border border-white/[0.08] text-[12px] text-[#F4F4F5]"
                          />
                        </label>
                      </div>

                      {/* Linked Hero Props */}
                      <div className="space-y-1.5">
                        <span className="text-[11px] text-[#A1A1AA]">Linked Hero Props</span>
                        <div className="flex flex-wrap gap-1.5">
                          {(project.heroProps ?? []).length > 0 ? (
                            (project.heroProps ?? []).map((prop) => {
                              const linked = activeMember.linkedPropIds.includes(prop.id);
                              return (
                                <button
                                  key={prop.id}
                                  type="button"
                                  onClick={() => {
                                    const nextIds = linked
                                      ? activeMember.linkedPropIds.filter((p) => p !== prop.id)
                                      : [...activeMember.linkedPropIds, prop.id];
                                    updateMember(activeMember.id, { linkedPropIds: nextIds });
                                  }}
                                  className={`px-2.5 py-1 rounded text-[11.5px] border ${
                                    linked
                                      ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                                      : 'bg-[#09090B] border-white/[0.08] text-[#A1A1AA]'
                                  }`}
                                >
                                  {prop.name}
                                </button>
                              );
                            })
                          ) : (
                            <span className="text-[11.5px] text-[#71717A]">
                              No hero props extracted yet.
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Visual Consistency Lock Status */}
                      <div className="rounded-lg bg-[#16161A] border border-white/[0.08] p-3 space-y-2">
                        <div className="flex items-center justify-between text-[11.5px]">
                          <span className="font-semibold text-[#F4F4F5] flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                            Visual Consistency Lock Status:
                          </span>
                          <span className={activeMember.isLocked ? 'text-emerald-400 font-mono' : 'text-[#A1A1AA] font-mono'}>
                            {activeMember.isLocked ? 'Locked' : 'Draft'}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {TRAIT_LOCK_ITEMS.map((item) => {
                            const on = traitLocks[item.key];
                            return (
                              <button
                                key={item.key}
                                type="button"
                                title={item.hint}
                                onClick={() => {
                                  if (activeProfile) {
                                    updateCharacter(activeMember.id, {
                                      traitLocks: { ...traitLocks, [item.key]: !on },
                                    });
                                  }
                                }}
                                className={`px-2 py-0.5 rounded text-[11px] border ${
                                  on
                                    ? 'bg-[#EF4444]/15 border-[#EF4444]/40 text-[#F4F4F5]'
                                    : 'bg-[#09090B] border-white/[0.08] text-[#71717A]'
                                }`}
                              >
                                {item.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {inspectorTab === 'voice' && (
                    <div className="space-y-3.5">
                      <label className="space-y-1 block">
                        <span className="text-[11px] text-[#A1A1AA]">Voice Tone &amp; Timber</span>
                        <input
                          type="text"
                          value={activeMember.voiceProfile.tone}
                          onChange={(e) =>
                            updateMember(
                              activeMember.id,
                              { voiceProfile: { ...activeMember.voiceProfile, tone: e.target.value } },
                              { voiceStyle: e.target.value },
                            )
                          }
                          className="w-full h-8 px-2.5 rounded bg-[#09090B] border border-white/[0.08] text-[12.5px] text-[#F4F4F5]"
                        />
                      </label>

                      <div className="grid grid-cols-2 gap-3">
                        <label className="space-y-1">
                          <span className="text-[11px] text-[#A1A1AA]">Accent</span>
                          <input
                            type="text"
                            value={activeMember.voiceProfile.accent}
                            onChange={(e) =>
                              updateMember(activeMember.id, {
                                voiceProfile: { ...activeMember.voiceProfile, accent: e.target.value },
                              })
                            }
                            className="w-full h-8 px-2.5 rounded bg-[#09090B] border border-white/[0.08] text-[12.5px] text-[#F4F4F5]"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] text-[#A1A1AA]">Speaking Pace</span>
                          <input
                            type="text"
                            value={activeMember.voiceProfile.pacing}
                            onChange={(e) =>
                              updateMember(activeMember.id, {
                                voiceProfile: { ...activeMember.voiceProfile, pacing: e.target.value },
                              })
                            }
                            className="w-full h-8 px-2.5 rounded bg-[#09090B] border border-white/[0.08] text-[12.5px] text-[#F4F4F5]"
                          />
                        </label>
                      </div>

                      <label className="space-y-1 block">
                        <span className="text-[11px] text-[#A1A1AA]">Signature Dialogue Sample</span>
                        <textarea
                          rows={3}
                          value={activeMember.voiceProfile.sampleLine}
                          onChange={(e) =>
                            updateMember(activeMember.id, {
                              voiceProfile: { ...activeMember.voiceProfile, sampleLine: e.target.value },
                            })
                          }
                          className="w-full p-2.5 rounded bg-[#09090B] border border-white/[0.08] text-[12.5px] text-[#F4F4F5]"
                        />
                      </label>

                      <button
                        type="button"
                        onClick={handlePreviewVoice}
                        className="h-9 px-3.5 rounded-md bg-[#16161A] hover:bg-white/[0.06] border border-white/[0.08] text-[12px] font-medium text-[#F4F4F5] inline-flex items-center gap-2"
                      >
                        <Volume2 className="w-4 h-4 text-[#EF4444]" />
                        <span>Preview Voice</span>
                      </button>
                    </div>
                  )}
                </div>
              </aside>
            </div>
          )}
        </div>
      )}

      {/* SUB-VIEW 2: CAST ROSTER GRID */}
      {subView === 'roster' && (
        <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 bg-[#09090B]">
          <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {castMembers.map((member) => {
              const st =
                member.continuityStates.find((s) => s.id === member.activeStateId) ||
                member.continuityStates[0];
              const prof = project.characters.find((c) => c.id === member.id);
              const thumb = st?.heroImageUrl || st?.turnaroundUrls?.front || prof?.referenceImageUrl;
              const sceneCount = new Set(member.continuityStates.flatMap((s) => s.linkedSceneIds)).size;

              return (
                <div
                  key={member.id}
                  className="rounded-xl bg-[#111114] border border-white/[0.08] hover:border-white/[0.16] overflow-hidden flex flex-col"
                >
                  <div className="aspect-[16/10] bg-[#16161A] relative flex items-center justify-center">
                    {thumb ? (
                      <img src={thumb} alt={member.name} className="w-full h-full object-cover" />
                    ) : (
                      <User className="w-10 h-10 text-[#71717A]" />
                    )}
                    <span
                      className={`absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full text-[10.5px] font-medium border ${
                        member.isLocked
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                          : 'bg-[#09090B]/80 border-white/[0.08] text-[#A1A1AA]'
                      }`}
                    >
                      {member.isLocked ? 'Locked' : 'Draft'}
                    </span>
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[14px] font-semibold text-[#F4F4F5] truncate">
                          {member.name}
                        </h3>
                        <span className="text-[11px] font-mono text-[#A1A1AA]">
                          {member.age}y • {member.role}
                        </span>
                      </div>
                      <p className="text-[12px] text-[#A1A1AA] line-clamp-2 mt-1">
                        {member.physicalDNA || member.archetype}
                      </p>
                      <div className="flex items-center gap-2 mt-2 text-[11px] text-[#71717A]">
                        <span>{member.continuityStates.length} States</span>
                        <span>•</span>
                        <span>{sceneCount} Scenes</span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-white/[0.08] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCharacterId(member.id);
                          setSubView('studio');
                        }}
                        className="h-7 px-2.5 rounded bg-[#E11D48] hover:bg-[#EF4444] text-[11.5px] font-medium text-[#F4F4F5]"
                      >
                        Open in Studio
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const copyId = `char-${Date.now()}`;
                            const copy: CastMember = {
                              ...member,
                              id: copyId,
                              name: `${member.name} Copy`,
                              isLocked: false,
                            };
                            updateProjectMeta({ castMembers: [...castMembers, copy] });
                            flashNotice(`Duplicated ${member.name}.`);
                          }}
                          className="p-1.5 rounded text-[#A1A1AA] hover:text-[#F4F4F5]"
                          title="Duplicate"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            updateProjectMeta({
                              castMembers: castMembers.filter((m) => m.id !== member.id),
                            });
                            if (prof) deleteCharacter(member.id);
                          }}
                          className="p-1.5 rounded text-[#A1A1AA] hover:text-[#EF4444]"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUB-VIEW 3: LINEUP & CHEMISTRY */}
      {subView === 'lineup' && (
        <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 bg-[#09090B] space-y-6">
          <div className="max-w-6xl mx-auto space-y-6">
            {/* Relative Height Scale Visual Lineup */}
            <section className="rounded-xl bg-[#111114] border border-white/[0.08] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[14px] font-semibold text-[#F4F4F5]">
                    Relative Height &amp; Visual Consistency Lineup
                  </h2>
                  <p className="text-[12px] text-[#A1A1AA]">
                    Verify age proportions, height contrast, and art-style harmony before Board breakdown.
                  </p>
                </div>
              </div>

              <div className="relative rounded-lg bg-[#16161A] border border-white/[0.08] p-4 min-h-[280px] flex items-end gap-4 overflow-x-auto">
                {/* Height Ruler Lines */}
                <div className="shrink-0 w-12 h-[220px] flex flex-col justify-between text-[10px] font-mono text-[#71717A] border-r border-white/[0.08] pr-2">
                  <span>6&apos;3&quot;</span>
                  <span>5&apos;6&quot;</span>
                  <span>4&apos;6&quot;</span>
                  <span>3&apos;6&quot;</span>
                </div>

                {castMembers.map((member) => {
                  const cm = member.heightCm || 175;
                  const pct = Math.max(45, Math.min(100, Math.round(((cm - 90) / 105) * 100)));
                  const st =
                    member.continuityStates.find((s) => s.id === member.activeStateId) ||
                    member.continuityStates[0];
                  const img =
                    st?.turnaroundUrls?.fullBody || st?.heroImageUrl || st?.turnaroundUrls?.front;

                  return (
                    <div
                      key={member.id}
                      className="shrink-0 w-36 flex flex-col items-center justify-end gap-2"
                    >
                      <div
                        style={{ height: `${Math.round((pct / 100) * 200)}px` }}
                        className="w-28 rounded-t-lg bg-[#09090B] border border-white/[0.1] overflow-hidden flex items-center justify-center relative"
                      >
                        {img ? (
                          <img src={img} alt={member.name} className="w-full h-full object-cover" />
                        ) : (
                          <User className="w-8 h-8 text-[#71717A]" />
                        )}
                      </div>
                      <div className="text-center space-y-1">
                        <div className="text-[12px] font-semibold text-[#F4F4F5] truncate max-w-[130px]">
                          {member.name}
                        </div>
                        <div className="flex items-center justify-center gap-1 text-[10.5px] font-mono text-[#A1A1AA]">
                          <span>{cmToFeetInches(cm)}</span>
                          <span>({cm}cm)</span>
                        </div>
                        <input
                          type="range"
                          min={105}
                          max={198}
                          value={cm}
                          onChange={(e) =>
                            updateMember(member.id, { heightCm: Number(e.target.value) })
                          }
                          className="w-24 accent-[#EF4444]"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Relationship & Chemistry Matrix */}
            <section className="space-y-3">
              <h2 className="text-[14px] font-semibold text-[#F4F4F5]">
                Relationship &amp; Chemistry Matrix
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {castMembers.length < 2 ? (
                  <div className="col-span-full rounded-xl bg-[#111114] border border-white/[0.08] p-4 text-[12px] text-[#71717A]">
                    Add at least 2 characters to inspect ensemble chemistry.
                  </div>
                ) : (
                  castMembers.slice(0, 4).flatMap((a, i) =>
                    castMembers.slice(i + 1, 4).map((b) => {
                      const sharedProps = (project.heroProps ?? []).filter(
                        (p) => p.linkedCharacterId === a.id || p.linkedCharacterId === b.id,
                      );
                      return (
                        <div
                          key={`${a.id}-${b.id}`}
                          className="rounded-xl bg-[#111114] border border-white/[0.08] p-3.5 space-y-1.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[13px] font-semibold text-[#F4F4F5]">
                              {a.name} ↔ {b.name}
                            </span>
                            <span className="text-[11px] text-[#A1A1AA]">
                              {a.role} / {b.role}
                            </span>
                          </div>
                          <p className="text-[12px] text-[#A1A1AA]">
                            {a.archetype} &amp; {b.archetype}
                            {sharedProps[0] ? ` • Shared Prop: ${sharedProps[0].name}` : ''}
                          </p>
                        </div>
                      );
                    }),
                  )
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {notice && (
        <div className="pointer-events-none fixed bottom-20 right-6 z-50 px-3.5 py-2 rounded-lg bg-[#16161A] border border-white/[0.12] shadow-2xl text-[12px] text-[#F4F4F5] inline-flex items-center gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {lightboxUrl && (
        <MediaLightboxModal
          open={true}
          mediaType="image"
          mediaUrl={lightboxUrl}
          prompt={activeMember?.physicalDNA || ''}
          title={activeMember?.name || 'Character Reference'}
          onClose={() => setLightboxUrl(null)}
        />
      )}
    </div>
  );
}
