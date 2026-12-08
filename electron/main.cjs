const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, shell, globalShortcut, screen, session } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.cjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

// Embedded 32x32 PNG failsafe so Windows system tray icon can never render blank
const TRAY_PNG_FALLBACK_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABsUlEQVR42u2XyU4CQRCGeQI9cOAFPDn78GpevRvDFRFXdpB93xH3Jbgm+gC+hVGTMlwM1Pwjgw7DQf+kLnP5vnR3Vfe4XP8xiRD2kxDZICEaICG2SUI8SEIiSGJyi8TUNonpHRIzuyRm90jK7ZOUD5FUCJFUDJNUipBcjpJciZFcjZNcS5Bl8MLqis9uuFxPktxIktu/5psbXGmmSGkdkDuw7nNs2TlcaadJ6WRornClmyW1lzNKOAlXD/NAwAT+2yC42kcCM4B/STC4elQAAmDZR7PoWZ6qRsPh6nERCIA9/ymcS3C4dlIyCqADxwWkp76hht9f3z7GyiDA4NppGQiA026bAINrZxUgAFrNqsDELWBw7bwKBECfWxV47y+NFRfgcO2iBgTAkLF6CCcKMLh2CQTQhLOrCzhcv6oDATBeucDg+cVSGQQYXL9uAAEw220TYHB90AQC4GKxbQsYXL9pAQFwq9k1ijlcv20bBdCValc43HvXAQIm9/ks4N77LhCY4jGBZjtqNTO49wEJOAj3Pvbwu3Cu8GGG7/ZZwz2Fve//DYbv9rnBR+PYsv/5fAIkQcfOtU1qwAAAAABJRU5ErkJggg==';

let mainWindow = null;
let authWindow = null;
let tray = null;
let staticServer = null;
let localServerUrl = null;
let appBaseUrl = null;
let isQuitting = false;
let hoverInterval = null;
let hoverHideTimer = null;
let hoverFadeTimer = null;
let hoverTabVisible = false;
let currentTabY = null;

let currentDockState = {
  mode: 'expanded',
  side: 'right',
  tabDisplayMode: 'hover',
  columnCount: 3,
  alwaysOnTop: true,
  opacity: 0.96,
  windowWidth: 1360,
  windowHeightRatio: 0.98,
};

function getCleanChromeUserAgent() {
  const base = app.userAgentFallback || '';
  const cleaned = base
    .replace(/\s*Electron\/\S+/gi, '')
    .replace(/\s*(?:gyosiltalk|edudesk)-desktop\/\S+/gi, '')
    .trim();
  return (
    cleaned ||
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36'
  );
}

function getAssetsDirs() {
  const dirs = [];
  if (app.isPackaged && process.resourcesPath) {
    dirs.push(path.join(process.resourcesPath, 'assets'));
    dirs.push(path.join(process.resourcesPath, 'build'));
  }
  dirs.push(path.join(__dirname, 'assets'));
  dirs.push(path.join(__dirname, '../build'));
  return dirs;
}

function loadNativeImageFromCandidates(fileNames) {
  for (const dir of getAssetsDirs()) {
    for (const fileName of fileNames) {
      const fullPath = path.join(dir, fileName);
      try {
        if (fs.existsSync(fullPath)) {
          const buf = fs.readFileSync(fullPath);
          const img = nativeImage.createFromBuffer(buf);
          if (img && !img.isEmpty()) return img;
          const byPath = nativeImage.createFromPath(fullPath);
          if (byPath && !byPath.isEmpty()) return byPath;
        }
      } catch {
        // Try next candidate
      }
    }
  }
  return nativeImage.createFromBuffer(Buffer.from(TRAY_PNG_FALLBACK_BASE64, 'base64'));
}

function getAppIconImage() {
  return loadNativeImageFromCandidates(['icon.png', 'tray.png']);
}

