import { useMemo } from 'react';
import { useStudioStore } from '../../store/useStudioStore';
import { IdeaColumnInput } from './IdeaColumnInput';
import { IdeaColumnNarrative } from './IdeaColumnNarrative';
import { IdeaColumnShots } from './IdeaColumnShots';
import type { CreativeBrief } from '../../types/studio';

interface IdeaStudioCockpitProps {
  buildingPipeline: boolean;
  generationStepIdx?: number;
  onGenerateFullPipeline: () => Promise<void>;
  onCancelGeneration?: () => void;
  onOpenTab: (tab: 'idea' | 'board' | 'blueprint' | 'brief' | 'story' | 'script' | 'vision' | 'breakdown' | 'outline') => void;
  onNotify: (msg: string) => void;
}

export function IdeaStudioCockpit({
  buildingPipeline,
  generationStepIdx = 0,
  onGenerateFullPipeline,
  onCancelGeneration = () => {},
  onOpenTab,
  onNotify,
}: IdeaStudioCockpitProps) {
  const { project } = useStudioStore();

  const brief: CreativeBrief = useMemo(
    () => ({
      goal: '',
      targetDurationSec: 60,
      audience: 'General Audience',
      platform: 'YouTube / Cinema',
      toneTags: ['Cinematic', 'Atmospheric'],
      styleRef: '',
      language: 'English',
      creativity: 'balanced',
      narrativeStructure: 'three-act',
      ...(project.creativeBrief ?? {}),
    }),
    [project.creativeBrief]
  );

  return (
    <div
      className="h-full flex flex-col min-h-0 bg-[#09090B] overflow-hidden"
      aria-label="Core Story &amp; Script Prompt Workspace"
      data-primary-action="Generate Full Storyboard &amp; Shot Breakdown"
      data-handoff-action="Approve &amp; Send All to Board"
    >
      {/* 3-Column Responsive Desktop Cockpit: 30% Input | 33% Narrative | 37% Shot Breakdown */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[30fr_33fr_37fr] overflow-hidden">
        <IdeaColumnInput
          brief={brief}
          buildingPipeline={buildingPipeline}
          generationStepIdx={generationStepIdx}
          onGenerate={onGenerateFullPipeline}
          onCancelGeneration={onCancelGeneration}
          onNotify={onNotify}
        />

        <IdeaColumnNarrative
          brief={brief}
          onOpenScriptTab={() => onOpenTab('script')}
          onNotify={onNotify}
        />

        <IdeaColumnShots
          brief={brief}
          onOpenShotsTab={() => onOpenTab('vision')}
          onNotify={onNotify}
        />
      </div>
    </div>
  );
}
