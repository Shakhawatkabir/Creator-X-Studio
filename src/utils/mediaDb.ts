/**
 * Persistent browser IndexedDB media vault (`creator-x-media-db`).
 * Stores large uploaded/recorded/generated Images, Videos, and Audio Blobs
 * so they survive page reloads without hitting localStorage's ~5MB ceiling.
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

export function createMediaKey(prefix = 'blob'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function saveMediaBlob(
  blob: Blob,
  name = 'media',
  explicitId?: string
): Promise<{ mediaId: string; objectUrl: string }> {
  const mediaId = explicitId || createMediaKey('med');
  const objectUrl = URL.createObjectURL(blob);
  liveUrlCache.set(mediaId, objectUrl);

  try {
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
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Even if IDB fails (e.g. private browsing), still return usable live objectUrl
  }

  return { mediaId, objectUrl };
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

export async function deleteMediaBlob(mediaId: string): Promise<void> {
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

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
