import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clapperboard,
  Copy,
  Film,
  GripVertical,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { shotGraphId } from '../../services/projectGraph';
import { evaluateStageValidation } from '../../services/approvalEngine';
import { analyzeShotCoverageGaps } from '../../services/flowPipeline';
import { runStudioAgent } from '../../services/agentOrchestrator';
import type { CreativeBrief } from '../../types/studio';

const SHOT_TYPES = [
  'Extreme Wide Shot',
  'Wide Shot',
  'Full Shot',
  'Medium Wide',
  'Medium Shot',
  'Medium Close-Up',
  'Close-Up',
  'Extreme Close-Up',
  'Over-the-Shoulder',
  'POV',
  'Insert Shot',
  'Aerial Shot',
  'High Angle',
  'Low Angle',
  'Dutch Angle',
];

const CAMERA_MOVEMENTS = [
  'Static',
  'Pan',
  'Tilt',
  'Dolly In',
  'Dolly Out',
  'Tracking',
  'Crane',
  'Drone',
  'Orbit',
  'Handheld',
  'Zoom',
  'Follow Camera',
];

export function IdeaColumnShots({
  brief,
  onOpenShotsTab,
  onNotify,
}: {
  brief: CreativeBrief;
  onOpenShotsTab: () => void;
  onNotify: (msg: string) => void;
}) {
  const {
    project,
    selectedSceneId,
    setSelectedSceneId,
    engineSettings,
    updateScene,
    duplicateScene,
    reorderScenes,
    updateProjectMeta,
    syncPipelineAcrossPages,
    handoffToPage,
    setStageApproval,
  } = useStudioStore();

  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [promptEditOpen, setPromptEditOpen] = useState(false);
  const [regenBusy, setRegenBusy] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);

  const selectedShot =
    project.scenes.find((s) => s.id === selectedSceneId) ?? project.scenes[0] ?? null;

  const approvedShotsCount = project.scenes.filter((s) => s.approvalStatus === 'approved').length;
  const pendingShotsCount = Math.max(0, project.scenes.length - approvedShotsCount);
  const totalShotDur = project.scenes.reduce((sum, s) => sum + (s.durationSec || 0), 0);

  const approvals = project.ideaApprovals ?? {
    story: project.ideaNotes.trim() ? 'pending' : 'draft',
    script: project.storyScript.trim() ? 'pending' : 'draft',
    characters: project.characters.length > 0 ? 'pending' : 'draft',
    scenes: project.scenes.length > 0 ? 'pending' : 'draft',
    shots: approvedShotsCount === project.scenes.length && project.scenes.length > 0 ? 'approved' : 'draft',
  };

  const setApprovalKey = (
    key: 'story' | 'script' | 'characters' | 'scenes' | 'shots',
    val: 'draft' | 'pending' | 'approved' | 'revision'
  ) => {
    updateProjectMeta({
      ideaApprovals: { ...approvals, [key]: val },
    });
  };

  const qualityChecks = useMemo(() => {
    const stageReport = evaluateStageValidation(project, 'brainstorm');
    const gapReport = project.productionBlueprint
      ? analyzeShotCoverageGaps(project.productionBlueprint)
      : null;

    const checks: { label: string; status: 'Pass' | 'Warning' | 'Needs Review'; detail: string }[] = [
      {
        label: 'Story Clarity',
        status: project.ideaNotes.trim().length >= 25 ? 'Pass' : 'Warning',
        detail:
          project.ideaNotes.trim().length >= 25
            ? 'Core premise and narrative context documented.'
            : 'Story prompt is short — add conflict or visual setting.',
      },
      {
        label: 'Character Completeness',
        status:
          project.characters.length === 0
            ? 'Needs Review'
            : project.characters.some((c) => !c.appearance.trim())
            ? 'Warning'
            : 'Pass',
        detail:
          project.characters.length === 0
            ? 'No characters identified yet.'
            : `${project.characters.length} character brief(s) linked.`,
      },
      {
        label: 'Shot Coverage & Continuity',
        status:
          project.scenes.length === 0
            ? 'Needs Review'
            : gapReport && gapReport.gaps.length > 0
            ? 'Warning'
            : 'Pass',
        detail:
          project.scenes.length === 0
            ? 'Generate or add shots to populate sequence.'
            : gapReport && gapReport.gaps.length > 0
            ? `${gapReport.gaps.length} scene coverage gap(s) detected.`
            : `${project.scenes.length} shots sequenced (${totalShotDur}s total).`,
      },
      {
        label: 'Duration Compatibility',
        status:
          project.scenes.length > 0 && Math.abs(totalShotDur - brief.targetDurationSec) > 15
            ? 'Warning'
            : 'Pass',
        detail: `Target ${brief.targetDurationSec}s vs Sequence ${totalShotDur}s.`,
      },
    ];
    if (stageReport.blockers.length > 0) {
      checks.push({
        label: 'Approval Blocker',
        status: 'Needs Review',
        detail: stageReport.blockers[0].title,
      });
    }
    return checks;
  }, [project, totalShotDur, brief.targetDurationSec]);

  const handleRegenerateSelectedShot = async () => {
    if (!selectedShot || regenBusy) return;
    setRegenBusy(true);
    try {
      const res = await runStudioAgent({
        agentId: 'director-shot',
        skill: 'shot-planner',
        prompt: `Write a crisp cinematic visual prompt (1-2 sentences) for ${shotGraphId(selectedShot)} "${selectedShot.title}" (${selectedShot.shotType}, ${selectedShot.cameraMove}). Context: ${selectedShot.description}`,
        systemOverride: 'Output only the visual prompt text.',
        settings: engineSettings,
      });
      updateScene(selectedShot.id, { visualPrompt: res.text.trim() });
      onNotify(`Regenerated visual prompt for ${shotGraphId(selectedShot)}.`);
    } catch {
      onNotify('Shot prompt regeneration failed — edit inline directly.');
    } finally {
      setRegenBusy(false);
    }
  };

  const handleResetSelectedPrompt = () => {
    if (!selectedShot) return;
    const base = `${selectedShot.shotType || 'Medium Shot'}, ${selectedShot.cameraMove || 'Static'}, ${selectedShot.description || selectedShot.title}`;
    updateScene(selectedShot.id, { visualPrompt: base });
    onNotify(`Reset prompt for ${shotGraphId(selectedShot)}.`);
  };

  const handleApproveAll = () => {
    project.scenes.forEach((s) => {
      if (s.approvalStatus !== 'approved') updateScene(s.id, { approvalStatus: 'approved' });
    });
    updateProjectMeta({
      ideaApprovals: {
        story: 'approved',
        script: 'approved',
        characters: 'approved',
        scenes: 'approved',
        shots: 'approved',
      },
    });
    setStageApproval('brainstorm', true, 'All Idea Studio deliverables approved.');
    onNotify('Approved Story, Script, Characters, Scenes & Shot Breakdown.');
  };

  const handleSendToCastAndStoryboard = () => {
    const res = syncPipelineAcrossPages('idea');
    setStageApproval(
      'brainstorm',
      true,
      `Approved ${project.scenes.length} shots & ${project.characters.length} characters.`
    );
    handoffToPage(
      'storyboard',
      `Approved package synced from Idea Studio (+${res.syncedCharacters} cast, ${res.syncedScenes} shots).`
    );
  };

  return (
    <section className="flex flex-col min-h-0 bg-[#101012] overflow-y-auto p-3.5 space-y-3">
      {/* Header + Stats */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-[13px] font-semibold text-[#F4F4F5]">AI Shot Breakdown</h2>
          <p className="text-[11px] text-[#A1A1AA]">
            Convert each scene into visually planned cinematic shots.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenShotsTab}
          className="h-7 px-2.5 rounded-md bg-[#1C1C20] hover:bg-[#25252B] border border-[#303036] text-[10.5px] text-[#F4F4F5] shrink-0 cursor-pointer"
        >
          Shot List
        </button>
      </div>

      <div className="grid grid-cols-4 gap-1.5 text-center text-[10.5px]">
        <div className="p-2 rounded-lg bg-[#151518] border border-[#303036]">
          <span className="text-[#71717A] block text-[9.5px]">Shots</span>
          <span className="font-mono font-semibold text-[#F4F4F5]">{project.scenes.length}</span>
        </div>
        <div className="p-2 rounded-lg bg-[#151518] border border-[#303036]">
          <span className="text-[#71717A] block text-[9.5px]">Runtime</span>
          <span className="font-mono font-semibold text-[#F4F4F5]">{totalShotDur}s</span>
        </div>
        <div className="p-2 rounded-lg bg-[#151518] border border-[#303036]">
          <span className="text-[#71717A] block text-[9.5px]">Approved</span>
          <span className="font-mono font-semibold text-[#22C55E]">{approvedShotsCount}</span>
        </div>
        <div className="p-2 rounded-lg bg-[#151518] border border-[#303036]">
          <span className="text-[#71717A] block text-[9.5px]">Pending</span>
          <span className="font-mono font-semibold text-[#F59E0B]">{pendingShotsCount}</span>
        </div>
      </div>

      {/* 11.1–11.5 Vertically Stacked Drag-and-Drop Shot Cards */}
      <div className="space-y-2">
        {project.scenes.length === 0 ? (
          <div className="p-6 rounded-xl bg-[#151518] border border-dashed border-[#303036] text-center space-y-1.5">
            <Film className="w-6 h-6 text-[#71717A] mx-auto" />
            <p className="text-[12px] font-medium text-[#F4F4F5]">No cinematic shots yet</p>
            <p className="text-[11px] text-[#71717A]">
              Generate your production blueprint to populate shot cards with camera, lens &amp; lighting plans.
            </p>
          </div>
        ) : (
          project.scenes.map((sc, idx) => {
            const selected = selectedShot?.id === sc.id;
            const thumb = sc.startFrame?.imageUrl || sc.endFrame?.imageUrl;
            const approved = sc.approvalStatus === 'approved';
            const linkedChars = project.characters.filter((c) => sc.characterIds.includes(c.id));
            return (
              <div
                key={sc.id}
                draggable
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIdx !== null && dragIdx !== idx) {
                    reorderScenes(dragIdx, idx);
                    onNotify(`Reordered ${shotGraphId(sc)} to position ${idx + 1}.`);
                  }
                  setDragIdx(null);
                }}
                onClick={() => setSelectedSceneId(sc.id)}
                className={`p-3 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                  selected
                    ? 'bg-[#151518] border-[#E8455B]'
                    : 'bg-[#151518] border-[#303036] hover:border-[#52525B]'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <GripVertical className="w-3.5 h-3.5 text-[#71717A] mt-1 shrink-0 cursor-grab" />
                  <div className="w-20 h-12 rounded-md overflow-hidden bg-[#09090B] border border-[#303036] shrink-0 flex items-center justify-center">
                    {thumb ? (
                      <img src={thumb} alt={sc.title} className="w-full h-full object-cover" />
                    ) : (
                      <Clapperboard className="w-4 h-4 text-[#71717A]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11.5px] font-semibold text-[#F4F4F5] truncate">
                        {shotGraphId(sc)} — {sc.title}
                      </span>
                      <span
                        className={`text-[9.5px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                          approved
                            ? 'bg-[#22C55E]/15 text-[#22C55E]'
                            : 'bg-[#1C1C20] text-[#A1A1AA]'
                        }`}
                      >
                        {approved ? 'Approved' : 'Pending'}
                      </span>
                    </div>
                    <p className="text-[10.5px] text-[#A1A1AA] line-clamp-2 mt-0.5">
                      {sc.subjectAction || sc.description || 'Cinematic visual frame'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[#A1A1AA] pl-5">
                  <span className="px-1.5 py-0.5 rounded bg-[#09090B] border border-[#303036]">
                    {sc.shotType || 'Medium Shot'}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-[#09090B] border border-[#303036]">
                    {sc.cameraMove || 'Static'}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-[#09090B] border border-[#303036] font-mono">
                    {sc.lens || '35mm'} · {sc.durationSec}s
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-[#09090B] border border-[#303036] font-mono">
                    {project.aspectRatio}
                  </span>
                  {linkedChars.length > 0 && (
                    <span className="text-[#71717A] truncate">
                      Cast: {linkedChars.map((c) => c.name).join(', ')}
                    </span>
                  )}
                </div>

                {selected && (
                  <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-[#303036] pl-5" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setPromptEditOpen((v) => !v)}
                        className="h-6 px-2 rounded bg-[#1C1C20] border border-[#303036] text-[10px] text-[#F4F4F5] hover:border-[#E8455B] cursor-pointer"
                      >
                        {promptEditOpen ? 'Hide Inspector' : 'Edit Prompt & Camera'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateScene(sc.id, {
                            approvalStatus: approved ? 'draft' : 'approved',
                          })
                        }
                        className="h-6 px-2 rounded bg-[#22C55E]/15 border border-[#22C55E]/35 text-[10px] text-[#22C55E] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        {approved ? 'Unapprove' : 'Approve'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateScene(sc.id, { approvalStatus: 'in_review' })
                        }
                        title="Flag for revision"
                        className="p-1 rounded bg-[#1C1C20] border border-[#303036] text-[#A1A1AA] hover:text-[#EF4444] cursor-pointer"
                      >
                        <XCircle className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateScene(sc.id)}
                        title="Duplicate Shot"
                        className="p-1 rounded bg-[#1C1C20] border border-[#303036] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handoffToPage('storyboard', `Inspecting ${shotGraphId(sc)} on Storyboard.`)
                      }
                      className="h-6 px-2.5 rounded bg-[#E8455B] hover:bg-[#d63b50] text-[10px] font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      Send to Storyboard <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* 11.6 Contextual Shot Prompt Editor / Inspector */}
      {selectedShot && promptEditOpen && (
        <div className="rounded-xl bg-[#151518] border border-[#E8455B]/60 p-3 space-y-2.5 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[#F4F4F5]">
              Shot Prompt Inspector — {shotGraphId(selectedShot)}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleResetSelectedPrompt}
                className="h-6 px-2 rounded bg-[#1C1C20] border border-[#303036] text-[10px] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
              >
                Reset Prompt
              </button>
              <button
                type="button"
                disabled={regenBusy}
                onClick={() => void handleRegenerateSelectedShot()}
                className="h-6 px-2 rounded bg-[#E8455B] text-[10px] font-semibold text-white inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
              >
                <RefreshCw className={`w-3 h-3 ${regenBusy ? 'animate-spin' : ''}`} />
                Regenerate Shot
              </button>
            </div>
          </div>

          <label className="space-y-0.5 block">
            <span className="text-[9.5px] font-mono uppercase text-[#71717A]">BASE VISUAL PROMPT</span>
            <textarea
              rows={2}
              value={selectedShot.visualPrompt}
              onChange={(e) => updateScene(selectedShot.id, { visualPrompt: e.target.value })}
              className="w-full p-2 rounded bg-[#09090B] border border-[#303036] font-mono text-[11px] text-[#F4F4F5]"
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-0.5">
              <span className="text-[9.5px] font-mono uppercase text-[#71717A]">SHOT TYPE</span>
              <select
                value={SHOT_TYPES.includes(selectedShot.shotType ?? '') ? selectedShot.shotType : 'Medium Shot'}
                onChange={(e) => updateScene(selectedShot.id, { shotType: e.target.value })}
                className="w-full h-7 px-2 rounded bg-[#09090B] border border-[#303036] text-[#F4F4F5]"
              >
                {SHOT_TYPES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </label>
            <label className="space-y-0.5">
              <span className="text-[9.5px] font-mono uppercase text-[#71717A]">CAMERA MOVEMENT</span>
              <select
                value={CAMERA_MOVEMENTS.includes(selectedShot.cameraMove) ? selectedShot.cameraMove : 'Static'}
                onChange={(e) => updateScene(selectedShot.id, { cameraMove: e.target.value })}
                className="w-full h-7 px-2 rounded bg-[#09090B] border border-[#303036] text-[#F4F4F5]"
              >
                {CAMERA_MOVEMENTS.map((cm) => (
                  <option key={cm} value={cm}>{cm}</option>
                ))}
              </select>
            </label>
            <label className="space-y-0.5">
              <span className="text-[9.5px] font-mono uppercase text-[#71717A]">LENS</span>
              <input
                value={selectedShot.lens ?? '35mm'}
                onChange={(e) => updateScene(selectedShot.id, { lens: e.target.value })}
                className="w-full h-7 px-2 rounded bg-[#09090B] border border-[#303036] text-[#F4F4F5]"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[9.5px] font-mono uppercase text-[#71717A]">DURATION (S)</span>
              <input
                type="number"
                min={1}
                max={60}
                value={selectedShot.durationSec}
                onChange={(e) =>
                  updateScene(selectedShot.id, { durationSec: Math.max(1, Number(e.target.value) || 4) })
                }
                className="w-full h-7 px-2 rounded bg-[#09090B] border border-[#303036] font-mono text-[#F4F4F5]"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[9.5px] font-mono uppercase text-[#71717A]">ENVIRONMENT</span>
              <input
                value={selectedShot.environmentNote ?? ''}
                onChange={(e) => updateScene(selectedShot.id, { environmentNote: e.target.value })}
                className="w-full h-7 px-2 rounded bg-[#09090B] border border-[#303036] text-[#F4F4F5]"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[9.5px] font-mono uppercase text-[#71717A]">LIGHTING</span>
              <input
                value={selectedShot.lighting}
                onChange={(e) => updateScene(selectedShot.id, { lighting: e.target.value })}
                className="w-full h-7 px-2 rounded bg-[#09090B] border border-[#303036] text-[#F4F4F5]"
              />
            </label>
          </div>

          <label className="space-y-0.5 block">
            <span className="text-[9.5px] font-mono uppercase text-[#71717A]">NEGATIVE PROMPT</span>
            <input
              value={selectedShot.negativePrompt ?? ''}
              onChange={(e) => updateScene(selectedShot.id, { negativePrompt: e.target.value })}
              className="w-full h-7 px-2 rounded bg-[#09090B] border border-[#303036] text-[#F4F4F5]"
            />
          </label>
        </div>
      )}

      {/* 12. Story & Shot Quality Review */}
      <div className="rounded-xl bg-[#151518] border border-[#303036] overflow-hidden">
        <button
          type="button"
          onClick={() => setReviewOpen((v) => !v)}
          className="w-full px-3 py-2 bg-[#1C1C20]/60 flex items-center justify-between text-[11px] font-semibold text-[#F4F4F5] cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#22C55E]" />
            Story &amp; Shot Quality Review
          </span>
          <span className="text-[10px] font-mono text-[#A1A1AA]">
            {qualityChecks.filter((c) => c.status === 'Pass').length}/{qualityChecks.length} Pass
          </span>
        </button>

        {reviewOpen && (
          <div className="p-2.5 space-y-1.5 text-[10.5px]">
            {qualityChecks.map((qc) => (
              <div
                key={qc.label}
                className="p-2 rounded bg-[#09090B] border border-[#303036] flex items-start justify-between gap-2"
              >
                <div>
                  <div className="font-medium text-[#F4F4F5]">{qc.label}</div>
                  <div className="text-[#71717A] text-[10px]">{qc.detail}</div>
                </div>
                <span
                  className={`px-1.5 py-0.5 rounded font-mono text-[9.5px] shrink-0 ${
                    qc.status === 'Pass'
                      ? 'bg-[#22C55E]/15 text-[#22C55E]'
                      : qc.status === 'Warning'
                      ? 'bg-[#F59E0B]/15 text-[#F59E0B]'
                      : 'bg-[#EF4444]/15 text-[#EF4444]'
                  }`}
                >
                  {qc.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 13. Production Readiness & Approval */}
      <div className="rounded-xl bg-[#151518] border border-[#303036] p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#F4F4F5]">
            Production Readiness &amp; Approval
          </span>
          <AlertTriangle className="w-3.5 h-3.5 text-[#71717A]" />
        </div>

        <div className="grid grid-cols-2 gap-1.5 text-[10px]">
          {(
            [
              ['story', 'Story Approval'],
              ['script', 'Script Approval'],
              ['characters', 'Character Briefs'],
              ['scenes', 'Scene Breakdown'],
              ['shots', 'Shot Breakdown'],
            ] as const
          ).map(([k, label]) => {
            const st = approvals[k];
            return (
              <div
                key={k}
                className="px-2 py-1 rounded bg-[#09090B] border border-[#303036] flex items-center justify-between gap-1"
              >
                <span className="text-[#A1A1AA] truncate">{label}</span>
                <span
                  className={`font-mono uppercase text-[9px] ${
                    st === 'approved'
                      ? 'text-[#22C55E]'
                      : st === 'revision'
                      ? 'text-[#EF4444]'
                      : 'text-[#F59E0B]'
                  }`}
                >
                  {st}
                </span>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
          <button
            type="button"
            onClick={() => {
              setApprovalKey('story', 'approved');
              setApprovalKey('script', 'approved');
              onNotify('Story & Script marked Approved.');
            }}
            className="h-7 px-2.5 rounded bg-[#1C1C20] hover:bg-[#25252B] border border-[#303036] text-[#F4F4F5] cursor-pointer"
          >
            APPROVE STORY
          </button>
          <button
            type="button"
            onClick={() => {
              setApprovalKey('characters', 'approved');
              onNotify('Character Briefs marked Approved.');
            }}
            className="h-7 px-2.5 rounded bg-[#1C1C20] hover:bg-[#25252B] border border-[#303036] text-[#F4F4F5] cursor-pointer"
          >
            APPROVE CHARACTERS
          </button>
          <button
            type="button"
            onClick={() => {
              setApprovalKey('scenes', 'approved');
              setApprovalKey('shots', 'approved');
              onNotify('Shot Breakdown marked Approved.');
            }}
            className="h-7 px-2.5 rounded bg-[#1C1C20] hover:bg-[#25252B] border border-[#303036] text-[#F4F4F5] cursor-pointer"
          >
            APPROVE SHOT BREAKDOWN
          </button>
          <button
            type="button"
            onClick={handleApproveAll}
            className="h-7 px-2.5 rounded bg-[#22C55E]/15 hover:bg-[#22C55E]/25 border border-[#22C55E]/40 text-[#22C55E] cursor-pointer"
          >
            APPROVE ALL
          </button>
        </div>

        <button
          type="button"
          title="Approve &amp; Send All to Board"
          onClick={handleSendToCastAndStoryboard}
          disabled={project.scenes.length === 0 && project.characters.length === 0}
          className="w-full h-9 px-3 rounded-lg bg-[#E8455B] hover:bg-[#d63b50] text-[11.5px] font-semibold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
        >
          <span>SEND TO CAST &amp; STORYBOARD</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </section>
  );
}
