/**
 * LIKAsys — shell-i i Electron (Windows).
 *
 * - Nis serverin e brendshëm (Fastify) si child process
 * - Hap dritaren që shërben UI-në nga serveri
 * - Tray me statusin e rrjetit (IP lokale + Tailscale) dhe qasje te faqja Rrjeti
 * - Mbyllja e dritares e fshihet në tray (serveri vazhdon të punojë)
 *
 * Dev mode:
 *   LIKASYS_DEV_CLIENT=1 npm --prefix desktop start  (dritarja → Vite :5173)
 */
const { app, BrowserWindow, Tray, Menu, nativeImage, dialog } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const http = require('http');

const PORT = Number(process.env.LIKASYS_PORT || 3000);
const SERVER_URL = `http://127.0.0.1:${PORT}`;
const DEV_CLIENT = process.env.LIKASYS_DEV_CLIENT === '1';

const isPackaged = app.isPackaged;

// Në dev: repo-ja ngjitur | Në paketim: brenda resources/ të aplikacionit
const SERVER_ENTRY = isPackaged
  ? path.join(process.resourcesPath, 'server', 'src', 'index.js')
  : path.join(__dirname, '..', 'server', 'src', 'index.js');
const ICON_PATH = path.join(__dirname, 'assets', 'icon.png');

let mainWindow = null;
let tray = null;
let serverProcess = null;
let quitting = false;
let refreshTimer = null;

/* ------------------------------------------------------------------ */
/* Serveri i brendshëm                                                 */
/* ------------------------------------------------------------------ */

/**
 * Migrim nga versioni i mëparshëm (NSIS+Node, tė dhënat te
 * %LOCALAPPDATA%\LIKAsys\server\data) te userData i Electron-it.
 * Bëhet vetëm një herë — nëse DB-ja e re nuk ekziston ende.
 */
function migrateLegacyData() {
  try {
    const target = path.join(app.getPath('userData'), 'data');
    if (fs.existsSync(path.join(target, 'likasys.db'))) return;
    const legacy = path.join(app.getPath('localAppData'), 'LIKAsys', 'server', 'data');
    if (!fs.existsSync(path.join(legacy, 'likasys.db'))) return;
    fs.mkdirSync(target, { recursive: true });
    for (const f of fs.readdirSync(legacy)) {
      const src = path.join(legacy, f);
      if (fs.statSync(src).isFile()) fs.copyFileSync(src, path.join(target, f));
    }
    console.log('[migrim] Të dhënat u kopjuan nga versioni i mëparshëm →', target);
  } catch (e) {
    console.error('[migrim] Dështoi kopjimi:', e);
  }
}

