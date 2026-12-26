const { app, BrowserWindow, Menu, dialog, ipcMain, protocol, shell } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('path');
const fs = require('fs');

const SCHEME = 'app';
const HOST = 'maa-tara';
const DIST_DIR = path.join(__dirname, 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

let mainWindow = null;

// Register a persistent custom scheme so localStorage and IndexedDB survive restarts and updates
protocol.registerSchemesAsPrivileged([
  {
    scheme: SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

function resolveDistFile(pathname) {
  const safePath = decodeURIComponent(pathname || '/').replace(/^\/+/, '');
  const candidate = path.normalize(path.join(DIST_DIR, safePath));
  if (!candidate.startsWith(DIST_DIR)) {
    return null;
  }
  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    return candidate;
  }
  if (!path.extname(safePath)) {
    const indexHtml = path.join(DIST_DIR, 'index.html');
    if (fs.existsSync(indexHtml)) {
      return indexHtml;
    }
  }
  return null;
}

function registerAppProtocol() {
  protocol.handle(SCHEME, (request) => {
    try {
      const url = new URL(request.url);
      const filePath = resolveDistFile(url.pathname === '/' ? '/index.html' : url.pathname);
      if (!filePath) {
        return new Response('Not Found', { status: 404 });
      }
      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const data = fs.readFileSync(filePath);
      return new Response(data, {
        status: 200,
        headers: { 'Content-Type': contentType },
      });
    } catch {
      return new Response('Internal Error', { status: 500 });
    }
  });
}

function sendUpdaterStatus(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('updater:status', payload);
  }
}

function setupAutoUpdater() {
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    sendUpdaterStatus({ state: 'checking', message: 'Checking for updates...' });
  });

  autoUpdater.on('update-available', (info) => {
    sendUpdaterStatus({
      state: 'downloading',
      version: info?.version || '',
      message: `Update v${info?.version || ''} mil gaya — download ho raha hai...`,
    });
  });

  autoUpdater.on('update-not-available', () => {
    sendUpdaterStatus({ state: 'latest', message: 'App latest version par hai.' });
  });

  autoUpdater.on('download-progress', (progress) => {
    const pct = Math.round(progress?.percent || 0);
    sendUpdaterStatus({
      state: 'downloading',
      percent: pct,
      message: `Update download ho raha hai (${pct}%)...`,
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    const version = info?.version || '';
    sendUpdaterStatus({
      state: 'ready',
      version,
      message: `Update v${version} ready hai! Restart karke lagayein.`,
    });

    if (mainWindow && !mainWindow.isDestroyed()) {
      void dialog
        .showMessageBox(mainWindow, {
          type: 'info',
          title: 'MAA TARA TRADER — Update Ready',
          message: `Naya update (v${version}) download ho gaya hai.`,
          detail:
            'Aapka saara data safe rahega. Abhi restart karke naye features install karein?',
          buttons: ['Restart & Update', 'Baad me'],
          defaultId: 0,
          cancelId: 1,
        })
        .then(({ response }) => {
          if (response === 0) {
            autoUpdater.quitAndInstall();
          }
        });
    }
  });

  autoUpdater.on('error', () => {
    sendUpdaterStatus({
      state: 'error',
      message: 'Update check nahi ho paya (internet connection check karein).',
    });
  });

  ipcMain.handle('updater:get-version', () => app.getVersion());
  ipcMain.handle('updater:check', async () => {
    if (!app.isPackaged) {
      return { ok: false, message: 'Auto-update installed Windows app me chalta hai.' };
    }
    try {
      await autoUpdater.checkForUpdates();
      return { ok: true };
    } catch {
      sendUpdaterStatus({
        state: 'error',
        message: 'Update check nahi ho paya (internet connection check karein).',
      });
      return { ok: false };
    }
  });
  ipcMain.handle('updater:install', () => {
    if (app.isPackaged) {
      autoUpdater.quitAndInstall();
    }
  });

  // Check silently shortly after launch when running as an installed app
  if (app.isPackaged) {
    setTimeout(() => {
      autoUpdater.checkForUpdates().catch(() => {
        // Silent failure when offline
      });
    }, 4000);
  }
}

function createMainWindow() {
  const iconPath = path.join(__dirname, 'icon.png');
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 620,
    title: 'MAA TARA TRADER — Hisaab',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    backgroundColor: '#f8fafc',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      void shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  void mainWindow.loadURL(`${SCHEME}://${HOST}/`);
}

app.setAppUserModelId('com.maataratrader.hisaab');

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    registerAppProtocol();
    createMainWindow();
    setupAutoUpdater();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
