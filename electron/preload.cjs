const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('creatorXDesktop', {
  isDesktopApp: true,
  platform: process.platform,
  getBridgeToken: () => ipcRenderer.invoke('bridge:get-token'),
});
