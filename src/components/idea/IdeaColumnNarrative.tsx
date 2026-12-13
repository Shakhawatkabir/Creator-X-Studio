import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Edit3,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { runStudioAgent } from '../../services/agentOrchestrator';
import type { CharacterProfile, CreativeBrief, SceneItem } from '../../types/studio';

const CHAR_CATEGORIES = ['Protagonist', 'Supporting', 'Antagonist', 'Background', 'Voice-only'];

function getActLabels(structure?: CreativeBrief['narrativeStructure']) {
  if (structure === 'documentary-arc') {
    return ['ACT 01 — HOOK & SUBJECT', 'ACT 02 — INVESTIGATION', 'ACT 03 — REVELATION'];
  }
  if (structure === 'heros-journey') {
    return ['ACT 01 — DEPARTURE', 'ACT 02 — TRIALS & CRISIS', 'ACT 03 — RETURN'];
  }
  if (structure === 'commercial-hook') {
    return ['ACT 01 — HOOK', 'ACT 02 — ESCALATION', 'ACT 03 — PAYOFF'];
  }
  return ['ACT 01 — SETUP', 'ACT 02 — CONFRONTATION', 'ACT 03 — RESOLUTION'];
}

export function IdeaColumnNarrative({
  brief,
  onOpenScriptTab,
  onNotify,
}: {
  brief: CreativeBrief;
  onOpenScriptTab: () => void;
  onNotify: (msg: string) => void;
}) {
  const {
    project,
    selectedSceneId,
    setSelectedSceneId,
    engineSettings,
    updateProjectMeta,
    addScene,
    updateScene,
    duplicateScene,
    deleteScene,
    addCharacter,
    updateCharacter,
    deleteCharacter,
    handoffToPage,
  } = useStudioStore();

  const [expandedActs, setExpandedActs] = useState<Record<number, boolean>>({ 0: true, 1: true, 2: true });
  const [collapsedSceneIds, setCollapsedSceneIds] = useState<Record<string, boolean>>({});
  const [inspectSceneId, setInspectSceneId] = useState<string | null>(null);
  const [sceneBusyId, setSceneBusyId] = useState<string | null>(null);
  const [expandedCharId, setExpandedCharId] = useState<string | null>(null);
  const [charBusyId, setCharBusyId] = useState<string | null>(null);

  const bp = project.productionBlueprint;
  const totalDur = project.scenes.reduce((sum, s) => sum + (s.durationSec || 0), 0);
  const actLabels = getActLabels(brief.narrativeStructure);

  const scenesByAct = useMemo(() => {
    const sc = project.scenes;
    if (sc.length === 0) return [[], [], []] as SceneItem[][];
    const perAct = Math.max(1, Math.ceil(sc.length / 3));
    return [sc.slice(0, perAct), sc.slice(perAct, perAct * 2), sc.slice(perAct * 2)];
  }, [project.scenes]);

  const handleSceneAiTransform = async (
    scene: SceneItem,
    mode: 'rewrite' | 'expand' | 'shorten'
  ) => {
    if (sceneBusyId) return;
    setSceneBusyId(scene.id);
    try {
      const instruction =
        mode === 'expand'
          ? 'Expand the visual action, atmosphere, and dialogue beats cleanly.'
          : mode === 'shorten'
          ? 'Tighten the action and dialogue into a sharper, faster beat.'
          : 'Polish and elevate the cinematic prose and dialogue.';
      const res = await runStudioAgent({
        agentId: 'story-architect',
        skill: 'screenplay-writer',
        prompt: `${instruction}\nScene: ${scene.title}\nAction: ${scene.description}\nDialogue/VO: ${scene.dialogue || scene.voiceoverText}\nReturn JSON: { "description": "...", "dialogue": "..." }`,
        systemOverride: 'Output clean valid JSON with description and dialogue.',
        settings: engineSettings,
      });
      const match = res.text.match(/\{[\s\S]*\}/);
      if (match) {
        const parsed = JSON.parse(match[0]) as { description?: string; dialogue?: string };
        updateScene(scene.id, {
          description: parsed.description?.trim() || scene.description,
          dialogue: parsed.dialogue?.trim() || scene.dialogue,
          approvalStatus: scene.approvalStatus === 'approved' ? 'in_review' : scene.approvalStatus,
        });
        onNotify(`Updated Scene ${scene.order} (${mode}).`);
      } else {
        updateScene(scene.id, {
          description: res.text.trim(),
          approvalStatus: scene.approvalStatus === 'approved' ? 'in_review' : scene.approvalStatus,
        });
        onNotify(`Updated Scene ${scene.order}.`);
      }
    } catch {
      onNotify(`Could not ${mode} Scene ${scene.order} (AI offline — edit inline directly).`);
    } finally {
      setSceneBusyId(null);
    }
  };

  const handleRegenerateCharDesc = async (ch: CharacterProfile) => {
    if (charBusyId) return;
    setCharBusyId(ch.id);
    try {
      const res = await runStudioAgent({
        agentId: 'character-designer',
        skill: 'character-brief',
        prompt: `Write a concise, production-ready character appearance & wardrobe description for "${ch.name}" (${ch.role}) in a ${project.genre} story: ${project.logline || project.ideaNotes.slice(0, 200)}.`,
        systemOverride: 'Return 2 concise sentences: physical appearance and wardrobe.',
        settings: engineSettings,
      });
      updateCharacter(ch.id, { appearance: res.text.trim() });
      onNotify(`Regenerated description for ${ch.name}.`);
    } catch {
      onNotify('AI description refresh failed — edit fields inline.');
    } finally {
      setCharBusyId(null);
    }
  };

  const inspectedScene = project.scenes.find((s) => s.id === inspectSceneId) ?? null;

  return (
    <section className="flex flex-col min-h-0 bg-[#101012] border-r border-[#303036] overflow-y-auto p-3.5 space-y-3">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-[13px] font-semibold text-[#F4F4F5]">
            AI Generated Narrative &amp; Script
          </h2>
          <p className="text-[11px] text-[#A1A1AA]">
            Your story, organized into a professional production-ready screenplay.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenScriptTab}
          className="h-7 px-2.5 rounded-md bg-[#1C1C20] hover:bg-[#25252B] border border-[#303036] text-[10.5px] text-[#F4F4F5] shrink-0 cursor-pointer"
        >
          Full Script
        </button>
      </div>

      {/* 10.1 Script Overview */}
      <div className="rounded-xl bg-[#151518] border border-[#303036] p-3 space-y-2 text-[11px]">
        <div className="flex items-center justify-between gap-2">
          <input
            value={project.title}
            onChange={(e) => updateProjectMeta({ title: e.target.value })}
            placeholder="Untitled Production"
            className="flex-1 min-w-0 bg-transparent text-[13px] font-semibold text-[#F4F4F5] focus:outline-none border-b border-transparent focus:border-[#E8455B]"
          />
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#1C1C20] border border-[#303036] text-[#A1A1AA] shrink-0">
            v{bp?.version ?? 1}
          </span>
        </div>

        <input
          value={project.logline}
          onChange={(e) => updateProjectMeta({ logline: e.target.value })}
          placeholder="One-sentence logline / dramatic hook..."
          className="w-full bg-[#09090B] border border-[#303036] rounded px-2 py-1 text-[11px] text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none focus:border-[#E8455B]"
        />

        {(bp?.story.completeStory || bp?.overview.coreMessage) && (
          <p className="text-[11px] text-[#A1A1AA] leading-relaxed line-clamp-3">
            {bp?.story.completeStory || bp?.overview.coreMessage}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-[#A1A1AA] pt-1 border-t border-[#303036]">
          <span className="px-1.5 py-0.5 rounded bg-[#1C1C20] text-[#F4F4F5]">{project.genre}</span>
          <span>·</span>
          <span>{totalDur || brief.targetDurationSec}s est.</span>
          <span>·</span>
          <span>{project.scenes.length} Scenes</span>
          <span>·</span>
          <span>{project.characters.length} Characters</span>
          {bp?.overview.coreMessage && (
            <>
              <span>·</span>
              <span className="truncate max-w-[160px] text-[#71717A]">
                Theme: {bp.overview.coreMessage}
              </span>
            </>
          )}
        </div>
      </div>

      {/* 10.2–10.5 Narrative Structure + Scene Timeline + Screenplay Formatting */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-mono uppercase tracking-wider text-[#71717A]">
            Narrative Acts &amp; Scene Sequence
          </span>
          <button
            type="button"
            onClick={() => addScene({ title: `Scene ${project.scenes.length + 1}` })}
            className="h-6 px-2 rounded bg-[#1C1C20] hover:bg-[#25252B] border border-[#303036] text-[10px] text-[#F4F4F5] inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            Add Scene
          </button>
        </div>

        {project.scenes.length === 0 ? (
          <div className="p-6 rounded-xl bg-[#151518] border border-dashed border-[#303036] text-center space-y-1.5">
            <p className="text-[12px] font-medium text-[#F4F4F5]">No screenplay scenes yet</p>
            <p className="text-[11px] text-[#71717A]">
              Write your story in Column 1 and click <strong>GENERATE STORY &amp; CINEMATIC BREAKDOWN</strong>.
            </p>
          </div>
        ) : (
          actLabels.map((actTitle, actIdx) => {
            const actScenes = scenesByAct[actIdx] ?? [];
            if (actScenes.length === 0) return null;
            const isOpen = expandedActs[actIdx] ?? true;
            return (
              <div key={actTitle} className="rounded-xl bg-[#151518] border border-[#303036] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedActs((prev) => ({ ...prev, [actIdx]: !isOpen }))}
                  className="w-full px-3 py-2 bg-[#1C1C20]/70 flex items-center justify-between text-left cursor-pointer"
                >
                  <span className="text-[10.5px] font-mono font-semibold text-[#E8455B]">
                    {actTitle}
                  </span>
                  <span className="text-[10px] font-mono text-[#71717A] inline-flex items-center gap-1">
                    {actScenes.length} scenes
                    {isOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                  </span>
                </button>

                {isOpen && (
                  <div className="p-2.5 space-y-2.5">
                    {actScenes.map((scene) => {
                      const collapsed = collapsedSceneIds[scene.id] ?? false;
                      const selected = selectedSceneId === scene.id;
                      const scenePlan = bp?.scenePlans.find((sp) => sp.order === scene.order);
                      const isApproved = scene.approvalStatus === 'approved';
                      return (
                        <div
                          key={scene.id}
                          onClick={() => setSelectedSceneId(scene.id)}
                          className={`rounded-lg bg-[#09090B] border p-3 space-y-2 cursor-pointer transition-colors ${
                            selected ? 'border-[#E8455B]' : 'border-[#303036] hover:border-[#52525B]'
                          }`}
                        >
                          {/* Scene Heading */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-mono text-[11px] font-semibold uppercase tracking-wide text-[#F4F4F5]">
                                SCENE {String(scene.order).padStart(2, '0')} —{' '}
                                {(scenePlan?.location || scene.title || 'LOCATION').toUpperCase()} —{' '}
                                {(scenePlan?.timeOfDay || 'DAY').toUpperCase()}
                              </div>
                              <div className="text-[10px] text-[#71717A] flex flex-wrap items-center gap-2 mt-0.5">
                                <span>{scene.durationSec}s</span>
                                <span>·</span>
                                <span>{scene.cameraMove || 'Tracking'}</span>
                                {scenePlan?.narrativePurpose && (
                                  <>
                                    <span>·</span>
                                    <span className="truncate max-w-[180px]">{scenePlan.narrativePurpose}</span>
                                  </>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() =>
                                  updateScene(scene.id, {
                                    approvalStatus: isApproved ? 'draft' : 'approved',
                                  })
                                }
                                title={isApproved ? 'Approved' : 'Approve Scene'}
                                className={`h-6 px-1.5 rounded text-[9.5px] font-mono border cursor-pointer inline-flex items-center gap-1 ${
                                  isApproved
                                    ? 'border-[#22C55E]/40 bg-[#22C55E]/15 text-[#22C55E]'
                                    : 'border-[#303036] bg-[#151518] text-[#A1A1AA]'
                                }`}
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                {isApproved ? 'Approved' : 'Draft'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setCollapsedSceneIds((p) => ({ ...p, [scene.id]: !collapsed }))
                                }
                                title={collapsed ? 'Expand Scene' : 'Collapse Scene'}
                                className="p-1 rounded bg-[#151518] border border-[#303036] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
                              >
                                {collapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                              </button>
                            </div>
                          </div>

                          {/* Formatted Screenplay Blocks */}
                          {!collapsed && (
                            <div className="space-y-2 pt-1 text-[11.5px] font-mono">
                              <p className="text-[#F4F4F5] leading-relaxed">
                                {scene.description || 'Action beat description...'}
                              </p>

                              {(scene.dialogue || scene.voiceoverText) && (
                                <div className="mx-auto max-w-[85%] pl-3 border-l-2 border-[#E8455B]/50 space-y-0.5 py-0.5">
                                  <div className="text-[10px] uppercase tracking-widest text-[#A1A1AA] text-center">
                                    {scene.characterIds.length > 0
                                      ? project.characters.find((c) => c.id === scene.characterIds[0])?.name || 'CHARACTER'
                                      : 'NARRATOR / V.O.'}
                                  </div>
                                  <div className="text-[10px] italic text-[#71717A] text-center">
                                    (measured, focused)
                                  </div>
                                  <p className="text-[11px] text-[#F4F4F5] text-center leading-relaxed">
                                    &ldquo;{scene.dialogue || scene.voiceoverText}&rdquo;
                                  </p>
                                </div>
                              )}

                              <div className="flex items-center justify-between text-[10px] text-[#71717A] pt-1 border-t border-[#303036]/60">
                                <span>CAM: {scene.cameraMove} · SFX: {scene.sfxCues || 'Ambient'}</span>
                                <span className="uppercase">{scene.transition || 'CUT TO'}</span>
                              </div>

                              {/* Scene Interaction Toolbar */}
                              <div className="flex flex-wrap items-center gap-1 pt-1" onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={() => setInspectSceneId((cur) => (cur === scene.id ? null : scene.id))}
                                  className="h-6 px-2 rounded bg-[#151518] border border-[#303036] text-[10px] font-sans text-[#F4F4F5] hover:border-[#E8455B] inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  {inspectSceneId === scene.id ? 'Close Inspector' : 'Inspect / Edit'}
                                </button>
                                <button
                                  type="button"
                                  disabled={sceneBusyId === scene.id}
                                  onClick={() => void handleSceneAiTransform(scene, 'rewrite')}
                                  className="h-6 px-2 rounded bg-[#151518] border border-[#303036] text-[10px] font-sans text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer disabled:opacity-40 inline-flex items-center gap-1"
                                >
                                  {sceneBusyId === scene.id ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                                  Rewrite
                                </button>
                                <button
                                  type="button"
                                  disabled={sceneBusyId === scene.id}
                                  onClick={() => void handleSceneAiTransform(scene, 'expand')}
                                  className="h-6 px-2 rounded bg-[#151518] border border-[#303036] text-[10px] font-sans text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer disabled:opacity-40"
                                >
                                  Expand
                                </button>
                                <button
                                  type="button"
                                  disabled={sceneBusyId === scene.id}
                                  onClick={() => void handleSceneAiTransform(scene, 'shorten')}
                                  className="h-6 px-2 rounded bg-[#151518] border border-[#303036] text-[10px] font-sans text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer disabled:opacity-40"
                                >
                                  Shorten
                                </button>
                                <button
                                  type="button"
                                  onClick={() => duplicateScene(scene.id)}
                                  title="Duplicate Scene"
                                  className="p-1 rounded bg-[#151518] border border-[#303036] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
                                >
                                  <Copy className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteScene(scene.id)}
                                  title="Delete Scene"
                                  className="p-1 rounded bg-[#151518] border border-[#303036] text-[#A1A1AA] hover:text-[#EF4444] cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* 10.6 Scene Inspector */}
      {inspectedScene && (
        <div className="rounded-xl bg-[#151518] border border-[#E8455B]/60 p-3 space-y-2.5 text-[11px]">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[#F4F4F5]">
              Scene Inspector — SCENE {String(inspectedScene.order).padStart(2, '0')}
            </span>
            <button
              type="button"
              onClick={() => setInspectSceneId(null)}
              className="text-[10.5px] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
            >
              Done
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-0.5">
              <span className="text-[9.5px] text-[#71717A]">Scene Title</span>
              <input
                value={inspectedScene.title}
                onChange={(e) => updateScene(inspectedScene.id, { title: e.target.value })}
                className="w-full h-7 px-2 rounded bg-[#09090B] border border-[#303036] text-[#F4F4F5]"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[9.5px] text-[#71717A]">Duration (s)</span>
              <input
                type="number"
                min={1}
                max={120}
                value={inspectedScene.durationSec}
                onChange={(e) =>
                  updateScene(inspectedScene.id, {
                    durationSec: Math.max(1, Number(e.target.value) || 4),
                  })
                }
                className="w-full h-7 px-2 rounded bg-[#09090B] border border-[#303036] font-mono text-[#F4F4F5]"
              />
            </label>
          </div>
          <label className="space-y-0.5 block">
            <span className="text-[9.5px] text-[#71717A]">Action &amp; Scene Prompt</span>
            <textarea
              rows={2}
              value={inspectedScene.description}
              onChange={(e) => updateScene(inspectedScene.id, { description: e.target.value })}
              className="w-full p-2 rounded bg-[#09090B] border border-[#303036] text-[#F4F4F5]"
            />
          </label>
          <label className="space-y-0.5 block">
            <span className="text-[9.5px] text-[#71717A]">Dialogue / Voiceover</span>
            <textarea
              rows={2}
              value={inspectedScene.dialogue || inspectedScene.voiceoverText}
              onChange={(e) =>
                updateScene(inspectedScene.id, {
                  dialogue: e.target.value,
                  voiceoverText: e.target.value,
                })
              }
              className="w-full p-2 rounded bg-[#09090B] border border-[#303036] text-[#F4F4F5]"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-0.5">
              <span className="text-[9.5px] text-[#71717A]">Camera Intent</span>
              <input
                value={inspectedScene.cameraMove}
                onChange={(e) => updateScene(inspectedScene.id, { cameraMove: e.target.value })}
                className="w-full h-7 px-2 rounded bg-[#09090B] border border-[#303036] text-[#F4F4F5]"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[9.5px] text-[#71717A]">Sound Intent</span>
              <input
                value={inspectedScene.sfxCues}
                onChange={(e) => updateScene(inspectedScene.id, { sfxCues: e.target.value })}
                className="w-full h-7 px-2 rounded bg-[#09090B] border border-[#303036] text-[#F4F4F5]"
              />
            </label>
          </div>
        </div>
      )}

      {/* 10.7–10.8 Key Characters Identified & Character Brief */}
      <div className="rounded-xl bg-[#151518] border border-[#303036] p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#F4F4F5] flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#E8455B]" />
            KEY CHARACTERS IDENTIFIED ({project.characters.length})
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => addCharacter({ name: `Character ${project.characters.length + 1}`, role: 'Supporting' })}
              className="h-6 px-2 rounded bg-[#1C1C20] border border-[#303036] text-[10px] text-[#F4F4F5] inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              Add
            </button>
            <button
              type="button"
              onClick={() => handoffToPage('characters', 'Synced identified characters & briefs to Cast Studio.')}
              className="h-6 px-2 rounded bg-[#1C1C20] border border-[#303036] text-[10px] text-[#E8455B] inline-flex items-center gap-1 cursor-pointer"
            >
              Cast Studio <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {project.characters.length === 0 ? (
          <div className="text-[11px] text-[#71717A] py-2">
            Characters extracted from your narrative will appear here.
          </div>
        ) : (
          <div className="space-y-2">
            {project.characters.map((ch) => {
              const briefOpen = expandedCharId === ch.id;
              const appearancesCount = project.scenes.filter((s) => s.characterIds.includes(ch.id)).length;
              return (
                <div
                  key={ch.id}
                  className="rounded-lg bg-[#09090B] border border-[#303036] p-2.5 space-y-2 text-[11px]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-8 h-8 rounded-md bg-[#1C1C20] border border-[#303036] overflow-hidden shrink-0 flex items-center justify-center">
                        {ch.referenceImageUrl ? (
                          <img src={ch.referenceImageUrl} alt={ch.name} className="w-full h-full object-cover" />
                        ) : (
                          <User className="w-4 h-4 text-[#71717A]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-[#F4F4F5] truncate">{ch.name}</div>
                        <div className="text-[10px] text-[#A1A1AA]">
                          {ch.role || 'Supporting'} · {appearancesCount} scenes
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setExpandedCharId(briefOpen ? null : ch.id)}
                        className="h-6 px-2 rounded bg-[#151518] border border-[#303036] text-[10px] text-[#F4F4F5] cursor-pointer"
                      >
                        {briefOpen ? 'Hide Brief' : 'Character Brief'}
                      </button>
                      <button
                        type="button"
                        disabled={charBusyId === ch.id}
                        onClick={() => void handleRegenerateCharDesc(ch)}
                        title="Regenerate Description"
                        className="p-1 rounded bg-[#151518] border border-[#303036] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
                      >
                        <RefreshCw className={`w-3 h-3 ${charBusyId === ch.id ? 'animate-spin' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteCharacter(ch.id)}
                        title="Remove Character"
                        className="p-1 rounded bg-[#151518] border border-[#303036] text-[#A1A1AA] hover:text-[#EF4444] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {briefOpen && (
                    <div className="pt-2 border-t border-[#303036] grid grid-cols-2 gap-2 text-[10.5px]">
                      <label className="space-y-0.5">
                        <span className="text-[9.5px] text-[#71717A]">Name</span>
                        <input
                          value={ch.name}
                          onChange={(e) => updateCharacter(ch.id, { name: e.target.value })}
                          className="w-full h-7 px-2 rounded bg-[#151518] border border-[#303036] text-[#F4F4F5]"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[9.5px] text-[#71717A]">Story Role</span>
                        <select
                          value={CHAR_CATEGORIES.includes(ch.role) ? ch.role : 'Supporting'}
                          onChange={(e) => updateCharacter(ch.id, { role: e.target.value })}
                          className="w-full h-7 px-2 rounded bg-[#151518] border border-[#303036] text-[#F4F4F5]"
                        >
                          {CHAR_CATEGORIES.map((r) => (
                            <option key={r} value={r}>{r}</option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[9.5px] text-[#71717A]">Age Range</span>
                        <input
                          value={ch.age}
                          onChange={(e) => updateCharacter(ch.id, { age: e.target.value })}
                          className="w-full h-7 px-2 rounded bg-[#151518] border border-[#303036] text-[#F4F4F5]"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[9.5px] text-[#71717A]">Personality &amp; Motivation</span>
                        <input
                          value={ch.personality}
                          onChange={(e) => updateCharacter(ch.id, { personality: e.target.value })}
                          className="w-full h-7 px-2 rounded bg-[#151518] border border-[#303036] text-[#F4F4F5]"
                        />
                      </label>
                      <label className="space-y-0.5 col-span-2">
                        <span className="text-[9.5px] text-[#71717A]">Physical Appearance &amp; Features</span>
                        <input
                          value={ch.appearance}
                          onChange={(e) => updateCharacter(ch.id, { appearance: e.target.value })}
                          className="w-full h-7 px-2 rounded bg-[#151518] border border-[#303036] text-[#F4F4F5]"
                        />
                      </label>
                      <label className="space-y-0.5 col-span-2">
                        <span className="text-[9.5px] text-[#71717A]">Wardrobe Requirements</span>
                        <input
                          value={ch.outfit}
                          onChange={(e) => updateCharacter(ch.id, { outfit: e.target.value })}
                          className="w-full h-7 px-2 rounded bg-[#151518] border border-[#303036] text-[#F4F4F5]"
                        />
                      </label>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
