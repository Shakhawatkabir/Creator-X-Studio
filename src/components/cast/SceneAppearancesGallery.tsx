import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Droplets,
  Layers,
  Loader2,
  Maximize2,
  Shirt,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import {
  formatGenerationError,
  generateAIImage,
  type FormattedGenerationError,
  type ImageReferenceInput,
} from '../../services/aiEngine';
import { buildSceneAppearancesFromBlueprint, synthesizeBlueprintFromLegacyProject } from '../../services/flowPipeline';
import { persistImageSourceToVault } from '../../utils/mediaDb';
import { MediaLightboxModal } from '../ui/MediaLightboxModal';
import { GenerationErrorBanner } from '../ui/GenerationErrorBanner';
import type { SceneAppearancePlan } from '../../types/studio';

export function SceneAppearancesGallery({
  onNotify,
}: {
  onNotify: (msg: string) => void;
}) {
  const {
    project,
    selectedCharacterId,
    engineSettings,
    updateProjectMeta,
    upsertSceneAppearance,
    updateSceneAppearance,
    propagateAppearanceStateForward,
    addBlueprintChangeRequest,
    addGenerationTask,
    updateGenerationTask,
  } = useStudioStore();

  const [sceneFilter, setSceneFilter] = useState<string>('all');
  const [charFilter, setCharFilter] = useState<string>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [lightboxAppId, setLightboxAppId] = useState<string | null>(null);
  const [camReqSceneId, setCamReqSceneId] = useState<string | null>(null);
  const [camReqValue, setCamReqValue] = useState('Low Angle Close-Up');
  const [camReqReason, setCamReqReason] = useState('');
  const [generationError, setGenerationError] = useState<FormattedGenerationError | null>(null);
  const retryAppRef = useRef<(() => void) | null>(null);

  const appearances = project.sceneAppearances ?? [];

  const handleSyncAppearances = () => {
    const bp = project.productionBlueprint ?? synthesizeBlueprintFromLegacyProject(project);
    const built = buildSceneAppearancesFromBlueprint(bp, project.characters, project.scenes);
    // Preserve already edited/rendered sceneAppearances by matching sceneId+characterId
    const merged: SceneAppearancePlan[] = built.map((item) => {
      const existing = appearances.find(
        (a) => a.sceneId === item.sceneId && a.characterId === item.characterId
      );
      return existing ? { ...item, ...existing } : item;
    });
    updateProjectMeta({ sceneAppearances: merged });
    onNotify(`Synced ${merged.length} scene-specific appearance plan(s) from IDEA blueprint.`);
  };

  const handleGenerateAppearancePreview = async (app: SceneAppearancePlan) => {
    if (busyId) return;
    const sc = project.scenes.find((s) => s.id === app.sceneId);
    const ch = project.characters.find((c) => c.id === app.characterId);
    if (!sc || !ch) return;

    setGenerationError(null);
    retryAppRef.current = () => {
      void handleGenerateAppearancePreview(app);
    };
    setBusyId(app.id);
    const taskId = addGenerationTask({
      workspace: 'characters',
      label: `Cast Appearance: ${ch.name} in S${String(sc.order).padStart(2, '0')}`,
      status: 'processing',
      model: engineSettings.mode === 'local' ? 'ComfyUI' : 'Character Appearance AI',
      promptSnapshot: `${ch.name} wearing ${app.outfit} (${app.weatherOrDamageState})`.slice(0, 140),
    });
    try {
      const refs: ImageReferenceInput[] = [];
      const charMedia = ch.upscaledMediaId || ch.referenceMediaId || ch.turnaround?.frontMediaId;
      const charUrl = ch.upscaledImageUrl || ch.referenceImageUrl || ch.turnaround?.front;
      if (charMedia || charUrl) {
        refs.push({
          mediaId: charMedia,
          url: charUrl,
          role: 'character',
          weight: (ch.lockLevel ?? 'hard') === 'hard' ? 0.92 : 0.72,
          label: `${ch.name} Locked Identity`,
        });
      }
      if (sc.environmentRefMediaId || sc.environmentRefUrl) {
        refs.push({
          mediaId: sc.environmentRefMediaId,
          url: sc.environmentRefUrl,
          role: 'style',
          weight: 0.65,
          label: `${sc.location || sc.title} Environment`,
        });
      }

      const prompt = [
        `Scene ${sc.order} character continuity lookbook for ${ch.name} (${ch.role})`,
        `Locked Face & Identity: ${ch.appearance}, ${ch.facialTraits || ''}, ${ch.hairstyle || ''}`,
        `Scene Camera Framing (from IDEA): ${sc.shotType || 'Medium Shot'}, ${sc.cameraAngle || 'Eye-Level'}`,
        `Wardrobe: ${app.outfit} (${app.clothingColorsAndMaterials}), Accessories: ${app.accessories}`,
        `Hair State: ${app.hairState}, Weather/Wear State: ${app.weatherOrDamageState}`,
        `Expression & Posture: ${app.emotionalExpression}, ${app.bodyPosture}, Props: ${app.props}`,
        `Environment Interaction: ${app.environmentInteraction}`,
        `Lighting: ${sc.lighting}`,
      ]
        .filter(Boolean)
        .join('. ');

      const res = await generateAIImage(
        prompt,
        {
          model: 'Character Consistency v1',
          negativePrompt: 'inconsistent face, deformed anatomy, changed facial structure, watermark, text',
          referenceImages: refs,
          aspectRatio: project.aspectRatio,
          seed: ch.seed + sc.order * 13,
        },
        engineSettings
      );
      const { mediaId, url } = await persistImageSourceToVault(
        res.imageUrl,
        `${ch.name}-S${sc.order}-appearance.png`
      );
      updateSceneAppearance(app.id, {
        previewUrl: url,
        previewMediaId: mediaId,
        stale: false,
        staleReason: undefined,
      });
      updateGenerationTask(taskId, { status: 'completed' });
      onNotify(`Generated scene appearance preview for ${ch.name} in S${String(sc.order).padStart(2, '0')}.`);
    } catch (err) {
      const formatted = formatGenerationError(err);
      setGenerationError(formatted);
      updateGenerationTask(taskId, {
        status: 'failed',
        error: formatted.message,
      });
      onNotify(`${formatted.title}: ${formatted.message}`);
    } finally {
      setBusyId(null);
    }
  };

  const visibleScenes = useMemo(() => {
    return project.scenes.filter((s) => (sceneFilter === 'all' ? true : s.id === sceneFilter));
  }, [project.scenes, sceneFilter]);

  const lightboxApp = lightboxAppId ? appearances.find((a) => a.id === lightboxAppId) ?? null : null;

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      {/* Toolbar */}
      <div className="p-3.5 rounded-xl bg-[#171717]/90 backdrop-blur-xl border border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[13px] font-semibold text-[#F4F4F5] flex items-center gap-2">
            <Shirt className="w-4 h-4 text-[#FCA5A5]" />
            Scene-Specific Wardrobe, Weather State &amp; Blocking Continuity
          </h3>
          <p className="text-[11px] text-[#A1A1AA]">
            Configure per-scene outfits, wet/damage states, props, and character placement strictly aligned with IDEA&apos;s camera plan.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={sceneFilter}
            onChange={(e) => setSceneFilter(e.target.value)}
            className="h-7 px-2 rounded-lg bg-[#222222] border border-white/10 text-[11px] text-[#F4F4F5]"
          >
            <option value="all">All Scenes ({project.scenes.length})</option>
            {project.scenes.map((sc) => (
              <option key={sc.id} value={sc.id}>
                S{String(sc.order).padStart(2, '0')} · {sc.title}
              </option>
            ))}
          </select>
          <select
            value={charFilter}
            onChange={(e) => setCharFilter(e.target.value)}
            className="h-7 px-2 rounded-lg bg-[#222222] border border-white/10 text-[11px] text-[#F4F4F5]"
          >
            <option value="all">All Cast ({project.characters.length})</option>
            {selectedCharacterId && (
              <option value={selectedCharacterId}>
                Selected Cast Only
              </option>
            )}
            {project.characters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <button
            onClick={handleSyncAppearances}
            className="h-7 px-3 rounded-full bg-[#F04B5B]/20 hover:bg-[#F04B5B]/30 border border-[#F04B5B]/45 text-[11px] font-medium text-[#FCA5A5] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Sync from IDEA Blueprint</span>
          </button>
        </div>
      </div>

      {generationError && (
        <GenerationErrorBanner
          error={generationError}
          onRetry={() => retryAppRef.current?.()}
          onDismiss={() => setGenerationError(null)}
        />
      )}

      {appearances.length === 0 ? (
        <div className="p-8 rounded-2xl bg-[#171717] border border-dashed border-white/15 text-center space-y-2.5">
          <UserCheck className="w-7 h-7 text-[#FCA5A5] mx-auto" />
          <p className="text-[13px] font-medium text-[#F4F4F5]">
            No scene-specific appearance plans yet
          </p>
          <p className="text-[11px] text-[#A1A1AA] max-w-md mx-auto">
            Generate appearance continuity sheets for every character across every scene before approving CAST.
          </p>
          <button
            onClick={handleSyncAppearances}
            className="h-8 px-4 rounded-full bg-[#F04B5B] hover:bg-[#DC2626] text-[12px] font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Initialize Scene Appearances</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleScenes.map((sc) => {
            const scApps = appearances.filter(
              (a) => a.sceneId === sc.id && (charFilter === 'all' || a.characterId === charFilter)
            );
            const missingCharsInScene = project.characters.filter(
              (c) => sc.characterIds.includes(c.id) && !scApps.some((a) => a.characterId === c.id)
            );

            return (
              <section key={sc.id} className="rounded-2xl bg-[#171717]/90 border border-white/[0.08] overflow-hidden">
                {/* Scene Camera Alignment Header (Read-Only from IDEA) */}
                <div className="px-4 py-2.5 bg-[#222222] border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-white/10 text-[#F4F4F5]">
                      S{String(sc.order).padStart(2, '0')}
                    </span>
                    <span className="text-[13px] font-semibold text-[#F4F4F5]">{sc.title}</span>
                    <span className="text-[11px] font-mono text-[#FCA5A5] flex items-center gap-1">
                      <Camera className="w-3 h-3" />
                      IDEA Camera Lock: {sc.shotType || 'Medium'} · {sc.cameraAngle || 'Eye-Level'} · {sc.lensComposition || '35mm'}
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      setCamReqSceneId(camReqSceneId === sc.id ? null : sc.id);
                      setCamReqValue(sc.cameraAngle || 'Low Angle');
                      setCamReqReason('');
                    }}
                    className="h-6 px-2.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[10px] text-amber-300 cursor-pointer"
                  >
                    Propose Camera Change
                  </button>
                </div>

                {camReqSceneId === sc.id && (
                  <div className="px-4 py-2.5 bg-amber-500/10 border-b border-amber-400/25 flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="text-amber-200 font-medium">Request IDEA Camera Update:</span>
                    <input
                      value={camReqValue}
                      onChange={(e) => setCamReqValue(e.target.value)}
                      placeholder="Proposed angle (e.g. Dutch Tilt / Overhead)"
                      className="h-7 px-2 rounded bg-[#121212] border border-white/15 text-[#F4F4F5] w-44"
                    />
                    <input
                      value={camReqReason}
                      onChange={(e) => setCamReqReason(e.target.value)}
                      placeholder="Why this framing helps cast performance..."
                      className="h-7 px-2 rounded bg-[#121212] border border-white/15 text-[#F4F4F5] flex-1 min-w-[180px]"
                    />
                    <button
                      onClick={() => {
                        addBlueprintChangeRequest({
                          fromStage: 'characters',
                          sceneId: sc.id,
                          shotId: sc.sourceShotPlanId || sc.id,
                          targetField: 'cameraAngle',
                          requestedValue: camReqValue.trim() || 'Low Angle',
                          reason: camReqReason.trim() || `Requested from CAST on S${sc.order}`,
                        });
                        setCamReqSceneId(null);
                        onNotify('Sent Camera Blueprint Change Request to Stage 01 IDEA.');
                      }}
                      className="h-7 px-3 rounded-full bg-amber-400 text-black font-semibold text-[10px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>Send Request</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                )}

                <div className="p-4 space-y-3">
                  {missingCharsInScene.length > 0 && (
                    <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-400/30 flex items-center justify-between text-[11px] text-amber-200">
                      <span>
                        {missingCharsInScene.map((c) => c.name).join(', ')} assigned to S{sc.order} without appearance entry.
                      </span>
                      <button
                        onClick={() => {
                          missingCharsInScene.forEach((c) =>
                            upsertSceneAppearance({
                              id: `app_${Math.random().toString(36).slice(2, 8)}`,
                              sceneId: sc.id,
                              shotId: sc.sourceShotPlanId,
                              characterId: c.id,
                              outfit: c.outfit || 'Signature Wardrobe',
                              clothingColorsAndMaterials: 'Natural texture matching scene tone',
                              accessories: 'Story prop',
                              hairState: c.hairstyle || 'Standard',
                              makeupDetails: 'Natural cinema lighting finish',
                              weatherOrDamageState: 'Clean & intact',
                              emotionalExpression: c.expressionGuidelines || 'Focused',
                              bodyPosture: sc.characterBlocking || 'Neutral stance',
                              props: sc.props || 'None',
                              characterPosition: 'Midground balanced',
                              environmentInteraction: sc.description,
                              approvalStatus: 'draft',
                            })
                          );
                          onNotify(`Added missing appearance plan(s) for S${sc.order}.`);
                        }}
                        className="h-6 px-2.5 rounded bg-amber-400 text-black font-semibold text-[10px] cursor-pointer"
                      >
                        Add Appearance Entry
                      </button>
                    </div>
                  )}

                  {scApps.length === 0 ? (
                    <p className="text-[11px] text-[#A1A1AA]/70">
                      No cast assigned to this shot (or filtered out).
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-3">
                      {scApps.map((app) => {
                        const ch = project.characters.find((c) => c.id === app.characterId);
                        if (!ch) return null;
                        const busy = busyId === app.id;
                        return (
                          <div
                            key={app.id}
                            className={`p-3 rounded-xl border grid grid-cols-1 md:grid-cols-[210px_1fr] gap-3.5 ${
                              app.stale
                                ? 'bg-amber-500/[0.06] border-amber-400/40'
                                : 'bg-[#222222]/90 border-white/10'
                            }`}
                          >
                            {/* Visual Preview Card */}
                            <div className="space-y-2">
                              <div className="aspect-[4/3] rounded-lg bg-[#121212] border border-white/10 overflow-hidden relative flex items-center justify-center">
                                {app.previewUrl ? (
                                  <>
                                    <img
                                      src={app.previewUrl}
                                      alt={`${ch.name} S${sc.order}`}
                                      onDoubleClick={() => setLightboxAppId(app.id)}
                                      className="w-full h-full object-cover cursor-zoom-in"
                                    />
                                    <button
                                      onClick={() => setLightboxAppId(app.id)}
                                      title="Full-Screen Inspect"
                                      className="absolute bottom-1.5 right-1.5 p-1 rounded-full bg-black/65 border border-white/15 text-white cursor-pointer"
                                    >
                                      <Maximize2 className="w-3 h-3" />
                                    </button>
                                  </>
                                ) : (
                                  <div className="text-center text-[#A1A1AA]/45 text-[10px] px-2">
                                    S{sc.order} Look Preview
                                  </div>
                                )}
                                {app.stale && (
                                  <span className="absolute top-1.5 left-1.5 text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-500 text-black font-bold">
                                    STALE
                                  </span>
                                )}
                              </div>
                              <button
                                onClick={() => void handleGenerateAppearancePreview(app)}
                                disabled={busyId !== null}
                                className="w-full h-7 rounded-lg bg-[#F04B5B] hover:bg-[#DC2626] text-[10px] font-medium text-white inline-flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer"
                              >
                                {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                                <span>{app.previewUrl ? 'Regenerate Look' : 'Render Look'}</span>
                              </button>
                              <button
                                onClick={() =>
                                  updateSceneAppearance(app.id, {
                                    approvalStatus: app.approvalStatus === 'approved' ? 'draft' : 'approved',
                                    stale: false,
                                    staleReason: undefined,
                                  })
                                }
                                className={`w-full h-6 rounded-lg border text-[10px] inline-flex items-center justify-center gap-1 cursor-pointer ${
                                  app.approvalStatus === 'approved'
                                    ? 'border-[#34D399]/40 bg-[#34D399]/15 text-[#34D399]'
                                    : 'border-white/10 bg-white/[0.04] text-[#A1A1AA]'
                                }`}
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>{app.approvalStatus === 'approved' ? 'Look Approved' : 'Approve Look'}</span>
                              </button>
                            </div>

                            {/* Appearance Continuity Specification Fields */}
                            <div className="space-y-2 text-[11px]">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span className="text-[13px] font-semibold text-[#F4F4F5]">{ch.name}</span>
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-[#A1A1AA]">{ch.role}</span>
                                  {app.continuityCarryOverNote && (
                                    <span className="text-[10px] text-[#FCA5A5]">{app.continuityCarryOverNote}</span>
                                  )}
                                </div>
                                <button
                                  onClick={() => {
                                    propagateAppearanceStateForward(sc.id, ch.id, app.weatherOrDamageState);
                                    onNotify(
                                      `Carried "${app.weatherOrDamageState}" state forward to subsequent scenes for ${ch.name}.`
                                    );
                                  }}
                                  title="Propagate wet/rain/damage state to following scenes until changed"
                                  className="h-6 px-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[10px] text-[#FCA5A5] inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Droplets className="w-3 h-3" />
                                  <span>Carry State Forward →</span>
                                </button>
                              </div>

                              {app.staleReason && (
                                <div className="text-[10px] text-amber-200 flex items-center gap-1">
                                  <AlertTriangle className="w-3 h-3" />
                                  <span>{app.staleReason}</span>
                                </div>
                              )}

                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                <div>
                                  <label className="text-[9px] uppercase text-[#A1A1AA]">Outfit</label>
                                  <input
                                    value={app.outfit}
                                    onChange={(e) => updateSceneAppearance(app.id, { outfit: e.target.value })}
                                    className="mt-0.5 w-full h-7 px-2 rounded bg-[#121212] border border-white/10 text-[#F4F4F5]"
                                  />
                                </div>
                                <div>
                                  <label className="text-[9px] uppercase text-[#A1A1AA]">Colors &amp; Materials</label>
                                  <input
                                    value={app.clothingColorsAndMaterials}
                                    onChange={(e) =>
                                      updateSceneAppearance(app.id, { clothingColorsAndMaterials: e.target.value })
                                    }
                                    className="mt-0.5 w-full h-7 px-2 rounded bg-[#121212] border border-white/10 text-[#F4F4F5]"
                                  />
                                </div>
                                <div>
                                  <label className="text-[9px] uppercase text-[#A1A1AA]">Rain / Wet / Damage State</label>
                                  <input
                                    value={app.weatherOrDamageState}
                                    onChange={(e) =>
                                      updateSceneAppearance(app.id, { weatherOrDamageState: e.target.value })
                                    }
                                    className="mt-0.5 w-full h-7 px-2 rounded bg-[#121212] border border-white/10 text-[#F4F4F5]"
                                  />
                                </div>
                                <div>
                                  <label className="text-[9px] uppercase text-[#A1A1AA]">Hair &amp; Makeup State</label>
                                  <input
                                    value={`${app.hairState}${app.makeupDetails ? ` · ${app.makeupDetails}` : ''}`}
                                    onChange={(e) => {
                                      const [hair, makeup] = e.target.value.split('·').map((s) => s.trim());
                                      updateSceneAppearance(app.id, {
                                        hairState: hair ?? '',
                                        makeupDetails: makeup ?? app.makeupDetails,
                                      });
                                    }}
                                    className="mt-0.5 w-full h-7 px-2 rounded bg-[#121212] border border-white/10 text-[#F4F4F5]"
                                  />
                                </div>
                                <div>
                                  <label className="text-[9px] uppercase text-[#A1A1AA]">Accessories &amp; Props</label>
                                  <input
                                    value={`${app.accessories}${app.props ? ` | ${app.props}` : ''}`}
                                    onChange={(e) => {
                                      const [acc, pr] = e.target.value.split('|').map((s) => s.trim());
                                      updateSceneAppearance(app.id, {
                                        accessories: acc ?? '',
                                        props: pr ?? app.props,
                                      });
                                    }}
                                    className="mt-0.5 w-full h-7 px-2 rounded bg-[#121212] border border-white/10 text-[#F4F4F5]"
                                  />
                                </div>
                                <div>
                                  <label className="text-[9px] uppercase text-[#A1A1AA]">Expression &amp; Posture</label>
                                  <input
                                    value={`${app.emotionalExpression} · ${app.bodyPosture}`}
                                    onChange={(e) => {
                                      const [exp, pos] = e.target.value.split('·').map((s) => s.trim());
                                      updateSceneAppearance(app.id, {
                                        emotionalExpression: exp ?? '',
                                        bodyPosture: pos ?? app.bodyPosture,
                                      });
                                    }}
                                    className="mt-0.5 w-full h-7 px-2 rounded bg-[#121212] border border-white/10 text-[#F4F4F5]"
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {lightboxApp?.previewUrl && (
        <MediaLightboxModal
          open={true}
          onClose={() => setLightboxAppId(null)}
          title={`Scene Appearance Continuity Preview`}
          mediaType="image"
          mediaUrl={lightboxApp.previewUrl}
          prompt={`${lightboxApp.outfit} — ${lightboxApp.weatherOrDamageState} — ${lightboxApp.environmentInteraction}`}
          approved={lightboxApp.approvalStatus === 'approved'}
          onPromptChange={(next) => updateSceneAppearance(lightboxApp.id, { outfit: next })}
          onApprove={() => updateSceneAppearance(lightboxApp.id, { approvalStatus: 'approved', stale: false })}
          onReject={() => updateSceneAppearance(lightboxApp.id, { approvalStatus: 'draft' })}
          onRegenerate={async () => {
            await handleGenerateAppearancePreview(lightboxApp);
          }}
        />
      )}
    </div>
  );
}
