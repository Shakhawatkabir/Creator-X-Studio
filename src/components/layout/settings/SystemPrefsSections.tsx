import { useEffect, useState } from 'react';
import { CheckCircle2, HardDrive, RefreshCw, Trash2, Volume2 } from 'lucide-react';
import { useStudioStore } from '../../../store/useStudioStore';
import {
  clearMediaObjectUrlCache,
  formatBytes,
  getMediaStorageStats,
  purgeUnusedMedia,
} from '../../../utils/mediaDb';

export type SystemSectionId =
  | 'local_setup'
  | 'agents'
  | 'cloud'
  | 'engines'
  | 'memory'
  | 'storage'
  | 'decode'
  | 'io'
  | 'vplugins'
  | 'aplugins'
  | 'sys_panels'
  | 'general'
  | 'tasks'
  | 'accounts'
  | 'advanced';

const VIDEO_PLUGINS_LIST = [
  'Resolve FX Color & Film',
  'ComfyUI Flux/XL Bridge',
  'Upscayl Vulkan x4',
  'Wan 2.2 / LTX Motion',
  'LUT 3D Cube Processor',
];

const AUDIO_PLUGINS_LIST = [
  'Fairlight Dynamics Compressor',
  'Parametric 6-Band EQ',
  'De-Esser / Limiter',
  'Kokoro & System TTS',
  'Web Audio Foley Synth',
];

