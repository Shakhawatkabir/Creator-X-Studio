import { useState } from 'react';
import { Dices, Download, Link2, Plus, RefreshCw, Sparkles, Trash2, ZoomIn } from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { generateAIImage, upscaleImageLocal } from '../services/aiEngine';
import { exportCharacterBibleJson } from '../utils/exporters';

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
  const [generating, setGenerating] = useState(false);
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

  const toggleSceneLink = (sceneId: string) => {
    if (!activeChar) return;
    const sc = project.scenes.find((s) => s.id === sceneId);
    if (!sc) return;
    const has = sc.characterIds.includes(activeChar.id);
    const nextIds = has
      ? sc.characterIds.filter((id) => id !== activeChar.id)
      : [...sc.characterIds, activeChar.id];
    updateScene(sceneId, { characterIds: nextIds });
  };

  return (
    <div className="h-full grid grid-cols-1 lg:grid-cols-12 gap-1.5 p-1.5 overflow-hidden">
      {/* Left: Cast Roster */}
      <aside className="lg:col-span-3 studio-panel rounded flex flex-col overflow-hidden">
        <div className="resolve-panel-header px-3 py-1.5 flex items-center justify-between text-[11px]">
          <span className="font-semibold text-zinc-200">Cast & Character Bible</span>
          <div className="flex gap-1">
            <button
              onClick={() => exportCharacterBibleJson(project)}
              className="p-1 rounded hover:bg-[#2a2d38] text-zinc-400 hover:text-white cursor-pointer"
              title="Export Character Bible JSON"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => addCharacter()}
              className="p-1 rounded bg-[#e5484d] text-white hover:brightness-110 cursor-pointer"
              title="New Character"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
          {project.characters.map((char) => (
            <button
              key={char.id}
              onClick={() => setSelectedCharacterId(char.id)}
              className={`w-full text-left p-2 rounded border transition-colors cursor-pointer flex items-center gap-2.5 ${
                activeChar?.id === char.id
                  ? 'bg-[#242731] border-[#e5484d] text-zinc-100'
                  : 'bg-[#14151a] border-[#292c36] text-zinc-300 hover:border-zinc-500'
              }`}
            >
              <div className="w-9 h-9 rounded bg-[#0c0d11] border border-[#2a2e39] overflow-hidden shrink-0 flex items-center justify-center text-[10px] font-bold text-zinc-500">
                {char.referenceImageUrl ? (
                  <img
                    src={char.upscaledImageUrl || char.referenceImageUrl}
                    alt={char.name}
                    className="w-full h-full object-cover"
                  />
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

      {/* Right: Character Inspector & Portrait Studio */}
      <section className="lg:col-span-9 studio-panel rounded flex flex-col overflow-hidden">
        <div className="resolve-panel-header px-3 py-1.5 flex items-center justify-between text-[11px]">
          <span className="font-semibold text-zinc-200">
            Character Consistency Studio {activeChar ? `— ${activeChar.name}` : ''}
          </span>
          {notice && <span className="text-cyan-300 text-[10px]">{notice}</span>}
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {activeChar ? (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-7 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Identity & Visual Lock
                  </span>
                  <button
                    onClick={() => deleteCharacter(activeChar.id)}
                    className="text-zinc-500 hover:text-rose-400 flex items-center gap-1 text-[11px] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <label className="space-y-1">
                    <span className="text-[10px] text-zinc-400">Name</span>
                    <input
                      value={activeChar.name}
                      onChange={(e) => updateCharacter(activeChar.id, { name: e.target.value })}
                      className="w-full studio-input rounded px-2 py-1.5 text-zinc-100"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] text-zinc-400">Role</span>
                    <input
                      value={activeChar.role}
                      onChange={(e) => updateCharacter(activeChar.id, { role: e.target.value })}
                      className="w-full studio-input rounded px-2 py-1.5 text-zinc-100"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] text-zinc-400 flex items-center justify-between">
                      <span>Seed Lock</span>
                      <button
                        onClick={() =>
                          updateCharacter(activeChar.id, {
                            seed: Math.floor(Math.random() * 899999) + 100000,
                          })
                        }
                        className="text-cyan-400 hover:text-cyan-300 cursor-pointer"
                        title="Randomize Seed"
                      >
                        <Dices className="w-3 h-3" />
                      </button>
                    </span>
                    <input
                      type="number"
                      value={activeChar.seed}
                      onChange={(e) =>
                        updateCharacter(activeChar.id, { seed: Number(e.target.value) })
                      }
                      className="w-full studio-input rounded px-2 py-1.5 text-zinc-100 font-mono"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-[10px] text-zinc-400">Appearance & Facial Features</span>
                  <textarea
                    rows={2}
                    value={activeChar.appearance}
                    onChange={(e) => updateCharacter(activeChar.id, { appearance: e.target.value })}
                    className="w-full studio-input rounded p-2 text-zinc-100 resize-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[10px] text-zinc-400">Outfit & Signature Props</span>
                  <textarea
                    rows={2}
                    value={activeChar.outfit}
                    onChange={(e) => updateCharacter(activeChar.id, { outfit: e.target.value })}
                    className="w-full studio-input rounded p-2 text-zinc-100 resize-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[10px] text-zinc-400">Master Reference Prompt</span>
                  <textarea
                    rows={3}
                    value={activeChar.visualPrompt}
                    onChange={(e) =>
                      updateCharacter(activeChar.id, { visualPrompt: e.target.value })
                    }
                    className="w-full studio-input rounded p-2 text-cyan-200 font-mono text-[11px] resize-none"
                  />
                </label>

                {/* Scene Linking */}
                <div className="space-y-1.5 pt-1">
                  <span className="text-[10px] text-zinc-400 flex items-center gap-1">
                    <Link2 className="w-3 h-3 text-cyan-400" /> Linked Scenes (Click to assign cast)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {project.scenes.map((sc) => {
                      const linked = sc.characterIds.includes(activeChar.id);
                      return (
                        <button
                          key={sc.id}
                          onClick={() => toggleSceneLink(sc.id)}
                          className={`px-2 py-1 rounded text-[10px] border cursor-pointer ${
                            linked
                              ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200 font-semibold'
                              : 'bg-[#14151a] border-[#2a2d38] text-zinc-500 hover:text-zinc-300'
                          }`}
                        >
                          S{sc.order}: {sc.title}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Portrait Monitor */}
              <div className="md:col-span-5 flex flex-col gap-2.5">
                <div className="aspect-[3/4] rounded bg-[#0c0d11] border border-[#2b2e38] overflow-hidden flex items-center justify-center relative">
                  {activeChar.referenceImageUrl ? (
                    <img
                      src={activeChar.upscaledImageUrl || activeChar.referenceImageUrl}
                      alt={activeChar.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="text-center p-4 text-xs text-zinc-500">
                      Generate a character reference portrait to lock visual consistency.
                    </div>
                  )}
                  {activeChar.upscaledImageUrl && (
                    <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-amber-500/90 text-zinc-950 font-bold text-[10px]">
                      Upscayl 4x
                    </span>
                  )}
                </div>

                <div className="flex gap-1.5">
                  <button
                    onClick={handleGeneratePortrait}
                    disabled={generating}
                    className="flex-1 py-2 rounded bg-[#e5484d] hover:brightness-110 disabled:opacity-50 text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {generating ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    Generate Portrait
                  </button>
                  <button
                    onClick={handleUpscaylPortrait}
                    disabled={!activeChar.referenceImageUrl}
                    className="px-3 py-2 rounded bg-amber-500/20 border border-amber-500/40 text-amber-200 disabled:opacity-40 text-xs font-medium flex items-center gap-1 cursor-pointer"
                    title="Upscale 4x via Local Upscayl-NCNN"
                  >
                    <ZoomIn className="w-3.5 h-3.5" /> 4x
                  </button>
                  {activeChar.referenceImageUrl && (
                    <a
                      href={activeChar.upscaledImageUrl || activeChar.referenceImageUrl}
                      target="_blank"
                      rel="noreferrer"
                      download={`${activeChar.name}.png`}
                      className="px-2.5 py-2 rounded bg-[#242731] border border-[#343846] text-zinc-200 hover:text-white flex items-center"
                      title="Open / Download Portrait"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-xs text-zinc-500">Add a character to start.</div>
          )}
        </div>
      </section>
    </div>
  );
}
