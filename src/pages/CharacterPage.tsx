import { useState } from 'react';
import {
  ArrowRight,
  Check,
  Dices,
  Download,
  Grid2x2,
  Link2,
  Loader2,
  Lock,
  Mic,
  Plus,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  User,
  ZoomIn,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { generateAIImage, upscaleImageLocal } from '../services/aiEngine';
import { exportCharacterBibleJson } from '../utils/exporters';

const VOICE_PROFILES = [
  'ElevenLabs — Warm Narrator',
  'ElevenLabs — Deep Cinematic',
  'ElevenLabs — Energetic Youth',
  'Local WAV — Studio Neutral',
  'Local WAV — Dramatic Noir',
];

export function CharacterPage() {
  const {
    project,
    selectedCharacterId,
    setSelectedCharacterId,
    addCharacter,
    updateCharacter,
    deleteCharacter,
    updateScene,
    setActivePage,
    engineSettings,
  } = useStudioStore();

  const [generating, setGenerating] = useState(false);
  const [turnaroundLoading, setTurnaroundLoading] = useState(false);
  const [seedLocked, setSeedLocked] = useState(true);
  const [voiceTag, setVoiceTag] = useState(VOICE_PROFILES[0]);
  const [negativePrompt, setNegativePrompt] = useState('deformed face, extra fingers, inconsistent clothing, blurry, lowres');
  const [notice, setNotice] = useState<string | null>(null);

  const activeChar =
    project.characters.find((c) => c.id === selectedCharacterId) ?? project.characters[0];

  const handleGeneratePortrait = async () => {
    if (!activeChar || generating) return;
    setGenerating(true);
    setNotice('Generating locked-seed character portrait...');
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
        setNotice('Uploaded custom reference portrait!');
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
    setNotice(`Generating 4-Angle Turnaround Sheet (Seed #${activeChar.seed})...`);
    try {
      const base =
        activeChar.visualPrompt ||
        `${activeChar.name}, ${activeChar.appearance}, wearing ${activeChar.outfit}`;
      const angles: { key: 'front' | 'side' | 'threeQuarter' | 'expressions'; prompt: string; offset: number }[] = [
        { key: 'front', prompt: `Character turnaround FRONT VIEW symmetrical studio portrait, ${base}`, offset: 0 },
        { key: 'side', prompt: `Character turnaround SIDE PROFILE VIEW, ${base}, exact same face and outfit`, offset: 1 },
        { key: 'threeQuarter', prompt: `Character turnaround 3/4 ANGLE HERO SHOT, ${base}, cinematic lighting`, offset: 2 },
        { key: 'expressions', prompt: `Character FACIAL CLOSE-UP expression reference, ${base}, studio portrait`, offset: 3 },
      ];
      const next = { ...(activeChar.turnaround ?? {}) };
      for (const a of angles) {
        next[a.key] = await generateAIImage(
          a.prompt,
          { width: 768, height: 768, seed: activeChar.seed + a.offset },
          engineSettings
        );
        updateCharacter(activeChar.id, { turnaround: { ...next } });
      }
      setNotice('4-Angle Turnaround Sheet ready!');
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
    <div className="h-full flex flex-col bg-black text-white overflow-hidden relative select-none">
      <div className="pointer-events-none absolute -top-24 left-1/4 w-96 h-96 bg-rose-600/10 rounded-full blur-3xl" />

      {/* TOP STUDIO HEADER */}
      <header className="h-11 border-b border-white/10 bg-zinc-950/90 backdrop-blur-md px-4 flex items-center justify-between gap-3 shrink-0 z-10">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-2 h-2 rounded-full bg-rose-600 shadow-[0_0_10px_#e11d48]" />
          <span className="text-xs font-semibold tracking-wide text-white truncate">
            3. Characters — Cast Bible & Consistency Hub
          </span>
          {notice && <span className="text-[10px] text-rose-300 truncate hidden md:inline">{notice}</span>}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => exportCharacterBibleJson(project)}
            className="px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-[11px] text-zinc-300 flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3 h-3" /> Bible .json
          </button>
          <button
            onClick={() => setActivePage('images')}
            className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white shadow-[0_0_18px_rgba(225,29,72,0.45)] flex items-center gap-1.5 transition cursor-pointer"
          >
            <span>Inject into Images</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* BODY: 25% Left Cast Roster + 75% Right Character Consistency Sheet */}
      <div className="flex-1 min-h-0 p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3.5 overflow-hidden z-10">
        {/* LEFT CAST LIST (3 cols) */}
        <aside className="lg:col-span-3 rounded-2xl bg-white/[0.03] border border-white/10 backdrop-blur-xl p-3.5 flex flex-col justify-between gap-3 overflow-hidden">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-widest text-zinc-400 font-semibold">
            <span>Cast Roster ({project.characters.length})</span>
            <span className="font-mono text-rose-400">Locked IDs</span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
            {project.characters.map((ch) => {
              const active = activeChar?.id === ch.id;
              const img = ch.upscaledImageUrl || ch.referenceImageUrl;
              return (
                <div
                  key={ch.id}
                  onClick={() => setSelectedCharacterId(ch.id)}
                  className={`p-2.5 rounded-xl border flex items-center gap-3 cursor-pointer transition-all ${
                    active
                      ? 'bg-rose-600/15 border-rose-500/60 shadow-[0_0_18px_rgba(225,29,72,0.18)]'
                      : 'bg-black/60 border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="w-11 h-11 rounded-lg bg-zinc-900 border border-white/10 overflow-hidden shrink-0 flex items-center justify-center">
                    {img ? <img src={img} alt={ch.name} className="w-full h-full object-cover" /> : <User className="w-5 h-5 text-zinc-600" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-white truncate">{ch.name}</div>
                    <div className="text-[10px] text-zinc-400 truncate">{ch.role} • {ch.age}</div>
                    <div className="text-[9px] font-mono text-rose-300/90 mt-0.5">Seed #{ch.seed}</div>
                  </div>
                  {project.characters.length > 1 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteCharacter(ch.id);
                      }}
                      className="p-1 text-zinc-500 hover:text-rose-400 cursor-pointer"
                      title="Delete Character"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <button
            onClick={() => addCharacter()}
            className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white shadow-[0_0_20px_rgba(225,29,72,0.4)] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Create New Character
          </button>
        </aside>

        {/* RIGHT CHARACTER SHEET WORKSPACE (9 cols) */}
        {activeChar && (
          <section className="lg:col-span-9 rounded-2xl bg-white/[0.025] border border-white/10 backdrop-blur-xl p-4 overflow-y-auto space-y-4">
            {/* TOP: 4-ANGLE TURNAROUND GRID */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Grid2x2 className="w-4 h-4 text-rose-400" />
                  <span className="text-xs font-semibold text-white">4-Angle Consistency Turnaround Sheet</span>
                  <span className="text-[10px] font-mono text-zinc-500">Seed #{activeChar.seed}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={handleGeneratePortrait}
                    disabled={generating}
                    className="px-3 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[11px] text-zinc-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {generating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3 text-rose-400" />}
                    Hero Portrait
                  </button>
                  <label className="px-3 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[11px] text-zinc-200 flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3 h-3 text-cyan-400" /> Upload Ref
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUploadPortrait(e.target.files?.[0])} />
                  </label>
                  {activeChar.referenceImageUrl && (
                    <button
                      onClick={handleUpscaylPortrait}
                      className="px-3 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[11px] text-zinc-200 flex items-center gap-1.5 cursor-pointer"
                    >
                      <ZoomIn className="w-3 h-3 text-emerald-400" /> 4x Upscale
                    </button>
                  )}
                  <button
                    onClick={handleGenerateTurnaround}
                    disabled={turnaroundLoading}
                    className="px-3.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-[11px] font-semibold text-white shadow-[0_0_16px_rgba(225,29,72,0.4)] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {turnaroundLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Grid2x2 className="w-3 h-3" />}
                    Generate 4-Angle Sheet
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {(
                  [
                    ['front', 'Front View', activeChar.turnaround?.front || activeChar.upscaledImageUrl || activeChar.referenceImageUrl],
                    ['side', 'Side Profile', activeChar.turnaround?.side],
                    ['threeQuarter', '3/4 Hero Angle', activeChar.turnaround?.threeQuarter],
                    ['expressions', 'Facial Close-Up', activeChar.turnaround?.expressions],
                  ] as const
                ).map(([key, label, imgUrl]) => (
                  <div
                    key={key}
                    className="rounded-xl bg-black/70 border border-white/10 overflow-hidden flex flex-col"
                  >
                    <div className="aspect-square bg-zinc-950 flex items-center justify-center relative overflow-hidden">
                      {imgUrl ? (
                        <img src={imgUrl} alt={label} className="w-full h-full object-cover" />
                      ) : (
                        <div className="text-center text-[10px] text-zinc-600 space-y-1 p-3">
                          <User className="w-6 h-6 mx-auto text-zinc-700" />
                          <div>{label}</div>
                        </div>
                      )}
                      <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded bg-black/75 border border-white/10 text-[9px] font-mono text-zinc-200">
                        {label}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* MIDDLE: WARDROBE, IDENTITY LOCK & VOICE PROFILE */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
              <div className="md:col-span-7 rounded-xl bg-black/60 border border-white/10 p-3.5 space-y-2.5 text-xs">
                <div className="text-[10px] font-semibold uppercase tracking-widest text-zinc-400">
                  Identity & Wardrobe DNA
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <label className="space-y-1">
                    <span className="text-[10px] text-zinc-500">Name</span>
                    <input
                      value={activeChar.name}
                      onChange={(e) => updateCharacter(activeChar.id, { name: e.target.value })}
                      className="w-full rounded-lg bg-zinc-950 border border-white/10 px-2.5 py-1.5 text-white focus:outline-none focus:border-rose-500/60"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] text-zinc-500">Role</span>
                    <input
                      value={activeChar.role}
                      onChange={(e) => updateCharacter(activeChar.id, { role: e.target.value })}
                      className="w-full rounded-lg bg-zinc-950 border border-white/10 px-2.5 py-1.5 text-white focus:outline-none focus:border-rose-500/60"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] text-zinc-500">Age / Build</span>
                    <input
                      value={activeChar.age}
                      onChange={(e) => updateCharacter(activeChar.id, { age: e.target.value })}
                      className="w-full rounded-lg bg-zinc-950 border border-white/10 px-2.5 py-1.5 text-white focus:outline-none focus:border-rose-500/60"
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="text-[10px] text-zinc-500">Facial Features & Skin / Hair</span>
                  <input
                    value={activeChar.appearance}
                    onChange={(e) => updateCharacter(activeChar.id, { appearance: e.target.value })}
                    className="w-full rounded-lg bg-zinc-950 border border-white/10 px-2.5 py-1.5 text-zinc-200 focus:outline-none focus:border-rose-500/60"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[10px] text-zinc-500">Wardrobe / Signature Outfit</span>
                  <input
                    value={activeChar.outfit}
                    onChange={(e) => updateCharacter(activeChar.id, { outfit: e.target.value })}
                    className="w-full rounded-lg bg-zinc-950 border border-white/10 px-2.5 py-1.5 text-zinc-200 focus:outline-none focus:border-rose-500/60"
                  />
                </label>
              </div>

              <div className="md:col-span-5 rounded-xl bg-black/60 border border-white/10 p-3.5 space-y-3 text-xs flex flex-col justify-between">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-widest text-zinc-400">
                      Consistency Lock & Voice
                    </span>
                    <button
                      onClick={() => setSeedLocked((v) => !v)}
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold flex items-center gap-1 border cursor-pointer ${
                        seedLocked
                          ? 'bg-rose-600/20 border-rose-500/60 text-rose-300'
                          : 'bg-zinc-900 border-white/10 text-zinc-400'
                      }`}
                    >
                      {seedLocked ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />}
                      {seedLocked ? 'Seed Locked' : 'Unlocked'}
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      disabled={seedLocked}
                      value={activeChar.seed}
                      onChange={(e) => updateCharacter(activeChar.id, { seed: Number(e.target.value) || 1000 })}
                      className="flex-1 rounded-lg bg-zinc-950 border border-white/10 px-2.5 py-1.5 font-mono text-rose-300 disabled:opacity-60"
                    />
                    <button
                      onClick={() =>
                        updateCharacter(activeChar.id, { seed: Math.floor(100000 + Math.random() * 899999) })
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-zinc-300 cursor-pointer"
                      title="Randomize Seed"
                    >
                      <Dices className="w-4 h-4" />
                    </button>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[10px] text-zinc-500 flex items-center gap-1">
                      <Mic className="w-3 h-3 text-rose-400" /> AI Voice Profile
                    </span>
                    <select
                      value={voiceTag}
                      onChange={(e) => setVoiceTag(e.target.value)}
                      className="w-full rounded-lg bg-zinc-950 border border-white/10 px-2.5 py-1.5 text-zinc-200 focus:outline-none"
                    >
                      {VOICE_PROFILES.map((v) => (
                        <option key={v} value={v} className="bg-zinc-950">
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {/* Linked Scenes */}
                <div className="space-y-1.5 pt-2 border-t border-white/10">
                  <span className="text-[10px] text-zinc-400 flex items-center gap-1">
                    <Link2 className="w-3 h-3 text-rose-400" /> Appears in Scenes
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {project.scenes.map((sc) => {
                      const linked = sc.characterIds.includes(activeChar.id);
                      return (
                        <button
                          key={sc.id}
                          onClick={() => toggleSceneLink(sc.id)}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-mono border flex items-center gap-1 cursor-pointer ${
                            linked
                              ? 'bg-rose-600/20 border-rose-500/50 text-rose-200'
                              : 'bg-zinc-950 border-white/10 text-zinc-500 hover:text-zinc-200'
                          }`}
                        >
                          {linked && <Check className="w-2.5 h-2.5" />}
                          S{sc.order}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* BOTTOM: PERSISTENT POSITIVE & NEGATIVE PROMPT BOXES */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
              <label className="rounded-xl bg-black/60 border border-white/10 p-3 space-y-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                  Positive Identity Prompt (Auto-Injected in Images)
                </span>
                <textarea
                  rows={2}
                  value={activeChar.visualPrompt}
                  onChange={(e) => updateCharacter(activeChar.id, { visualPrompt: e.target.value })}
                  placeholder="Permanent physical traits, hair, outfit, lighting style..."
                  className="w-full rounded-lg bg-zinc-950 border border-white/5 p-2 text-[11px] text-zinc-200 focus:outline-none focus:border-rose-500/50 resize-none"
                />
              </label>
              <label className="rounded-xl bg-black/60 border border-white/10 p-3 space-y-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-rose-400">
                  Negative Prompt (Avoid Artifacts)
                </span>
                <textarea
                  rows={2}
                  value={negativePrompt}
                  onChange={(e) => setNegativePrompt(e.target.value)}
                  className="w-full rounded-lg bg-zinc-950 border border-white/5 p-2 text-[11px] text-zinc-300 focus:outline-none focus:border-rose-500/50 resize-none"
                />
              </label>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
