const { app, BrowserWindow, ipcMain, session, globalShortcut } = require('electron');
const path = require('path');

let mainWindow = null;
const openWindows = new Set();

function setupWebviewSecurity(win) {
  win.webContents.on('will-attach-webview', (event, webPreferences, params) => {
    delete webPreferences.preload;
    webPreferences.nodeIntegration = false;
    webPreferences.contextIsolation = true;
    webPreferences.allowRunningInsecureContent = false;
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 900,
    minHeight: 600,
    frame: false, // Frameless for custom modern Chrome-like tab bar and title bar
    backgroundColor: '#0f172a',
    title: 'AI-Browser',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      webviewTag: true, // Enables <webview> for multi-tab rendering
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  openWindows.add(mainWindow);
  setupWebviewSecurity(mainWindow);

  const isDev = process.env.NODE_ENV !== 'production';
  const startUrl = isDev 
    ? 'http://localhost:5173' 
    : `file://${path.join(__dirname, '../frontend/dist/index.html')}`;

  mainWindow.loadURL(startUrl).catch(err => {
    console.error('Failed to load start URL:', err);
    if (isDev) {
      setTimeout(() => mainWindow && mainWindow.loadURL(startUrl), 1500);
    }
  });

  mainWindow.on('closed', () => {
    openWindows.delete(mainWindow);
    mainWindow = null;
  });
}

function createIncognitoWindow() {
  const incognitoSessionId = 'incognito_' + Date.now();
  const incognitoWin = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 900,
    minHeight: 600,
    frame: false,
    backgroundColor: '#0a0614',
    title: 'AI-Browser (Incognito)',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      webviewTag: true,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      partition: incognitoSessionId
    }
  });

  openWindows.add(incognitoWin);
  setupWebviewSecurity(incognitoWin);

  const isDev = process.env.NODE_ENV !== 'production';
  const startUrl = isDev 
    ? 'http://localhost:5173?incognito=true' 
    : `file://${path.join(__dirname, '../frontend/dist/index.html')}?incognito=true`;

  incognitoWin.loadURL(startUrl).catch(err => {
    console.error('Failed to load incognito URL:', err);
  });

  incognitoWin.on('closed', () => {
    openWindows.delete(incognitoWin);
  });

  return incognitoWin;
}

// App lifecycle
app.whenReady().then(() => {
  const chromeUserAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  session.defaultSession.setUserAgent(chromeUserAgent);

  createWindow();

  // Register shortcut for new incognito browser window (Ctrl+Shift+N)
  try {
    globalShortcut.register('CommandOrControl+Shift+N', () => {
      createIncognitoWindow();
    });
  } catch (err) {
    console.warn('Failed to register global shortcut:', err);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Helper to get target window from event sender
function getTargetWindow(event) {
  if (event && event.sender) {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win) return win;
  }
  return mainWindow || BrowserWindow.getFocusedWindow() || null;
}

// ================= IPC HANDLERS =================

// Open Separate Incognito Window Handler
ipcMain.handle('open-incognito-window', () => {
  const win = createIncognitoWindow();
  return { success: true, windowId: win.id };
});

// Window control handlers (dynamic for active window)
ipcMain.handle('window-minimize', (event) => {
  const win = getTargetWindow(event);
  if (win) win.minimize();
});

ipcMain.handle('window-maximize', (event) => {
  const win = getTargetWindow(event);
  if (!win) return false;
  if (win.isMaximized()) {
    win.unmaximize();
    return false;
  } else {
    win.maximize();
    return true;
  }
});

ipcMain.handle('window-close', (event) => {
  const win = getTargetWindow(event);
  if (win) win.close();
});

ipcMain.handle('window-is-maximized', (event) => {
  const win = getTargetWindow(event);
  return win ? win.isMaximized() : false;
});

// Cache & Browsing Data Management
ipcMain.handle('clear-cache', async (event, options = {}) => {
  try {
    const storagesToClear = [];
    if (options.cache !== false) {
      await session.defaultSession.clearCache();
      storagesToClear.push('caches', 'cachestorage');
    }
    if (options.cookies) storagesToClear.push('cookies');
    if (options.storage) storagesToClear.push('localstorage', 'indexdb', 'websql');

    if (storagesToClear.length > 0) {
      await session.defaultSession.clearStorageData({
        storages: storagesToClear
      });
    }

    return { success: true, message: 'Browsing cache cleared successfully' };
  } catch (err) {
    console.error('Failed to clear cache:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('get-cache-size', async () => {
  try {
    const bytes = await session.defaultSession.getCacheSize();
    const mb = (bytes / (1024 * 1024)).toFixed(2);
    return { bytes, mb: `${mb} MB` };
  } catch (err) {
    return { bytes: 0, mb: '0.00 MB' };
  }
});

// DevTools
ipcMain.handle('open-devtools', (event) => {
  const win = getTargetWindow(event);
  if (win) {
    win.webContents.toggleDevTools();
  }
});

// Zoom
ipcMain.handle('set-zoom', (event, level) => {
  const win = getTargetWindow(event);
  if (win) {
    win.webContents.setZoomLevel(level);
  }
});

ipcMain.handle('get-zoom', (event) => {
  const win = getTargetWindow(event);
  return win ? win.webContents.getZoomLevel() : 0;
});

ipcMain.handle('get-app-version', () => {
  return app.getVersion();
});

