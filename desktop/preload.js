const { contextBridge } = require('electron');

// Info minimale e dobishme për UI-në (pa akses te Node/DOM)
contextBridge.exposeInMainWorld('likasysDesktop', {
  isDesktop: true,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
  },
});
