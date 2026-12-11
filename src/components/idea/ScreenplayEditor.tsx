import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Download,
  FileText,
  Film,
  Loader2,
  Lock,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Save,
  Scissors,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Type,
  Unlock,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { runStudioAgent } from '../../services/agentOrchestrator';
import type { ScreenplayDocument, ScreenplayElement, ScreenplayElementType, ScriptDraftStatus, ScriptRevision } from '../../types/studio';

const SCREENPLAY_ELEMENT_TYPES: { type: ScreenplayElementType; label: string; shortcut: string; icon: typeof Film }[] = [
  { type: 'scene_heading', label: 'Scene Heading', shortcut: '⌘1', icon: Film },
  { type: 'action', label: 'Action', shortcut: '⌘2', icon: Type },
  { type: 'character', label: 'Character', shortcut: '⌘3', icon: Film },
  { type: 'dialogue', label: 'Dialogue', shortcut: '⌘4', icon: Type },
  { type: 'parenthetical', label: 'Parenthetical', shortcut: '⌘5', icon: Type },
  { type: 'transition', label: 'Transition', shortcut: '⌘6', icon: Film },
  { type: 'shot', label: 'Shot', shortcut: '⌘7', icon: Film },
  { type: 'note', label: 'Note', shortcut: '⌘8', icon: Type },
];

const ELEMENT_STYLES: Record<ScreenplayElementType, { className: string; placeholder: string }> = {
  scene_heading: { className: 'font-mono text-[13px] uppercase', placeholder: 'INT. LOCATION - DAY' },
  action: { className: 'text-[13px] leading-relaxed', placeholder: 'Describe visible action...' },
  character: { className: 'font-semibold text-[13px] uppercase', placeholder: 'CHARACTER NAME' },
  dialogue: { className: 'text-[13px] leading-relaxed', placeholder: 'Dialogue text...' },
  parenthetical: { className: 'text-[13px] italic text-zinc-300', placeholder: '(beat)' },
  transition: { className: 'font-mono text-[13px] uppercase text-right pr-8', placeholder: 'CUT TO:' },
  shot: { className: 'font-mono text-[12px] text-amber-300', placeholder: 'CLOSE UP - Details' },
  note: { className: 'text-[12px] italic text-zinc-500 bg-zinc-900/50', placeholder: 'Director note...' },
};

const uid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 8)}`;
const nowIso = () => new Date().toISOString();

function createEmptyScreenplay(projectId: string, title: string): ScreenplayDocument {
  return {
    id: uid('scr'),
    projectId,
    title,
    draftStatus: 'concept_draft',
    elements: [
      { id: uid('el'), type: 'scene_heading', content: 'INT. OPENING LOCATION - DAY', order: 0, provenance: 'user_provided', createdAt: nowIso(), updatedAt: nowIso() },
      { id: uid('el'), type: 'action', content: 'Write your opening action here...', order: 1, provenance: 'user_provided', createdAt: nowIso(), updatedAt: nowIso() },
    ],
    sceneMap: {},
    locked: false,
    version: 1,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
}

function parseScriptToElements(text: string): ScreenplayElement[] {
  const lines = text.split('\n');
  const elements: ScreenplayElement[] = [];
  let order = 0;
  let currentScene = 1;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    let type: ScreenplayElementType = 'action';
    let metadata: ScreenplayElement['metadata'] = {};

    if (/^(INT\.|EXT\.|INT\/EXT\.)/i.test(trimmed)) {
      type = 'scene_heading';
      const match = trimmed.match(/^(INT\.|EXT\.|INT\/EXT\.)\s+(.+?)\s*-\s*(.+)$/i);
      if (match) {
        metadata = { sceneNumber: currentScene++, location: match[2].trim(), timeOfDay: match[3].trim() };
      }
    } else if (/^[A-Z][A-Z\s]+$/.test(trimmed) && trimmed.length < 40 && !trimmed.includes(' ')) {
      type = 'character';
      metadata = { characterName: trimmed };
    } else if (/^\(.+\)$/.test(trimmed)) {
      type = 'parenthetical';
    } else if (/^(CUT TO:|FADE TO:|DISSOLVE TO:|SMASH CUT TO:|MATCH CUT TO:)/i.test(trimmed)) {
      type = 'transition';
    } else if (/^(CLOSE UP|WIDE|MEDIUM|POV|INSERT|ESTABLISHING)/i.test(trimmed)) {
      type = 'shot';
    } else {
      type = 'action';
    }

    elements.push({
      id: uid('el'),
      type,
      content: trimmed,
      metadata,
      order: order++,
      provenance: 'user_provided',
      createdAt: nowIso(),
      updatedAt: nowIso(),
    });
  }

  return elements.length > 0 ? elements : [
    { id: uid('el'), type: 'scene_heading', content: 'INT. LOCATION - DAY', order: 0, provenance: 'user_provided', createdAt: nowIso(), updatedAt: nowIso() },
    { id: uid('el'), type: 'action', content: 'Scene action...', order: 1, provenance: 'user_provided', createdAt: nowIso(), updatedAt: nowIso() },
  ];
}

function elementsToScript(elements: ScreenplayElement[]): string {
  return elements.map((el) => {
    switch (el.type) {
      case 'scene_heading':
        return el.content;
      case 'character':
        return el.content;
      case 'dialogue':
        return el.content;
      case 'parenthetical':
        return `  ${el.content}`;
      case 'transition':
        return `  ${el.content}`;
      case 'shot':
        return `[${el.content}]`;
      case 'note':
        return `// ${el.content}`;
      default:
        return el.content;
    }
  }).join('\n\n');
}

