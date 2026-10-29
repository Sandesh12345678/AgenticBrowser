const { contextBridge, ipcRenderer } = require('electron');

// Expose safe, structured APIs to the React renderer
contextBridge.exposeInMainWorld('electronAPI', {
  // Window controls
  minimizeWindow: () => ipcRenderer.invoke('window-minimize'),
  maximizeWindow: () => ipcRenderer.invoke('window-maximize'),
  closeWindow: () => ipcRenderer.invoke('window-close'),
  isMaximized: () => ipcRenderer.invoke('window-is-maximized'),

  // Cache & Storage management
  clearCache: (options) => ipcRenderer.invoke('clear-cache', options),
  getCacheSize: () => ipcRenderer.invoke('get-cache-size'),

  // DevTools
  openDevTools: () => ipcRenderer.invoke('open-devtools'),

  // Navigation & Zoom
  setZoomLevel: (level) => ipcRenderer.invoke('set-zoom', level),
  getZoomLevel: () => ipcRenderer.invoke('get-zoom'),

  // Platform info
  platform: process.platform,

  // App version & info
  getAppVersion: () => ipcRenderer.invoke('get-app-version'),

  // Separate Incognito Browser Window
  openIncognitoWindow: () => ipcRenderer.invoke('open-incognito-window')
});
