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
  getCacheSize: (options) => ipcRenderer.invoke('get-cache-size', options),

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
  openIncognitoWindow: () => ipcRenderer.invoke('open-incognito-window'),

  // Open New Window (Ctrl+N)
  openNewWindow: () => ipcRenderer.invoke('open-new-window'),

  // Quit Application (Ctrl+Shift+Q)
  quitApp: () => ipcRenderer.invoke('app-quit'),

  // Print Page (Ctrl+P)
  printPage: () => ipcRenderer.invoke('print-page'),

  // Separate Profile Browser Window
  openProfileWindow: (profileId, profileName) => ipcRenderer.invoke('open-profile-window', { profileId, profileName }),

  // Find-in-page
  findInPage: (text, options) => ipcRenderer.invoke('find-in-page', text, options),
  stopFindInPage: (action) => ipcRenderer.invoke('stop-find-in-page', action),

  // Fullscreen
  toggleFullscreen: () => ipcRenderer.invoke('toggle-fullscreen'),
  isFullscreen: () => ipcRenderer.invoke('is-fullscreen'),

  // Listen for new tab creation from main process (e.g. Gmail account switching, target=_blank links)
  onOpenTab: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('open-tab-from-main', handler);
    return () => ipcRenderer.removeListener('open-tab-from-main', handler);
  },

  // Browser-wide window, popup & JS dialog awareness
  getOwnWindowId: () => ipcRenderer.invoke('get-own-window-id'),
  getBrowserWindows: () => ipcRenderer.invoke('get-browser-windows'),
  focusBrowserWindow: (windowId) => ipcRenderer.invoke('focus-browser-window', windowId),
  closeBrowserWindow: (windowId) => ipcRenderer.invoke('close-browser-window', windowId),
  executeInWebContents: (webContentsId, script) => ipcRenderer.invoke('execute-in-webcontents', { webContentsId, script }),
  setUnloadPolicy: (webContentsId, allowOnce = true) => ipcRenderer.invoke('set-unload-policy', { webContentsId, allowOnce }),
  onBrowserWindowsChanged: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('browser-windows-changed', handler);
    return () => ipcRenderer.removeListener('browser-windows-changed', handler);
  },
  onPopupOpened: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('popup-opened', handler);
    return () => ipcRenderer.removeListener('popup-opened', handler);
  },
  onJsDialogEvent: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('js-dialog-event', handler);
    return () => ipcRenderer.removeListener('js-dialog-event', handler);
  },

  // Downloads management
  onDownloadStarted: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('download-started', handler);
    return () => ipcRenderer.removeListener('download-started', handler);
  },
  onDownloadProgress: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('download-progress', handler);
    return () => ipcRenderer.removeListener('download-progress', handler);
  },
  onDownloadCompleted: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('download-completed', handler);
    return () => ipcRenderer.removeListener('download-completed', handler);
  },
  pauseDownload: (id) => ipcRenderer.invoke('download-pause', id),
  resumeDownload: (id) => ipcRenderer.invoke('download-resume', id),
  cancelDownload: (id) => ipcRenderer.invoke('download-cancel', id),
  openDownloadedFile: (filePath) => ipcRenderer.invoke('download-open-file', filePath),
  showInFolder: (filePath) => ipcRenderer.invoke('download-show-in-folder', filePath),
  getDownloadsPath: () => ipcRenderer.invoke('get-downloads-path'),
});