export function SystemPrefsSections({
  section,
  gpuName,
  cpuCores,
  deviceMem,
  onJumpToCloud,
}: {
  section: SystemSectionId;
  gpuName: string;
  cpuCores: number;
  deviceMem: number;
  onJumpToCloud: () => void;
}) {
  const {
    systemPreferences,
    updateSystemPreferences,
    resetAllPreferences,
    projects,
    generationTasks,
    clearCompletedTasks,
    localBridgeOnline,
  } = useStudioStore();

  const [vaultStats, setVaultStats] = useState<{ count: number; totalBytes: number }>({
    count: 0,
    totalBytes: 0,
  });
  const [storageNotice, setStorageNotice] = useState<string | null>(null);
  const [audioDevices, setAudioDevices] = useState<string[]>(['Default System Output']);
  const [midiStatus, setMidiStatus] = useState<string | null>(null);

  const refreshStats = () => {
    void getMediaStorageStats().then(setVaultStats);
  };

  useEffect(() => {
    if (section === 'storage' || section === 'memory') {
      refreshStats();
    }
  }, [section]);

  const handleScanAudioOutputs = async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) {
        setAudioDevices(['Default System Output']);
        return;
      }
      const list = await navigator.mediaDevices.enumerateDevices();
      const outs = list
        .filter((d) => d.kind === 'audiooutput')
        .map((d, i) => d.label || `Audio Output ${i + 1}`);
      setAudioDevices(outs.length > 0 ? ['Default System Output', ...outs] : ['Default System Output']);
    } catch {
      setAudioDevices(['Default System Output']);
    }
  };

  const handleScanMidi = async () => {
    try {
      const nav = navigator as unknown as {
        requestMIDIAccess?: () => Promise<{ inputs: Map<string, { name?: string }> }>;
      };
      if (!nav.requestMIDIAccess) {
        setMidiStatus('WebMIDI not supported in this browser; keyboard & Speed Editor shortcuts active.');
        return;
      }
      const access = await nav.requestMIDIAccess();
      const names = Array.from(access.inputs.values()).map((i) => i.name || 'MIDI Device');
      setMidiStatus(
        names.length > 0 ? `Detected ${names.length} device(s): ${names.join(', ')}` : 'No external MIDI/Control Panel hardware detected.'
      );
    } catch {
      setMidiStatus('MIDI permission denied or unavailable.');
    }
  };

  const handlePurgeUnusedMedia = async () => {
    const referenced = new Set<string>();
    for (const p of projects) {
      for (const a of p.ideaReferenceAttachments ?? []) if (a.mediaId) referenced.add(a.mediaId);
      for (const ap of p.sceneAppearances ?? []) if (ap.previewMediaId) referenced.add(ap.previewMediaId);
      for (const c of p.characters) {
        if (c.referenceMediaId) referenced.add(c.referenceMediaId);
        if (c.upscaledMediaId) referenced.add(c.upscaledMediaId);
        for (const ov of c.outfitVariants ?? []) if (ov.mediaId) referenced.add(ov.mediaId);
        for (const rv of c.referenceVersions ?? []) if (rv.mediaId) referenced.add(rv.mediaId);
      }
      for (const s of p.scenes) {
        if (s.environmentRefMediaId) referenced.add(s.environmentRefMediaId);
        if (s.startFrame.mediaId) referenced.add(s.startFrame.mediaId);
        if (s.startFrame.upscaledMediaId) referenced.add(s.startFrame.upscaledMediaId);
        if (s.endFrame.mediaId) referenced.add(s.endFrame.mediaId);
        if (s.endFrame.upscaledMediaId) referenced.add(s.endFrame.upscaledMediaId);
        if (s.videoMediaId) referenced.add(s.videoMediaId);
        for (const fv of s.frameVersions ?? []) if (fv.mediaId) referenced.add(fv.mediaId);
        for (const vv of s.videoVersions ?? []) if (vv.mediaId) referenced.add(vv.mediaId);
      }
      for (const au of p.audioClips) {
        if (au.audioMediaId) referenced.add(au.audioMediaId);
        for (const av of au.versions ?? []) if (av.mediaId) referenced.add(av.mediaId);
      }
    }
    const res = await purgeUnusedMedia(referenced);
    clearMediaObjectUrlCache();
    refreshStats();
    setStorageNotice(
      res.deletedCount > 0
        ? `Removed ${res.deletedCount} orphaned blob(s), freed ${formatBytes(res.freedBytes)}.`
        : 'Media Vault is clean — zero orphaned blobs found.'
    );
  };

  const togglePlugin = (listKey: 'enabledVideoPlugins' | 'enabledAudioPlugins', name: string) => {
    const curr = new Set(systemPreferences[listKey]);
    if (curr.has(name)) curr.delete(name);
    else curr.add(name);
    updateSystemPreferences({ [listKey]: Array.from(curr) });
  };

  const sysRam = Math.max(deviceMem, systemPreferences.systemMemoryGb);
  const studioMemGb = ((sysRam * systemPreferences.limitMemoryPct) / 100).toFixed(1);
  const fusionMemGb = ((sysRam * systemPreferences.limitFusionCachePct) / 100).toFixed(1);

  if (section === 'memory') {
    return (
      <div className="space-y-4">
        {/* Memory Configuration (Exact DaVinci Resolve Screenshot 1 Layout) */}
        <div className="space-y-2">
          <div className="font-semibold text-zinc-200">Memory Configuration</div>
          <div className="p-4 rounded-2xl lg-glass-soft space-y-3">
            <div className="grid grid-cols-12 items-center gap-3">
              <span className="col-span-5 text-right text-zinc-400">System memory</span>
              <div className="col-span-7 flex items-center gap-3">
                <span className="text-zinc-100 font-mono">{sysRam.toFixed(1)} GB</span>
                <span className="text-[10px] text-zinc-500">({cpuCores} CPU threads)</span>
              </div>
            </div>
            <div className="grid grid-cols-12 items-center gap-3">
              <span className="col-span-5 text-right text-zinc-400">Limit Studio memory usage to</span>
              <div className="col-span-7 flex items-center gap-3">
                <input
                  type="range"
                  min={25}
                  max={90}
                  value={systemPreferences.limitMemoryPct}
                  onChange={(e) => updateSystemPreferences({ limitMemoryPct: Number(e.target.value) })}
                  className="flex-1"
                />
                <span className="w-16 font-mono text-zinc-200 text-right">{studioMemGb} GB</span>
              </div>
            </div>
            <div className="grid grid-cols-12 items-center gap-3">
              <span className="col-span-5 text-right text-zinc-400">Limit VFX memory cache to</span>
              <div className="col-span-7 flex items-center gap-3">
                <input
                  type="range"
                  min={15}
                  max={80}
                  value={systemPreferences.limitFusionCachePct}
                  onChange={(e) => updateSystemPreferences({ limitFusionCachePct: Number(e.target.value) })}
                  className="flex-1"
                />
                <span className="w-16 font-mono text-zinc-200 text-right">{fusionMemGb} GB</span>
              </div>
            </div>
          </div>
        </div>

        {/* GPU Configuration */}
        <div className="space-y-2">
          <div className="font-semibold text-zinc-200">GPU Configuration</div>
          <div className="p-4 rounded-2xl lg-glass-soft space-y-3">
            <div className="grid grid-cols-12 items-center gap-3">
              <span className="col-span-5 text-right text-zinc-400">GPU processing mode</span>
              <div className="col-span-7 flex items-center gap-3 flex-wrap">
                <label className="flex items-center gap-2 text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={systemPreferences.gpuProcessingAuto}
                    onChange={(e) => updateSystemPreferences({ gpuProcessingAuto: e.target.checked })}
                    className="resolve-check"
                  />
                  <span>Auto</span>
                </label>
                <select
                  disabled={systemPreferences.gpuProcessingAuto}
                  value={systemPreferences.gpuProcessingMode}
                  onChange={(e) =>
                    updateSystemPreferences({
                      gpuProcessingMode: e.target.value as typeof systemPreferences.gpuProcessingMode,
                    })
                  }
                  className="studio-input rounded px-2.5 py-1 text-zinc-100 disabled:opacity-50"
                >
                  <option value="OpenCL">OpenCL</option>
                  <option value="Vulkan">Vulkan (Upscayl-NCNN)</option>
                  <option value="CUDA">CUDA (NVIDIA)</option>
                  <option value="Metal">Metal</option>
                  <option value="WebGL2">WebGL2 / WebGPU</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-12 items-center gap-3">
              <span className="col-span-5" />
              <label className="col-span-7 flex items-center gap-2 text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={systemPreferences.useNeuralEngine}
                  onChange={(e) => updateSystemPreferences({ useNeuralEngine: e.target.checked })}
                  className="resolve-check"
                />
                <span>Use neural engine optimization on GPU / Vulkan</span>
              </label>
            </div>

            <div className="grid grid-cols-12 items-center gap-3">
              <span className="col-span-5 text-right text-zinc-400">GPU selection</span>
              <label className="col-span-7 flex items-center gap-2 text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={systemPreferences.gpuSelectionAuto}
                  onChange={(e) => updateSystemPreferences({ gpuSelectionAuto: e.target.checked })}
                  className="resolve-check"
                />
                <span>Auto</span>
              </label>
            </div>

            <div className="rounded-xl border border-white/10 overflow-hidden">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-black/45 text-zinc-400 border-b border-white/10">
                  <tr>
                    <th className="p-2 w-8">✓</th>
                    <th className="p-2">Name</th>
                    <th className="p-2 w-24">Compute</th>
                    <th className="p-2 w-24">Type</th>
                    <th className="p-2 w-36">Details</th>
                  </tr>
                </thead>
                <tbody className="bg-black/25 text-zinc-200">
                  <tr>
                    <td className="p-2">
                      <input
                        type="checkbox"
                        checked={systemPreferences.gpuSelectionAuto || systemPreferences.selectedGpuIndices.includes(0)}
                        disabled={systemPreferences.gpuSelectionAuto}
                        onChange={(e) =>
                          updateSystemPreferences({
                            selectedGpuIndices: e.target.checked ? [0] : [],
                          })
                        }
                        className="resolve-check"
                      />
                    </td>
                    <td className="p-2 font-mono text-[10px]">{gpuName}</td>
                    <td className="p-2 text-zinc-300">{systemPreferences.gpuProcessingMode}</td>
                    <td className="p-2 text-zinc-400">Discrete</td>
                    <td className="p-2 text-[#22C55E]">Main Display GPU</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (section === 'storage') {
    return (
      <div className="space-y-4">
        <div className="font-semibold text-zinc-200">Media Storage Locations &amp; Vault</div>
        <div className="p-4 rounded-2xl lg-glass-soft space-y-3">
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4 text-right text-zinc-400">Primary Media Vault</span>
            <input
              value={systemPreferences.mediaStoragePath}
              onChange={(e) => updateSystemPreferences({ mediaStoragePath: e.target.value })}
              className="col-span-8 studio-input rounded px-2.5 py-1.5 font-mono text-[11px]"
            />
          </div>
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4 text-right text-zinc-400">Stored Binary Assets</span>
            <div className="col-span-8 flex items-center justify-between bg-black/35 border border-white/10 rounded-xl px-3 py-2">
              <div className="flex items-center gap-2 text-zinc-200">
                <HardDrive className="w-3.5 h-3.5 text-[#22C55E]" />
                <span>
                  {vaultStats.count} binary files · <strong className="text-white">{formatBytes(vaultStats.totalBytes)}</strong>
                </span>
              </div>
              <button onClick={refreshStats} className="text-[10px] text-zinc-400 hover:text-white cursor-pointer">
                Refresh
              </button>
            </div>
          </div>
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4" />
            <label className="col-span-8 flex items-center gap-2 text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={systemPreferences.autoCleanCache}
                onChange={(e) => updateSystemPreferences({ autoCleanCache: e.target.checked })}
                className="resolve-check"
              />
              <span>Automatically release unused preview ObjectURLs from RAM</span>
            </label>
          </div>
          <div className="flex flex-wrap gap-2 justify-end pt-1">
            <button
              onClick={() => {
                const n = clearMediaObjectUrlCache();
                setStorageNotice(`Released ${n} unreferenced ObjectURL handles from memory.`);
              }}
              className="btn-studio btn-secondary px-3 py-1.5 text-[11px]"
            >
              Release ObjectURL Cache
            </button>
            <button
              onClick={handlePurgeUnusedMedia}
              className="btn-studio btn-primary px-3.5 py-1.5 text-[11px]"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clean Orphan Media Blobs
            </button>
          </div>
          {storageNotice && <p className="text-[11px] text-[#22C55E]">{storageNotice}</p>}
        </div>
      </div>
    );
  }

  if (section === 'decode') {
    return (
      <div className="space-y-4">
        <div className="font-semibold text-zinc-200">Decode Options</div>
        <div className="p-4 rounded-2xl lg-glass-soft space-y-3">
          <label className="flex items-center gap-2.5 text-zinc-200 cursor-pointer">
            <input
              type="checkbox"
              checked={systemPreferences.hardwareDecode}
              onChange={(e) => updateSystemPreferences({ hardwareDecode: e.target.checked })}
              className="resolve-check"
            />
            <span>Use hardware video decode acceleration when available</span>
          </label>
          <label className="flex items-center gap-2.5 text-zinc-200 cursor-pointer">
            <input
              type="checkbox"
              checked={systemPreferences.gpuDecodeH264Hevc}
              onChange={(e) => updateSystemPreferences({ gpuDecodeH264Hevc: e.target.checked })}
              className="resolve-check"
            />
            <span>Decode H.264 / HEVC media using discrete GPU</span>
          </label>
          <label className="flex items-center gap-2.5 text-zinc-200 cursor-pointer">
            <input
              type="checkbox"
              checked={systemPreferences.preserve10BitPipeline}
              onChange={(e) => updateSystemPreferences({ preserve10BitPipeline: e.target.checked })}
              className="resolve-check"
            />
            <span>Preserve 10-bit per channel precision during LUT &amp; FX rendering</span>
          </label>
          <div className="grid grid-cols-12 items-center gap-3 pt-2 border-t border-white/10">
            <span className="col-span-5 text-right text-zinc-400">Timeline Proxy Decode Resolution</span>
            <select
              value={systemPreferences.proxyResolution}
              onChange={(e) =>
                updateSystemPreferences({
                  proxyResolution: e.target.value as typeof systemPreferences.proxyResolution,
                })
              }
              className="col-span-5 studio-input rounded px-2.5 py-1.5"
            >
              <option value="full">Full Resolution</option>
              <option value="half">Half Resolution (2x Faster)</option>
              <option value="quarter">Quarter Resolution (Smooth Scrub)</option>
            </select>
          </div>
        </div>
      </div>
    );
  }

  if (section === 'io') {
    return (
      <div className="space-y-4">
        <div className="font-semibold text-zinc-200">Video and Audio I/O</div>
        <div className="p-4 rounded-2xl lg-glass-soft space-y-3">
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4 text-right text-zinc-400">Speaker Output Device</span>
            <div className="col-span-8 flex items-center gap-2">
              <select
                value={systemPreferences.audioOutputDevice}
                onChange={(e) => updateSystemPreferences({ audioOutputDevice: e.target.value })}
                className="flex-1 studio-input rounded px-2.5 py-1.5"
              >
                {audioDevices.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <button onClick={handleScanAudioOutputs} className="btn-studio btn-secondary px-3 py-1.5 text-[11px]">
                <Volume2 className="w-3.5 h-3.5" /> Scan
              </button>
            </div>
          </div>
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4 text-right text-zinc-400">Audio Engine Sample Rate</span>
            <select
              value={systemPreferences.audioSampleRate}
              onChange={(e) =>
                updateSystemPreferences({ audioSampleRate: Number(e.target.value) as 44100 | 48000 | 96000 })
              }
              className="col-span-4 studio-input rounded px-2.5 py-1.5"
            >
              <option value={44100}>44,100 Hz</option>
              <option value={48000}>48,000 Hz (Studio Standard)</option>
              <option value={96000}>96,000 Hz (Hi-Res)</option>
            </select>
          </div>
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4 text-right text-zinc-400">Processing Buffer Size</span>
            <select
              value={systemPreferences.audioBufferSize}
              onChange={(e) =>
                updateSystemPreferences({
                  audioBufferSize: Number(e.target.value) as 256 | 512 | 1024 | 2048,
                })
              }
              className="col-span-4 studio-input rounded px-2.5 py-1.5"
            >
              <option value={256}>256 samples (Low Latency)</option>
              <option value={512}>512 samples (Balanced)</option>
              <option value={1024}>1024 samples</option>
              <option value={2048}>2048 samples (High Stability)</option>
            </select>
          </div>
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4 text-right text-zinc-400">Video Monitor Output Depth</span>
            <select
              value={systemPreferences.videoMonitorBitDepth}
              onChange={(e) =>
                updateSystemPreferences({ videoMonitorBitDepth: e.target.value as '8-bit' | '10-bit' })
              }
              className="col-span-4 studio-input rounded px-2.5 py-1.5"
            >
              <option value="8-bit">8-bit sRGB / Rec.709</option>
              <option value="10-bit">10-bit Deep Color</option>
            </select>
          </div>
        </div>
      </div>
    );
  }

  if (section === 'vplugins' || section === 'aplugins') {
    const isVideo = section === 'vplugins';
    const items = isVideo ? VIDEO_PLUGINS_LIST : AUDIO_PLUGINS_LIST;
    const key = isVideo ? 'enabledVideoPlugins' : 'enabledAudioPlugins';
    return (
      <div className="space-y-4">
        <div className="font-semibold text-zinc-200">{isVideo ? 'Video Plugins (Resolve FX & AI Renderers)' : 'Audio Plugins (Fairlight DSP & Voices)'}</div>
        <div className="p-4 rounded-2xl lg-glass-soft space-y-2.5">
          {items.map((plugin) => {
            const enabled = systemPreferences[key].includes(plugin);
            return (
              <label
                key={plugin}
                className="flex items-center justify-between p-2.5 rounded-xl bg-black/30 border border-white/10 cursor-pointer hover:border-white/20"
              >
                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={() => togglePlugin(key, plugin)}
                    className="resolve-check"
                  />
                  <span className="text-zinc-100 font-medium">{plugin}</span>
                </div>
                <span className={`text-[10px] font-mono ${enabled ? 'text-[#22C55E]' : 'text-zinc-500'}`}>
                  {enabled ? 'ACTIVE' : 'BYPASSED'}
                </span>
              </label>
            );
          })}
        </div>
      </div>
    );
  }

  if (section === 'sys_panels') {
    return (
      <div className="space-y-4">
        <div className="font-semibold text-zinc-200">Control Panels &amp; Hardware Decks</div>
        <div className="p-4 rounded-2xl lg-glass-soft space-y-3">
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4 text-right text-zinc-400">Panel Hardware Profile</span>
            <select
              value={systemPreferences.controlPanelProfile}
              onChange={(e) =>
                updateSystemPreferences({
                  controlPanelProfile: e.target.value as typeof systemPreferences.controlPanelProfile,
                })
              }
              className="col-span-5 studio-input rounded px-2.5 py-1.5"
            >
              <option value="Standard">Standard Keyboard + Mouse</option>
              <option value="Speed Editor">Resolve Speed Editor Layout</option>
              <option value="Micro Panel">Color Micro Panel Mode</option>
              <option value="Custom MIDI">Custom MIDI Surface</option>
            </select>
          </div>
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4 text-right text-zinc-400">Jog Wheel Sensitivity</span>
            <div className="col-span-6 flex items-center gap-3">
              <input
                type="range"
                min={25}
                max={300}
                value={Math.round(systemPreferences.jogWheelSensitivity * 100)}
                onChange={(e) =>
                  updateSystemPreferences({ jogWheelSensitivity: Number(e.target.value) / 100 })
                }
                className="flex-1"
              />
              <span className="w-12 font-mono text-zinc-200">{systemPreferences.jogWheelSensitivity.toFixed(2)}x</span>
            </div>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-white/10">
            <span className="text-zinc-400 text-[11px]">{midiStatus ?? 'Scan for connected USB/MIDI editing panels.'}</span>
            <button onClick={handleScanMidi} className="btn-studio btn-secondary px-3 py-1.5 text-[11px]">
              <RefreshCw className="w-3 h-3" /> Scan Panel Devices
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (section === 'general') {
    return (
      <div className="space-y-4">
        <div className="font-semibold text-zinc-200">General System Preferences</div>
        <div className="p-4 rounded-2xl lg-glass-soft space-y-3">
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4 text-right text-zinc-400">Studio / Artist Owner</span>
            <input
              value={systemPreferences.artistName}
              onChange={(e) => updateSystemPreferences({ artistName: e.target.value })}
              className="col-span-6 studio-input rounded px-2.5 py-1.5"
            />
          </div>
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4 text-right text-zinc-400">Auto-Save Interval</span>
            <select
              value={systemPreferences.autoSaveIntervalMin}
              onChange={(e) =>
                updateSystemPreferences({ autoSaveIntervalMin: Number(e.target.value) as 0 | 1 | 3 | 5 | 10 })
              }
              className="col-span-5 studio-input rounded px-2.5 py-1.5"
            >
              <option value={1}>Every 1 minute</option>
              <option value={3}>Every 3 minutes (Recommended)</option>
              <option value={5}>Every 5 minutes</option>
              <option value={10}>Every 10 minutes</option>
              <option value={0}>Manual Save Only</option>
            </select>
          </div>
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4 text-right text-zinc-400">New Project Frame Rate</span>
            <select
              value={systemPreferences.defaultProjectFps}
              onChange={(e) => updateSystemPreferences({ defaultProjectFps: Number(e.target.value) as 24 | 30 | 60 })}
              className="col-span-4 studio-input rounded px-2.5 py-1.5"
            >
              <option value={24}>24 fps (Cinema)</option>
              <option value={30}>30 fps (Web / Broadcast)</option>
              <option value={60}>60 fps (High Motion)</option>
            </select>
          </div>
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4" />
            <label className="col-span-8 flex items-center gap-2 text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={systemPreferences.createBackupSnapshots}
                onChange={(e) => updateSystemPreferences({ createBackupSnapshots: e.target.checked })}
                className="resolve-check"
              />
              <span>Create automatic draft snapshots before AI script/timeline overwrites</span>
            </label>
          </div>
        </div>
      </div>
    );
  }

  if (section === 'tasks') {
    const activeTasks = generationTasks.filter((t) => t.status === 'processing').length;
    return (
      <div className="space-y-4">
        <div className="font-semibold text-zinc-200">Background Tasks &amp; AI Queue Worker</div>
        <div className="p-4 rounded-2xl lg-glass-soft space-y-3">
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-5 text-right text-zinc-400">Max Concurrent AI Agents</span>
            <div className="col-span-7 flex items-center gap-3">
              <input
                type="range"
                min={1}
                max={4}
                value={systemPreferences.maxConcurrentAgents}
                onChange={(e) => updateSystemPreferences({ maxConcurrentAgents: Number(e.target.value) })}
                className="flex-1"
              />
              <span className="w-14 font-mono text-zinc-200">{systemPreferences.maxConcurrentAgents} parallel</span>
            </div>
          </div>
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-5 text-right text-zinc-400">Background Bridge Auto-Poll</span>
            <select
              value={systemPreferences.bridgePollSec}
              onChange={(e) =>
                updateSystemPreferences({ bridgePollSec: Number(e.target.value) as 0 | 5 | 15 | 30 })
              }
              className="col-span-5 studio-input rounded px-2.5 py-1.5"
            >
              <option value={5}>Every 5 seconds</option>
              <option value={15}>Every 15 seconds (Default)</option>
              <option value={30}>Every 30 seconds</option>
              <option value={0}>Manual Check Only</option>
            </select>
          </div>
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-5 text-right text-zinc-400">Render Priority</span>
            <select
              value={systemPreferences.renderPriority}
              onChange={(e) =>
                updateSystemPreferences({ renderPriority: e.target.value as 'low' | 'normal' | 'high' })
              }
              className="col-span-4 studio-input rounded px-2.5 py-1.5"
            >
              <option value="low">Low (Background)</option>
              <option value="normal">Normal</option>
              <option value="high">High (Foreground Focus)</option>
            </select>
          </div>
          <label className="flex items-center gap-2 text-zinc-200 pl-2 cursor-pointer">
            <input
              type="checkbox"
              checked={systemPreferences.autoRetryFailedJobs}
              onChange={(e) => updateSystemPreferences({ autoRetryFailedJobs: e.target.checked })}
              className="resolve-check"
            />
            <span>Automatically retry rate-limited AI generations through fallback providers</span>
          </label>
          <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px]">
            <span className="text-zinc-400">
              Active Jobs: <strong className="text-white">{activeTasks}</strong> · Total Recorded: {generationTasks.length}
            </span>
            {generationTasks.length > 0 && (
              <button onClick={clearCompletedTasks} className="btn-studio btn-secondary px-3 py-1 text-[10px]">
                Clear Completed Tasks
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (section === 'accounts') {
    return (
      <div className="space-y-4">
        <div className="font-semibold text-zinc-200">Internet Accounts &amp; Publishing Handles</div>
        <div className="p-4 rounded-2xl lg-glass-soft space-y-3">
          <div className="flex items-center justify-between p-2.5 rounded-xl bg-black/30 border border-white/10">
            <span className="text-zinc-200">AI Cloud Providers (OpenRouter, Gemini, Groq, HF)</span>
            <button onClick={onJumpToCloud} className="btn-studio btn-primary px-3 py-1 text-[11px]">
              Configure API Keys &amp; Quota
            </button>
          </div>
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4 text-right text-zinc-400">YouTube Studio Channel</span>
            <input
              value={systemPreferences.youtubeHandle}
              onChange={(e) => updateSystemPreferences({ youtubeHandle: e.target.value })}
              placeholder="@YourChannel"
              className="col-span-7 studio-input rounded px-2.5 py-1.5"
            />
          </div>
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4 text-right text-zinc-400">Vimeo Account</span>
            <input
              value={systemPreferences.vimeoHandle}
              onChange={(e) => updateSystemPreferences({ vimeoHandle: e.target.value })}
              placeholder="vimeo.com/yourhandle"
              className="col-span-7 studio-input rounded px-2.5 py-1.5"
            />
          </div>
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4 text-right text-zinc-400">Frame.io Review Workspace</span>
            <input
              value={systemPreferences.frameIoWorkspace}
              onChange={(e) => updateSystemPreferences({ frameIoWorkspace: e.target.value })}
              placeholder="Workspace Name"
              className="col-span-7 studio-input rounded px-2.5 py-1.5"
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="font-semibold text-zinc-200">Advanced Security &amp; Diagnostics</div>
      <div className="p-4 rounded-2xl lg-glass-soft space-y-3">
        <div className="flex items-center gap-2 text-[#22C55E] text-[11px]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            Bridge Security Lock: {localBridgeOnline ? '127.0.0.1 Loopback Connected + Bearer Session Active' : 'Loopback-only Enforced · Zero VITE_* Client Secrets'}
          </span>
        </div>
        <label className="flex items-center gap-2 text-zinc-200 cursor-pointer">
          <input
            type="checkbox"
            checked={systemPreferences.strictLoopbackBridge}
            onChange={(e) => updateSystemPreferences({ strictLoopbackBridge: e.target.checked })}
            className="resolve-check"
          />
          <span>Enforce strict 127.0.0.1 loopback-only bridge communication</span>
        </label>
        <label className="flex items-center gap-2 text-zinc-200 cursor-pointer">
          <input
            type="checkbox"
            checked={systemPreferences.enableExperimentalShaders}
            onChange={(e) => updateSystemPreferences({ enableExperimentalShaders: e.target.checked })}
            className="resolve-check"
          />
          <span>Enable high-precision Canvas FX &amp; experimental WebGL scopes</span>
        </label>
        <div className="pt-2 border-t border-white/10 flex justify-end">
          <button
            onClick={() => {
              resetAllPreferences();
              setStorageNotice('Restored factory System & User preferences.');
            }}
            className="btn-studio btn-secondary px-3.5 py-1.5 text-[11px] text-[#F87171]"
          >
            Reset All Studio Preferences to Default
          </button>
        </div>
        {storageNotice && <p className="text-[11px] text-[#22C55E]">{storageNotice}</p>}
      </div>
    </div>
  );
}
