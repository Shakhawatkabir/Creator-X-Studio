import { useState } from 'react';
import { Film, RefreshCw, ArrowRight, CheckCircle2, Clapperboard } from 'lucide-react';

import type { Project } from '../types';
import syncPipelineAcrossPages from '../pipeline/across-pages';
import useHandoffToPage from '../hooks/use-handoff-to-page';
import { setStageApproval } from '../stage-approval/action';
import { saveStoryVersion } from './story-version/action';

const QUICK_TONES = ['Cinematic', 'Noir', 'Bright', 'Gritty', 'Warm'];

interface IdeaStudioCockpitProps {
  project: Project;
  activeShot: Project['scenes'][number] | null;
  setSelectedSceneId: (id: number) => void;
  onOpenTab: (tab: string) => void;
  onNotify: (msg: string) => void;
  buildingPipeline: boolean;
  brief: {
    toneTags: string[];
  };
}

function IdeaStudioCockpit({ project, activeShot, setSelectedSceneId, onOpenTab, onNotify, buildingPipeline, brief }: IdeaStudioCockpitProps) {
  /** THEME - Dark Modern Theme for idea studio */
  const THEME = {
    bgCard: 'bg-[#0f172a]',
    bgSecondary: 'bg-slate-900/80',
    inputBg: 'bg-transparent',
    accent: 'text-cyan-400',
    danger: 'text-red-400',
    success: 'text-emerald-500',
    textMuted: 'text-zinc-400',
    borderSubtle: 'border-white/10',
  };

  const handoffToPage = useHandoffToPage(
    (message) => {
      onNotify(`Redirecting to: ${message}`);
    },
    [onNotify]
  );

  const handleNewConcept = () => {
    if (project.ideaNotes.trim() || project.storyScript.trim()) {
      saveStoryVersion('Before New Concept');
    }
    updateProjectMeta({
      ideaNotes: '',
      logline: '',
      storyScript: '',
    });
    onNotify('Ready for a new concept (previous draft saved in Version History).');
  };

  const toggleQuickTone = (tone: string) => {
    const exists = brief.toneTags.includes(tone);
    const next = exists
      ? brief.toneTags.filter((t) => t !== tone)
      : [...brief.toneTags.slice(-2), tone];
    updateProjectMeta({
      creativeBrief: {
        ...brief,
        toneTags: next.length > 0 ? next : ['Cinematic'],
      },
    });
  };

  const handleApproveAndSendAllToBoard = () => {
    const res = syncPipelineAcrossPages('idea');
    setStageApproval(
      'brainstorm',
      true,
      `Approved ${project.scenes.length} shots and sent to Board.`
    );
    setTimeout(() => {
      onNotify(`Sent ${project.scenes.length} shots to Board.`);
    }, 200);
  };

  const updateProjectMeta = ({
    ideaNotes,
    logline,
    storyScript,
  }: Partial<Pick<Project, 'ideaNotes' | 'logline' | 'storyScript'>>) => {
    // Update logic would go here
  };

  return (
    <div className={`grid min-h-[calc(100vh-3.5rem)] ${THEME.bgCard}`}>
      {/* Header / Controls */}
      <section className="relative border-b border-white/[0.06]">
        <div className="flex items-center justify-between px-6 py-3">
          <button
            type="button"
            onClick={handleNewConcept}
            className={`h-8 px-4 rounded-lg flex items-center gap-1.5 border transition-colors cursor-pointer shrink-0 ${THEME.bgSecondary} hover:bg-slate-800/80 ${THEME.borderSubtle}`}
          >
            <span className="text-[#E89B4B]">✦</span>
            <span className={`text-xs font-medium ${THEME.textMuted}`}>New Concept</span>
          </button>

          {/* Aspect Ratio Selector */}
          <div className="flex items-center gap-1.5 px-3 border-l border-white/10">
            <span className={`text-[11px] uppercase tracking-wide ${THEME.textMuted}`}>Format</span>
            <select
              value={project.aspectRatio}
              onChange={(e) => {
                updateProjectMeta({ aspectRatio: e.target.value });
                onNotify(`Aspect ratio set to ${e.target.value}`);
              }}
              className={`h-7 min-w-[8.5rem] px-2 rounded-lg border appearance-none text-[11px] bg-transparent cursor-pointer focus:outline-none ${THEME.bgSecondary} ${THEME.borderSubtle} focus:border-cyan-400/50`}
            >
              <option value="16:9">16:9</option>
              <option value="2.39:1 (CinemaScope)">2.39:1 (CinemaScope)</option>
              <option value="21:9">21:9</option>
            </select>
          </div>

          {/* Shot Pipeline Actions */}
          <div className="flex items-center gap-1">
            <div className={`h-7 px-3 rounded-lg flex items-center gap-px border ${THEME.bgSecondary} ${THEME.borderSubtle}`}>
              <div className="flex flex-col items-center min-w-[6.8rem]">
                <div className="-rotate-90 whitespace-nowrap text-[11px] font-medium text-white">
                  {project.scenes.length} {project.scenes.length === 1 ? 'shot' : 'shots'} ready
                </div>
                <span className={`whitespace-nowrap ${THEME.textMuted}`}>Visual ideas</span>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void onGenerateFullPipeline()}
                disabled={buildingPipeline}
                title="Regenerate Shot Sequence"
                className={`h-7 w-7 rounded-lg border flex items-center justify-center cursor-pointer disabled:opacity-40 ${THEME.bgSecondary} ${THEME.borderSubtle} hover:bg-white/[0.1]`}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${buildingPipeline ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => onOpenTab('vision')}
                className={`h-7 px-2.5 rounded-lg border flex items-center gap-x-px cursor-pointer ${THEME.bgSecondary} ${THEME.borderSubtle} hover:bg-white/[0.1]`}
              >
                <span>Sot List</span>
              </button>
            </div>
          </div>
        </div>

        {/* Quick Tone Chips */}
        <div className="flex flex-wrap items-center gap-1 px-6 pb-4 border-t border-white/6">
          {QUICK_TONES.map((tone) => {
            const active = brief.toneTags.includes(tone);
            return (
              <button
                key={tone}
                type="button"
                onClick={() => toggleQuickTone(tone)}
                className={`h-5 px-2 rounded-full text-[10px] border transition-colors cursor-pointer ${
                  active
                    ? 'border-cyan-400/60 bg-cyan-400/15 text-cyan-300'
                    : 'border-white/10 bg-zinc-900/80 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tone}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleApproveAndSendAllToBoard}
          disabled={project.scenes.length === 0}
          className={`w-full h-9 px-3 rounded-xl border flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 ${THEME.bgSecondary} hover:border-emerald-500/45 ${THEME.borderSubtle}`}
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          <span>Approve &amp; Send All to Board</span>
        </button>
      </section>

      <div className={`flex-1 min-h-0 overflow-y-auto px-6 py-2 flex flex-col `}>
        {/* Scene Thumbnails */}
        {project.scenes.length === 0 ? (
          <div className="h-full min-h-[200px] p-6 rounded-xl border-dashed flex flex-col items-center justify-center text-center space-y-2">
            <Film className="w-6 h-6 text-zinc-500" />
            <span className={`text-[12px] font-medium ${THEME.textMuted}`}>No shots planned yet</span>
            <p className={`text-[11px] text-zinc-500 max-w-[230px] ${THEME.textMuted}`}>
              Your generated scenes and camera framing cards will appear here.
            </p>
          </div>
        ) : (
          project.scenes.map((sc) => {
            const selected = activeShot?.id === sc.id;
            const thumb = sc.startFrame?.imageUrl || sc.endFrame?.imageUrl;
            return (
              <div
                key={sc.id}
                onClick={() => setSelectedSceneId(sc.id)}
                className={`p-2.5 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                  selected
                    ? 'bg-[#191418] border-cyan-400 shadow-[0_0_0_1px_rgba(240,75,91,0.2)]'
                    : 'bg-zinc-900/80 border-white/[0.08] hover:border-[#3A3A46]'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <div className={`w-20 h-12 rounded-lg overflow-hidden bg-zinc-900/60 border border-white/10 shrink-0 flex items-center justify-center`}>
                    {thumb ? (
                      <img src={thumb} alt={sc.title} className="w-full h-full object-cover" />
                    ) : (
                      <Clapperboard className="w-4 h-4 text-zinc-500" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className={`text-[11.5px] font-semibold text-white truncate`}>
                        {shotGraphId(sc)} · {sc.title}
                      </span>
                      <span className={`text-[10px] font-mono ${THEME.textMuted} shrink-0`}>
                        {sc.durationSec}s
                      </span>
                    </div>
                    <p className={`text-[10.5px] text-zinc-400 line-clamp-2 mt-0.5 ${THEME.textMuted}`}>
                      {sc.subjectAction || sc.description || 'Planned visual shot'}
                    </p>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className={`px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/10 font-mono text-[9.5px] ${THEME.textMuted}`}>
                        {project.aspectRatio}
                      </span>
                      <span className={`truncate ${THEME.textMuted}`}>{sc.shotType || sc.cameraMove || 'Shot'}</span>
                    </div>
                  </div>
                </div>
                {selected && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedSceneId(sc.id);
                      handoffToPage('storyboard', `Inspecting ${shotGraphId(sc)} (${sc.title}) on Storyboard.`);
                    }}
                    className={`w-full h-7 rounded-lg bg-cyan-500/20 text-white text-[11px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer border border-cyan-500/40`}
                  >
                    <span>Open Shot on Storyboard</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export default IdeaStudioCockpit;