function getTrayIconImage() {
  const img = loadNativeImageFromCandidates(['tray.png', 'icon.png']);
  if (!img || img.isEmpty()) {
    return nativeImage.createFromBuffer(Buffer.from(TRAY_PNG_FALLBACK_BASE64, 'base64'));
  }
  const size = img.getSize();
  if (size.width !== 32 || size.height !== 32) {
    return img.resize({ width: 32, height: 32, quality: 'best' });
  }
  return img;
}

let localAuthPort = null;

function handleAuthCallbackRequest(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, error: 'Method Not Allowed' }));
    return;
  }

  let body = '';
  req.on('data', (chunk) => {
    body += chunk;
    if (body.length > 64 * 1024) {
      req.destroy();
    }
  });
  req.on('end', () => {
    try {
      const payload = JSON.parse(body || '{}');
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('electron:google-auth-result', payload);
        if (mainWindow.isMinimized()) mainWindow.restore();
        if (!mainWindow.isVisible()) mainWindow.show();
        mainWindow.focus();
      }
      if (authWindow && !authWindow.isDestroyed()) {
        authWindow.close();
        authWindow = null;
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'Invalid JSON' }));
    }
  });
}

function createStaticDistServer(distDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const rawUrl = (req.url || '/').split('?')[0];

      if (rawUrl === '/__electron_auth_callback' || rawUrl === '/api/electron-auth-complete') {
        handleAuthCallbackRequest(req, res);
        return;
      }

      let relPath = decodeURIComponent(rawUrl);
      if (relPath === '/' || relPath === '') relPath = '/index.html';

      const normalized = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
      let filePath = path.join(distDir, normalized);

      if (!filePath.startsWith(distDir)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(distDir, 'index.html');
      }

      if (!fs.existsSync(filePath)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
      });
      fs.createReadStream(filePath).pipe(res);
    });

    const tryListen = (port) => {
      server.once('error', (err) => {
        if (err && err.code === 'EADDRINUSE' && port !== 0 && port < 43135) {
          tryListen(port + 1);
        } else if (err && err.code === 'EADDRINUSE' && port !== 0) {
          tryListen(0);
        } else {
          reject(err);
        }
      });

      server.listen(port, 'localhost', () => {
        const addr = server.address();
        const actualPort = typeof addr === 'object' && addr ? addr.port : port;
        localAuthPort = actualPort;
        resolve({ server, port: actualPort, url: `http://localhost:${actualPort}` });
      });
    };

    tryListen(43123);
  });
}

function getActiveWorkArea() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    return screen.getDisplayMatching(mainWindow.getBounds()).workArea;
  }
  return screen.getPrimaryDisplay().workArea;
}

function stopHoverFade() {
  if (hoverFadeTimer) {
    clearInterval(hoverFadeTimer);
    hoverFadeTimer = null;
  }
}

function fadeWindowOpacity(targetOpacity, durationMs = 110, onDone) {
  stopHoverFade();
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const startOpacity = mainWindow.getOpacity();
  const startTime = Date.now();
  hoverFadeTimer = setInterval(() => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      stopHoverFade();
      return;
    }
    const rawT = Math.min(1, (Date.now() - startTime) / durationMs);
    const t = 1 - Math.pow(1 - rawT, 2);
    mainWindow.setOpacity(Math.min(1, Math.max(0, startOpacity + (targetOpacity - startOpacity) * t)));
    if (rawT >= 1) {
      stopHoverFade();
      mainWindow.setOpacity(targetOpacity);
      if (onDone) onDone();
    }
  }, 16);
}

function stopEdgeHoverWatcher() {
  stopHoverFade();
  if (hoverInterval) {
    clearInterval(hoverInterval);
    hoverInterval = null;
  }
  if (hoverHideTimer) {
    clearTimeout(hoverHideTimer);
    hoverHideTimer = null;
  }
  hoverTabVisible = false;
  currentTabY = null;
}

