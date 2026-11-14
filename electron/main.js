const { app, BrowserWindow, ipcMain, session, globalShortcut } = require('electron');
const path = require('path');

let mainWindow = null;
const openWindows = new Set();
const profileWindows = new Map(); // profileId -> BrowserWindow

function setupWebviewSecurity(win) {
  win.webContents.on('will-attach-webview', (event, webPreferences, params) => {
    delete webPreferences.preload;
    webPreferences.nodeIntegration = false;
    webPreferences.contextIsolation = true;
    webPreferences.allowRunningInsecureContent = false;
  });
}

const fs = require('fs');

const isDev = process.argv.includes('--dev') || process.env.NODE_ENV === 'development';

function loadWindowContent(win, options = {}) {
  const isIncog = typeof options === 'boolean' ? options : !!options.isIncognito;
  const profileId = typeof options === 'object' ? options.profileId : null;
  const profileName = typeof options === 'object' ? options.profileName : null;

  const distPath = path.join(__dirname, '../frontend/dist/index.html');
  const params = new URLSearchParams();
  if (isIncog) params.set('incognito', 'true');
  if (profileId) params.set('profileId', profileId);
  if (profileName) params.set('profileName', profileName);

  const queryString = params.toString() ? `?${params.toString()}` : '';
  const devUrl = `http://127.0.0.1:5173/${queryString}`;

  // Log renderer console messages to terminal for quick debugging (Electron 35 compatible)
  win.webContents.on('console-message', (event) => {
    const msg = event?.message || (typeof event === 'string' ? event : '');
    if (msg) console.log(`[Renderer] ${msg}`);
  });

  // Handle navigation failure and automatically fallback to dist build if dev server is unreachable
  win.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
    // Ignore ERR_ABORTED (-3) which happens during normal user navigation/redirects
    if (errorCode === -3) return;
    console.warn(`[Window ${win.id}] Failed to load: ${validatedURL} (${errorCode} - ${errorDescription})`);
    if (validatedURL.includes('5173') && fs.existsSync(distPath)) {
      console.log('Falling back to local dist build...');
      win.loadFile(distPath, params.toString() ? { search: params.toString() } : {}).catch(err => {
        console.error('Failed to load local dist fallback:', err);
      });
    }
  });

  if (isDev) {
    console.log(`Development mode active: loading ${devUrl}`);
    win.loadURL(devUrl).catch(err => {
      console.warn('loadURL failed, using local dist:', err.message);
      if (fs.existsSync(distPath)) {
        win.loadFile(distPath, params.toString() ? { search: params.toString() } : {});
      }
    });
  } else {
    console.log(`Production mode: loading local build from ${distPath}`);
    if (fs.existsSync(distPath)) {
      win.loadFile(distPath, params.toString() ? { search: params.toString() } : {}).catch(err => {
        console.error('Failed to load dist file:', err);
      });
    } else {
      console.error('frontend/dist/index.html not found! Please run npm run build:frontend first.');
    }
  }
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
      sandbox: false,
      webSecurity: false
    }
  });

  openWindows.add(mainWindow);
  setupWebviewSecurity(mainWindow);
  loadWindowContent(mainWindow, false);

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
      webSecurity: false,
      partition: incognitoSessionId
    }
  });

  openWindows.add(incognitoWin);
  setupWebviewSecurity(incognitoWin);
  loadWindowContent(incognitoWin, true);

  incognitoWin.on('closed', () => {
    openWindows.delete(incognitoWin);
  });

  return incognitoWin;
}

function createProfileWindow(profileId, profileName = '') {
  // If a window for this profile is already open, restore and focus it (Chrome behavior)
  if (profileWindows.has(profileId)) {
    const existingWin = profileWindows.get(profileId);
    if (existingWin && !existingWin.isDestroyed()) {
      if (existingWin.isMinimized()) existingWin.restore();
      existingWin.show();
      existingWin.focus();
      return existingWin;
    }
    profileWindows.delete(profileId);
  }

  const profileWin = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 900,
    minHeight: 600,
    frame: false,
    backgroundColor: '#0f172a',
    title: profileName ? `AI-Browser (${profileName})` : 'AI-Browser',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      webviewTag: true,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: false,
      partition: `persist:profile_${profileId}` // Chrome-style storage partition isolation per profile
    }
  });

  openWindows.add(profileWin);
  profileWindows.set(profileId, profileWin);
  setupWebviewSecurity(profileWin);
  loadWindowContent(profileWin, { isIncognito: false, profileId, profileName });

  profileWin.on('closed', () => {
    openWindows.delete(profileWin);
    profileWindows.delete(profileId);
  });

  return profileWin;
}

// App lifecycle
app.whenReady().then(() => {
  const chromeUserAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  session.defaultSession.setUserAgent(chromeUserAgent);

  createWindow();

  // Register global shortcuts
  try {
    globalShortcut.register('CommandOrControl+Shift+N', () => {
      createIncognitoWindow();
    });
    globalShortcut.register('F12', () => {
      const focused = BrowserWindow.getFocusedWindow() || mainWindow;
      if (focused) focused.webContents.toggleDevTools();
    });
    globalShortcut.register('CommandOrControl+Shift+I', () => {
      const focused = BrowserWindow.getFocusedWindow() || mainWindow;
      if (focused) focused.webContents.toggleDevTools();
    });
  } catch (err) {
    console.warn('Failed to register global shortcuts:', err);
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

// Open Separate Profile Browser Window Handler
ipcMain.handle('open-profile-window', (event, { profileId, profileName }) => {
  if (!profileId) return { success: false, error: 'profileId is required' };
  const win = createProfileWindow(profileId, profileName);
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

// Find-in-page (Ctrl+F)
ipcMain.handle('find-in-page', (event, searchText, options = {}) => {
  const win = getTargetWindow(event);
  if (win && searchText) {
    win.webContents.findInPage(searchText, options);
  }
});

ipcMain.handle('stop-find-in-page', (event, action = 'clearSelection') => {
  const win = getTargetWindow(event);
  if (win) {
    win.webContents.stopFindInPage(action);
  }
});

// Fullscreen toggle (F11)
ipcMain.handle('toggle-fullscreen', (event) => {
  const win = getTargetWindow(event);
  if (win) {
    win.setFullScreen(!win.isFullScreen());
    return win.isFullScreen();
  }
  return false;
});

ipcMain.handle('is-fullscreen', (event) => {
  const win = getTargetWindow(event);
  return win ? win.isFullScreen() : false;
});

// Window maximize/restore state event forwarding
ipcMain.handle('window-bounce', (event) => {
  // Trigger window maximize event from renderer for state sync
  const win = getTargetWindow(event);
  return win ? win.isMaximized() : false;
});

