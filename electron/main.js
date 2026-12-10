const { app, BrowserWindow, ipcMain, session, globalShortcut, shell, Menu, webContents } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow = null;
const openWindows = new Set();
const profileWindows = new Map(); // profileId -> BrowserWindow
const windowMetadata = new Map(); // windowId -> metadata
const webviewHostMap = new Map(); // webContentsId -> { hostWindowId, openerWebContentsId, createdAt }
const autoAllowUnloadWebContents = new Set(); // webContentsId allowed to bypass beforeunload once

function broadcastToWindows(channel, payload) {
  BrowserWindow.getAllWindows().forEach((w) => {
    if (w && !w.isDestroyed() && w.webContents && !w.webContents.isDestroyed()) {
      w.webContents.send(channel, payload);
    }
  });
}

function getBrowserWindowsSnapshot(senderWindowId = null) {
  const allWebContents = webContents.getAllWebContents();
  const guestsByHostWinId = new Map();

  for (const wc of allWebContents) {
    if (!wc || wc.isDestroyed() || wc.getType() !== 'webview') continue;
    const mapped = webviewHostMap.get(wc.id);
    const hostWc = wc.hostWebContents;
    const hostWin = hostWc ? BrowserWindow.fromWebContents(hostWc) : null;
    const hostWinId = hostWin?.id || mapped?.hostWindowId || null;
    if (!hostWinId) continue;

    if (!guestsByHostWinId.has(hostWinId)) {
      guestsByHostWinId.set(hostWinId, []);
    }
    guestsByHostWinId.get(hostWinId).push({
      webContentsId: wc.id,
      url: wc.getURL() || 'about:blank',
      title: wc.getTitle() || '',
      isLoading: wc.isLoading()
    });
  }

  return BrowserWindow.getAllWindows()
    .filter((w) => w && !w.isDestroyed())
    .map((w) => {
      const meta = windowMetadata.get(w.id) || {};
      const isPopup = Boolean(meta.isPopup);
      const wc = w.webContents && !w.webContents.isDestroyed() ? w.webContents : null;
      return {
        windowId: w.id,
        type: meta.type || 'main',
        title: w.getTitle() || (isPopup ? 'Popup Window' : 'AI-Browser'),
        url: wc ? wc.getURL() : '',
        isFocused: w.isFocused(),
        isVisible: w.isVisible(),
        isCurrentWindow: senderWindowId !== null && w.id === senderWindowId,
        isPopup,
        openerWindowId: meta.openerWindowId ?? null,
        isIncognito: Boolean(meta.isIncognito),
        profileId: meta.profileId ?? null,
        isLoading: isPopup && wc ? wc.isLoading() : false,
        webContentsId: isPopup && wc ? wc.id : null,
        guestWebviews: guestsByHostWinId.get(w.id) || []
      };
    });
}

function registerBrowserWindow(win, meta = {}) {
  if (!win || win.isDestroyed()) return;
  const entry = {
    windowId: win.id,
    type: meta.type || 'main',
    isPopup: Boolean(meta.isPopup),
    isIncognito: Boolean(meta.isIncognito),
    profileId: meta.profileId ?? null,
    profileName: meta.profileName ?? null,
    openerWindowId: meta.openerWindowId ?? null,
    openerWebContentsId: meta.openerWebContentsId ?? null,
    createdAt: Date.now()
  };
  windowMetadata.set(win.id, entry);

  const notify = () => {
    broadcastToWindows('browser-windows-changed', { windowId: win.id });
  };

  win.on('focus', notify);
  win.on('blur', notify);
  win.on('page-title-updated', notify);
  if (win.webContents && !win.webContents.isDestroyed()) {
    win.webContents.on('did-finish-load', notify);
    win.webContents.on('did-navigate', notify);
  }
  win.on('closed', () => {
    windowMetadata.delete(win.id);
    broadcastToWindows('browser-windows-changed', { windowId: win.id, closed: true });
  });

  notify();
}