function startServer() {
  const serverEnv = {
    ...process.env,
    ELECTRON_RUN_AS_NODE: '1',
    LIKASYS_PORT: String(PORT),
  };

  if (isPackaged) {
    // Të dhënat ruhen te %APPDATA%/LIKAsys (qëndrojnë pas përditësimeve)
    serverEnv.LIKASYS_DATA_DIR = path.join(app.getPath('userData'), 'data');
    serverEnv.LIKASYS_CLIENT_DIST = path.join(process.resourcesPath, 'client', 'dist');
  }

  // ELECTRON_RUN_AS_NODE: përdor Node-in e Electron-it si interpretues
  serverProcess = spawn(process.execPath, [SERVER_ENTRY], {
    env: serverEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  serverProcess.stdout.on('data', (d) => process.stdout.write(`[server] ${d}`));
  serverProcess.stderr.on('data', (d) => process.stderr.write(`[server] ${d}`));

  serverProcess.on('exit', (code) => {
    serverProcess = null;
    if (!quitting && code !== 0 && code !== null) {
      dialog.showErrorBox(
        'LIKAsys — gabim serveri',
        isPackaged
          ? `Serveri ndaloi me kod ${code}.\n\n` +
              'Mund të jetë porti 3000 i zënë ose skedarët e dëmtuar.\n' +
              'Riprovo ose rinstalo LIKAsys.'
          : `Serveri ndaloi me kod ${code}.\n\n` +
              'Sigurohu që varazat janë instaluar:\n' +
              '  npm --prefix server install'
      );
      app.quit();
    }
  });
}

function waitForServer(timeoutMs = 20000) {
  const started = Date.now();
  return new Promise((resolve) => {
    const attempt = () => {
      const req = http.get(`${SERVER_URL}/api/system/health`, (res) => {
        res.resume();
        resolve(res.statusCode === 200);
      });
      req.on('error', () => {
        if (Date.now() - started > timeoutMs) resolve(false);
        else setTimeout(attempt, 400);
      });
    };
    attempt();
  });
}

/* ------------------------------------------------------------------ */
/* Dritarja                                                            */
/* ------------------------------------------------------------------ */

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 880,
    minWidth: 360,
    minHeight: 500,
    backgroundColor: '#0f172a',
    icon: ICON_PATH,
    title: 'LIKAsys',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  mainWindow.loadURL(DEV_CLIENT ? 'http://localhost:5173' : SERVER_URL);

  // Mbyllja = fshih në tray (serveri vazhdon); dalje vetëm nga tray
  mainWindow.on('close', (e) => {
    if (!quitting) {
      e.preventDefault();
      mainWindow.hide();
    }
  });
}

function openRoute(route) {
  if (!mainWindow) return;
  mainWindow.show();
  mainWindow.focus();
  mainWindow.loadURL(`${SERVER_URL}${route}`);
}

/* ------------------------------------------------------------------ */
/* Tray — statusi i rrjetit                                            */
/* ------------------------------------------------------------------ */

function buildTrayMenu(info) {
  const template = [
    {
      label: 'Hap LIKAsys',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    { type: 'separator' },
    {
      label: info?.lan ? `Lokalisht: ${info.lan}` : 'Lokalisht: duke zbuluar…',
      enabled: false,
    },
    {
      label: info?.tailscale ? `Tailscale: ${info.tailscale}` : 'Tailscale: jo aktiv',
      enabled: false,
    },
    { label: 'Rrjeti & QR', click: () => openRoute('/network') },
    { type: 'separator' },
    {
      label: 'Ndalo LIKAsys',
      click: () => {
        quitting = true;
        app.quit();
      },
    },
  ];
  tray.setContextMenu(Menu.buildFromTemplate(template));
}

async function refreshTrayInfo() {
  if (!tray) return;
  try {
    const res = await fetch(`${SERVER_URL}/api/system/network`);
    const data = await res.json();
    buildTrayMenu({ lan: data.lan?.url, tailscale: data.tailscale?.url });
  } catch {
    buildTrayMenu(null);
  }
}

/* ------------------------------------------------------------------ */
/* Jetëgjatësia e aplikacionit                                         */
/* ------------------------------------------------------------------ */

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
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
    if (isPackaged) {
      app.setAppUserModelId('com.likasys.app');
      migrateLegacyData();
    }

    startServer();

    const ok = await waitForServer();
    if (!ok) {
      dialog.showErrorBox(
        'LIKAsys — serveri nuk u ngrit',
        isPackaged
          ? `Serveri nuk u përgjigj brenda 20s.\n\n` +
              'Kontrollo a nuk është porti 3000 i zënë dhe rinstalo LIKAsys.'
          : `Serveri nuk u përgjigj brenda 20s te ${SERVER_URL}.\n\n` +
              '1) Instalo varazat: npm --prefix server install\n' +
              '2) Provo manualisht: npm --prefix server start'
      );
      app.quit();
      return;
    }

    createWindow();

    // Tray
    let trayImage = nativeImage.createFromPath(ICON_PATH);
    if (trayImage.isEmpty()) trayImage = nativeImage.createEmpty();
    tray = new Tray(trayImage.resize({ width: 16, height: 16 }));
    tray.setToolTip('LIKAsys — server lokal në punë');
    buildTrayMenu(null);
    refreshTrayInfo();
    refreshTimer = setInterval(refreshTrayInfo, 60000);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
      else if (mainWindow) mainWindow.show();
    });
  });

  app.on('window-all-closed', () => {
    // Windows/Linux: mbetet në tray; dalje vetëm nga menuja e tray-it
    // (përveçse ndodh ndalim manual i serverit)
  });

  app.on('before-quit', () => {
    quitting = true;
    if (refreshTimer) clearInterval(refreshTimer);
    if (serverProcess) {
      serverProcess.kill();
      serverProcess = null;
    }
  });
}
