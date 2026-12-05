/**
 * Authenticated Local Bridge HTTP Client (`bridgeFetch`).
 * Resolves `BRIDGE_SESSION_TOKEN` from:
 * 1. Electron `contextBridge` (`window.creatorXDesktop.getBridgeToken()`)
 * 2. Local Vite env (`VITE_BRIDGE_SESSION_TOKEN`)
 * 3. Loopback `/auth/handshake` exchange (strictly origin-checked by `server/index.mjs`)
 * Automatically attaches `Authorization: Bearer <token>` on all `/api/*` requests
 * and re-handshakes once on `401` if the bridge server was restarted.
 */

interface CreatorXDesktopBridge {
  isDesktopApp?: boolean;
  platform?: string;
  getBridgeToken?: () => Promise<string>;
}

let cachedSessionToken: string | null = null;
let inflightHandshake: Promise<string | null> | null = null;

async function resolveBridgeToken(baseUrl: string, forceRefresh = false): Promise<string | null> {
  if (!forceRefresh && cachedSessionToken) {
    return cachedSessionToken;
  }

  // 1. Electron preload IPC injection
  if (typeof window !== 'undefined') {
    const desktop = (window as unknown as { creatorXDesktop?: CreatorXDesktopBridge })
      .creatorXDesktop;
    if (desktop?.getBridgeToken) {
      try {
        const ipcToken = await desktop.getBridgeToken();
        if (ipcToken) {
          cachedSessionToken = ipcToken;
          return ipcToken;
        }
      } catch {
        // continue
      }
    }
  }

  // 2. Vite local env variable (if set in .env.local)
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const envToken = env?.VITE_BRIDGE_SESSION_TOKEN?.trim();
  if (!forceRefresh && envToken) {
    cachedSessionToken = envToken;
    return envToken;
  }

  // 3. Loopback origin-verified handshake
  if (!inflightHandshake) {
    inflightHandshake = (async () => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 1600);
        const res = await fetch(`${baseUrl}/auth/handshake`, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            'X-CreatorX-Client': 'studio-local',
          },
          body: '{}',
        });
        clearTimeout(timer);
        if (!res.ok) return null;
        const data = (await res.json()) as { token?: string };
        if (data?.token) {
          cachedSessionToken = data.token;
          return data.token;
        }
        return null;
      } catch {
        return null;
      } finally {
        inflightHandshake = null;
      }
    })();
  }

  return inflightHandshake;
}

export async function bridgeFetch(
  baseUrl: string,
  apiPath: string,
  init: RequestInit = {}
): Promise<Response> {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const token = await resolveBridgeToken(cleanBase, false);

  const buildHeaders = (tok: string | null): Headers => {
    const h = new Headers(init.headers || {});
    if (tok) {
      h.set('Authorization', `Bearer ${tok}`);
    }
    return h;
  };

  let res = await fetch(`${cleanBase}${apiPath}`, {
    ...init,
    headers: buildHeaders(token),
  });

  // If bridge restarted with a fresh random token, re-handshake once seamlessly
  if (res.status === 401) {
    const refreshed = await resolveBridgeToken(cleanBase, true);
    if (refreshed && refreshed !== token) {
      res = await fetch(`${cleanBase}${apiPath}`, {
        ...init,
        headers: buildHeaders(refreshed),
      });
    }
  }

  return res;
}
