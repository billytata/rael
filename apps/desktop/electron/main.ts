import { app, BrowserWindow, dialog, shell } from 'electron';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

type RaelConfig = {
  shell?: string;
  workDir?: string;
  autoUpdate?: boolean;
};

function loadConfig(): RaelConfig {
  try {
    const p = path.join(app.getPath('userData'), 'rael-config.json');
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8')) as RaelConfig;
  } catch {}
  return {};
}

function defaultLocalRoot(): string {
  if (process.platform === 'win32') {
    const home = process.env.USERPROFILE || process.env.HOME || '';
    return path.join(home, 'Documents', 'RAEL');
  }
  const home = process.env.HOME || process.env.USERPROFILE || '/root';
  return path.join(home, 'RAEL');
}

function startServer(): Promise<{ child: ReturnType<typeof spawn>; port: number }> {
  return new Promise((resolve, reject) => {
    const config = loadConfig();
    const isDev = !app.isPackaged;
    const port = Number(process.env.PORT || 3001);
    const serverEntry =
      process.env.RAEL_SERVER_ENTRY ||
      (isDev ? path.resolve(__dirname, '../server/dist/server.js') : path.join(process.resourcesPath, 'server/server.js'));

    if (!fs.existsSync(serverEntry)) {
      reject(new Error(`Serveur introuvable : ${serverEntry}`));
      return;
    }

    const child = spawn(process.execPath, [serverEntry], {
      env: {
        ...process.env,
        RAEL_MODE: 'local',
        PORT: String(port),
        RAEL_ROOT: process.env.RAEL_ROOT || config.workDir || defaultLocalRoot(),
        RAEL_SHELL: config.shell || '',
        NODE_ENV: 'production',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let out = '';
    child.stdout?.on('data', (d: Buffer) => { out += d.toString(); });
    child.stderr?.on('data', (d: Buffer) => { out += d.toString(); });
    child.on('exit', (code) => {
      if (code !== 0) reject(new Error(`Serveur arrêté (code ${code}) : ${out.slice(-500)}`));
    });

    const deadline = Date.now() + 20000;
    const poll = () => {
      fetch(`http://127.0.0.1:${port}/api/health`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error('health non ok'))))
        .then(() => resolve({ child, port }))
        .catch(() => {
          if (Date.now() > deadline) reject(new Error(`Serveur non prêt : ${out.slice(-500)}`));
          else setTimeout(poll, 250);
        });
    };
    poll();
  });
}

let mainWindow: BrowserWindow | null = null;

function createWindow(ready: { port: number }): void {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    title: 'RAEL',
    show: false,
    icon: path.join(__dirname, '../build/icons/icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow = win;

  win.once('ready-to-show', () => win.show());

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    win.loadURL(devUrl);
  } else {
    win.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://127.0.0.1') || url.startsWith('http://localhost')) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'deny' };
  });

  win.on('closed', () => {
    mainWindow = null;
  });
}

async function maybeCheckUpdates(): Promise<void> {
  if (process.env.RAEL_AUTO_UPDATE !== 'true') return; // mise à jour automatique désactivée par défaut
  try {
    const { autoUpdater } = require('electron-updater') as { autoUpdater: any };
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppUpdate = false;
    autoUpdater.checkForUpdates().catch(() => {});
  } catch {
    // electron-updater non installé ou non applicable : silencieux
  }
}

function quitAll(): void {
  app.quit();
}

app.whenReady().then(async () => {
  const ready = await startServer().catch((err: Error) => {
    dialog.showErrorBox('RAEL — démarrage serveur', err.message);
    app.quit();
    process.exit(1);
  });
  createWindow(ready);
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(ready);
  });
  await maybeCheckUpdates();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') quitAll();
});
