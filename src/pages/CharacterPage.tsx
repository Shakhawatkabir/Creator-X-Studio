import { useState } from 'react';
import {
  Check,
  Dices,
  Download,
  Grid2x2,
  Link2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  ZoomIn,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { generateAIImage, upscaleImageLocal } from '../services/aiEngine';
import { exportCharacterBibleJson } from '../utils/exporters';
import { ResizeHandle } from '../components/ui/ResizeHandle';

export function CharacterPage() {
  const {
    project,
    selectedCharacterId,
    setSelectedCharacterId,
    addCharacter,
    updateCharacter,
    deleteCharacter,
    updateScene,
    engineSettings,
  } = useStudioStore();
  const [leftWidth, setLeftWidth] = useState(265);
  const [generating, setGenerating] = useState(false);
  const [turnaroundLoading, setTurnaroundLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const activeChar =
    project.characters.find((c) => c.id === selectedCharacterId) ?? project.characters[0];

  const handleGeneratePortrait = async () => {
    if (!activeChar) return;
    setGenerating(true);
    setNotice('Generating consistent character portrait...');
    try {
      const prompt =
        activeChar.visualPrompt ||
        `Cinematic character sheet portrait of ${activeChar.name}, ${activeChar.appearance}, wearing ${activeChar.outfit}`;
      const url = await generateAIImage(
        prompt,
        { width: 768, height: 1024, seed: activeChar.seed },
        engineSettings
      );
      updateCharacter(activeChar.id, { referenceImageUrl: url });
      setNotice('Portrait updated!');
    } finally {
      setGenerating(false);
    }
  };

  const handleUploadPortrait = (file?: File) => {
    if (!activeChar || !file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateCharacter(activeChar.id, { referenceImageUrl: reader.result });
        setNotice('Uploaded custom character reference!');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUpscaylPortrait = async () => {
    if (!activeChar?.referenceImageUrl) return;
    setNotice('Running Local Upscayl-NCNN 4x...');
    try {
      const res = await upscaleImageLocal(activeChar.referenceImageUrl, engineSettings);
      updateCharacter(activeChar.id, { upscaledImageUrl: res.upscaledUrl });
      setNotice(`Upscaled via ${res.engine}!`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Start local bridge + Upscayl binary.');
    }
  };

  const handleGenerateTurnaround = async () => {
    if (!activeChar || turnaroundLoading) return;
    setTurnaroundLoading(true);
    setNotice(`Generating 4-angle consistency turnaround sheet (Seed #${activeChar.seed})...`);
    try {
      const base =
        activeChar.visualPrompt ||
        `${activeChar.name}, ${activeChar.appearance}, wearing ${activeChar.outfit}`;
      const angles: { key: 'front' | 'side' | 'threeQuarter' | 'expressions'; prompt: string; offset: number }[] = [
        {
          key: 'front',
          prompt: `Character design sheet FRONT VIEW symmetrical studio portrait, ${base}, neutral studio lighting, clean background`,
          offset: 0,
        },
        {
          key: 'side',
          prompt: `Character design sheet SIDE PROFILE VIEW, ${base}, exact same face and outfit, studio reference sheet`,
          offset: 1,
        },
        {
          key: 'threeQuarter',
          prompt: `Character design sheet 3/4 THREE-QUARTER HERO ANGLE, ${base}, cinematic film lighting, consistent identity`,
          offset: 2,
        },
        {
          key: 'expressions',
          prompt: `Character facial expression sheet (happy, angry, focused, surprised), ${base}, consistent face and hairstyle, concept art grid`,
          offset: 3,
        },
      ];

      const results = await Promise.all(
        angles.map(async (a) => [
          a.key,
          await generateAIImage(a.prompt, { width: 768, height: 768, seed: activeChar.seed + a.offset }, engineSettings),
        ] as const)
      );

      const turnaround = Object.fromEntries(results) as NonNullable<typeof activeChar.turnaround>;
      updateCharacter(activeChar.id, {
        turnaround,
        referenceImageUrl: activeChar.referenceImageUrl || turnaround.front,
      });
      setNotice('4-Angle Turnaround Sheet locked for cross-scene consistency!');
    } finally {
      setTurnaroundLoading(false);
    }
  };

  const toggleSceneLink = (sceneId: string) => {
    if (!activeChar) return;
    const sc = project.scenes.find((s) => s.id === sceneId);
    if (!sc) return;
    const has = sc.characterIds.includes(activeChar.id);
    updateScene(sceneId, {
      characterIds: has
        ? sc.characterIds.filter((id) => id !== activeChar.id)
        : [...sc.characterIds, activeChar.id],
    });
  };

  return (
    <div className="h-full flex flex-col bg-[#0f1014] overflow-hidden select-none">
      {/* Unified Sub-Header */}
      <div className="min-h-9 resolve-subbar px-3 py-1 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-zinc-200">3. Character Bible & Consistency Lock</span>
          {notice && <span className="text-cyan-300 text-[10px]">{notice}</span>}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button onClick={() => exportCharacterBibleJson(project)} className="btn-studio btn-secondary btn-pill px-3 py-1 text-[11px]">
            <Download className="w-3 h-3" /> Export Bible (.json)
          </button>
          <button onClick={() => addCharacter()} className="btn-studio btn-primary btn-pill px-3 py-1 text-[11px]">
            <Plus className="w-3.5 h-3.5" /> New Character
          </button>
        </div>
      </div>

      {/* Resizable Split Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <aside
          style={{ width: `${leftWidth}px` }}
          className="shrink-0 bg-[#16171c] flex flex-col overflow-hidden min-w-[200px]"
        >
          <div className="resolve-panel-header px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
            Cast Roster ({project.characters.length})
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {project.characters.map((char) => (
              <button
                key={char.id}
                onClick={() => setSelectedCharacterId(char.id)}
                className={`w-full text-left p-2 rounded-lg border transition-all cursor-pointer flex items-center gap-2.5 ${
                  activeChar?.id === char.id
                    ? 'bg-[#242733] border-[#e5484d] text-white'
                    : 'bg-[#121318] border-[#282b36] text-zinc-300 hover:border-zinc-500'
                }`}
              >
                <div className="w-9 h-9 rounded-md bg-[#0b0c10] border border-[#2a2e3a] overflow-hidden shrink-0 flex items-center justify-center text-[10px] font-bold text-zinc-500">
                  {char.referenceImageUrl ? (
                    <img src={char.upscaledImageUrl || char.referenceImageUrl} alt={char.name} className="w-full h-full object-cover" />
                  ) : (
                    char.name.slice(0, 2).toUpperCase()
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold truncate">{char.name}</div>
                  <div className="text-[10px] text-zinc-500 truncate">{char.role}</div>
                </div>
                <span className="text-[9px] font-mono text-zinc-500">#{char.seed}</span>
              </button>
            ))}
          </div>
        </aside>

        <ResizeHandle
          direction="horizontal"
          onDelta={(dx) => setLeftWidth((w) => Math.max(200, Math.min(440, w + dx)))}
          onReset={() => setLeftWidth(265)}
        />

        <section className="flex-1 bg-[#121317] flex flex-col min-w-[280px] overflow-hidden">
          <div className="resolve-panel-header px-3.5 py-1.5 flex items-center justify-between text-[11px]">
            <span className="font-semibold text-zinc-200">
              {activeChar ? `Character Sheet — ${activeChar.name}` : 'Select a Character'}
            </span>
            {activeChar && (
              <button onClick={() => deleteCharacter(activeChar.id)} className="btn-studio btn-ghost px-2 py-0.5 text-[11px] hover:!text-rose-400">
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            {activeChar ? (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                <div className="xl:col-span-7 space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <label className="space-y-1">
                      <span className="text-[10px] text-zinc-400">Name</span>
                      <input value={activeChar.name} onChange={(e) => updateCharacter(activeChar.id, { name: e.target.value })} className="w-full studio-input rounded-md px-2.5 py-1.5 text-zinc-100" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] text-zinc-400">Role</span>
                      <input value={activeChar.role} onChange={(e) => updateCharacter(activeChar.id, { role: e.target.value })} className="w-full studio-input rounded-md px-2.5 py-1.5 text-zinc-100" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] text-zinc-400 flex items-center justify-between">
                        <span>Seed Lock</span>
                        <button
                          onClick={() => updateCharacter(activeChar.id, { seed: Math.floor(Math.random() * 899999) + 100000 })}
                          className="text-cyan-400 hover:text-cyan-300 cursor-pointer"
                          title="Randomize Seed"
                        >
                          <Dices className="w-3 h-3" />
                        </button>
                      </span>
                      <input type="number" value={activeChar.seed} onChange={(e) => updateCharacter(activeChar.id, { seed: Number(e.target.value) })} className="w-full studio-input rounded-md px-2.5 py-1.5 font-mono text-zinc-100" />
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[10px] text-zinc-400">Appearance & Facial Features</span>
                    <textarea rows={2} value={activeChar.appearance} onChange={(e) => updateCharacter(activeChar.id, { appearance: e.target.value })} className="w-full studio-input rounded-md p-2.5 text-zinc-100 resize-none" />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[10px] text-zinc-400">Outfit & Signature Props</span>
                    <textarea rows={2} value={activeChar.outfit} onChange={(e) => updateCharacter(activeChar.id, { outfit: e.target.value })} className="w-full studio-input rounded-md p-2.5 text-zinc-100 resize-none" />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[10px] text-zinc-400">Master Reference Prompt</span>
                    <textarea rows={3} value={activeChar.visualPrompt} onChange={(e) => updateCharacter(activeChar.id, { visualPrompt: e.target.value })} className="w-full studio-input rounded-md p-2.5 text-cyan-200 font-mono text-[11px] resize-none" />
                  </label>

                  <div className="space-y-1.5 pt-1">
                    <span className="text-[10px] text-zinc-400 flex items-center gap-1">
                      <Link2 className="w-3 h-3 text-cyan-400" /> Linked Scenes
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {project.scenes.map((sc) => {
                        const linked = sc.characterIds.includes(activeChar.id);
                        return (
                          <button
                            key={sc.id}
                            onClick={() => toggleSceneLink(sc.id)}
                            className={`btn-studio btn-pill px-2.5 py-1 text-[10px] ${
                              linked ? 'btn-ai' : 'btn-secondary !text-zinc-400'
                            }`}
                          >
                            S{sc.order}: {sc.title}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="xl:col-span-5 flex flex-col gap-2.5">
                  <div className="aspect-[3/4] max-h-[420px] rounded-lg bg-[#0a0b0e] border border-[#2a2d38] overflow-hidden flex items-center justify-center relative">
                    {activeChar.referenceImageUrl ? (
                      <img src={activeChar.upscaledImageUrl || activeChar.referenceImageUrl} alt={activeChar.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="text-center p-4 text-xs text-zinc-500">
                        Generate or upload a reference portrait to lock visual consistency.
                      </div>
                    )}
                    {activeChar.upscaledImageUrl && (
                      <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-amber-400 text-zinc-950 font-bold text-[10px]">
                        Upscayl 4x
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <button onClick={handleGeneratePortrait} disabled={generating} className="flex-1 btn-studio btn-primary btn-pill py-2 text-xs">
                      {generating ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                      Generate Portrait
                    </button>
                    <label className="btn-studio btn-secondary btn-pill px-3 py-2 text-xs cursor-pointer" title="Upload Portrait">
                      <Upload className="w-3.5 h-3.5" />
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUploadPortrait(e.target.files?.[0])} />
                    </label>
                    <button onClick={handleUpscaylPortrait} disabled={!activeChar.referenceImageUrl} className="btn-studio btn-secondary btn-pill px-3 py-2 text-xs !text-amber-300" title="Upscayl 4x">
                      <ZoomIn className="w-3.5 h-3.5" /> 4x
                    </button>
                    {activeChar.referenceImageUrl && (
                      <a
                        href={activeChar.upscaledImageUrl || activeChar.referenceImageUrl}
                        target="_blank"
                        rel="noreferrer"
                        download={`${activeChar.name}.png`}
                        className="btn-studio btn-secondary btn-pill px-3 py-2 text-xs"
                        title="Download Portrait"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>

                  {/* 4-Angle Consistency Turnaround Sheet */}
                  <div className="studio-surface rounded-lg p-3 space-y-2.5 mt-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-zinc-200 flex items-center gap-1.5">
                        <Grid2x2 className="w-3.5 h-3.5 text-cyan-400" /> Turnaround Sheet (4 Angles)
                      </span>
                      <button
                        onClick={handleGenerateTurnaround}
                        disabled={turnaroundLoading}
                        className="btn-studio btn-ai btn-pill px-2.5 py-1 text-[10px]"
                      >
                        {turnaroundLoading ? (
                          <RefreshCw className="w-3 h-3 animate-spin" />
                        ) : (
                          <Sparkles className="w-3 h-3" />
                        )}
                        {turnaroundLoading ? 'Generating...' : 'Generate 4-Angle Sheet'}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          ['front', 'Front View'],
                          ['side', 'Side Profile'],
                          ['threeQuarter', '3/4 Hero'],
                          ['expressions', 'Expressions'],
                        ] as const
                      ).map(([angleKey, label]) => {
                        const url = activeChar.turnaround?.[angleKey];
                        return (
                          <div
                            key={angleKey}
                            className="rounded-md bg-[#0b0c10] border border-[#262934] overflow-hidden flex flex-col"
                          >
                            <div className="aspect-square flex items-center justify-center overflow-hidden relative group">
                              {url ? (
                                <>
                                  <img src={url} alt={label} className="w-full h-full object-cover" />
                                  <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5">
                                    <button
                                      onClick={() => updateCharacter(activeChar.id, { referenceImageUrl: url })}
                                      className="btn-studio btn-primary btn-pill px-2 py-0.5 text-[9px]"
                                      title="Use as Main Character Reference"
                                    >
                                      <Check className="w-2.5 h-2.5" /> Main Ref
                                    </button>
                                    <a
                                      href={url}
                                      target="_blank"
                                      rel="noreferrer"
                                      download={`${activeChar.name}-${angleKey}.png`}
                                      className="btn-studio btn-secondary p-1"
                                      title="Download Angle"
                                    >
                                      <Download className="w-3 h-3" />
                                    </a>
                                  </div>
                                </>
                              ) : (
                                <span className="text-[10px] text-zinc-600">{label}</span>
                              )}
                            </div>
                            <div className="px-2 py-1 text-[9px] text-zinc-400 bg-[#13141a] flex items-center justify-between">
                              <span>{label}</span>
                              <span className="font-mono text-zinc-600">#{activeChar.seed}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-xs text-zinc-500">Add a character to start.</div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
