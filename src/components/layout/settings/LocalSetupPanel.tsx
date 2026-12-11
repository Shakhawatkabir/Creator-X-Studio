import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Download,
  FolderOpen,
  HardDrive,
  Loader2,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useStudioStore } from '../../../store/useStudioStore';
import { LOCAL_MODEL_CATALOG, type LocalModelCategory } from '../../../data/localModels';
import {
  cancelLocalSetupJob,
  checkLocalComfyUpdate,
  deleteLocalModel,
  fetchLocalSetupStatus,
  startBackgroundComfyUpdate,
  startBackgroundModelDownload,
  startLocalComfyUi,
  type LocalSetupJob,
  type LocalSetupStatus,
} from '../../../services/localSetupClient';

function formatMbOrGb(mb: number): string {
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${Math.round(mb)} MB`;
}

function formatBytesHuman(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

const CATEGORY_TABS: { id: 'all' | LocalModelCategory; label: string }[] = [
  { id: 'all', label: 'All Models' },
  { id: 'photoreal', label: 'Photoreal' },
  { id: 'stylized', label: 'Stylized & 3D' },
  { id: 'video', label: 'AI Video' },
  { id: 'music', label: 'AI Music' },
  { id: 'anime', label: 'Anime' },
  { id: 'base', label: 'Base SDXL' },
  { id: 'upscaler', label: '4x Upscaler' },
];

export function LocalSetupPanel() {
  const { engineSettings, updateEngineSettings, setLocalBridgeOnline } = useStudioStore();
  const [status, setStatus] = useState<LocalSetupStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [bridgeOffline, setBridgeOffline] = useState(false);
  const [startingComfy, setStartingComfy] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [category, setCategory] = useState<'all' | LocalModelCategory>('all');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const bridgeUrl = engineSettings.localBridgeUrl || 'http://localhost:4310';
  const comfyDir = engineSettings.comfyUiDir || 'F:\\ComfyUI';
  const autoUpdateEnabled = engineSettings.autoUpdateLocalEngines ?? true;
  const bgEnabled = engineSettings.backgroundDownloadsEnabled ?? true;
  const cpuGuardEnabled = engineSettings.cpuTextEncoderSafeguard ?? true;

  const refreshStatus = useCallback(async () => {
    setLoading(true);
    try {
      const next = await fetchLocalSetupStatus(bridgeUrl, comfyDir);
      setStatus(next);
      setBridgeOffline(false);
      setLocalBridgeOnline(true);
      setErrorMsg(null);
    } catch {
      setBridgeOffline(true);
      setLocalBridgeOnline(false);
    } finally {
      setLoading(false);
    }
  }, [bridgeUrl, comfyDir, setLocalBridgeOnline]);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const activeJobs = useMemo(
    () => (status?.jobs ?? []).filter((j) => j.status === 'running' || j.status === 'queued'),
    [status]
  );

  // Poll every 1.2s while background downloads or updates are active
  useEffect(() => {
    if (activeJobs.length === 0) return;
    const id = window.setInterval(() => {
      void refreshStatus();
    }, 1200);
    return () => window.clearInterval(id);
  }, [activeJobs.length, refreshStatus]);

  const handleStartComfy = async () => {
    setStartingComfy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await startLocalComfyUi(bridgeUrl, comfyDir, cpuGuardEnabled);
      setFeedback(res.message || 'Launching Local ComfyUI...');
      window.setTimeout(() => void refreshStatus(), 3000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to start ComfyUI');
    } finally {
      setStartingComfy(false);
    }
  };

  const handleQueueDownload = async (modelId: string) => {
    setErrorMsg(null);
    setFeedback(null);
    try {
      const job = await startBackgroundModelDownload(bridgeUrl, modelId, comfyDir);
      setFeedback(`Background download queued: ${job.label}`);
      await refreshStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not queue download');
    }
  };

  const handleCancelJob = async (jobId: string) => {
    setErrorMsg(null);
    try {
      await cancelLocalSetupJob(bridgeUrl, jobId);
      setFeedback('Background job cancelled.');
      await refreshStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not cancel job');
    }
  };

  const handleDeleteModel = async (modelId: string) => {
    setErrorMsg(null);
    setConfirmDeleteId(null);
    try {
      await deleteLocalModel(bridgeUrl, modelId, comfyDir);
      setFeedback('Model removed from local disk.');
      await refreshStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not delete model');
    }
  };

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    setErrorMsg(null);
    try {
      const info = await checkLocalComfyUpdate(bridgeUrl, comfyDir);
      if (info.error) {
        setErrorMsg(info.error);
      } else if (info.updateAvailable) {
        setFeedback(
          `Update available: ${info.commitsBehind} new commit(s) on origin (${info.localSha} -> ${info.remoteSha}).`
        );
      } else {
        setFeedback(`ComfyUI is up to date (${info.localSha || 'HEAD'}).`);
      }
      await refreshStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Update check failed');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleBackgroundUpdate = async () => {
    setErrorMsg(null);
    try {
      const job = await startBackgroundComfyUpdate(bridgeUrl, comfyDir, cpuGuardEnabled);
      setFeedback(job.message);
      await refreshStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not start background update');
    }
  };

  const models = useMemo(() => {
    if (status?.models?.length) return status.models;
    return LOCAL_MODEL_CATALOG.map((m) => ({
      ...m,
      installed: false,
      bytesOnDisk: 0,
      partialBytes: 0,
      filePath: `${comfyDir}\\models\\${m.subdir}\\${m.filename}`,
    }));
  }, [status, comfyDir]);

  const filteredModels = useMemo(
    () => (category === 'all' ? models : models.filter((m) => m.category === category)),
    [models, category]
  );

  const installedCheckpoints = useMemo(() => {
    const list = models
      .filter((m) => m.subdir === 'checkpoints' && m.installed)
      .map((m) => m.filename);
    if (status?.extraCheckpoints?.length) {
      for (const extra of status.extraCheckpoints) {
        if (!list.includes(extra)) list.push(extra);
      }
    }
    return list;
  }, [models, status]);

  const updateJob: LocalSetupJob | undefined = useMemo(
    () => (status?.jobs ?? []).find((j) => j.kind === 'update' && (j.status === 'running' || j.status === 'completed' || j.status === 'failed')),
    [status]
  );

  const installedCount = models.filter((m) => m.installed).length;

  return (
    <div className="space-y-4">
      {/* Header & 1-Click Quick Status */}
      <div className="p-4 rounded-xl border border-[#292929] bg-[#1C1C1C] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-semibold text-zinc-100 flex items-center gap-2 text-[13px]">
              <HardDrive className="w-4 h-4 text-[#F04B5B]" />
              Local Setup, Models &amp; Background Auto-Update
            </div>
            <p className="text-zinc-400 mt-0.5 text-[11px]">
              One-click Local ComfyUI control, watermark-free model downloads in background, and Intel Arc XPU stability settings.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleStartComfy}
              disabled={bridgeOffline || startingComfy || Boolean(status?.comfyRunning)}
              className="px-3 py-1.5 rounded-lg bg-[#F04B5B] hover:bg-[#E13849] disabled:opacity-45 text-white font-semibold text-[11px] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              {startingComfy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              {status?.comfyRunning ? 'ComfyUI Running' : 'Start ComfyUI'}
            </button>
            <button
              onClick={() => void refreshStatus()}
              disabled={loading}
              className="px-2.5 py-1.5 rounded-lg border border-white/15 bg-black/35 hover:bg-white/10 text-zinc-200 text-[11px] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Status Pills */}
        <div className="flex flex-wrap gap-2 text-[10.5px]">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border ${
              !bridgeOffline
                ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                : 'bg-rose-500/15 border-rose-500/35 text-rose-300'
            }`}
          >
            {!bridgeOffline ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
            Bridge: {bridgeOffline ? 'Offline (run Launch-Creator-X-Studio.bat)' : 'Online (4310)'}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border ${
              status?.comfyRunning
                ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
            }`}
          >
            {status?.comfyRunning ? <CheckCircle2 className="w-3 h-3" /> : <Cpu className="w-3 h-3" />}
            ComfyUI: {status?.comfyRunning ? 'Active (8188)' : status?.exists ? 'Installed · Stopped' : 'Not Detected'}
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-white/15 bg-black/35 text-zinc-200">
            <Sparkles className="w-3 h-3 text-[#F04B5B]" />
            Installed Models: {installedCount}/{models.length}
          </span>
          {activeJobs.length > 0 && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-cyan-500/40 bg-cyan-500/15 text-cyan-200">
              <Loader2 className="w-3 h-3 animate-spin" />
              {activeJobs.length} Background Task Active
            </span>
          )}
        </div>

        {/* Quick Mode Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
          <span className="text-[11px] text-zinc-400">Image &amp; AI Routing Mode:</span>
          <div className="inline-flex rounded-lg p-0.5 bg-black/45 border border-white/10 gap-1">
            {(
              [
                { id: 'hybrid', label: 'Hybrid (Local First + Cloud)' },
                { id: 'local', label: 'Local Only (No Watermark)' },
                { id: 'web-free', label: 'Web Free' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                onClick={() => updateEngineSettings({ mode: m.id })}
                className={`px-2.5 py-1 rounded-md text-[10.5px] cursor-pointer transition-colors ${
                  engineSettings.mode === m.id
                    ? 'bg-[#F04B5B] text-white font-semibold'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {feedback && (
          <div className="px-3 py-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 text-emerald-200 text-[11px]">
            {feedback}
          </div>
        )}
        {errorMsg && (
          <div className="px-3 py-2 rounded-lg border border-rose-500/35 bg-rose-500/10 text-rose-200 text-[11px]">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Default Checkpoint & Intel Arc Hardware Setup */}
      <div className="p-4 rounded-xl border border-[#292929] bg-[#1C1C1C] grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="space-y-1">
          <span className="text-zinc-300 font-medium flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#F04B5B]" />
            Default Local Checkpoint
          </span>
          <select
            value={engineSettings.preferredComfyCheckpoint ?? ''}
            onChange={(e) => updateEngineSettings({ preferredComfyCheckpoint: e.target.value })}
            className="w-full studio-input rounded-lg px-2.5 py-1.5 text-zinc-100"
          >
            <option value="">Auto-Select Best Model by Scene Style (Recommended)</option>
            {installedCheckpoints.map((ckpt) => (
              <option key={ckpt} value={ckpt}>
                {ckpt}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-zinc-300 font-medium flex items-center gap-1.5">
            <FolderOpen className="w-3.5 h-3.5 text-zinc-400" />
            Local ComfyUI Folder
          </span>
          <input
            value={comfyDir}
            onChange={(e) => updateEngineSettings({ comfyUiDir: e.target.value })}
            placeholder="F:\ComfyUI"
            className="w-full studio-input rounded-lg px-2.5 py-1.5 text-zinc-100 font-mono"
          />
        </label>

        <label className="sm:col-span-2 flex items-start gap-2.5 p-2.5 rounded-lg bg-black/30 border border-white/[0.07] cursor-pointer">
          <input
            type="checkbox"
            checked={cpuGuardEnabled}
            onChange={(e) => updateEngineSettings({ cpuTextEncoderSafeguard: e.target.checked })}
            className="mt-0.5 accent-[#F04B5B]"
          />
          <div>
            <div className="text-zinc-100 font-medium flex items-center gap-1.5 text-[11px]">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              Intel Arc XPU Stability Safeguard (CPU Text-Encoder + Full GPU UNet/VAE)
            </div>
            <div className="text-[10px] text-zinc-400">
              Prevents Intel Arc Level-Zero hangs on SDXL CLIP while keeping diffusion &amp; VAE decode at full XPU GPU speed.
            </div>
          </div>
        </label>
      </div>

      {/* Auto-Update & Background Controls */}
      <div className="p-4 rounded-xl border border-[#292929] bg-[#1C1C1C] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-semibold text-zinc-100 text-[12px]">
              ComfyUI Engine Update &amp; Auto-Update Settings
            </div>
            <div className="text-[10.5px] text-zinc-400 mt-0.5">
              {status?.updateInfo?.gitAvailable
                ? `Current Build: ${status.updateInfo.localSha || 'installed'} · ${
                    status.updateInfo.updateAvailable
                      ? `${status.updateInfo.commitsBehind} update(s) ready (${status.updateInfo.remoteSha})`
                      : 'Up to date'
                  }`
                : 'Click Check Updates to verify latest upstream ComfyUI commits.'}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleCheckUpdate}
              disabled={bridgeOffline || checkingUpdate}
              className="px-3 py-1.5 rounded-lg border border-white/15 bg-black/35 hover:bg-white/10 disabled:opacity-45 text-zinc-200 text-[11px] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
              Check Updates
            </button>
            <button
              onClick={handleBackgroundUpdate}
              disabled={bridgeOffline || updateJob?.status === 'running'}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-45 text-white text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              {updateJob?.status === 'running' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5 text-cyan-300" />
              )}
              Update in Background
            </button>
          </div>
        </div>

        {updateJob && (
          <div className="p-2.5 rounded-lg bg-black/40 border border-white/10 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-zinc-200 font-medium">{updateJob.label}</span>
              <span className="font-mono text-cyan-300">{updateJob.percent}% · {updateJob.speedText}</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#F04B5B] to-cyan-400 transition-all"
                style={{ width: `${Math.max(4, updateJob.percent)}%` }}
              />
            </div>
            <div className="text-[10px] text-zinc-400">{updateJob.message}</div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <label className="flex items-center gap-2 p-2.5 rounded-lg bg-black/30 border border-white/[0.06] cursor-pointer">
            <input
              type="checkbox"
              checked={autoUpdateEnabled}
              onChange={(e) => updateEngineSettings({ autoUpdateLocalEngines: e.target.checked })}
              className="accent-[#F04B5B]"
            />
            <div>
              <div className="text-zinc-200 font-medium text-[11px]">Auto-Update ComfyUI in Background</div>
              <div className="text-[10px] text-zinc-500">Checks once per startup and applies safe fast-forward updates</div>
            </div>
          </label>
          <label className="flex items-center gap-2 p-2.5 rounded-lg bg-black/30 border border-white/[0.06] cursor-pointer">
            <input
              type="checkbox"
              checked={bgEnabled}
              onChange={(e) => updateEngineSettings({ backgroundDownloadsEnabled: e.target.checked })}
              className="accent-[#F04B5B]"
            />
            <div>
              <div className="text-zinc-200 font-medium text-[11px]">Allow Background Downloads</div>
              <div className="text-[10px] text-zinc-500">Models continue downloading even when you close Settings</div>
            </div>
          </label>
        </div>
      </div>

      {/* Curated Models Library with Background Downloads */}
      <div className="p-4 rounded-xl border border-[#292929] bg-[#1C1C1C] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-semibold text-zinc-100 text-[12px]">
              Recommended Models for Movies, Short Films, Promos, Anime &amp; Upscaling
            </div>
            <p className="text-[10.5px] text-zinc-400">
              Resumable zero-watermark models saved directly into your local ComfyUI folders.
            </p>
          </div>
          <div className="flex flex-wrap gap-1">
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setCategory(tab.id)}
                className={`px-2.5 py-1 rounded-full text-[10.5px] cursor-pointer transition-colors ${
                  category === tab.id
                    ? 'bg-[#F04B5B] text-white font-semibold'
                    : 'bg-black/40 text-zinc-400 hover:text-white border border-white/10'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5">
          {filteredModels.map((model) => {
            const job = (status?.jobs ?? []).find(
              (j) => j.kind === 'download' && j.targetId === model.id && (j.status === 'running' || j.status === 'queued')
            );
            const isDefault = (engineSettings.preferredComfyCheckpoint || '') === model.filename;

            return (
              <div
                key={model.id}
                className={`p-3 rounded-xl border transition-colors ${
                  model.installed
                    ? 'border-emerald-500/30 bg-emerald-950/10'
                    : 'border-white/[0.08] bg-black/30'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-zinc-100 text-[12px]">{model.name}</span>
                      {model.recommended && (
                        <span className="px-1.5 py-0.5 rounded bg-[#F04B5B]/20 border border-[#F04B5B]/45 text-[#FCA5A5] text-[9.5px] font-semibold">
                          Recommended
                        </span>
                      )}
                      <span className="px-1.5 py-0.5 rounded bg-white/10 text-zinc-300 font-mono text-[9.5px]">
                        {formatMbOrGb(model.sizeMb)} · VRAM {model.vramGb}
                      </span>
                      {model.installed && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[9.5px] font-medium">
                          <CheckCircle2 className="w-3 h-3" />
                          Installed ({formatBytesHuman(model.bytesOnDisk)})
                        </span>
                      )}
                      {isDefault && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[9.5px] font-semibold">
                          Default Active
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-400 leading-relaxed">{model.description}</p>
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {model.bestFor.map((tag) => (
                        <span
                          key={tag}
                          className="px-2 py-0.5 rounded bg-white/[0.05] border border-white/[0.07] text-zinc-300 text-[9.5px]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {job ? (
                      <button
                        onClick={() => void handleCancelJob(job.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-500/40 text-rose-200 text-[10.5px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        Cancel
                      </button>
                    ) : model.installed ? (
                      <>
                        {model.subdir === 'checkpoints' && !isDefault && (
                          <button
                            onClick={() => updateEngineSettings({ preferredComfyCheckpoint: model.filename })}
                            className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[10.5px] font-medium cursor-pointer"
                          >
                            Set Default
                          </button>
                        )}
                        {confirmDeleteId === model.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => void handleDeleteModel(model.id)}
                              className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                            >
                              Confirm Delete
                            </button>
                            <button
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded bg-white/10 text-zinc-300 text-[10px] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setConfirmDeleteId(model.id)}
                            disabled={bridgeOffline}
                            className="p-1.5 rounded-lg border border-white/10 hover:border-rose-500/40 hover:bg-rose-500/15 text-zinc-400 hover:text-rose-300 cursor-pointer"
                            title="Delete model from disk"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    ) : (
                      <button
                        onClick={() => void handleQueueDownload(model.id)}
                        disabled={bridgeOffline || !bgEnabled}
                        className="px-3 py-1.5 rounded-lg bg-[#F04B5B] hover:bg-[#E13849] disabled:opacity-45 text-white text-[10.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        title={bgEnabled ? 'Download smoothly in background' : 'Enable Background Downloads above first'}
                      >
                        <Download className="w-3.5 h-3.5" />
                        {model.partialBytes > 0 ? 'Resume in Background' : 'Download in Background'}
                      </button>
                    )}
                  </div>
                </div>

                {job && (
                  <div className="mt-2.5 pt-2 border-t border-white/[0.08] space-y-1">
                    <div className="flex items-center justify-between text-[10.5px]">
                      <span className="text-cyan-200 inline-flex items-center gap-1.5">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        {job.message}
                      </span>
                      <span className="font-mono text-zinc-200">
                        {job.percent}% · {formatBytesHuman(job.bytesDownloaded)} / {formatBytesHuman(job.totalBytes)} · {job.speedText}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#F04B5B] to-cyan-400 transition-all"
                        style={{ width: `${Math.max(3, job.percent)}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
