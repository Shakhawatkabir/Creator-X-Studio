import { useEffect, useState } from 'react';
import { acquireMediaObjectUrl, releaseMediaObjectUrl } from '../utils/mediaDb';

/**
 * Resolves an IndexedDB `mediaId` to a live browser ObjectURL (`blob:...`)
 * and automatically decrements ref-count / calls `URL.revokeObjectURL` on cleanup.
 * Falls back to `fallbackUrl` when `mediaId` is not set.
 */
export function useResolvedMediaUrl(
  mediaId?: string,
  fallbackUrl?: string
): string | undefined {
  const [resolved, setResolved] = useState<string | undefined>(fallbackUrl);

  useEffect(() => {
    if (!mediaId) {
      setResolved(fallbackUrl);
      return;
    }

    let cancelled = false;
    acquireMediaObjectUrl(mediaId).then((objectUrl) => {
      if (!cancelled) {
        setResolved(objectUrl || fallbackUrl);
      }
    });

    return () => {
      cancelled = true;
      releaseMediaObjectUrl(mediaId);
    };
  }, [mediaId, fallbackUrl]);

  return resolved;
}
