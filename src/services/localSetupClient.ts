import { bridgeFetch } from '../utils/bridgeClient';
import type { LocalModelCategory } from '../data/localModels';

export interface InstalledModelState {
  id: string;
  name: string;
  filename: string;
  subdir: 'checkpoints' | 'upscale_models';
  category: LocalModelCategory;
  sizeMb: number;
  vramGb: string;
  recommended?: boolean;
  description: string;
  bestFor: string[];
  installed: boolean;
  bytesOnDisk: number;
  partialBytes: number;
  filePath: string;
}

export interface LocalSetupJob {
  id: string;
  kind: 'download' | 'update';
  targetId: string;
  label: string;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  percent: number;
  bytesDownloaded: number;
  totalBytes: number;
  speedText: string;
  message: string;
  startedAt: number;
  finishedAt?: number;
}

export interface LocalComfyUpdateInfo {
  gitAvailable: boolean;
  localSha?: string;
  remoteSha?: string;
  commitsBehind?: number;
  updateAvailable?: boolean;
  checkedAt?: number;
  error?: string;
}

export interface LocalSetupStatus {
  comfyDir: string;
  exists: boolean;
  venvExists: boolean;
  startScriptExists: boolean;
  comfyRunning: boolean;
  extraCheckpoints: string[];
  models: InstalledModelState[];
  updateInfo: LocalComfyUpdateInfo | null;
  jobs: LocalSetupJob[];
}

export async function fetchLocalSetupStatus(
  bridgeUrl: string,
  comfyDir?: string
): Promise<LocalSetupStatus> {
  const query = comfyDir?.trim()
    ? `?comfyDir=${encodeURIComponent(comfyDir.trim())}`
    : '';
  const res = await bridgeFetch(bridgeUrl, `/api/local-setup/status${query}`);
  if (!res.ok) throw new Error(`Bridge status error (${res.status})`);
  return res.json();
}

export async function fetchLocalSetupJobs(bridgeUrl: string): Promise<LocalSetupJob[]> {
  const res = await bridgeFetch(bridgeUrl, '/api/local-setup/jobs');
  if (!res.ok) throw new Error(`Bridge jobs error (${res.status})`);
  const data = await res.json();
  return Array.isArray(data?.jobs) ? data.jobs : [];
}

export async function startLocalComfyUi(
  bridgeUrl: string,
  comfyDir?: string,
  cpuTextEncoderSafeguard = true
): Promise<{ ok: boolean; alreadyRunning?: boolean; message?: string }> {
  const res = await bridgeFetch(bridgeUrl, '/api/local-setup/start-comfyui', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ comfyDir, cpuTextEncoderSafeguard }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `Failed to start ComfyUI (${res.status})`);
  return data;
}

export async function startBackgroundModelDownload(
  bridgeUrl: string,
  modelId: string,
  comfyDir?: string
): Promise<LocalSetupJob> {
  const res = await bridgeFetch(bridgeUrl, '/api/local-setup/download-model', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ modelId, comfyDir }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `Failed to queue download (${res.status})`);
  return data.job;
}

export async function cancelLocalSetupJob(
  bridgeUrl: string,
  jobId: string
): Promise<void> {
  const res = await bridgeFetch(bridgeUrl, '/api/local-setup/cancel-job', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobId }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || `Failed to cancel job (${res.status})`);
  }
}

export async function deleteLocalModel(
  bridgeUrl: string,
  modelId: string,
  comfyDir?: string
): Promise<void> {
  const res = await bridgeFetch(bridgeUrl, '/api/local-setup/delete-model', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ modelId, comfyDir }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || `Failed to delete model (${res.status})`);
  }
}

export async function checkLocalComfyUpdate(
  bridgeUrl: string,
  comfyDir?: string
): Promise<LocalComfyUpdateInfo> {
  const res = await bridgeFetch(bridgeUrl, '/api/local-setup/check-update', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ comfyDir }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `Update check failed (${res.status})`);
  return data;
}

export async function startBackgroundComfyUpdate(
  bridgeUrl: string,
  comfyDir?: string,
  cpuTextEncoderSafeguard = true
): Promise<LocalSetupJob> {
  const res = await bridgeFetch(bridgeUrl, '/api/local-setup/update-comfyui', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ comfyDir, cpuTextEncoderSafeguard }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `Failed to start update (${res.status})`);
  return data.job;
}
