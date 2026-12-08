/**
 * Persistent browser IndexedDB media vault (`creator-x-media-db`).
 * Stores ALL large uploaded/recorded/generated Images, Videos, and Audio Blobs
 * so Zustand/localStorage only stores lightweight `mediaId` references.
 */

const DB_NAME = 'creator-x-media-db';
const DB_VERSION = 1;
const STORE_NAME = 'media_blobs';

interface StoredMediaRecord {
  id: string;
  blob: Blob;
  mime: string;
  name: string;
  size: number;
  createdAt: string;
}

const liveUrlCache = new Map<string, string>();
const urlRefCounts = new Map<string, number>();
let dbPromise: Promise<IDBDatabase> | null = null;

function openMediaDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB unavailable in this environment'));
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
    });
  }
  return dbPromise;
}

export function createMediaKey(prefix = 'med'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    throw new Error('Malformed data URL');
  }
  const header = dataUrl.slice(0, commaIdx);
  const base64 = dataUrl.slice(commaIdx + 1);
  const mimeMatch = header.match(/data:([^;]+)/i);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function saveMediaBlob(
  blob: Blob,
  name = 'media',
  explicitId?: string
): Promise<{ mediaId: string; objectUrl: string }> {
  const mediaId = explicitId || createMediaKey('med');
  const existingUrl = liveUrlCache.get(mediaId);
  const objectUrl = existingUrl || URL.createObjectURL(blob);
  if (!existingUrl) {
    liveUrlCache.set(mediaId, objectUrl);
  }

  const db = await openMediaDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const record: StoredMediaRecord = {
      id: mediaId,
      blob,
      mime: blob.type || 'application/octet-stream',
      name,
      size: blob.size,
      createdAt: new Date().toISOString(),
    };
    store.put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB write failed'));
  });

  return { mediaId, objectUrl };
}

/**
 * Universal image-to-IndexedDB persister:
 * - `File` / `Blob` -> saved to IndexedDB, returns `{ mediaId, url: objectUrl }`
 * - `data:image/*;base64,...` -> decoded to `Blob`, saved to IndexedDB, returns `{ mediaId, url: objectUrl }`
 * - `blob:...` -> fetched & saved to IndexedDB, returns `{ mediaId, url: objectUrl }`
 * - `https://...` -> attempts CORS fetch into IndexedDB; if opaque/CORS-restricted, returns `{ mediaId: undefined, url }` (tiny external URL, zero Base64 bloat).
 */
export async function persistImageSourceToVault(
  source: File | Blob | string,
  name = 'image.png'
): Promise<{ mediaId?: string; url: string }> {
  if (source instanceof Blob) {
    const fileName = source instanceof File && source.name ? source.name : name;
    const { mediaId, objectUrl } = await saveMediaBlob(source, fileName);
    return { mediaId, url: objectUrl };
  }

  const trimmed = source.trim();
  if (!trimmed) {
    throw new Error('Empty image source');
  }

  if (trimmed.startsWith('data:')) {
    const blob = dataUrlToBlob(trimmed);
    const { mediaId, objectUrl } = await saveMediaBlob(blob, name);
    return { mediaId, url: objectUrl };
  }

  if (trimmed.startsWith('blob:')) {
    const res = await fetch(trimmed);
    const blob = await res.blob();
    const { mediaId, objectUrl } = await saveMediaBlob(blob, name);
    return { mediaId, url: objectUrl };
  }

  // External https: URL — attempt to cache Blob in IndexedDB; gracefully keep external URL if CORS prevents reading bytes
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(trimmed, { signal: controller.signal, mode: 'cors' });
    clearTimeout(timer);
    if (res.ok) {
      const blob = await res.blob();
      if (blob.size > 0) {
        const { mediaId, objectUrl } = await saveMediaBlob(blob, name);
        return { mediaId, url: objectUrl };
      }
    }
  } catch {
    // External image host did not allow CORS blob read; safe to keep lightweight https:// URL reference
  }
  return { mediaId: undefined, url: trimmed };
}

