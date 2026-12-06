const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('creatorXDesktop', {
  isDesktopApp: true,
  platform: process.platform,
  getBridgeToken: () => ipcRenderer.invoke('bridge:get-token'),
  getAppVersion: () => ipcRenderer.invoke('app:get-version'),
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
  downloadUpdate: () => ipcRenderer.invoke('updater:download'),
  installUpdate: () => ipcRenderer.invoke('updater:install'),
  onUpdateStatus: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('updater:status', listener);
    return () => ipcRenderer.removeListener('updater:status', listener);
  },
});