function startEdgeHoverWatcher() {
  stopEdgeHoverWatcher();
  if (!mainWindow || mainWindow.isDestroyed()) return;

  const tabWidth = 40;
  const tabHeight = 168;
  const TRIGGER_PX = 18;
  const KEEP_EDGE_PX = 72;

  hoverInterval = setInterval(() => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      stopEdgeHoverWatcher();
      return;
    }
    if (currentDockState.mode !== 'tab' || currentDockState.tabDisplayMode !== 'hover') {
      stopEdgeHoverWatcher();
      return;
    }

    const cursor = screen.getCursorScreenPoint();
    const display = screen.getDisplayNearestPoint(cursor);
    const wa = display.workArea;
    const side = currentDockState.side;
    const withinVerticalMonitor = cursor.y >= wa.y && cursor.y <= wa.y + wa.height;
    const distFromEdge =
      side === 'right' ? wa.x + wa.width - cursor.x : cursor.x - wa.x;

    const isAtTriggerEdge = withinVerticalMonitor && distFromEdge >= -4 && distFromEdge <= TRIGGER_PX;

    if (isAtTriggerEdge) {
      if (hoverHideTimer) {
        clearTimeout(hoverHideTimer);
        hoverHideTimer = null;
      }

      if (!hoverTabVisible) {
        hoverTabVisible = true;
        const clampedY = Math.max(
          wa.y + 12,
          Math.min(cursor.y - Math.round(tabHeight / 2), wa.y + wa.height - tabHeight - 12)
        );
        currentTabY = clampedY;
        const tabX = side === 'right' ? wa.x + wa.width - tabWidth : wa.x;

        mainWindow.setBounds({ x: tabX, y: clampedY, width: tabWidth, height: tabHeight });
        mainWindow.setIgnoreMouseEvents(false);
        fadeWindowOpacity(1, 100);
      }
      return;
    }

    if (hoverTabVisible) {
      const tabY = currentTabY ?? wa.y + Math.round((wa.height - tabHeight) / 2);
      const insideVerticalBand = cursor.y >= tabY - 18 && cursor.y <= tabY + tabHeight + 18;
      const stillNearTab =
        distFromEdge >= -4 && distFromEdge <= KEEP_EDGE_PX && insideVerticalBand;

      if (!stillNearTab && !hoverHideTimer) {
        hoverHideTimer = setTimeout(() => {
          hoverHideTimer = null;
          if (!mainWindow || mainWindow.isDestroyed()) return;
          if (currentDockState.mode !== 'tab' || currentDockState.tabDisplayMode !== 'hover') return;
          hoverTabVisible = false;
          fadeWindowOpacity(0, 120, () => {
            if (mainWindow && !mainWindow.isDestroyed() && currentDockState.mode === 'tab' && !hoverTabVisible) {
              mainWindow.setIgnoreMouseEvents(true);
            }
          });
        }, 200);
      } else if (stillNearTab && hoverHideTimer) {
        clearTimeout(hoverHideTimer);
        hoverHideTimer = null;
      }
    }
  }, 50);
}

