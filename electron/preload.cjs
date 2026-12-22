const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('offerly', {
  platform: process.platform,
  sttOffline: {
    init: () => ipcRenderer.invoke('stt:offline:init'),
    feed: (pcmBase64) => ipcRenderer.invoke('stt:offline:feed', pcmBase64),
    reset: () => ipcRenderer.invoke('stt:offline:reset'),
  },
  fetchUrl: (url) => ipcRenderer.invoke('kb:fetchUrl', url),
});