export async function inspectMediaRecord(mediaId: string): Promise<{
  exists: boolean;
  sizeBytes?: number;
  mime?: string;
  name?: string;
  createdAt?: string;
}> {
  if (!mediaId) return { exists: false };
  try {
    const db = await openMediaDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(mediaId);
      req.onsuccess = () => {
        const rec = req.result as StoredMediaRecord | undefined;
        if (!rec) {
          resolve({ exists: false });
          return;
        }
        resolve({
          exists: true,
          sizeBytes: rec.size || rec.blob?.size || 0,
          mime: rec.mime,
          name: rec.name,
          createdAt: rec.createdAt,
        });
      };
      req.onerror = () => resolve({ exists: false });
    });
  } catch {
    return { exists: false };
  }
}

export async function findMissingMediaIds(mediaIds: string[]): Promise<string[]> {
  const unique = Array.from(new Set(mediaIds.filter(Boolean)));
  if (unique.length === 0) return [];
  const checks = await Promise.all(
    unique.map(async (id) => ({ id, info: await inspectMediaRecord(id) }))
  );
  return checks.filter((c) => !c.info.exists).map((c) => c.id);
}

export async function loadMediaBlob(mediaId: string): Promise<Blob | null> {
  try {
    const db = await openMediaDb();
    return await new Promise<Blob | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(mediaId);
      req.onsuccess = () => {
        const rec = req.result as StoredMediaRecord | undefined;
        resolve(rec?.blob ?? null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function getMediaObjectUrl(mediaId: string): Promise<string | null> {
  const cached = liveUrlCache.get(mediaId);
  if (cached) return cached;
  const blob = await loadMediaBlob(mediaId);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  liveUrlCache.set(mediaId, url);
  return url;
}

/**
 * Ref-counted ObjectURL acquisition for React components.
 * Pair with `releaseMediaObjectUrl(mediaId)` on unmount to safely call `URL.revokeObjectURL`.
 */
export async function acquireMediaObjectUrl(mediaId: string): Promise<string | null> {
  const nextCount = (urlRefCounts.get(mediaId) ?? 0) + 1;
  urlRefCounts.set(mediaId, nextCount);
  const url = await getMediaObjectUrl(mediaId);
  if (!url) {
    urlRefCounts.set(mediaId, Math.max(0, (urlRefCounts.get(mediaId) ?? 1) - 1));
    return null;
  }
  return url;
}

export function releaseMediaObjectUrl(mediaId: string): void {
  const current = urlRefCounts.get(mediaId) ?? 0;
  if (current <= 1) {
    urlRefCounts.delete(mediaId);
    const cached = liveUrlCache.get(mediaId);
    if (cached) {
      URL.revokeObjectURL(cached);
      liveUrlCache.delete(mediaId);
    }
  } else {
    urlRefCounts.set(mediaId, current - 1);
  }
}

export async function deleteMediaBlob(mediaId: string): Promise<void> {
  urlRefCounts.delete(mediaId);
  const cached = liveUrlCache.get(mediaId);
  if (cached) {
    URL.revokeObjectURL(cached);
    liveUrlCache.delete(mediaId);
  }
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(mediaId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

export async function getMediaStorageStats(): Promise<{ count: number; totalBytes: number }> {
  try {
    const db = await openMediaDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const list = (req.result as StoredMediaRecord[]) || [];
        const totalBytes = list.reduce((acc, r) => acc + (r.size || r.blob?.size || 0), 0);
        resolve({ count: list.length, totalBytes });
      };
      req.onerror = () => resolve({ count: 0, totalBytes: 0 });
    });
  } catch {
    return { count: 0, totalBytes: 0 };
  }
}

export function clearMediaObjectUrlCache(): number {
  let cleared = 0;
  for (const [id, url] of liveUrlCache.entries()) {
    if ((urlRefCounts.get(id) ?? 0) <= 0) {
      URL.revokeObjectURL(url);
      liveUrlCache.delete(id);
      cleared++;
    }
  }
  return cleared;
}

export async function purgeUnusedMedia(
  referencedIds: Set<string>
): Promise<{ deletedCount: number; freedBytes: number }> {
  try {
    const db = await openMediaDb();
    const records = await new Promise<StoredMediaRecord[]>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as StoredMediaRecord[]) || []);
      req.onerror = () => resolve([]);
    });

    let deletedCount = 0;
    let freedBytes = 0;
    for (const rec of records) {
      if (!referencedIds.has(rec.id)) {
        await deleteMediaBlob(rec.id);
        deletedCount++;
        freedBytes += rec.size || rec.blob?.size || 0;
      }
    }
    return { deletedCount, freedBytes };
  } catch {
    return { deletedCount: 0, freedBytes: 0 };
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
