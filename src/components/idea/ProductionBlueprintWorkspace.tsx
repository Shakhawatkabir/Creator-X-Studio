import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  Film,
  History,
  Layers,
  Loader2,
  MapPin,
  Music,
  RefreshCw,
  Save,
  ShieldAlert,
  Shirt,
  Sparkles,
  Users,
  Wand2,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import {
  regenerateBlueprintSection,
  synthesizeBlueprintFromLegacyProject,
} from '../../services/flowPipeline';
import { runPromptDoctorRepair } from '../../services/promptDoctor';
import type {
  BlueprintSectionKey,
  ProductionBlueprint,
} from '../../types/studio';

const BLUEPRINT_SECTIONS: {
  key: BlueprintSectionKey;
  label: string;
  desc: string;
}[] = [
  { key: 'overview', label: 'Overview', desc: 'Title, logline, genre, subgenre & theme' },
  { key: 'refinedIdea', label: 'Original & Refined Idea', desc: 'Immutable source vs refined direction' },
  { key: 'story', label: 'Story & Script', desc: 'Complete story, screenplay & narration' },
  { key: 'creativeDirection', label: 'Creative Direction', desc: 'Visual style, lenses, refs & palette' },
  { key: 'scenePlans', label: 'Scene Structure', desc: 'Dramatic scenes, beats & continuity' },
  { key: 'shotPlans', label: 'Shot & Camera Plan', desc: 'Camera setups, cuts, blocking & timing' },
  { key: 'characterRequirements', label: 'Character Requirements', desc: 'Cast count, traits & roles for Stage 02' },
  { key: 'environmentPlan', label: 'Locations & Environment', desc: 'Set dressing, depth & light plan' },
  { key: 'wardrobeDirection', label: 'Wardrobe Direction', desc: 'Costumes & sequential wear rules' },
  { key: 'audioPlan', label: 'Voice & Audio Plan', desc: 'Voice direction, underscore & SFX' },
  { key: 'technicalSettings', label: 'Technical Specs', desc: 'Aspect, FPS, resolution & cut count' },
  { key: 'productionNotes', label: 'Risks & Requests', desc: 'Production risks & Cast change requests' },
];

// Dark Modern Theme Constants
const THEME = {
  bgPrimary: 'bg-slate-950',
  bgSecondary: 'bg-slate-900/80',
  bgCard: 'bg-[#0f172a]',
  bgElevated: 'bg-[#1e293b]',
  borderPrimary: 'border-slate-800',
  borderAccent: 'border-cyan-500/50',
  textPrimary: 'text-white',
  textSecondary: 'text-slate-400',
  textMuted: 'text-slate-500',
  primary: 'bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400',
  secondary: 'bg-slate-800 hover:bg-slate-700',
  danger: 'bg-red-500/20 text-red-400 border-red-500/30',
  success: 'bg-green-500/20 text-green-400 border-green-500/30',
  accent: 'text-cyan-400',
  inputBg: 'bg-slate-900/50 border-slate-700 focus:border-cyan-500',
  buttonDefault: 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-medium rounded-lg px-4 py-2 transition-all shadow-lg shadow-blue-900/20',
};

