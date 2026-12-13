import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { generateFullFlowPipeline } from '../services/flowPipeline';
import { exportIdeaAndStoryMarkdown, exportIdeaAndStoryTxt } from '../utils/exporters';
import { IdeaStudioCockpit } from '../components/idea/IdeaStudioCockpit';
import {
  ImportTreatmentModal,
  NewConceptModal,
  VersionHistoryModal,
  type StagedTreatmentImport,
} from '../components/idea/IdeaStudioModals';
import type { CreativeBrief } from '../types/studio';

const DEFAULT_BRIEF: CreativeBrief = {
  goal: '',
  targetDurationSec: 120,
  audience: 'General Audience',
  platform: 'Cinema / Streaming',
  toneTags: ['Cinematic', 'Atmospheric'],
  styleRef: '',
  language: 'English',
  creativity: 'balanced',
  narrativeStructure: 'three-act',
};

export function BrainstormPage() {
  const {
    project,
    engineSettings,
    updateProjectMeta,
    applyGeneratedPipeline,
    saveStoryVersion,
    addGenerationTask,
    updateGenerationTask,
  } = useStudioStore();

  const brief: CreativeBrief = useMemo(
    () => ({ ...DEFAULT_BRIEF, ...(project.creativeBrief ?? {}) }),
    [project.creativeBrief],
  );

  const [newConceptOpen, setNewConceptOpen] = useState(false);
  const [versionModalOpen, setVersionModalOpen] = useState(false);
  const [stagedTreatment, setStagedTreatment] = useState<StagedTreatmentImport | null>(null);
  const treatmentFileRef = useRef<HTMLInputElement | null>(null);
  const [generationStepIdx, setGenerationStepIdx] = useState(0);
  const generationCancelledRef = useRef(false);
  const [buildingPipeline, setBuildingPipeline] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const flashNotice = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice((cur) => (cur === msg ? null : cur)), 3200);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveStoryVersion('Quick Save (Ctrl+S)', 'draft');
        flashNotice('Concept saved to Version History.');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [saveStoryVersion]);

  const handleGenerateScriptAndScenes = async (opts?: {
    ideaOverride?: string;
    sceneCountOverride?: number | 'auto';
    characterCountOverride?: number | 'auto';
    genreOverride?: string;
    originalIdeaOverride?: string;
  }) => {
    const rawDraft = project.ideaLab?.originalIdea?.trim() || '';
    const idea = (
      opts?.ideaOverride ||
      project.ideaNotes.trim() ||
      rawDraft ||
      project.logline.trim()
    ).trim();
    if (!idea) {
      flashNotice('Enter your story idea first to build the blueprint.');
      return;
    }
    if (buildingPipeline) return;
    const originalIdea = (opts?.originalIdeaOverride || project.originalIdea || rawDraft || idea).trim();
    generationCancelledRef.current = false;
    setGenerationStepIdx(0);
    setBuildingPipeline(true);
    saveStoryVersion('Pre-generation snapshot', 'draft');

    const stepTimer = window.setInterval(() => {
      setGenerationStepIdx((idx) => (idx < 7 ? idx + 1 : idx));
    }, 1100);

    const targetScenes: number | 'auto' = opts?.sceneCountOverride ?? 'auto';
    const targetCharacters: number | 'auto' = opts?.characterCountOverride ?? 'auto';
    const taskId = addGenerationTask({
      workspace: 'brainstorm',
      label: 'Build Story Blueprint',
      status: 'processing',
      model: engineSettings.ollamaModel || 'AI Production Planner',
      promptSnapshot: idea.slice(0, 140),
    });

    try {
      const output = await generateFullFlowPipeline(
        {
          idea,
          originalIdea,
          refinedMode: project.productionBlueprint?.refinedMode ?? 'original-kept',
          sceneCount: targetScenes,
          characterCount: targetCharacters,
          targetDurationSec: project.productionDNA?.targetRuntimeSec ?? brief.targetDurationSec,
          stylePreset: opts?.genreOverride || project.productionDNA?.visualStyle || project.genre,
          subgenre: brief.subgenre,
          aspectRatio: project.aspectRatio,
          fps: project.fps,
          tone: project.productionDNA?.toneArc || brief.toneTags.join(', ') || 'Cinematic',
          audience: brief.audience,
          platform: brief.platform,
          language: brief.language,
          narrativeStructure: brief.narrativeStructure,
          cinematicRefs: brief.cinematicRefs,
        },
        engineSettings,
      );

      if (generationCancelledRef.current) {
        updateGenerationTask(taskId, { status: 'cancelled', error: 'Cancelled by user' });
        flashNotice('Generation cancelled — existing draft preserved.');
        return;
      }

      setGenerationStepIdx(8);
      applyGeneratedPipeline({
        title: output.title,
        logline: output.logline,
        genre: output.genre,
        aspectRatio: project.aspectRatio,
        ideaNotes: idea,
        originalIdea,
        storyScript: output.storyScript,
        characters: output.characters,
        scenes: output.scenes,
        audioClips: output.audioClips,
        productionBlueprint: output.productionBlueprint,
        sceneAppearances: output.sceneAppearances,
      });

      saveStoryVersion(
        `Blueprint (${output.productionBlueprint.scenePlans.length} scenes · ${output.characters.length} cast)`,
        'draft',
      );
      updateGenerationTask(taskId, { status: 'completed' });
      flashNotice(
        `Built blueprint: ${output.productionBlueprint.scenePlans.length} scenes & ${output.characters.length} cast.`,
      );
    } catch (err) {
      updateGenerationTask(taskId, {
        status: 'failed',
        error: err instanceof Error ? err.message : 'Generation failed',
      });
      flashNotice('Blueprint build failed. Check AI engine settings.');
    } finally {
      window.clearInterval(stepTimer);
      setBuildingPipeline(false);
    }
  };

  return (
    <div className="h-full w-full flex flex-col bg-[#09090B] text-[#F4F4F5] overflow-hidden relative">
      <input
        ref={treatmentFileRef}
        type="file"
        accept=".txt,.md,.fountain,.pdf"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try {
            const txt = await f.text();
            setStagedTreatment({
              fileName: f.name,
              fileType: f.name.split('.').pop()?.toUpperCase() || 'TEXT',
              content: txt,
              status: 'ready',
            });
          } catch {
            flashNotice(`Could not read "${f.name}".`);
          }
        }}
      />

      <div className="flex-1 min-h-0 overflow-hidden select-text">
        <IdeaStudioCockpit
          buildingPipeline={buildingPipeline}
          generationStepIdx={generationStepIdx}
          onGenerateFullPipeline={() => handleGenerateScriptAndScenes()}
          onCancelGeneration={() => {
            generationCancelledRef.current = true;
            setBuildingPipeline(false);
          }}
          onOpenNewConcept={() => setNewConceptOpen(true)}
          onImportTreatment={() => treatmentFileRef.current?.click()}
          onOpenVersions={() => setVersionModalOpen(true)}
          onExportMarkdown={() => {
            exportIdeaAndStoryMarkdown(project);
            flashNotice('Exported Markdown.');
          }}
          onExportText={() => {
            exportIdeaAndStoryTxt(project);
            flashNotice('Exported Text.');
          }}
          onNotify={flashNotice}
        />
      </div>

      {statusNotice && (
        <div className="fixed bottom-20 right-6 z-50 px-3.5 py-2 rounded-lg bg-[#16161A] border border-white/[0.12] shadow-2xl text-[12px] text-[#F4F4F5] inline-flex items-center gap-2">
          <AlertCircle className="w-3.5 h-3.5 text-[#EF4444] shrink-0" />
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="ml-1 text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5]"
            aria-label="Dismiss notification"
          >
            ✕
          </button>
        </div>
      )}

      <NewConceptModal
        open={newConceptOpen}
        onClose={() => setNewConceptOpen(false)}
        onNotify={flashNotice}
      />
      <ImportTreatmentModal
        staged={stagedTreatment}
        onCancel={() => setStagedTreatment(null)}
        onConfirm={(mode) => {
          if (!stagedTreatment) return;
          saveStoryVersion(`Before Import (${stagedTreatment.fileName})`, 'draft');
          if (mode === 'append') {
            updateProjectMeta({
              ideaNotes: `${project.ideaNotes.trim()}\n\n${stagedTreatment.content}`.trim(),
            });
          } else {
            updateProjectMeta({
              ideaNotes: stagedTreatment.content.slice(0, 4000),
              storyScript: stagedTreatment.content,
              originalIdea: project.originalIdea || stagedTreatment.content.slice(0, 600),
            });
          }
          flashNotice(`Imported "${stagedTreatment.fileName}" (${mode}).`);
          setStagedTreatment(null);
        }}
      />
      <VersionHistoryModal
        open={versionModalOpen}
        onClose={() => setVersionModalOpen(false)}
        onNotify={flashNotice}
      />
    </div>
  );
}