function applyDockWindowState(nextState) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  currentDockState = { ...currentDockState, ...nextState };

  const { mode, side, tabDisplayMode, columnCount, alwaysOnTop, opacity } = currentDockState;
  const workArea = getActiveWorkArea();
  const targetUserOpacity = Math.min(1, Math.max(0.45, Number(opacity) || 0.96));

  if (mode === 'tab') {
    const tabWidth = 40;
    const tabHeight = 168;
    const x = side === 'right' ? workArea.x + workArea.width - tabWidth : workArea.x;
    const y = workArea.y + Math.round((workArea.height - tabHeight) / 2);
    const targetBounds = { x, y, width: tabWidth, height: tabHeight };

    stopHoverFade();
    mainWindow.setSkipTaskbar(true);
    mainWindow.setAlwaysOnTop(true, 'screen-saver');
    mainWindow.setMinimumSize(tabWidth, tabHeight);
    mainWindow.setBounds(targetBounds);

    if (tabDisplayMode === 'hover') {
      hoverTabVisible = false;
      mainWindow.setIgnoreMouseEvents(true);
      mainWindow.setOpacity(0);
      startEdgeHoverWatcher();
    } else {
      stopEdgeHoverWatcher();
      mainWindow.setIgnoreMouseEvents(false);
      mainWindow.setOpacity(1);
    }
    return;
  }

  stopEdgeHoverWatcher();
  mainWindow.setIgnoreMouseEvents(false);

  if (mode === 'clock') {
    const clockWidth = 316;
    const clockHeight = 326;
    const x =
      side === 'right'
        ? workArea.x + workArea.width - clockWidth - 16
        : workArea.x + 16;
    const y = workArea.y + 16;

    mainWindow.setSkipTaskbar(true);
    mainWindow.setAlwaysOnTop(true, 'screen-saver');
    mainWindow.setMinimumSize(clockWidth, clockHeight);
    mainWindow.setBounds({ x, y, width: clockWidth, height: clockHeight });
    mainWindow.setOpacity(targetUserOpacity);
    return;
  }

  // Expanded docked sidebar panel on left or right edge of monitor (React handles smooth horizontal slide)
  const fallbackWidth =
    columnCount >= 4 ? 1360 : columnCount === 3 ? 1240 : columnCount === 2 ? 900 : 520;
  const customW = Number(currentDockState.windowWidth);
  const desiredWidth = Number.isFinite(customW) && customW >= 560 ? customW : fallbackWidth;
  const width = Math.min(desiredWidth, Math.max(480, workArea.width - 24));
  const heightRatio = Math.min(1, Math.max(0.55, Number(currentDockState.windowHeightRatio) || 0.98));
  const height = Math.max(480, Math.round((workArea.height - 16) * heightRatio));
  const x = side === 'right' ? workArea.x + workArea.width - width : workArea.x;
  const y = workArea.y + Math.max(8, Math.round((workArea.height - height) / 2));

  mainWindow.setSkipTaskbar(false);
  mainWindow.setAlwaysOnTop(Boolean(alwaysOnTop), 'normal');
  mainWindow.setMinimumSize(480, 480);
  mainWindow.setBounds({ x, y, width, height });
  mainWindow.setOpacity(targetUserOpacity);
}

function isAllowedAuthPopupUrl(url) {
  return (
    url === '' ||
    url === 'about:blank' ||
    url.startsWith('https://accounts.google.com') ||
    url.includes('firebaseapp.com/__/auth') ||
    url.includes('web.app/__/auth') ||
    url.startsWith('https://apis.google.com')
  );
}

function attachAuthPopupHandlers(targetWindow, cleanUA) {
  targetWindow.webContents.setUserAgent(cleanUA);

  targetWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedAuthPopupUrl(url)) {
      return {
        action: 'allow',
        outlivesOpener: true,
        overrideBrowserWindowOptions: {
          width: 520,
          height: 680,
          show: true,
          center: true,
          resizable: true,
          frame: true,
          transparent: false,
          backgroundColor: '#ffffff',
          alwaysOnTop: true,
          autoHideMenuBar: true,
          webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
          },
        },
      };
    }

    if (url.startsWith('http://') || url.startsWith('https://')) {
      if (localServerUrl && url.startsWith(localServerUrl)) {
        return { action: 'allow' };
      }
      shell.openExternal(url);
      return { action: 'deny' };
    }

    return { action: 'deny' };
  });

  targetWindow.webContents.on('did-create-window', (childWindow) => {
    if (!childWindow || childWindow.isDestroyed()) return;
    childWindow.webContents.setUserAgent(cleanUA);
    childWindow.setAlwaysOnTop(true, 'floating');
    childWindow.show();
    childWindow.focus();
    childWindow.once('ready-to-show', () => {
      if (!childWindow.isDestroyed()) {
        childWindow.show();
        childWindow.focus();
      }
    });
    attachAuthPopupHandlers(childWindow, cleanUA);
  });
}