export function ProductionBlueprintWorkspace({
  onBuildBlueprint,
  buildingPipeline,
  onNotify,
}: {
  onBuildBlueprint: () => Promise<void>;
  buildingPipeline: boolean;
  onNotify: (msg: string) => void;
}) {
  const {
    project,
    engineSettings,
    updateProjectMeta,
    updateScene,
    updateProductionBlueprint,
    saveBlueprintVersion,
    restoreBlueprintVersion,
    resolveBlueprintChangeRequest,
    syncPipelineAcrossPages,
  } = useStudioStore();

  const [sectionKey, setSectionKey] = useState<BlueprintSectionKey>('overview');
  const [regenBusy, setRegenBusy] = useState(false);
  const [autoFixing, setAutoFixing] = useState(false);
  const [compareVersionId, setCompareVersionId] = useState<string>('');

  const bp: ProductionBlueprint | null = useMemo(
    () =>
      project.productionBlueprint ??
      (project.scenes.length > 0 ? synthesizeBlueprintFromLegacyProject(project) : null),
    [project]
  );

  const ensurePersistedBp = (): ProductionBlueprint | null => {
    if (!bp) return null;
    if (!project.productionBlueprint) {
      updateProjectMeta({ productionBlueprint: bp });
    }
    return bp;
  };

  const handleRegenerateSection = async () => {
    const activeBp = ensurePersistedBp();
    if (!activeBp || regenBusy) return;
    setRegenBusy(true);
    saveBlueprintVersion(`Before Regen: ${sectionKey}`);
    try {
      const patch = await regenerateBlueprintSection(activeBp, sectionKey, engineSettings);
      updateProductionBlueprint(patch, `Regenerated ${sectionKey}`);
      onNotify(`Regenerated "${sectionKey}" non-destructively.`);
    } catch {
      onNotify('Section regeneration failed.');
    } finally {
      setRegenBusy(false);
    }
  };

  const handleAutoFixSection = async () => {
    const activeBp = ensurePersistedBp();
    if (!activeBp || autoFixing) return;
    setAutoFixing(true);
    try {
      if (sectionKey === 'shotPlans') {
        const target = activeBp.creativeDirection.targetDurationSec || 30;
        const shots = activeBp.shotPlans;
        if (shots.length > 0) {
          const sum = shots.reduce((a, s) => a + s.durationSec, 0) || shots.length * 4;
          const factor = target / sum;
          const updatedShots = shots.map((sh) => ({
            ...sh,
            durationSec: Math.max(2, Math.round(sh.durationSec * factor)),
            cameraAngle: sh.cameraAngle || 'Eye-Level',
            shotType: sh.shotType || 'Medium Shot',
          }));
          const reconciledSum = updatedShots.reduce((a, s) => a + s.durationSec, 0);
          updateProductionBlueprint(
            {
              shotPlans: updatedShots,
              technicalSettings: {
                ...activeBp.technicalSettings,
                shotDurationSumSec: reconciledSum,
                expectedEditorialCuts: updatedShots.length,
              },
            },
            'Reconciled ShotPlan durations & camera metadata'
          );
          updatedShots.forEach((sh) => {
            const sc = project.scenes.find((s) => s.id === sh.id || s.sourceShotPlanId === sh.id);
            if (sc) updateScene(sc.id, { durationSec: sh.durationSec, cameraAngle: sh.cameraAngle, shotType: sh.shotType });
          });
          onNotify(`Auto-fixed shot timings (${reconciledSum}s total).`);
        }
      } else {
        const sourceText =
          sectionKey === 'overview'
            ? activeBp.overview.logline
            : sectionKey === 'story'
              ? activeBp.story.completeStory
              : activeBp.refinedIdea;
        const fix = await runPromptDoctorRepair({
          prompt: sourceText,
          taskKind: 'story',
          project,
          settings: engineSettings,
        });
        if (sectionKey === 'overview') {
          updateProductionBlueprint(
            { overview: { ...activeBp.overview, logline: fix.correctedPrompt } },
            'Auto-Fixed Logline'
          );
        } else if (sectionKey === 'story') {
          updateProductionBlueprint(
            { story: { ...activeBp.story, completeStory: fix.correctedPrompt } },
            'Auto-Fixed Story'
          );
        } else {
          updateProductionBlueprint({ refinedIdea: fix.correctedPrompt }, 'Auto-Fixed Refined Idea');
        }
        onNotify(`Auto-Fix: ${fix.diagnosis}`);
      }
    } finally {
      setAutoFixing(false);
    }
  };

  if (!bp) {
    return (
      <div className="p-8 rounded-[8px] bg-[#151518] border border-dashed border-[#303036] text-center space-y-3">
        <Layers className="w-7 h-7 text-[#F04B5B] mx-auto" />
        <h3 className="text-[14px] font-semibold text-[#F4F4F5]">No Production Blueprint Yet</h3>
        <p className="text-[12px] text-[#A1A1AA] max-w-md mx-auto">
          Write your idea in any language first, optionally refine it, and generate your structured Scene, Shot, Camera &amp; Cast blueprint.
        </p>
        <button
          type="button"
          onClick={() => void onBuildBlueprint()}
          disabled={buildingPipeline}
          className="h-9 px-4 rounded-[6px] bg-[#F04B5B] hover:bg-[#E63850] text-[12px] font-semibold text-white inline-flex items-center gap-2 cursor-pointer"
        >
          {buildingPipeline ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          <span>Generate Complete Blueprint</span>
        </button>
      </div>
    );
  }

  const bpVersions = project.blueprintVersions ?? [];
  const comparedBp = bpVersions.find((v) => v.id === compareVersionId) ?? null;
  const pendingReqs = (project.blueprintChangeRequests ?? []).filter((r) => r.status === 'pending');
  const shotDurationTotal = bp.shotPlans.reduce((a, sh) => a + sh.durationSec, 0);
  const runtimeDrift = Math.abs(shotDurationTotal - bp.creativeDirection.targetDurationSec);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[224px_1fr] gap-4 min-h-0">
      {/* Left 12-Section Navigator */}
      <div className="rounded-[8px] bg-[#151518] border border-[#303036] p-2 space-y-1 self-start">
        <div className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
          Blueprint v{bp.version} Sections
        </div>
        {BLUEPRINT_SECTIONS.map((sec) => {
          const active = sectionKey === sec.key;
          const isStale = bp.approvalMetadata.staleFields?.some((f) =>
            f.toLowerCase().includes(sec.key.toLowerCase())
          );
          const hasReqBadge = sec.key === 'productionNotes' && pendingReqs.length > 0;
          return (
            <button
              key={sec.key}
              onClick={() => setSectionKey(sec.key)}
              className={`w-full text-left px-2.5 py-2 rounded-lg text-[11px] transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                active
                  ? 'bg-[#F04B5B]/15 text-[#F4F4F5] border border-[#F04B5B]/45'
                  : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-white/[0.04] border border-transparent'
              }`}
            >
              <span className="truncate font-medium">{sec.label}</span>
              {hasReqBadge ? (
                <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-mono">
                  {pendingReqs.length}
                </span>
              ) : isStale ? (
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Main Editable Blueprint Section Canvas */}
      <div className="rounded-[8px] bg-[#151518] border border-[#303036] p-4 space-y-4">
        {/* Section Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
          <div>
            <h3 className="text-[14px] font-semibold text-[#F4F4F5]">
              {BLUEPRINT_SECTIONS.find((s) => s.key === sectionKey)?.label}
            </h3>
            <p className="text-[11px] text-[#A1A1AA]">
              {BLUEPRINT_SECTIONS.find((s) => s.key === sectionKey)?.desc}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {bpVersions.length > 0 && (
              <select
                value={compareVersionId}
                onChange={(e) => setCompareVersionId(e.target.value)}
                className="h-7 px-2 rounded-lg bg-[#222222] border border-white/10 text-[11px] text-[#F4F4F5]"
              >
                <option value="">Compare Snapshot…</option>
                {bpVersions.map((v) => (
                  <option key={v.id} value={v.id}>
                    v{v.version} · {v.label}
                  </option>
                ))}
              </select>
            )}
            <button
              onClick={() => void handleAutoFixSection()}
              disabled={autoFixing}
              className="h-7 px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[11px] text-[#FCA5A5] inline-flex items-center gap-1 cursor-pointer"
            >
              {autoFixing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Wand2 className="w-3 h-3" />}
              <span>Auto-Fix</span>
            </button>
            <button
              onClick={() => void handleRegenerateSection()}
              disabled={regenBusy}
              className="h-7 px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[11px] text-[#F4F4F5] inline-flex items-center gap-1 cursor-pointer"
            >
              {regenBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3 text-[#F04B5B]" />}
              <span>Regenerate Section</span>
            </button>
            <button
              onClick={() => {
                saveBlueprintVersion(`Saved (${sectionKey})`);
                onNotify('Saved non-destructive Blueprint snapshot.');
              }}
              className="h-7 px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[11px] text-[#34D399] inline-flex items-center gap-1 cursor-pointer"
            >
              <Save className="w-3 h-3" />
              <span>Save Snapshot</span>
            </button>
          </div>
        </div>

        {/* Compare Snapshot Drawer when selected */}
        {comparedBp && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/30 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div>
              <strong className="text-amber-200 flex items-center gap-1.5">
                <History className="w-3.5 h-3.5" />
                Comparing against v{comparedBp.version}: {comparedBp.label}
              </strong>
              <p className="text-amber-100/80 mt-0.5 line-clamp-2">
                {comparedBp.overview.logline} · {comparedBp.scenePlans.length} scenes / {comparedBp.shotPlans.length} shots
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => {
                  restoreBlueprintVersion(comparedBp.id);
                  setCompareVersionId('');
                  onNotify(`Restored Blueprint v${comparedBp.version}.`);
                }}
                className="h-7 px-2.5 rounded bg-amber-400 text-black font-semibold text-[11px] cursor-pointer"
              >
                Restore This Version
              </button>
              <button
                onClick={() => setCompareVersionId('')}
                className="h-7 px-2 text-amber-200 hover:text-white"
              >
                Close
              </button>
            </div>
          </div>
        )}

        {/* Upstream Edit / Downstream Revalidation Warning */}
        {bp.approvalMetadata.staleFields && bp.approvalMetadata.staleFields.length > 0 && (
          <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-400/30 text-[11px] text-amber-200 flex items-center gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>
              Modified upstream sections ({bp.approvalMetadata.staleFields.join(', ')}) — Cast &amp; Board will require review/re-approval before proceeding.
            </span>
          </div>
        )}

        {/* Section Content */}
        {sectionKey === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[12px]">
            <div className="space-y-1">
              <label className="text-[10px] uppercase tracking-wider text-[#A1A1AA]">Project Title</label>
              <input
                value={bp.overview.title}
                onChange={(e) =>
                  updateProductionBlueprint(
                    { overview: { ...bp.overview, title: e.target.value } },
                    'Overview Title'
                  )
                }
                className="w-full h-9 px-3 rounded-lg bg-[#222222] border border-white/10 text-[#F4F4F5]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] uppercase tracking-wider text-[#A1A1AA]">Genre &amp; Subgenre</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={bp.overview.genre}
                  onChange={(e) =>
                    updateProductionBlueprint(
                      { overview: { ...bp.overview, genre: e.target.value } },
                      'Overview Genre'
                    )
                  }
                  className="h-9 px-2.5 rounded-lg bg-[#222222] border border-white/10 text-[#F4F4F5]"
                />
                <input
                  value={bp.overview.subgenre}
                  onChange={(e) =>
                    updateProductionBlueprint(
                      { overview: { ...bp.overview, subgenre: e.target.value } },
                      'Overview Subgenre'
                    )
                  }
                  className="h-9 px-2.5 rounded-lg bg-[#222222] border border-white/10 text-[#F4F4F5]"
                />
              </div>
            </div>
            <div className="md:col-span-2 space-y-1">
              <label className="text-[10px] uppercase tracking-wider text-[#A1A1AA]">Logline</label>
              <textarea
                value={bp.overview.logline}
                onChange={(e) =>
                  updateProductionBlueprint(
                    { overview: { ...bp.overview, logline: e.target.value } },
                    'Overview Logline'
                  )
                }
                rows={2}
                className="w-full p-2.5 rounded-lg bg-[#222222] border border-white/10 text-[#F4F4F5]"
              />
            </div>
            <div className="md:col-span-2 space-y-1">
              <label className="text-[10px] uppercase tracking-wider text-[#A1A1AA]">Core Theme / Message</label>
              <input
                value={bp.overview.coreMessage}
                onChange={(e) =>
                  updateProductionBlueprint(
                    { overview: { ...bp.overview, coreMessage: e.target.value } },
                    'Core Message'
                  )
                }
                className="w-full h-9 px-3 rounded-lg bg-[#222222] border border-white/10 text-[#F4F4F5]"
              />
            </div>
          </div>
        )}

        {sectionKey === 'refinedIdea' && (
          <div className="space-y-3 text-[12px]">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-white/[0.02] border border-white/10 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase tracking-wider text-[#A1A1AA]">
                    Permanent Original Idea ({bp.languageDetected})
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-[#A1A1AA]">
                    Preserved Read-Only
                  </span>
                </div>
                <p className="text-[#F4F4F5]/85 leading-relaxed select-text whitespace-pre-wrap">
                  {bp.originalIdea}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#1C1C1C] border border-white/10 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <label className="text-[10px] uppercase tracking-wider text-emerald-300">
                    Active Refined Idea ({bp.refinedMode})
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        updateProjectMeta({ logline: bp.refinedIdea });
                        syncPipelineAcrossPages('idea');
                        onNotify('Accepted refined blueprint concept & synced downstream.');
                      }}
                      className="h-6 px-2 rounded bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-500/40 text-emerald-200 text-[10px] font-medium cursor-pointer"
                    >
                      Accept &amp; Sync
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        updateProductionBlueprint(
                          { refinedIdea: bp.originalIdea, refinedMode: 'original-kept' },
                          'Reverted Refined Idea to Preserved Original'
                        );
                        onNotify('Kept preserved original idea (previous draft saved in Blueprint Versions).');
                      }}
                      className="h-6 px-2 rounded bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/35 text-rose-200 text-[10px] font-medium cursor-pointer"
                    >
                      Reject &amp; Keep Original
                    </button>
                  </div>
                </div>
                <textarea
                  value={bp.refinedIdea}
                  onChange={(e) =>
                    updateProductionBlueprint(
                      { refinedIdea: e.target.value, refinedMode: 'manual' },
                      'Refined Idea'
                    )
                  }
                  rows={5}
                  className="w-full p-2.5 rounded-lg bg-[#09090B] border border-white/10 text-[#F4F4F5] leading-relaxed"
                />
              </div>
            </div>
            {(bp.corrections.detectedCorrections.length > 0 || bp.assumptions.length > 0) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-2.5 rounded-lg bg-[#1C1C1C] border border-white/10 space-y-1">
                  <div className="text-[10px] font-semibold uppercase text-[#FCA5A5]">Corrections &amp; Suggestions</div>
                  <ul className="list-disc pl-4 text-[11px] text-[#A1A1AA] space-y-0.5">
                    {bp.corrections.detectedCorrections.map((c, i) => <li key={i}>{c}</li>)}
                    {bp.corrections.suggestedImprovements.map((s, i) => <li key={`imp_${i}`}>{s}</li>)}
                  </ul>
                </div>
                <div className="p-2.5 rounded-lg bg-[#1C1C1C] border border-white/10 space-y-1">
                  <div className="text-[10px] font-semibold uppercase text-amber-300">Explicit Assumptions</div>
                  <ul className="list-disc pl-4 text-[11px] text-[#A1A1AA] space-y-0.5">
                    {bp.assumptions.map((a, i) => <li key={i}>{a}</li>)}
                  </ul>
                </div>
              </div>
            )}
          </div>
        )}

        {sectionKey === 'story' && (
          <div className="space-y-3 text-[12px]">
            <div className="space-y-1">
              <label className="text-[10px] uppercase tracking-wider text-[#A1A1AA]">Complete Narrative Story</label>
              <textarea
                value={bp.story.completeStory}
                onChange={(e) =>
                  updateProductionBlueprint({ story: { ...bp.story, completeStory: e.target.value } }, 'Story Treatment')
                }
                rows={5}
                className="w-full p-3 rounded-lg bg-[#222222] border border-white/10 text-[#F4F4F5] leading-relaxed"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] uppercase tracking-wider text-[#A1A1AA]">Screenplay &amp; Dialogue</label>
              <textarea
                value={bp.story.screenplay}
                onChange={(e) =>
                  updateProductionBlueprint({ story: { ...bp.story, screenplay: e.target.value } }, 'Screenplay')
                }
                rows={7}
                className="w-full p-3 rounded-lg bg-[#222222] border border-white/10 font-mono text-[11px] text-[#F4F4F5]"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                value={bp.story.dialogueSummary}
                onChange={(e) =>
                  updateProductionBlueprint({ story: { ...bp.story, dialogueSummary: e.target.value } }, 'Dialogue Plan')
                }
                placeholder="Dialogue summary"
                className="h-9 px-3 rounded-lg bg-[#222222] border border-white/10 text-[#F4F4F5]"
              />
              <input
                value={bp.story.narrationPlan}
                onChange={(e) =>
                  updateProductionBlueprint({ story: { ...bp.story, narrationPlan: e.target.value } }, 'Narration Plan')
                }
                placeholder="Narration plan"
                className="h-9 px-3 rounded-lg bg-[#222222] border border-white/10 text-[#F4F4F5]"
              />
            </div>
          </div>
        )}

        {sectionKey === 'creativeDirection' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[12px]">
            <input
              value={bp.creativeDirection.tone}
              onChange={(e) =>
                updateProductionBlueprint(
                  { creativeDirection: { ...bp.creativeDirection, tone: e.target.value } },
                  'Tone'
                )
              }
              placeholder="Tone & Mood"
              className="h-9 px-3 rounded-lg bg-[#222222] border border-white/10 text-[#F4F4F5]"
            />
            <input
              value={bp.creativeDirection.colorMood}
              onChange={(e) =>
                updateProductionBlueprint(
                  { creativeDirection: { ...bp.creativeDirection, colorMood: e.target.value } },
                  'Color Mood'
                )
              }
              placeholder="Color mood"
              className="h-9 px-3 rounded-lg bg-[#222222] border border-white/10 text-[#F4F4F5]"
            />
            <textarea
              value={bp.creativeDirection.visualStyle}
              onChange={(e) =>
                updateProductionBlueprint(
                  { creativeDirection: { ...bp.creativeDirection, visualStyle: e.target.value } },
                  'Visual Style'
                )
              }
              rows={2}
              placeholder="Visual & Lens style"
              className="md:col-span-2 p-2.5 rounded-lg bg-[#222222] border border-white/10 text-[#F4F4F5]"
            />
            <input
              value={bp.creativeDirection.cinematicRefs}
              onChange={(e) =>
                updateProductionBlueprint(
                  { creativeDirection: { ...bp.creativeDirection, cinematicRefs: e.target.value } },
                  'Cinematic Refs'
                )
              }
              placeholder="Cinematic film / DP references"
              className="md:col-span-2 h-9 px-3 rounded-lg bg-[#222222] border border-white/10 text-[#F4F4F5]"
            />
          </div>
        )}

        {sectionKey === 'scenePlans' && (
          <div className="space-y-3">
            {bp.scenePlans.map((sp, idx) => (
              <div key={sp.id} className="p-3.5 rounded-xl bg-[#1C1C1C] border border-white/10 space-y-2 text-[12px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-[#F4F4F5]">
                      SCENE {sp.order}
                    </span>
                    <input
                      value={sp.title}
                      onChange={(e) => {
                        const next = bp.scenePlans.map((item, i) =>
                          i === idx ? { ...item, title: e.target.value } : item
                        );
                        updateProductionBlueprint({ scenePlans: next }, `Scene ${sp.order} Title`);
                      }}
                      className="bg-transparent font-semibold text-[#F4F4F5] border-b border-transparent focus:border-[#F04B5B] focus:outline-none"
                    />
                  </div>
                  <div className="text-[10px] font-mono text-[#FCA5A5]">
                    {sp.shotIds.length} Shots · {sp.durationSec}s · {sp.narrativeBeat}
                  </div>
                </div>
                <p className="text-[11px] text-[#A1A1AA]">
                  <strong>Purpose:</strong> {sp.narrativePurpose}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  <input
                    value={sp.location}
                    onChange={(e) => {
                      const next = bp.scenePlans.map((item, i) =>
                        i === idx ? { ...item, location: e.target.value } : item
                      );
                      updateProductionBlueprint({ scenePlans: next }, `Scene ${sp.order} Location`);
                    }}
                    placeholder="Location"
                    className="h-8 px-2.5 rounded bg-[#222222] border border-white/10 text-[11px] text-[#F4F4F5]"
                  />
                  <input
                    value={sp.timeOfDay}
                    onChange={(e) => {
                      const next = bp.scenePlans.map((item, i) =>
                        i === idx ? { ...item, timeOfDay: e.target.value } : item
                      );
                      updateProductionBlueprint({ scenePlans: next }, `Scene ${sp.order} Time`) ;
                    }}
                    placeholder="Time of day"
                    className="h-8 px-2.5 rounded bg-[#222222] border border-white/10 text-[11px] text-[#F4F4F5]"
                  />
                  <input
                    value={sp.lighting}
                    onChange={(e) => {
                      const next = bp.scenePlans.map((item, i) =>
                        i === idx ? { ...item, lighting: e.target.value } : item
                      );
                      updateProductionBlueprint({ scenePlans: next }, `Scene ${sp.order} Lighting`);
                    }}
                    placeholder="Lighting setup"
                    className="h-8 px-2.5 rounded bg-[#222222] border border-white/10 text-[11px] text-[#F4F4F5]"
                  />
                </div>
                <div className="text-[11px] text-[#A1A1AA]">
                  <strong>Props:</strong> {sp.props.join(', ') || 'None'} · <strong>Continuity:</strong> {sp.continuityRequirements}
                </div>
              </div>
            ))}
          </div>
        )}

        {sectionKey === 'shotPlans' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-[#1C1C1C] border border-white/10 text-[11px]">
              <span className="flex items-center gap-1.5 text-[#F4F4F5]">
                <Camera className="w-3.5 h-3.5 text-[#FCA5A5]" />
                <strong>{bp.scenePlans.length} Scenes</strong> split across <strong>{bp.shotPlans.length} Camera Setups / Editorial Cuts</strong>
              </span>
              <span className={`font-mono ${runtimeDrift > 5 ? 'text-amber-300' : 'text-[#34D399]'}`}>
                Runtime Sum: {shotDurationTotal}s / Target {bp.creativeDirection.targetDurationSec}s
              </span>
            </div>
            {runtimeDrift > 5 && (
              <div className="p-2.5 rounded-lg bg-amber-500/12 border border-amber-400/40 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-200">
                <span className="flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>
                    Duration mismatch ({shotDurationTotal > bp.creativeDirection.targetDurationSec ? '+' : ''}
                    {shotDurationTotal - bp.creativeDirection.targetDurationSec}s vs target {bp.creativeDirection.targetDurationSec}s).
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => void handleAutoFixSection()}
                  disabled={autoFixing}
                  className="h-6 px-2.5 rounded bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/40 text-amber-100 text-[10.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <Clock className="w-3 h-3" />
                  <span>Reconcile Shot Timings</span>
                </button>
              </div>
            )}

            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {bp.shotPlans.map((sh, idx) => {
                const parentSp = bp.scenePlans.find((sp) => sp.id === sh.scenePlanId);
                return (
                  <div key={sh.id} className="p-3 rounded-xl bg-[#1C1C1C] border border-white/10 space-y-2 text-[11px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#F4F4F5] flex items-center gap-1.5">
                        <Film className="w-3.5 h-3.5 text-[#F04B5B]" />
                        Shot #{sh.shotOrder} · Scene {parentSp?.order ?? '?'} ({parentSp?.title})
                      </span>
                      <div className="flex items-center gap-2 font-mono text-[10px]">
                        <span className="px-1.5 py-0.5 rounded bg-white/10 text-[#FCA5A5]">{sh.plannedCutType}</span>
                        <span className="px-1.5 py-0.5 rounded bg-white/10 text-amber-300">{sh.durationSec}s</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <input
                        value={sh.shotType}
                        onChange={(e) => {
                          const next = bp.shotPlans.map((item, i) =>
                            i === idx ? { ...item, shotType: e.target.value } : item
                          );
                          updateProductionBlueprint({ shotPlans: next }, `Shot ${sh.shotOrder} Type`);
                          const matchingScene = project.scenes.find((s) => s.id === sh.id || s.sourceShotPlanId === sh.id);
                          if (matchingScene) updateScene(matchingScene.id, { shotType: e.target.value });
                        }}
                        placeholder="Shot Type"
                        className="h-7 px-2 rounded bg-[#222222] border border-white/10 text-[#F4F4F5]"
                      />
                      <input
                        value={sh.cameraAngle}
                        onChange={(e) => {
                          const next = bp.shotPlans.map((item, i) =>
                            i === idx ? { ...item, cameraAngle: e.target.value } : item
                          );
                          updateProductionBlueprint({ shotPlans: next }, `Shot ${sh.shotOrder} Angle`);
                          const matchingScene = project.scenes.find((s) => s.id === sh.id || s.sourceShotPlanId === sh.id);
                          if (matchingScene) updateScene(matchingScene.id, { cameraAngle: e.target.value });
                        }}
                        placeholder="Camera Angle"
                        className="h-7 px-2 rounded bg-[#222222] border border-white/10 text-[#F4F4F5]"
                      />
                      <input
                        value={sh.lens}
                        onChange={(e) => {
                          const next = bp.shotPlans.map((item, i) =>
                            i === idx ? { ...item, lens: e.target.value } : item
                          );
                          updateProductionBlueprint({ shotPlans: next }, `Shot ${sh.shotOrder} Lens`);
                        }}
                        placeholder="Lens"
                        className="h-7 px-2 rounded bg-[#222222] border border-white/10 text-[#F4F4F5]"
                      />
                      <input
                        value={sh.cameraMovement}
                        onChange={(e) => {
                          const next = bp.shotPlans.map((item, i) =>
                            i === idx ? { ...item, cameraMovement: e.target.value } : item
                          );
                          updateProductionBlueprint({ shotPlans: next }, `Shot ${sh.shotOrder} Movement`);
                          const matchingScene = project.scenes.find((s) => s.id === sh.id || s.sourceShotPlanId === sh.id);
                          if (matchingScene) updateScene(matchingScene.id, { cameraMove: e.target.value });
                        }}
                        placeholder="Camera Move"
                        className="h-7 px-2 rounded bg-[#222222] border border-white/10 text-[#F4F4F5]"
                      />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[#A1A1AA]">
                      <div>
                        <strong>Action:</strong> {sh.subjectAction}
                      </div>
                      <div>
                        <strong>Blocking:</strong> {sh.characterBlocking}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {sectionKey === 'characterRequirements' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[12px]">
            {bp.characterRequirements.length === 0 ? (
              <p className="text-[#A1A1AA] col-span-2">No characters required (scenic/product production).</p>
            ) : (
              bp.characterRequirements.map((cr) => (
                <div key={cr.id} className="p-3 rounded-xl bg-[#1C1C1C] border border-white/10 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#F4F4F5] flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-[#34D399]" />
                      {cr.name}
                    </span>
                    <span className="text-[10px] font-mono text-[#A1A1AA]">
                      {cr.role} · Age {cr.age}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#A1A1AA]">{cr.appearanceSummary}</p>
                  <p className="text-[11px] text-[#F4F4F5]/80">
                    <strong>Wardrobe:</strong> {cr.wardrobeSummary}
                  </p>
                  <p className="text-[10px] text-[#FCA5A5]">
                    <strong>Voice:</strong> {cr.voiceDirection} · {cr.sceneIds.length} scene(s)
                  </p>
                </div>
              ))
            )}
          </div>
        )}

        {sectionKey === 'environmentPlan' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[12px]">
            {bp.environmentPlan.map((env) => (
              <div key={env.id} className="p-3 rounded-xl bg-[#1C1C1C] border border-white/10 space-y-1.5">
                <div className="font-semibold text-[#F4F4F5] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#34D399]" />
                  {env.name} ({env.timeOfDay})
                </div>
                <p className="text-[11px] text-[#A1A1AA]">{env.description}</p>
                <p className="text-[11px] text-[#F4F4F5]/80">
                  <strong>Depth:</strong> {env.foregroundMidBackground}
                </p>
                <p className="text-[10px] text-amber-200/90">
                  <strong>Lighting:</strong> {env.lightingSetup}
                </p>
              </div>
            ))}
          </div>
        )}

        {sectionKey === 'wardrobeDirection' && (
          <div className="space-y-3 text-[12px]">
            <div className="flex items-center gap-2 text-[#FCA5A5] font-medium">
              <Shirt className="w-4 h-4" />
              Costume Design &amp; Continuity Strategy
            </div>
            <textarea
              value={bp.wardrobeDirection.overview}
              onChange={(e) =>
                updateProductionBlueprint(
                  { wardrobeDirection: { ...bp.wardrobeDirection, overview: e.target.value } },
                  'Wardrobe Overview'
                )
              }
              rows={3}
              className="w-full p-2.5 rounded-lg bg-[#222222] border border-white/10 text-[#F4F4F5]"
            />
            <textarea
              value={bp.wardrobeDirection.continuityRules}
              onChange={(e) =>
                updateProductionBlueprint(
                  { wardrobeDirection: { ...bp.wardrobeDirection, continuityRules: e.target.value } },
                  'Wardrobe Continuity'
                )
              }
              rows={3}
              className="w-full p-2.5 rounded-lg bg-[#222222] border border-white/10 text-[#F4F4F5]"
            />
          </div>
        )}

        {sectionKey === 'audioPlan' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[12px]">
            <div className="space-y-1">
              <label className="text-[10px] uppercase tracking-wider text-[#A1A1AA] flex items-center gap-1">
                <Music className="w-3 h-3 text-[#F04B5B]" />
                Voice Direction
              </label>
              <textarea
                value={bp.audioPlan.voiceDirection}
                onChange={(e) =>
                  updateProductionBlueprint(
                    { audioPlan: { ...bp.audioPlan, voiceDirection: e.target.value } },
                    'Voice Direction'
                  )
                }
                rows={2}
                className="w-full p-2.5 rounded-lg bg-[#222222] border border-white/10 text-[#F4F4F5]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] uppercase tracking-wider text-[#A1A1AA]">Music Direction</label>
              <textarea
                value={bp.audioPlan.musicDirection}
                onChange={(e) =>
                  updateProductionBlueprint(
                    { audioPlan: { ...bp.audioPlan, musicDirection: e.target.value } },
                    'Music Direction'
                  )
                }
                rows={2}
                className="w-full p-2.5 rounded-lg bg-[#222222] border border-white/10 text-[#F4F4F5]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] uppercase tracking-wider text-[#A1A1AA]">Sound Effects Direction</label>
              <textarea
                value={bp.audioPlan.soundEffectDirection}
                onChange={(e) =>
                  updateProductionBlueprint(
                    { audioPlan: { ...bp.audioPlan, soundEffectDirection: e.target.value } },
                    'SFX Direction'
                  )
                }
                rows={2}
                className="w-full p-2.5 rounded-lg bg-[#222222] border border-white/10 text-[#F4F4F5]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] uppercase tracking-wider text-[#A1A1AA]">Dialogue Pacing</label>
              <textarea
                value={bp.audioPlan.dialoguePacing}
                onChange={(e) =>
                  updateProductionBlueprint(
                    { audioPlan: { ...bp.audioPlan, dialoguePacing: e.target.value } },
                    'Dialogue Pacing'
                  )
                }
                rows={2}
                className="w-full p-2.5 rounded-lg bg-[#222222] border border-white/10 text-[#F4F4F5]"
              />
            </div>
          </div>
        )}

        {sectionKey === 'technicalSettings' && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-[12px]">
            <div className="p-3 rounded-xl bg-[#1C1C1C] border border-white/10">
              <div className="text-[10px] uppercase text-[#A1A1AA]">Aspect Ratio &amp; Res</div>
              <div className="font-mono font-semibold text-[#F4F4F5] mt-1">
                {bp.technicalSettings.aspectRatio} · {bp.technicalSettings.resolution}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#1C1C1C] border border-white/10">
              <div className="text-[10px] uppercase text-[#A1A1AA]">Frame Rate</div>
              <div className="font-mono font-semibold text-[#F4F4F5] mt-1">{bp.technicalSettings.fps} fps</div>
            </div>
            <div className="p-3 rounded-xl bg-[#1C1C1C] border border-white/10">
              <div className="text-[10px] uppercase text-[#A1A1AA] flex items-center gap-1">
                <Clock className="w-3 h-3" />
                Runtime / Cuts
              </div>
              <div className="font-mono font-semibold text-[#34D399] mt-1">
                {shotDurationTotal}s · {bp.shotPlans.length} cuts
              </div>
            </div>
            <div className="col-span-full p-3 rounded-xl bg-[#1C1C1C] border border-white/10">
              <div className="text-[10px] uppercase text-[#A1A1AA]">Pacing Notes</div>
              <div className="text-[#F4F4F5] mt-1">{bp.technicalSettings.pacingNotes}</div>
            </div>
          </div>
        )}

        {sectionKey === 'productionNotes' && (
          <div className="space-y-4 text-[12px]">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-[#1C1C1C] border border-white/10 space-y-1.5">
                <div className="text-[10px] font-semibold uppercase text-amber-300 flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Production Complexity: {bp.productionNotes.complexity}
                </div>
                <ul className="list-disc pl-4 text-[11px] text-[#A1A1AA] space-y-1">
                  {bp.productionNotes.productionRisks.map((r, i) => <li key={i}>{r}</li>)}
                </ul>
              </div>
              <div className="p-3 rounded-xl bg-[#1C1C1C] border border-white/10 space-y-1.5">
                <div className="text-[10px] font-semibold uppercase text-[#FCA5A5]">Continuity Checkpoints</div>
                <ul className="list-disc pl-4 text-[11px] text-[#A1A1AA] space-y-1">
                  {bp.productionNotes.continuityNotes.map((n, i) => <li key={i}>{n}</li>)}
                </ul>
              </div>
            </div>

            {/* Cast / Board Change Requests */}
            <div className="p-3 rounded-xl bg-[#1C1C1C] border border-white/10 space-y-2">
              <div className="text-[11px] font-semibold text-[#F4F4F5]">
                Blueprint Change Requests from Downstream Stages ({pendingReqs.length} pending)
              </div>
              {(project.blueprintChangeRequests ?? []).length === 0 ? (
                <p className="text-[11px] text-[#A1A1AA]">
                  No pending requests from CAST or BOARD. Downstream workspaces honor this camera plan directly.
                </p>
              ) : (
                <div className="space-y-2">
                  {(project.blueprintChangeRequests ?? []).map((req) => (
                    <div
                      key={req.id}
                      className="p-2.5 rounded-lg bg-[#171717] border border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                    >
                      <div>
                        <span className="font-semibold text-[#F4F4F5] uppercase text-[10px] mr-1.5">
                          [{req.fromStage} → {req.targetField}]
                        </span>
                        <span className="text-[#FCA5A5]">{req.requestedValue}</span>
                        <p className="text-[#A1A1AA] text-[10px] mt-0.5">{req.reason}</p>
                      </div>
                      {req.status === 'pending' ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => {
                              resolveBlueprintChangeRequest(req.id, 'accepted');
                              onNotify(`Accepted change to ${req.targetField}: ${req.requestedValue}`);
                            }}
                            className="h-6 px-2.5 rounded bg-[#34D399] text-black font-semibold text-[10px] cursor-pointer"
                          >
                            Accept &amp; Sync
                          </button>
                          <button
                            onClick={() => resolveBlueprintChangeRequest(req.id, 'dismissed')}
                            className="h-6 px-2 rounded bg-white/10 text-{THEME.textMuted} hover:text-white text-[10px] cursor-pointer"
                          >
                            Dismiss
                          </button>
                        </div>
                      ) : (
                        <span className="text-[10px] uppercase font-mono text-{THEME.success} inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        {req.status}
                      </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