function computeSceneMap(elements: ScreenplayElement[]): ScreenplayDocument['sceneMap'] {
  const map: ScreenplayDocument['sceneMap'] = {};
  let currentScene = 0;
  let sceneStartIdx = 0;

  elements.forEach((el, idx) => {
    if (el.type === 'scene_heading') {
      if (currentScene > 0) {
        map[`scene_${currentScene}`] = { elementIds: elements.slice(sceneStartIdx, idx).map((e) => e.id) };
      }
      currentScene++;
      sceneStartIdx = idx;
    }
  });
  if (currentScene > 0) {
    map[`scene_${currentScene}`] = { elementIds: elements.slice(sceneStartIdx).map((e) => e.id) };
  }
  return map;
}

export function ScreenplayEditor({
  onNotify,
  readOnly = false,
}: { onNotify: (msg: string) => void; readOnly?: boolean }) {
  const {
    project,
    engineSettings,
    activeScreenplayId,
    screenplayDocuments,
    updateProjectMeta,
    addGenerationTask,
    updateGenerationTask,
  } = useStudioStore();

  const screenplay = useMemo(
    () => screenplayDocuments?.find((s) => s.id === activeScreenplayId) ?? screenplayDocuments?.[0],
    [screenplayDocuments, activeScreenplayId]
  );

  const [elements, setElements] = useState<ScreenplayElement[]>(() =>
    screenplay?.elements ?? parseScriptToElements(project.storyScript || '')
  );
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [showToolbar, setShowToolbar] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [generatingType, setGeneratingType] = useState<'script' | 'expand' | 'shorten' | null>(null);
  const [searchText, setSearchText] = useState('');
  const [filterType, setFilterType] = useState<ScreenplayElementType | 'all'>('all');
  const textareaRefs = useRef<Record<string, HTMLTextAreaElement>>({});

  // Sync elements when screenplay changes
  useEffect(() => {
    if (screenplay) {
      setElements(screenplay.elements);
    }
  }, [screenplay]);

  // Debounced save to project.storyScript for backward compatibility
  const saveDebounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const saveToProject = useCallback(() => {
    if (saveDebounceRef.current) clearTimeout(saveDebounceRef.current);
    saveDebounceRef.current = setTimeout(() => {
      const scriptText = elementsToScript(elements);
      updateProjectMeta({ storyScript: scriptText });
      if (screenplay) {
        updateProjectMeta({
          screenplayDocuments: project.screenplayDocuments?.map((s) =>
            s.id === screenplay.id ? { ...s, elements, sceneMap: computeSceneMap(elements), updatedAt: nowIso() } : s
          ),
        });
      }
    }, 300);
  }, [elements, screenplay, project.screenplayDocuments, updateProjectMeta]);

  useEffect(() => {
    saveToProject();
  }, [elements, saveToProject]);

  const handleElementChange = (id: string, content: string) => {
    setElements((prev) =>
      prev.map((el) => (el.id === id ? { ...el, content, updatedAt: nowIso() } : el))
    );
  };

  const handleElementTypeChange = (id: string, newType: ScreenplayElementType) => {
    setElements((prev) =>
      prev.map((el) => (el.id === id ? { ...el, type: newType, updatedAt: nowIso() } : el))
    );
  };

  const insertElement = (afterId: string | null, type: ScreenplayElementType) => {
    const insertIndex = afterId
      ? elements.findIndex((el) => el.id === afterId) + 1
      : elements.length;
    const newEl: ScreenplayElement = {
      id: uid('el'),
      type,
      content: '',
      order: insertIndex,
      provenance: 'user_provided',
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    const reordered = [...elements.slice(0, insertIndex), newEl, ...elements.slice(insertIndex)].map((el, i) => ({
      ...el,
      order: i,
    }));
    setElements(reordered);
    setFocusedId(newEl.id);
  };

  const deleteElement = (id: string) => {
    if (elements.length <= 1) return;
    setElements((prev) => prev.filter((el) => el.id !== id).map((el, i) => ({ ...el, order: i })));
  };

  const moveElement = (id: string, direction: 'up' | 'down') => {
    const idx = elements.findIndex((el) => el.id === id);
    if (direction === 'up' && idx > 0) {
      const next = [...elements];
      [next[idx], next[idx - 1]] = [next[idx - 1], next[idx]];
      setElements(next.map((el, i) => ({ ...el, order: i })));
    } else if (direction === 'down' && idx < elements.length - 1) {
      const next = [...elements];
      [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
      setElements(next.map((el, i) => ({ ...el, order: i })));
    }
  };

  const duplicateElement = (id: string) => {
    const idx = elements.findIndex((el) => el.id === id);
    const el = elements[idx];
    const newEl: ScreenplayElement = { ...el, id: uid('el'), order: idx + 1, createdAt: nowIso(), updatedAt: nowIso() };
    const next = [...elements.slice(0, idx + 1), newEl, ...elements.slice(idx + 1)].map((e, i) => ({ ...e, order: i }));
    setElements(next);
  };

  const generateScript = async (mode: 'script' | 'expand' | 'shorten') => {
    if (generating) return;
    setGenerating(true);
    setGeneratingType(mode);

    const baseText = elementsToScript(elements);
    const taskId = addGenerationTask({
      workspace: 'brainstorm',
      label: `AI ${mode === 'script' ? 'Generate Script' : mode === 'expand' ? 'Expand' : 'Shorten'}`,
      status: 'processing',
      model: engineSettings.ollamaModel || 'AI Director',
      promptSnapshot: baseText.slice(0, 120),
    });

    try {
      let prompt = '';
      if (mode === 'script') {
        prompt = `Write a complete, properly formatted screenplay for a ${project.creativeBrief?.targetDurationSec || 60}s ${project.genre} film.\nLogline: ${project.logline}\nTone: ${project.creativeBrief?.toneTags?.join(', ') || 'Cinematic'}\nStructure: ${project.creativeBrief?.narrativeStructure || 'three-act'}\n\nCurrent story:\n${project.ideaNotes}\n\nOutput ONLY the screenplay with proper scene headings (INT./EXT.), action, character names, dialogue, and parentheticals.`;
      } else if (mode === 'expand') {
        prompt = `Expand and enrich this screenplay for a ${project.genre} project. Add visual detail, subtext, and pacing while preserving all story beats:\n\n${baseText}`;
      } else {
        prompt = `Tighten and shorten this screenplay into a sharper version without losing core dramatic beats:\n\n${baseText}`;
      }

      const res = await runStudioAgent({
        agentId: 'screenplay-writer',
        skill: mode === 'script' ? 'screenplay-writing' : 'expand-shorten',
        prompt,
        systemOverride: 'You are the Screenplay Writer Agent. Output ONLY clean, formatted screenplay text.',
        settings: engineSettings,
      });

      const newElements = parseScriptToElements(res.text);
      setElements(newElements);
      updateGenerationTask(taskId, { status: 'completed' });
      onNotify(`${mode === 'script' ? 'Script generated' : mode === 'expand' ? 'Expanded' : 'Shortened'} (prior version in history).`);
    } catch (err) {
      updateGenerationTask(taskId, { status: 'failed', error: err instanceof Error ? err.message : 'Failed' });
      onNotify('Generation failed. Check AI settings.');
    } finally {
      setGenerating(false);
      setGeneratingType(null);
    }
  };

  const lockScript = () => {
    if (!screenplay) return;
    const revision: ScriptRevision = {
      id: uid('rev'),
      screenplayId: screenplay.id,
      version: screenplay.version,
      label: `Revision ${screenplay.version}`,
      color: project.scriptRevisionColor || 'White',
      elementsSnapshot: elements,
      changeSummary: 'Locked for production',
      author: 'user',
      createdAt: nowIso(),
    };
    updateProjectMeta({
      scriptLocked: true,
      screenplayDocuments: project.screenplayDocuments?.map((s) =>
        s.id === screenplay.id ? { ...s, locked: true, lockedAt: nowIso(), version: s.version + 1 } : s
      ),
      scriptRevisions: [...(project.scriptRevisions ?? []), revision],
    });
    onNotify('Script locked as immutable production draft.');
  };

  const unlockScript = () => {
    if (!screenplay) return;
    updateProjectMeta({
      scriptLocked: false,
      screenplayDocuments: project.screenplayDocuments?.map((s) =>
        s.id === screenplay.id ? { ...s, locked: false, version: s.version + 1 } : s
      ),
    });
    onNotify('Branched new editable revision draft.');
  };

  const exportScript = (format: 'fountain' | 'txt' | 'json') => {
    let content = '';
    const filename = `${project.title.replace(/\s+/g, '_')}_script.${format === 'json' ? 'json' : 'txt'}`;

    if (format === 'fountain') {
      content = elements.map((el) => {
        switch (el.type) {
          case 'scene_heading':
            return `.${el.content}`;
          case 'character':
            return `@${el.content}`;
          case 'dialogue':
            return el.content;
          case 'parenthetical':
            return `(${el.content.replace(/^\(|\)$/g, '')})`;
          case 'transition':
            return `> ${el.content}`;
          case 'shot':
            return `[[${el.content}]]`;
          case 'note':
            return `/* ${el.content} */`;
          default:
            return el.content;
        }
      }).join('\n\n');
    } else if (format === 'json') {
      content = JSON.stringify({ title: project.title, elements }, null, 2);
    } else {
      content = elementsToScript(elements);
    }

    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Exported ${format.toUpperCase()}.`);
  };

  const filteredElements = useMemo(() => {
    return elements.filter((el) => {
      if (filterType !== 'all' && el.type !== filterType) return false;
      if (!searchText) return true;
      return el.content.toLowerCase().includes(searchText.toLowerCase());
    });
  }, [elements, filterType, searchText]);

  const sceneHeadings = elements.filter((el) => el.type === 'scene_heading');

  return (
    <div className="flex flex-col h-full bg-[#101012] text-zinc-100">
      {/* Toolbar */}
      <div className="p-3 border-b border-[#303036] bg-[#151518] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[14px] font-semibold">Screenplay Editor</h2>
          <span className="px-2 py-0.5 rounded text-[10px] font-mono border bg-[#09090B] text-zinc-400">
            {elements.length} elements · {sceneHeadings.length} scenes
          </span>
          {screenplay?.locked && (
            <span className="px-2 py-0.5 rounded text-[10px] font-mono border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 flex items-center gap-1">
              <Lock className="w-3 h-3" />
              Locked v{screenplay.version}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => exportScript('fountain')}
            className="h-8 px-3 rounded bg-[#09090B] border border-white/10 text-[11px] hover:bg-white/05 flex items-center gap-1.5"
            title="Export Fountain (.fountain)"
          >
            <Download className="w-3.5 h-3.5" /> Fountain
          </button>
          <button
            onClick={() => exportScript('txt')}
            className="h-8 px-3 rounded bg-[#09090B] border border-white/10 text-[11px] hover:bg-white/05 flex items-center gap-1.5"
            title="Export Plain Text"
          >
            <FileText className="w-3.5 h-3.5" /> Text
          </button>
          <button
            onClick={() => exportScript('json')}
            className="h-8 px-3 rounded bg-[#09090B] border border-white/10 text-[11px] hover:bg-white/05 flex items-center gap-1.5"
            title="Export JSON"
          >
            <Film className="w-3.5 h-3.5" /> JSON
          </button>

          {screenplay && !screenplay.locked && (
            <button
              onClick={() => {
                updateProjectMeta({
                  screenplayDocuments: project.screenplayDocuments?.map((s) =>
                    s.id === screenplay.id ? { ...s, updatedAt: nowIso() } : s
                  ),
                });
                // Save revision via store action
                const revision: ScriptRevision = {
                  id: uid('rev'),
                  screenplayId: screenplay.id,
                  version: screenplay.version,
                  label: `Revision ${screenplay.version} - ${new Date().toLocaleTimeString()}`,
                  color: project.scriptRevisionColor || 'White',
                  elementsSnapshot: elements,
                  changeSummary: 'Manual save',
                  author: 'user',
                  createdAt: nowIso(),
                };
                updateProjectMeta({
                  scriptRevisions: [revision, ...(project.scriptRevisions ?? [])].slice(0, 50),
                  screenplayDocuments: project.screenplayDocuments?.map((s) =>
                    s.id === screenplay.id ? { ...s, version: s.version + 1, updatedAt: nowIso() } : s
                  ),
                });
                onNotify('Saved screenplay revision.');
              }}
              className="h-8 px-3 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-[11px] font-medium text-emerald-200 flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" /> Save Revision
            </button>
          )}

          {!screenplay?.locked && (
            <>
              <button
                onClick={() => generateScript('script')}
                disabled={generating}
                className="h-8 px-3 rounded bg-[#F04B5B] hover:bg-[#DC2626] text-[11px] font-medium text-white flex items-center gap-1.5 disabled:opacity-45"
              >
                {generatingType === 'script' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                Generate Script
              </button>
              <button
                onClick={() => generateScript('expand')}
                disabled={generating}
                className="h-8 px-2.5 rounded bg-[#09090B] border border-white/10 text-[11px] hover:bg-white/05 flex items-center gap-1.5 disabled:opacity-45"
              >
                {generatingType === 'expand' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowUp className="w-3.5 h-3.5" />}
                Expand
              </button>
              <button
                onClick={() => generateScript('shorten')}
                disabled={generating}
                className="h-8 px-2.5 rounded bg-[#09090B] border border-white/10 text-[11px] hover:bg-white/05 flex items-center gap-1.5 disabled:opacity-45"
              >
                {generatingType === 'shorten' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowDown className="w-3.5 h-3.5" />}
                Shorten
              </button>
            </>
          )}

          {screenplay?.locked ? (
            <button
              onClick={unlockScript}
              className="h-8 px-3 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-[11px] font-medium text-amber-200 flex items-center gap-1.5"
            >
              <Unlock className="w-3.5 h-3.5" /> Branch New Draft
            </button>
          ) : (
            <button
              onClick={lockScript}
              className="h-8 px-3 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-[11px] font-medium text-emerald-200 flex items-center gap-1.5"
            >
              <Lock className="w-3.5 h-3.5" /> Lock Script
            </button>
          )}
        </div>
      </div>

      {/* Search/Filter Bar */}
      <div className="p-2 border-b border-[#303036] bg-[#151518] flex flex-wrap items-center gap-2 shrink-0">
        <div className="relative flex-1 min-w-[200px] max-w-[300px]">
          <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2 top-1/2 -translate-y-1/2" />
          <input
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search elements..."
            className="w-full h-8 pl-8 pr-3 rounded bg-[#09090B] border border-white/10 text-[12px] focus:outline-none focus:border-[#F04B5B]"
          />
        </div>
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value as ScreenplayElementType | 'all')}
          className="h-8 px-2.5 rounded bg-[#09090B] border border-white/10 text-[11px] focus:outline-none focus:border-[#F04B5B]"
        >
          <option value="all">All Types</option>
          {SCREENPLAY_ELEMENT_TYPES.map((t) => (
            <option key={t.type} value={t.type}>{t.label}</option>
          ))}
        </select>
        <button
          onClick={() => setShowToolbar((v) => !v)}
          className={`h-8 px-2.5 rounded border text-[11px] flex items-center gap-1 ${showToolbar ? 'bg-[#F04B5B]/20 border-[#F04B5B]/50 text-white' : 'bg-[#09090B] border-white/10 text-zinc-400 hover:text-white'}`}
        >
          <Type className="w-3.5 h-3.5" /> Toolbar
        </button>
      </div>

      {/* Element Toolbar */}
      {showToolbar && (
        <div className="p-2 border-b border-[#303036] bg-[#151518] flex flex-wrap items-center gap-1 shrink-0 overflow-x-auto">
          {SCREENPLAY_ELEMENT_TYPES.map((t) => (
            <button
              key={t.type}
              onClick={() => insertElement(focusedId, t.type)}
              disabled={screenplay?.locked}
              className={`h-7 px-2.5 rounded text-[10px] font-medium border flex items-center gap-1.5 whitespace-nowrap transition-colors ${screenplay?.locked ? 'opacity-50 cursor-not-allowed' : 'bg-[#09090B] border-white/10 text-zinc-300 hover:bg-white/05 hover:border-white/20'}`}
              title={`${t.label} (${t.shortcut})`}
            >
              <t.icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Script Canvas */}
      <div className="flex-1 overflow-y-auto p-4 lg:p-6">
        <div className="max-w-3xl mx-auto space-y-2">
          {filteredElements.length === 0 ? (
            <div className="p-12 text-center text-zinc-500">
              <Film className="w-12 h-12 mx-auto mb-4 text-zinc-700" />
              <p className="text-[14px]">No elements match your filter</p>
            </div>
          ) : (
            filteredElements.map((el, idx) => (
              <ScreenplayElementRow
                key={el.id}
                element={el}
                index={idx}
                isFocused={focusedId === el.id}
                onFocus={() => setFocusedId(el.id)}
                onBlur={() => setFocusedId(null)}
                onChange={(content) => handleElementChange(el.id, content)}
                onTypeChange={(type) => handleElementTypeChange(el.id, type)}
                onInsertAfter={(type) => insertElement(el.id, type)}
                onDelete={() => deleteElement(el.id)}
                onMove={(dir) => moveElement(el.id, dir)}
                onDuplicate={() => duplicateElement(el.id)}
                readOnly={Boolean(readOnly || screenplay?.locked)}
              />
            ))
          )}

          {/* Empty state helper */}
          {!screenplay?.locked && (
            <button
              onClick={() => insertElement(null, 'action')}
              className="w-full mt-8 py-4 rounded-xl border-2 border-dashed border-white/10 hover:border-[#F04B5B]/50 bg-white/[0.02] text-zinc-500 hover:text-zinc-200 transition-colors"
            >
              + Add Element
            </button>
          )}
        </div>
      </div>

      {/* Scene Navigator Sidebar (collapsed on mobile) */}
      <aside className="hidden lg:block w-64 border-l border-[#303036] bg-[#151518] p-3 overflow-y-auto">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-3 px-2">Scene Navigator</h3>
        {sceneHeadings.length === 0 ? (
          <p className="text-[12px] text-zinc-500 px-2">No scenes yet</p>
        ) : (
          <ul className="space-y-1">
            {sceneHeadings.map((sh, i) => (
              <li key={sh.id}>
                <button
                  onClick={() => {
                    const textarea = textareaRefs.current[sh.id];
                    textarea?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    textarea?.focus();
                  }}
                  className="w-full text-left p-2 rounded bg-white/[0.03] hover:bg-white/05 text-[11px] text-zinc-300 border border-transparent hover:border-white/10 flex items-center justify-between"
                >
                  <span className="truncate font-mono">SCN-{String(i + 1).padStart(2, '0')}</span>
                  <span className="text-[10px] text-zinc-500 ml-2 truncate max-w-[200px]">{sh.content.replace(/^(INT\.|EXT\.|INT\/EXT\.)\s+/i, '')}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}

function ScreenplayElementRow({
  element,
  index,
  isFocused,
  onFocus,
  onBlur,
  onChange,
  onTypeChange,
  onInsertAfter,
  onDelete,
  onMove,
  onDuplicate,
  readOnly,
}: {
  element: ScreenplayElement;
  index: number;
  isFocused: boolean;
  onFocus: () => void;
  onBlur: () => void;
  onChange: (content: string) => void;
  onTypeChange: (type: ScreenplayElementType) => void;
  onInsertAfter: (type: ScreenplayElementType) => void;
  onDelete: () => void;
  onMove: (dir: 'up' | 'down') => void;
  onDuplicate: () => void;
  readOnly: boolean;
}) {
  const style = ELEMENT_STYLES[element.type];
  const ref = useRef<HTMLTextAreaElement>(null);
  const [showMenu, setShowMenu] = useState(false);
  const [showTypePicker, setShowTypePicker] = useState(false);

  // Register ref
  useEffect(() => {
    if (ref.current) {
      // biome-ignore lint/suspicious/noExplicitAny: needed for ref assignment
      (window as any).__screenplayRefs = (window as any).__screenplayRefs || {};
      (window as any).__screenplayRefs[element.id] = ref.current;
    }
    return () => {
      if ((window as any).__screenplayRefs) delete (window as any).__screenplayRefs[element.id];
    };
  }, [element.id]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onInsertAfter(element.type === 'dialogue' ? 'character' : 'action');
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const types = SCREENPLAY_ELEMENT_TYPES.map((t) => t.type);
      const currentIdx = types.indexOf(element.type);
      const nextType = types[(currentIdx + 1) % types.length];
      onTypeChange(nextType);
    }
  };

  const provenanceBadge = (
    <span className="text-[8px] px-1.5 py-0.5 rounded font-mono border border-white/10 bg-white/05 text-zinc-500 shrink-0">
      {element.provenance.replace('_', ' ')}
    </span>
  );

  return (
    <div
      className={`group relative flex gap-2 transition-colors ${isFocused ? 'bg-white/[0.03]' : ''}`}
      onMouseEnter={onFocus}
      onMouseLeave={onBlur}
    >
      {/* Line Number + Drag Handle */}
      <div className="w-10 shrink-0 flex flex-col items-center justify-start gap-1 pt-1">
        <span className="text-[10px] font-mono text-zinc-600 group-hover:text-zinc-400">{index + 1}</span>
        <div className="w-6 h-6 flex items-center justify-center text-zinc-700 group-hover:text-zinc-400 cursor-grab active:cursor-grabbing" title="Drag to reorder">
          <Scissors className="w-3 h-3" />
        </div>
      </div>

      {/* Type Selector */}
      <div className="relative shrink-0">
        <select
          value={element.type}
          onChange={(e) => onTypeChange(e.target.value as ScreenplayElementType)}
          disabled={readOnly}
          className="h-9 w-28 px-2 rounded bg-[#09090B] border border-white/10 text-[10px] font-medium text-zinc-300 focus:outline-none focus:border-[#F04B5B] disabled:opacity-50 cursor-pointer"
        >
          {SCREENPLAY_ELEMENT_TYPES.map((t) => (
            <option key={t.type} value={t.type}>{t.label}</option>
          ))}
        </select>
      </div>

      {/* Content Editor */}
      <div className="flex-1 min-w-0">
        <textarea
          ref={ref}
          value={element.content}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={onFocus}
          onBlur={onBlur}
          readOnly={readOnly}
          placeholder={style.placeholder}
          rows={1}
          className={`w-full min-h-[28px] px-3 py-1.5 rounded ${style.className} bg-[#09090B] border border-transparent focus:border-[#F04B5B] focus:outline-none resize-none transition-colors ${readOnly ? 'opacity-70 cursor-not-allowed' : 'hover:border-white/10'} ${isFocused ? 'border-[#F04B5B]/50 shadow-[0_0_0_1px_rgba(240,75,91,0.3)]' : ''}`}
          style={{ minHeight: '28px' }}
        />
      </div>

      {/* Metadata badges */}
      <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
        {element.metadata?.sceneNumber && (
          <span className="text-[9px] px-1.5 py-0.5 rounded bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 font-mono">
            SCN {element.metadata.sceneNumber}
          </span>
        )}
        {element.metadata?.characterName && (
          <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/20 text-amber-300 font-mono">
            {element.metadata.characterName}
          </span>
        )}
        {element.metadata?.isVO && (
          <span className="text-[9px] px-1.5 py-0.5 rounded bg-violet-500/10 border border-violet-500/20 text-violet-300 font-mono">V.O.</span>
        )}
        {element.metadata?.isOS && (
          <span className="text-[9px] px-1.5 py-0.5 rounded bg-violet-500/10 border border-violet-500/20 text-violet-300 font-mono">O.S.</span>
        )}
        {provenanceBadge}
      </div>

      {/* Actions Menu */}
      <div className="relative">
        <button
          onClick={() => setShowMenu(!showMenu)}
          className="p-1.5 rounded text-zinc-500 hover:text-white hover:bg-white/05"
        >
          <MoreHorizontal className="w-4 h-4" />
        </button>
        {showMenu && (
          <div className="absolute right-0 top-full mt-1 w-40 p-1 rounded-lg bg-[#1C1C20] border border-[#303036] shadow-xl z-10">
            <button onClick={() => onInsertAfter('action')} className="w-full px-2 py-1.5 text-left text-[11px] hover:bg-white/05 rounded">+ Action Below</button>
            <button onClick={() => onInsertAfter('dialogue')} className="w-full px-2 py-1.5 text-left text-[11px] hover:bg-white/05 rounded">+ Dialogue Below</button>
            <button onClick={() => onInsertAfter('scene_heading')} className="w-full px-2 py-1.5 text-left text-[11px] hover:bg-white/05 rounded">+ Scene Heading Below</button>
            <hr className="my-1 border-white/10" />
            <button onClick={onDuplicate} className="w-full px-2 py-1.5 text-left text-[11px] hover:bg-white/05 rounded flex items-center gap-1.5">
              <Copy className="w-3.5 h-3.5" /> Duplicate
            </button>
            <button onClick={() => onMove('up')} className="w-full px-2 py-1.5 text-left text-[11px] hover:bg-white/05 rounded flex items-center gap-1.5">
              <ArrowUp className="w-3.5 h-3.5" /> Move Up
            </button>
            <button onClick={() => onMove('down')} className="w-full px-2 py-1.5 text-left text-[11px] hover:bg-white/05 rounded flex items-center gap-1.5">
              <ArrowDown className="w-3.5 h-3.5" /> Move Down
            </button>
            <hr className="my-1 border-white/10" />
            <button onClick={onDelete} className="w-full px-2 py-1.5 text-left text-[11px] hover:bg-white/05 rounded text-rose-400 flex items-center gap-1.5">
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export { parseScriptToElements, elementsToScript, createEmptyScreenplay };