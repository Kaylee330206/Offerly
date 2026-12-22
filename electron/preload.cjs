const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('offerly', {
  platform: process.platform,
  sttOffline: {
    init: () => ipcRenderer.invoke('stt:offline:init'),
    feed: (pcmBase64) => ipcRenderer.invoke('stt:offline:feed', pcmBase64),
    reset: () => ipcRenderer.invoke('stt:offline:reset'),
  },
  fetchUrl: (url) => ipcRenderer.invoke('kb:fetchUrl', url),
  llm: {
    test: (payload) => ipcRenderer.invoke('llm:test', payload),
    stream: (payload) => ipcRenderer.invoke('llm:stream', payload),
    abort: (id) => ipcRenderer.send('llm:abort', id),
    onDelta: (cb) => {
      const handler = (_e, msg) => cb(msg);
      ipcRenderer.on('llm:delta', handler);
      return () => ipcRenderer.removeListener('llm:delta', handler);
    },
  },
});
