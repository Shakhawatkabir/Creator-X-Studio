/**
 * Creator X Studio — Electron Desktop App Entry (Windows Installer + Online Auto-Updater)
 * - Generates a cryptographic BRIDGE_SESSION_TOKEN and spawns the local bridge (`server/index.mjs`)
 * - Uses `electron-updater` to check, download, and install online updates from GitHub Releases
 * - Exposes secure IPC channels via `preload.cjs`
 */
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

let autoUpdater = null;
try {
  ({ autoUpdater } = require('electron-updater'));
} catch {
  autoUpdater = null;
}

let mainWindow = null;
let bridgeProcess = null;

const BRIDGE_SESSION_TOKEN =
  (process.env.BRIDGE_SESSION_TOKEN || '').trim() || crypto.randomBytes(32).toString('hex');

function sendUpdateStatus(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('updater:status', payload);
  }
}

function resolveBridgeScript() {
  if (app.isPackaged) {
    const prodPath = path.join(process.resourcesPath, 'server', 'index.mjs');
    if (fs.existsSync(prodPath)) return prodPath;
  }
  return path.join(__dirname, '..', 'server', 'index.mjs');
}

function resolveWindowIcon() {
  const candidates = [
    path.join(__dirname, '..', 'build', 'icon.ico'),
    path.join(process.resourcesPath || '', 'build', 'icon.ico'),
    path.join(__dirname, '..', 'build', 'icon.png'),
  ];
  return candidates.find((p) => p && fs.existsSync(p));
}

function startLocalBridge() {
  const bridgeScript = resolveBridgeScript();
  if (!fs.existsSync(bridgeScript)) return;
  bridgeProcess = spawn(process.execPath, [bridgeScript], {
    cwd: path.join(__dirname, '..'),
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      BRIDGE_SESSION_TOKEN,
    },
    stdio: 'inherit',
  });
  bridgeProcess.on('error', () => {
    bridgeProcess = null;
  });
}

function setupAutoUpdater() {
  if (!autoUpdater) return;
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    sendUpdateStatus({ state: 'checking', message: 'Checking for online updates...' });
  });
  autoUpdater.on('update-available', (info) => {
    sendUpdateStatus({
      state: 'available',
      version: info?.version || 'new',
      message: `Update v${info?.version || ''} is available online.`,
    });
  });
  autoUpdater.on('update-not-available', () => {
    sendUpdateStatus({
      state: 'up-to-date',
      version: app.getVersion(),
      message: `Creator X Studio v${app.getVersion()} is up to date.`,
    });
  });
  autoUpdater.on('download-progress', (progress) => {
    sendUpdateStatus({
      state: 'downloading',
      percent: Math.round(progress?.percent || 0),
      message: `Downloading update (${Math.round(progress?.percent || 0)}%)...`,
    });
  });
  autoUpdater.on('update-downloaded', (info) => {
    sendUpdateStatus({
      state: 'downloaded',
      version: info?.version || '',
      message: `Update v${info?.version || ''} downloaded. Restart to install.`,
    });
  });
  autoUpdater.on('error', (err) => {
    sendUpdateStatus({
      state: 'error',
      message: err?.message || 'Could not reach update server.',
    });
  });
}

// Secure IPC Handlers
ipcMain.handle('bridge:get-token', () => BRIDGE_SESSION_TOKEN);
ipcMain.handle('app:get-version', () => app.getVersion());

ipcMain.handle('updater:check', async () => {
  if (!autoUpdater || !app.isPackaged) {
    const info = {
      state: 'dev-mode',
      version: app.getVersion(),
      message: `Running v${app.getVersion()} (Online auto-update activates in installed Windows .exe).`,
    };
    sendUpdateStatus(info);
    return info;
  }
  try {
    await autoUpdater.checkForUpdates();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Update check failed' };
  }
});

ipcMain.handle('updater:download', async () => {
  if (!autoUpdater || !app.isPackaged) return { ok: false };
  try {
    await autoUpdater.downloadUpdate();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Download failed' };
  }
});

ipcMain.handle('updater:install', () => {
  if (!autoUpdater || !app.isPackaged) return { ok: false };
  if (bridgeProcess) {
    bridgeProcess.kill();
    bridgeProcess = null;
  }
  autoUpdater.quitAndInstall(false, true);
  return { ok: true };
});

function createWindow() {
  const icon = resolveWindowIcon();
  mainWindow = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#131419',
    title: 'Creator X Studio',
    icon,
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#111216',
      symbolColor: '#e4e4e7',
      height: 32,
    },
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const startUrl = process.env.ELECTRON_START_URL;
  if (startUrl) {
    mainWindow.loadURL(startUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  startLocalBridge();
  setupAutoUpdater();
  createWindow();

  if (app.isPackaged && autoUpdater) {
    setTimeout(() => {
      autoUpdater.checkForUpdates().catch(() => {});
    }, 4000);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (bridgeProcess) {
    bridgeProcess.kill();
    bridgeProcess = null;
  }
  if (process.platform !== 'darwin') app.quit();
});