// Active Downloads tracking: id -> DownloadItem
const activeDownloads = new Map();
const registeredSessions = new WeakSet();

function registerDownloadHandler(sess) {
  if (!sess || registeredSessions.has(sess)) return;
  registeredSessions.add(sess);

  sess.on('will-download', (event, item, webContents) => {
    const id = 'dl-' + Date.now() + '-' + Math.random().toString(36).substring(2, 8);
    activeDownloads.set(id, item);

    const filename = item.getFilename();
    const url = item.getURL();
    const mimeType = item.getMimeType();
    const startTime = Date.now();

    const makePayload = (state) => ({
      id,
      filename,
      savePath: item.getSavePath(),
      url,
      mimeType,
      receivedBytes: item.getReceivedBytes(),
      totalBytes: item.getTotalBytes(),
      state: state || item.getState(),
      isPaused: item.isPaused(),
      canResume: item.canResume(),
      startTime
    });

    // Notify all windows of new download
    BrowserWindow.getAllWindows().forEach((w) => {
      if (!w.isDestroyed()) {
        w.webContents.send('download-started', {
          ...makePayload('progressing'),
          speed: 0
        });
      }
    });

    let lastBytes = 0;
    let lastTime = Date.now();

    item.on('updated', (updateEvent, state) => {
      const now = Date.now();
      const timeDiff = (now - lastTime) / 1000;
      const bytesDiff = item.getReceivedBytes() - lastBytes;
      const speed = timeDiff > 0 ? Math.round(bytesDiff / timeDiff) : 0;
      lastBytes = item.getReceivedBytes();
      lastTime = now;

      BrowserWindow.getAllWindows().forEach((w) => {
        if (!w.isDestroyed()) {
          w.webContents.send('download-progress', {
            ...makePayload(state),
            speed
          });
        }
      });
    });

    item.once('done', (doneEvent, state) => {
      BrowserWindow.getAllWindows().forEach((w) => {
        if (!w.isDestroyed()) {
          w.webContents.send('download-completed', {
            ...makePayload(state),
            speed: 0
          });
        }
      });
    });
  });
}

// Clean standard Chrome User-Agent across all webContents without 'Electron' token
// so Google, Microsoft, and other identity providers treat AI-Browser identically to Google Chrome / Brave
const defaultUa = app.userAgentFallback || '';
app.userAgentFallback = defaultUa
  .replace(/\s*Electron\/[^\s]+/g, '')
  .replace(/\s*AI-Browser\/[^\s]+/g, '')
  || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function setupWebviewSecurity(win) {
  win.webContents.on('will-attach-webview', (event, webPreferences, params) => {
    delete webPreferences.preload;
    webPreferences.nodeIntegration = false;
    webPreferences.contextIsolation = true;
    webPreferences.allowRunningInsecureContent = false;
    webPreferences.webSecurity = true;
    params.useragent = app.userAgentFallback;
  });
}

function configureSession(sess) {
  if (!sess) return;
  sess.setUserAgent(app.userAgentFallback);
  registerDownloadHandler(sess);

  // Modern permission handling: WebAuthn, clipboard, notifications, media, geolocation
  sess.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const allowed = [
      'clipboard-read',
      'clipboard-sanitized-write',
      'notifications',
      'fullscreen',
      'pointerLock',
      'media',
      'geolocation',
      'screen-wake-lock'
    ];
    if (allowed.includes(permission)) {
      return callback(true);
    }
    callback(false);
  });

  sess.setPermissionCheckHandler((webContents, permission, requestingOrigin, details) => {
    return true;
  });
}

app.on('session-created', (sess) => {
  configureSession(sess);
});

// Completely remove default application menu ("File, Edit, View, Window, Help")
Menu.setApplicationMenu(null);

// Strip any default Electron menus from all windows created (including popups)
app.on('browser-window-created', (event, window) => {
  window.setMenu(null);
  window.removeMenu();
});

