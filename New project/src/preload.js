const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('workmode', {
  getConfig: () => ipcRenderer.invoke('config:get'),
  saveConfig: (config) => ipcRenderer.invoke('config:save', config),
  closeAllExcept: (scenario) => ipcRenderer.invoke('actions:closeAllExcept', scenario),
  runScenario: (scenario) => ipcRenderer.invoke('actions:runScenario', scenario)
});
