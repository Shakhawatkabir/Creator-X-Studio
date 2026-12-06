import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function autoStartLocalBridge(): Plugin {
  return {
    name: 'creator-x-auto-local-bridge',
    apply: 'serve',
    configureServer(server) {
      const dynImport = new Function('specifier', 'return import(specifier)') as (
        specifier: string
      ) => Promise<Record<string, unknown>>;

      void (async () => {
        try {
          const netMod = (await dynImport('node:net')) as {
            createConnection: (opts: { host: string; port: number }) => {
              once: (ev: string, cb: () => void) => void;
              setTimeout: (ms: number, cb: () => void) => void;
              destroy: () => void;
            };
          };
          const cpMod = (await dynImport('node:child_process')) as {
            spawn: (
              cmd: string,
              args: string[],
              opts: { cwd?: string; stdio?: string; windowsHide?: boolean }
            ) => { killed: boolean; kill: () => void };
          };
          const pathMod = (await dynImport('node:path')) as {
            resolve: (...parts: string[]) => string;
          };

          const isPortOpen = await new Promise<boolean>((resolve) => {
            const socket = netMod.createConnection({ host: '127.0.0.1', port: 4310 });
            socket.once('connect', () => {
              socket.destroy();
              resolve(true);
            });
            socket.once('error', () => {
              socket.destroy();
              resolve(false);
            });
            socket.setTimeout(500, () => {
              socket.destroy();
              resolve(false);
            });
          });

          if (!isPortOpen) {
            const bridgeEntry = pathMod.resolve('server', 'index.mjs');
            const proc = cpMod.spawn('node', [bridgeEntry], {
              stdio: 'ignore',
              windowsHide: true,
            });
            server.httpServer?.once('close', () => {
              if (!proc.killed) {
                try {
                  proc.kill();
                } catch {
                  // ignore
                }
              }
            });
          }
        } catch {
          // non-fatal if sandbox blocks local spawn
        }
      })();
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: mode === 'electron' ? './' : '/',
  plugins: [react(), tailwindcss(), autoStartLocalBridge()],
  server: {
    port: 5173,
    strictPort: false,
    proxy: {
      '/api/ai': {
        target: 'http://127.0.0.1:4310',
        changeOrigin: false,
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'zustand'],
          'icons-vendor': ['lucide-react'],
        },
      },
    },
  },
}));