// Route link/window open requests cleanly: URL popups open as browser tabs; about:blank JS popups open as managed popup windows
app.on('web-contents-created', (event, contents) => {
  if (contents.getType() === 'webview') {
    const hostWc = contents.hostWebContents;
    const hostWin = hostWc ? BrowserWindow.fromWebContents(hostWc) : null;
    webviewHostMap.set(contents.id, {
      hostWindowId: hostWin?.id || null,
      createdAt: Date.now()
    });
    contents.once('destroyed', () => {
      webviewHostMap.delete(contents.id);
      autoAllowUnloadWebContents.delete(contents.id);
    });
  }

  contents.on('will-prevent-unload', (unloadEvent) => {
    if (autoAllowUnloadWebContents.has(contents.id)) {
      autoAllowUnloadWebContents.delete(contents.id);
      unloadEvent.preventDefault();
      return;
    }
    const host = contents.hostWebContents
      || (BrowserWindow.fromWebContents(contents)?.webContents)
      || (mainWindow && !mainWindow.isDestroyed() ? mainWindow.webContents : null);
    if (host && !host.isDestroyed()) {
      host.send('js-dialog-event', {
        webContentsId: contents.id,
        type: 'beforeunload',
        message: 'This page asked to confirm leaving or reloading.',
        url: contents.getURL(),
        blocked: true,
        timestamp: Date.now()
      });
    }
  });

  contents.setWindowOpenHandler(({ url, frameName, disposition, features }) => {
    const isPopupDisposition = disposition === 'new-window' || Boolean(features);
    const host = contents.hostWebContents
      || (BrowserWindow.fromWebContents(contents)?.webContents)
      || (mainWindow && !mainWindow.isDestroyed() ? mainWindow.webContents : null);

    if ((!url || url === 'about:blank') && isPopupDisposition) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 960,
          height: 700,
          frame: true,
          autoHideMenuBar: true,
          backgroundColor: '#0f172a',
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: false,
            webSecurity: true
          }
        }
      };
    }

    if (url && !url.startsWith('about:blank') && host && !host.isDestroyed()) {
      host.send('open-tab-from-main', {
        url,
        isPopup: isPopupDisposition,
        frameName: frameName || '',
        openerWebContentsId: contents.id
      });
    }
    return { action: 'deny' };
  });

  contents.on('did-create-window', (childWindow, details) => {
    openWindows.add(childWindow);
    childWindow.setMenu(null);
    childWindow.removeMenu();
    const openerWin = contents.hostWebContents
      ? BrowserWindow.fromWebContents(contents.hostWebContents)
      : BrowserWindow.fromWebContents(contents);

    registerBrowserWindow(childWindow, {
      type: 'popup',
      isPopup: true,
      openerWindowId: openerWin?.id ?? null,
      openerWebContentsId: contents.id
    });

    childWindow.on('closed', () => {
      openWindows.delete(childWindow);
    });

    broadcastToWindows('popup-opened', {
      windowId: childWindow.id,
      webContentsId: childWindow.webContents?.id ?? null,
      url: details?.url || childWindow.webContents?.getURL() || 'about:blank',
      title: childWindow.getTitle() || 'Popup Window',
      openerWindowId: openerWin?.id ?? null
    });
  });
});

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
    // Ignore harmless ERR_ABORTED (-3) on redirects (e.g. Google login, OAuth redirects)
    if (msg.includes('(-3)') || msg.includes('ERR_ABORTED')) return;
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
  const win = new BrowserWindow({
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
      webSecurity: true
    }
  });

  if (!mainWindow || mainWindow.isDestroyed()) {
    mainWindow = win;
  }

  openWindows.add(win);
  setupWebviewSecurity(win);
  registerBrowserWindow(win, { type: 'main', isIncognito: false });
  loadWindowContent(win, false);

  win.on('closed', () => {
    openWindows.delete(win);
    if (mainWindow === win) {
      mainWindow = openWindows.size > 0 ? Array.from(openWindows)[0] : null;
    }
  });

  return win;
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
      webSecurity: true,
      partition: incognitoSessionId
    }
  });

  openWindows.add(incognitoWin);
  setupWebviewSecurity(incognitoWin);
  registerBrowserWindow(incognitoWin, { type: 'incognito', isIncognito: true });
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
      webSecurity: true,
      partition: `persist:profile_${profileId}` // Chrome-style storage partition isolation per profile
    }
  });

  openWindows.add(profileWin);
  profileWindows.set(profileId, profileWin);
  setupWebviewSecurity(profileWin);
  registerBrowserWindow(profileWin, { type: 'profile', isIncognito: false, profileId, profileName });
  loadWindowContent(profileWin, { isIncognito: false, profileId, profileName });

  profileWin.on('closed', () => {
    openWindows.delete(profileWin);
    profileWindows.delete(profileId);
  });

  return profileWin;
}

