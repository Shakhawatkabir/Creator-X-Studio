/**
 * Creator X Studio — Electron Desktop App Entry.
 * Generates a cryptographic BRIDGE_SESSION_TOKEN, injects it into the spawned
 * loopback Local Bridge (`server/index.mjs`), and exposes it securely to the renderer via IPC.
 */
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const crypto = require('node:crypto');
const path = require('node:path');
const { spawn } = require('node:child_process');

let mainWindow = null;
let bridgeProcess = null;

const BRIDGE_SESSION_TOKEN =
  (process.env.BRIDGE_SESSION_TOKEN || '').trim() || crypto.randomBytes(32).toString('hex');

ipcMain.handle('bridge:get-token', () => BRIDGE_SESSION_TOKEN);

function startLocalBridge() {
  const bridgeScript = path.join(__dirname, '..', 'server', 'index.mjs');
  bridgeProcess = spawn(process.execPath, [bridgeScript], {
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      BRIDGE_SESSION_TOKEN,
    },
    stdio: 'inherit',
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#131419',
    title: 'Creator X Studio',
    autoHideMenuBar: true,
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
  createWindow();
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