function openDedicatedGoogleAuthWindow() {
  const baseUrl = appBaseUrl || localServerUrl;
  if (!baseUrl) return;
  if (authWindow && !authWindow.isDestroyed()) {
    authWindow.close();
    authWindow = null;
  }

  const separator = baseUrl.includes('?') ? '&' : '?';
  const portParam = localAuthPort ? `&callbackPort=${localAuthPort}` : '';
  const authUrl = `${baseUrl}${separator}electronAuth=1${portParam}`;

  // Open in the user's real default system browser (Chrome / Edge) so Google OAuth
  // never blocks embedded Electron WebViews with "This browser or app may not be secure"
  void shell.openExternal(authUrl);
}

function updateTrayMenu() {
  if (!tray || !mainWindow) return;
  const isAlwaysOnTop = currentDockState.alwaysOnTop;
  const contextMenu = Menu.buildFromTemplate([
    {
      label: '사이드바 열기 / 탭으로 접기 (Alt+Space)',
      click: () => {
        if (mainWindow.isMinimized()) mainWindow.restore();
        if (!mainWindow.isVisible()) {
          mainWindow.show();
        }
        mainWindow.focus();
        mainWindow.webContents.send('electron:toggle-dock');
      },
    },
    {
      label: mainWindow.isVisible() ? '트레이로 창 숨기기' : '창 다시 표시하기',
      click: () => toggleWindowVisibility(),
    },
    {
      label: '항상 위 고정',
      type: 'checkbox',
      checked: isAlwaysOnTop,
      click: (menuItem) => {
        currentDockState.alwaysOnTop = menuItem.checked;
        if (currentDockState.mode === 'expanded') {
          mainWindow.setAlwaysOnTop(menuItem.checked, 'normal');
        }
        mainWindow.webContents.send('electron:always-on-top-changed', menuItem.checked);
      },
    },
    { type: 'separator' },
    {
      label: '프로그램 종료',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(contextMenu);
}

function toggleWindowVisibility() {
  if (!mainWindow) return;
  if (mainWindow.isVisible() && !mainWindow.isMinimized()) {
    mainWindow.hide();
  } else {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
  updateTrayMenu();
}

async function createMainWindow(cleanUA) {
  const workArea = screen.getPrimaryDisplay().workArea;
  const initWidth = Math.min(1180, Math.max(360, workArea.width - 40));
  const initHeight = Math.max(520, workArea.height - 16);

  mainWindow = new BrowserWindow({
    x: workArea.x + workArea.width - initWidth,
    y: workArea.y + 8,
    width: initWidth,
    height: initHeight,
    minWidth: 40,
    minHeight: 168,
    title: '에듀데스크',
    icon: getAppIconImage(),
    frame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  attachAuthPopupHandlers(mainWindow, cleanUA);

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    applyDockWindowState(currentDockState);
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
      updateTrayMenu();
    }
  });

  const distDir = path.join(__dirname, '../dist');
  const started = await createStaticDistServer(distDir);
  staticServer = started.server;
  localServerUrl = started.url;

  const devUrl = process.env.ELECTRON_START_URL;
  if (devUrl) {
    appBaseUrl = devUrl;
    await mainWindow.loadURL(devUrl);
  } else {
    appBaseUrl = started.url;
    await mainWindow.loadURL(localServerUrl);
  }
}

function createSystemTray() {
  const icon = getTrayIconImage();
  tray = new Tray(icon);
  tray.setToolTip('에듀데스크');
  tray.on('click', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    if (!mainWindow.isVisible()) {
      mainWindow.show();
      mainWindow.focus();
    } else {
      mainWindow.focus();
      mainWindow.webContents.send('electron:toggle-dock');
    }
    updateTrayMenu();
  });
  updateTrayMenu();
}

const singleInstance = app.requestSingleInstanceLock();
if (!singleInstance) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    const cleanUA = getCleanChromeUserAgent();
    app.userAgentFallback = cleanUA;
    session.defaultSession.setUserAgent(cleanUA);

    // Strip Electron tokens from request headers sent to Google / Firebase auth endpoints
    session.defaultSession.webRequest.onBeforeSendHeaders(
      {
        urls: [
          'https://accounts.google.com/*',
          'https://*.google.com/*',
          'https://*.firebaseapp.com/*',
          'https://*.web.app/*',
        ],
      },
      (details, callback) => {
        const headers = { ...details.requestHeaders };
        headers['User-Agent'] = cleanUA;
        if (headers['Sec-CH-UA']) {
          headers['Sec-CH-UA'] = String(headers['Sec-CH-UA']).replace(/Electron/gi, 'Google Chrome');
        }
        callback({ requestHeaders: headers });
      }
    );

    await createMainWindow(cleanUA);
    createSystemTray();

    globalShortcut.register('Alt+Space', () => {
      if (!mainWindow) return;
      if (mainWindow.isMinimized()) mainWindow.restore();
      if (!mainWindow.isVisible()) {
        mainWindow.show();
      }
      mainWindow.focus();
      mainWindow.webContents.send('electron:toggle-dock');
    });

    ipcMain.handle('electron:set-dock-state', (_event, payload) => {
      applyDockWindowState(payload || {});
      updateTrayMenu();
    });

    ipcMain.handle('electron:set-window-size', (_event, size) => {
      if (!size || typeof size !== 'object') return;
      const patch = {};
      if (typeof size.width === 'number' && Number.isFinite(size.width)) {
        patch.windowWidth = size.width;
      }
      if (typeof size.heightRatio === 'number' && Number.isFinite(size.heightRatio)) {
        patch.windowHeightRatio = size.heightRatio;
      }
      applyDockWindowState(patch);
    });

    ipcMain.handle('electron:set-always-on-top', (_event, enabled) => {
      if (!mainWindow) return false;
      currentDockState.alwaysOnTop = Boolean(enabled);
      if (currentDockState.mode === 'expanded') {
        mainWindow.setAlwaysOnTop(currentDockState.alwaysOnTop, 'normal');
      }
      updateTrayMenu();
      return currentDockState.alwaysOnTop;
    });

    ipcMain.handle('electron:set-opacity', (_event, opacity) => {
      if (!mainWindow) return;
      const clamped = Math.min(1, Math.max(0.45, Number(opacity) || 0.96));
      currentDockState.opacity = clamped;
      if (currentDockState.mode !== 'tab') {
        mainWindow.setOpacity(clamped);
      }
    });

    ipcMain.handle('electron:hide-to-tray', () => {
      if (mainWindow) {
        mainWindow.hide();
        updateTrayMenu();
      }
    });

    ipcMain.handle('electron:quit-app', () => {
      isQuitting = true;
      if (authWindow && !authWindow.isDestroyed()) {
        authWindow.close();
      }
      app.quit();
    });

    ipcMain.handle('electron:get-version', () => app.getVersion());

    ipcMain.handle('electron:open-google-auth', () => {
      openDedicatedGoogleAuthWindow(cleanUA);
    });

    ipcMain.handle('electron:google-auth-result', (_event, payload) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('electron:google-auth-result', payload || {});
        if (mainWindow.isVisible()) mainWindow.focus();
      }
      if (authWindow && !authWindow.isDestroyed()) {
        authWindow.close();
        authWindow = null;
      }
    });

    ipcMain.handle('electron:close-google-auth', () => {
      if (authWindow && !authWindow.isDestroyed()) {
        authWindow.close();
        authWindow = null;
      }
    });
  });

  app.on('before-quit', () => {
    isQuitting = true;
    stopEdgeHoverWatcher();
    globalShortcut.unregisterAll();
    if (staticServer) {
      staticServer.close();
      staticServer = null;
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && isQuitting) {
      app.quit();
    }
  });
}