// App lifecycle
app.whenReady().then(async () => {
  configureSession(session.defaultSession);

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
    globalShortcut.register('F11', () => {
      const focused = BrowserWindow.getFocusedWindow() || mainWindow;
      if (focused) focused.setFullScreen(!focused.isFullScreen());
    });
    globalShortcut.register('CommandOrControl+Shift+Q', () => {
      app.quit();
    });
  } catch (err) {
    console.warn('Failed to register global shortcuts:', err);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('will-quit', async () => {
  globalShortcut.unregisterAll();
  try {
    await session.defaultSession.cookies.flushStore();
  } catch {}
});

app.on('window-all-closed', () => {
  app.quit();
});

// Helper to get target window from event sender
function getTargetWindow(event) {
  if (event && event.sender) {
    const sender = event.sender.hostWebContents || event.sender;
    const win = BrowserWindow.fromWebContents(sender);
    if (win && !win.isDestroyed()) return win;
  }
  const focused = BrowserWindow.getFocusedWindow();
  if (focused && !focused.isDestroyed()) return focused;
  if (mainWindow && !mainWindow.isDestroyed()) return mainWindow;
  if (openWindows.size > 0) {
    for (const w of openWindows) {
      if (w && !w.isDestroyed()) return w;
    }
  }
  return null;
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

// Open New Window Handler (Ctrl+N)
ipcMain.handle('open-new-window', () => {
  createWindow();
  return { success: true };
});

// Quit App Handler (Ctrl+Shift+Q / Cmd+Q)
ipcMain.handle('app-quit', () => {
  app.quit();
});

// Print Page Handler (Ctrl+P)
ipcMain.handle('print-page', (event) => {
  const win = getTargetWindow(event);
  if (win) {
    win.webContents.print();
  }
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
  if (win && !win.isDestroyed()) {
    win.close();
  }
});

ipcMain.handle('window-is-maximized', (event) => {
  const win = getTargetWindow(event);
  return win ? win.isMaximized() : false;
});

// Cache & Browsing Data Management
ipcMain.handle('clear-cache', async (event, options = {}) => {
  try {
    // Always clear both the profile session AND defaultSession
    // (webviews may use either depending on partition assignment)
    const sessions = [session.defaultSession];
    if (options.profileId) {
      sessions.push(session.fromPartition(`persist:profile_${options.profileId}`));
    }

    // Valid clearStorageData storages for current Electron versions
    const storagesToClear = [];
    if (options.cookies) storagesToClear.push('cookies');
    if (options.storage) storagesToClear.push('localstorage', 'indexdb');

    for (const sess of sessions) {
      if (options.cache !== false) {
        await sess.clearCache();
      }
      if (storagesToClear.length > 0) {
        await sess.clearStorageData({ storages: storagesToClear });
      }
      try { await sess.cookies.flushStore(); } catch {}
    }

    return { success: true, message: 'Browsing data cleared successfully' };
  } catch (err) {
    console.error('Failed to clear cache:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('get-cache-size', async (event, options = {}) => {
  try {
    const targetSession = options?.profileId
      ? session.fromPartition(`persist:profile_${options.profileId}`)
      : session.defaultSession;
    const bytes = await targetSession.getCacheSize();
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

// ================= DOWNLOADS MANAGEMENT IPC =================
ipcMain.handle('download-pause', (event, id) => {
  const item = activeDownloads.get(id);
  if (item && item.getState() === 'progressing') {
    item.pause();
    return { success: true };
  }
  return { success: false, error: 'Item not found or cannot be paused' };
});

ipcMain.handle('download-resume', (event, id) => {
  const item = activeDownloads.get(id);
  if (item && item.canResume()) {
    item.resume();
    return { success: true };
  }
  return { success: false, error: 'Item not found or cannot be resumed' };
});

ipcMain.handle('download-cancel', (event, id) => {
  const item = activeDownloads.get(id);
  if (item) {
    item.cancel();
    activeDownloads.delete(id);
    return { success: true };
  }
  return { success: false, error: 'Item not found' };
});

ipcMain.handle('download-open-file', async (event, filePath) => {
  if (!filePath || !fs.existsSync(filePath)) {
    return { success: false, error: 'File does not exist' };
  }
  try {
    const res = await shell.openPath(filePath);
    return { success: !res, error: res };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('download-show-in-folder', (event, filePath) => {
  if (filePath && fs.existsSync(filePath)) {
    shell.showItemInFolder(filePath);
    return { success: true };
  }
  const dlDir = app.getPath('downloads');
  if (fs.existsSync(dlDir)) {
    shell.openPath(dlDir);
    return { success: true };
  }
  return { success: false, error: 'Path does not exist' };
});

ipcMain.handle('get-downloads-path', () => {
  return app.getPath('downloads');
});

// ================= BROWSER-WIDE WINDOW & WEBCONTENTS IPC =================
ipcMain.handle('get-own-window-id', (event) => {
  const win = getTargetWindow(event);
  return win ? win.id : null;
});

ipcMain.handle('get-browser-windows', (event) => {
  const senderWin = getTargetWindow(event);
  return getBrowserWindowsSnapshot(senderWin?.id ?? null);
});

ipcMain.handle('focus-browser-window', (event, windowId) => {
  const target = BrowserWindow.fromId(Number(windowId));
  if (!target || target.isDestroyed()) {
    return { success: false, error: `Window ${windowId} was not found.` };
  }
  if (target.isMinimized()) target.restore();
  target.show();
  target.focus();
  return { success: true, windowId: target.id, title: target.getTitle() };
});

ipcMain.handle('close-browser-window', (event, windowId) => {
  const target = BrowserWindow.fromId(Number(windowId));
  if (!target || target.isDestroyed()) {
    return { success: false, error: `Window ${windowId} was not found.` };
  }
  target.close();
  return { success: true, windowId: Number(windowId) };
});

ipcMain.handle('set-unload-policy', (event, { webContentsId, allowOnce = true } = {}) => {
  const id = Number(webContentsId);
  if (!Number.isInteger(id)) return { success: false, error: 'Valid webContentsId is required.' };
  if (allowOnce) {
    autoAllowUnloadWebContents.add(id);
  } else {
    autoAllowUnloadWebContents.delete(id);
  }
  return { success: true };
});

ipcMain.handle('execute-in-webcontents', async (event, { webContentsId, script } = {}) => {
  const id = Number(webContentsId);
  if (!Number.isInteger(id) || typeof script !== 'string' || !script.trim()) {
    return { success: false, error: 'Invalid webContentsId or script.' };
  }
  const target = webContents.fromId(id);
  if (!target || target.isDestroyed()) {
    return { success: false, error: `WebContents ${id} is closed or unavailable.` };
  }
  const ownerWin = BrowserWindow.fromWebContents(target);
  const ownerMeta = ownerWin ? windowMetadata.get(ownerWin.id) : null;
  const isAllowed = target.getType() === 'webview' || Boolean(ownerMeta?.isPopup);
  if (!isAllowed) {
    return { success: false, error: 'Access denied for non-content webContents.' };
  }
  try {
    const result = await target.executeJavaScript(script, true);
    return { success: true, result };
  } catch (err) {
    return { success: false, error: err?.message || 'Failed to execute script in target page.' };
  }
});


