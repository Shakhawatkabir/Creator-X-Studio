const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('creatorXDesktop', {
  isDesktopApp: true,
  platform: process.platform,
});
