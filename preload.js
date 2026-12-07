const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('folioDesktop', {
  ready: () => ipcRenderer.invoke('ready'),
  save: file => ipcRenderer.invoke('save', file),
  printers: () => ipcRenderer.invoke('printers'),
  print: job => ipcRenderer.invoke('print', job),
  onOpen: cb => ipcRenderer.on('open-files', (_e, files) => cb(files)),
  onMenu: cb => ipcRenderer.on('menu', (_e, key) => cb(key)),
});
