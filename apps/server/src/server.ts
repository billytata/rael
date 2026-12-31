import express from 'express';
import { createServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { spawn, execFileSync, spawnSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import os from 'os';
import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
const parseCookieHeader = (header: string): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) out[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
  }
  return out;
};

const PORT = Number(process.env.PORT || 3001);
const NODE_ENV = process.env.NODE_ENV || 'development';
const JWT_SECRET = process.env.JWT_SECRET;
const ALLOW_REGISTRATION = process.env.ALLOW_REGISTRATION !== 'false';
const RAEL_ISOLATION = process.env.RAEL_ISOLATION || 'dir';
const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : ['*'];
const RAEL_MODE = (process.env.RAEL_MODE || 'local').toLowerCase();
const HOST = RAEL_MODE === 'local' ? '127.0.0.1' : undefined;
const idleMinutes = Number(process.env.RAEL_SHELL_IDLE_MINUTES);
const SHELL_IDLE_MS = Number.isFinite(idleMinutes) && idleMinutes > 0 ? idleMinutes * 60 * 1000 : 30 * 60 * 1000;

if (NODE_ENV === 'production') {
  if (!JWT_SECRET) {
    console.error('[FATAL] JWT_SECRET is required in production environment.');
    process.exit(1);
  }
  if (RAEL_ISOLATION !== 'docker') {
    console.error('[FATAL] RAEL_ISOLATION must be set to "docker" in production.');
    process.exit(1);
  }
} else {
  if (RAEL_ISOLATION === 'dir') {
    console.warn('[WARNING] RAEL_ISOLATION=dir is active. This is NOT a secure isolation boundary. Do not use for public deployments.');
  }
}

const effectiveJwtSecret = JWT_SECRET || 'rael_dev_secret_key_change_me';

function defaultRaielRoot(): string {
  const home = process.env.HOME || process.env.USERPROFILE || (process.platform === 'win32' ? '' : '/root');
  if (process.platform === 'win32') {
    return path.join(home, 'Documents', 'RAEL');
  }
  const defaultPath = path.join(home, 'RAEL');
  const lowerPath = path.join(home, 'rael');
  if (!process.env.RAEL_ROOT && !fs.existsSync(defaultPath) && fs.existsSync(path.join(lowerPath, 'users'))) {
    console.log(`[RAEL] RAEL_ROOT non défini, mais ${lowerPath}/users existe. Utilisation directe de ${lowerPath} sans migration manuelle.`);
    return lowerPath;
  }
  return defaultPath;
}

const RAEL_ROOT = process.env.RAEL_ROOT ? path.resolve(process.env.RAEL_ROOT) : defaultRaielRoot();

if (!fs.existsSync(RAEL_ROOT)) {
  fs.mkdirSync(RAEL_ROOT, { recursive: true });
}

const USERS_ROOT = path.join(RAEL_ROOT, 'users');
if (!fs.existsSync(USERS_ROOT)) {
  fs.mkdirSync(USERS_ROOT, { recursive: true });
}

const DB_PATH = path.join(RAEL_ROOT, 'rael_auth.db');
const db = new Database(DB_PATH);
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    mot_de_passe_haché TEXT NOT NULL,
    tentatives_echouees INTEGER DEFAULT 0,
    bloque_jusqu_a INTEGER DEFAULT 0,
    créé_le INTEGER NOT NULL
  )
`);
try { db.exec(`ALTER TABLE users ADD COLUMN tentatives_echouees INTEGER DEFAULT 0`); } catch {}
try { db.exec(`ALTER TABLE users ADD COLUMN bloque_jusqu_a INTEGER DEFAULT 0`); } catch {}

const LOG_PATH = path.join(RAEL_ROOT, 'audit.log');
const logAction = (msg: string) => {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  try {
    fs.appendFileSync(LOG_PATH, line, 'utf8');
  } catch {}
};

const SHELL_RC_PATH = path.join(os.tmpdir(), `rael-shell-prompt-${process.pid}.sh`);
try {
  fs.writeFileSync(
    SHELL_RC_PATH,
    [
      'if [ -f "$HOME/.bashrc" ]; then . "$HOME/.bashrc"; fi',
      "PS1='rael:\\w$ '",
      'unset PROMPT_COMMAND',
      '',
    ].join('\n'),
    'utf8',
  );
} catch {}

// Détection du shell par système (BLOC 2). RAEL_SHELL permet de forcer un shell.
const SHELL_OVERRIDE = (process.env.RAEL_SHELL || '').trim();
function resolveShell(): { shell: string; rcfile: boolean; args: string[] } {
  if (SHELL_OVERRIDE) {
    const isBash = SHELL_OVERRIDE === 'bash' || SHELL_OVERRIDE.endsWith('/bash') || SHELL_OVERRIDE.endsWith('\\bash');
    return { shell: SHELL_OVERRIDE, rcfile: isBash, args: isBash ? ['--rcfile', SHELL_RC_PATH] : [] };
  }
  if (process.platform === 'win32') {
    try {
      const out = spawnSync('wsl.exe', ['-l', '-q'], { encoding: 'utf8', timeout: 3000 });
      if (out.status === 0 && out.stdout && out.stdout.trim()) {
        return { shell: 'wsl.exe', rcfile: false, args: ['--cd'] };
      }
    } catch {}
    try {
      const git = spawnSync('bash', ['-lc', 'command -v git'], { encoding: 'utf8', timeout: 2000 });
      if (git.status === 0) return { shell: 'bash', rcfile: true, args: ['--rcfile', SHELL_RC_PATH] };
    } catch {}
    return { shell: 'powershell.exe', rcfile: false, args: [] };
  }
  try {
    const z = spawnSync('zsh', ['-lc', 'echo ok'], { encoding: 'utf8', timeout: 2000 });
    if (z.status === 0) return { shell: 'zsh', rcfile: false, args: [] };
  } catch {}
  return { shell: 'bash', rcfile: true, args: ['--rcfile', SHELL_RC_PATH] };
}

const app = express();
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cookieParser());

const isOriginAllowed = (origin?: string) => {
  if (!origin) return true;
  if (ALLOWED_ORIGINS[0] === '*') return true;
  return ALLOWED_ORIGINS.includes(origin);
};

app.use((req, res, next) => {
  const origin = req.headers.origin || '*';
  if (!isOriginAllowed(req.headers.origin)) {
    res.status(403).json({ error: 'Origin not allowed by CORS' });
    return;
  }
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

// Upload de fichier : limite propre à 10 Mo (avant la limite JSON globale de 1 Mo).
app.post('/api/fs/upload', express.json({ limit: '10mb' }), (req, res) => {
  globalLimiter(req, res, () => {});
  const token = req.cookies?.rael_token;
  if (!token) {
    res.status(401).json({ error: 'Non authentifié (jeton manquant)' });
    return;
  }
  let userId: number;
  try {
    const payload: any = jwt.verify(token, effectiveJwtSecret);
    userId = payload.userId;
  } catch {
    res.status(401).json({ error: 'Jeton invalide ou expiré' });
    return;
  }
  const { path: p, contentBase64 } = (req.body || {}) as { path?: string; contentBase64?: string };
  if (typeof p !== 'string' || typeof contentBase64 !== 'string') {
    res.status(400).json({ error: 'Paramètres invalides' });
    return;
  }
  let buffer: Buffer;
  try {
    buffer = Buffer.from(contentBase64, 'base64');
  } catch {
    res.status(400).json({ error: 'Base64 invalide' });
    return;
  }
  if (buffer.length === 0) {
    res.status(400).json({ error: 'Fichier vide' });
    return;
  }
  if (buffer.length > 10 * 1024 * 1024) {
    res.status(413).json({ error: 'Fichier trop volumineux (max 10 Mo)' });
    return;
  }
  const securePath = resolveUserSecurePath(userId, p);
  if (!securePath) {
    res.status(400).json({ error: 'Chemin invalide' });
    return;
  }
  if (getDirSize(userId) + buffer.length > MAX_DISK_BYTES) {
    res.status(400).json({ error: 'Quota disque dépassé (500 Mo).' });
    return;
  }
  try {
    fs.mkdirSync(path.dirname(securePath), { recursive: true });
    fs.writeFileSync(securePath, buffer);
    res.json({ success: true, size: buffer.length });
  } catch {
    res.status(500).json({ error: "Erreur lors de l'upload du fichier" });
  }
});

app.use(express.json({ limit: '1mb' }));

const globalLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 300, standardHeaders: true, legacyHeaders: false });
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false, message: { error: 'Trop de tentatives, réessayez plus tard.' } });
const aiLimiter = rateLimit({ windowMs: 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false });

app.use('/api/', globalLimiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/ai/chat', aiLimiter);

// --- Helper User Directory & Quota ---

function getUserDir(userId: number): string {
  const uDir = path.join(USERS_ROOT, String(userId));
  if (!fs.existsSync(uDir)) {
    fs.mkdirSync(uDir, { recursive: true });
  }
  return uDir;
}

function resolveUserSecurePath(userId: number, userPath: string): string | null {
  const uDir = getUserDir(userId);
  let realBase: string;
  try {
    realBase = fs.realpathSync(uDir);
  } catch {
    return null;
  }
  if (typeof userPath !== 'string') return null;
  let cleanPath: string;
  if (path.isAbsolute(userPath) && userPath.startsWith(realBase)) {
    cleanPath = path.relative(realBase, userPath);
  } else if (path.isAbsolute(userPath) && !userPath.startsWith(realBase)) {
    const rest = userPath.slice(1);
    if (rest === '' || rest === '.' || rest.includes('/') || rest.includes('\\') || rest.includes('..')) {
      return null;
    }
    cleanPath = rest;
  } else {
    cleanPath = userPath.startsWith('/') ? userPath.slice(1) : userPath;
  }
  const resolved = path.resolve(realBase, cleanPath);

  // Remonter jusqu'au plus proche chemin existant, puis vérifier la cible réelle.
  // Tout lien symbolique dans le reste du chemin (y compris dangling) est refusé.
  let current = resolved;
  let tail = '';
  while (!fs.existsSync(current)) {
    const parent = path.dirname(current);
    if (parent === current) break;
    tail = path.basename(current) + (tail ? path.sep + tail : '');
    current = parent;
  }

  let realCurrent: string;
  try {
    realCurrent = fs.realpathSync(current);
  } catch {
    return null;
  }
  const rel = path.relative(realBase, realCurrent);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    return null;
  }

  const candidate = tail ? path.join(realCurrent, tail) : realCurrent;
  let walk = realCurrent;
  for (const part of tail ? tail.split(path.sep) : []) {
    if (!part) continue;
    walk = path.join(walk, part);
    try {
      if (fs.lstatSync(walk).isSymbolicLink()) return null;
    } catch {
      break;
    }
  }
  return candidate;
}

const MAX_DISK_BYTES = 500 * 1024 * 1024;

function getDirSize(userId: number): number {
  const uDir = getUserDir(userId);
  let totalSize = 0;
  const walk = (dir: string) => {
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const e of entries) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) {
          walk(full);
        } else {
          try {
            totalSize += fs.statSync(full).size;
          } catch {}
        }
      }
    } catch {}
  };
  walk(uDir);
  return totalSize;
}

function checkDiskQuota(userId: number): boolean {
  return getDirSize(userId) < MAX_DISK_BYTES;
}

// --- Authentication Routes ---

app.post('/api/auth/register', (req, res) => {
  if (!ALLOW_REGISTRATION) {
    res.status(403).json({ error: 'Les inscriptions sont désactivées' });
    return;
  }
  const INVITE_REQUIRED = process.env.INVITE_REQUIRED === 'true';
  const VALID_INVITE_CODE = process.env.INVITE_CODE || 'RAEL2026';
  if (INVITE_REQUIRED) {
    const { inviteCode } = (req.body || {}) as { inviteCode?: string };
    if (inviteCode !== VALID_INVITE_CODE) {
      res.status(403).json({ error: 'Code d’invitation invalide ou requis' });
      return;
    }
  }
  const { email, password, acceptTos } = (req.body || {}) as { email?: string; password?: string; acceptTos?: boolean };
  if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Email et mot de passe requis' });
    return;
  }
  if (!acceptTos) {
    res.status(400).json({ error: 'Vous devez accepter les CGU' });
    return;
  }
  if (password.length < 10) {
    res.status(400).json({ error: 'Le mot de passe doit contenir au moins 10 caractères' });
    return;
  }
  const normalizedEmail = email.trim().toLowerCase();
  try {
    const hashed = bcrypt.hashSync(password, 10);
    const stmt = db.prepare('INSERT INTO users (email, mot_de_passe_haché, créé_le) VALUES (?, ?, ?)');
    const info = stmt.run(normalizedEmail, hashed, Date.now());
    const userId = Number(info.lastInsertRowid);
    getUserDir(userId);

    logAction(`REGISTER_SUCCESS: ${normalizedEmail}`);
    const token = jwt.sign({ userId, email: normalizedEmail }, effectiveJwtSecret, { expiresIn: '7d' });
    res.cookie('rael_token', token, {
      httpOnly: true,
      secure: NODE_ENV === 'production' || req.secure || req.headers['x-forwarded-proto'] === 'https',
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({ success: true, user: { id: userId, email: normalizedEmail } });
  } catch (err: any) {
    logAction(`REGISTER_FAIL: ${normalizedEmail} - ${err.message}`);
    if (err.message && err.message.includes('UNIQUE')) {
      res.status(400).json({ error: 'Cet email est déjà utilisé' });
    } else {
      res.status(500).json({ error: 'Erreur lors de l’inscription' });
    }
  }
});

app.post('/api/auth/delete-account', (req, res) => {
  const token = req.cookies?.rael_token;
  if (!token) {
    res.status(401).json({ error: 'Non authentifié' });
    return;
  }
  try {
    const payload: any = jwt.verify(token, effectiveJwtSecret);
    const userId = payload.userId;
    const uDir = getUserDir(userId);
    if (fs.existsSync(uDir)) {
      fs.rmSync(uDir, { recursive: true, force: true });
    }
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
    logAction(`ACCOUNT_DELETED: user=${userId}`);
    res.clearCookie('rael_token');
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: 'Erreur suppression compte' });
  }
});

app.get('/api/auth/export-data', (req, res) => {
  const token = req.cookies?.rael_token;
  if (!token) {
    res.status(401).json({ error: 'Non authentifié' });
    return;
  }
  try {
    const payload: any = jwt.verify(token, effectiveJwtSecret);
    const userId = payload.userId;
    const uDir = getUserDir(userId);
    const projects: any[] = [];
    if (fs.existsSync(uDir)) {
      const entries = fs.readdirSync(uDir, { withFileTypes: true });
      for (const e of entries) {
        if (e.isDirectory() && !e.name.startsWith('.')) {
          projects.push({ name: e.name, path: path.join(uDir, e.name) });
        }
      }
    }
    res.json({ userId, email: payload.email, projects, quotaBytes: getDirSize(userId), maxBytes: MAX_DISK_BYTES });
  } catch {
    res.status(500).json({ error: 'Erreur export données' });
  }
});

app.post('/api/auth/change-password', (req, res) => {
  const token = req.cookies?.rael_token;
  if (!token) {
    res.status(401).json({ error: 'Non authentifié' });
    return;
  }
  const { oldPassword, newPassword } = (req.body || {}) as { oldPassword?: string; newPassword?: string };
  if (!oldPassword || !newPassword || newPassword.length < 10) {
    res.status(400).json({ error: 'Ancien et nouveau mot de passe (min 10 caractères) requis' });
    return;
  }
  try {
    const payload: any = jwt.verify(token, effectiveJwtSecret);
    const user: any = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.userId);
    if (!user || !bcrypt.compareSync(oldPassword, user.mot_de_passe_haché)) {
      res.status(401).json({ error: 'Ancien mot de passe incorrect' });
      return;
    }
    const hashed = bcrypt.hashSync(newPassword, 10);
    db.prepare('UPDATE users SET mot_de_passe_haché = ? WHERE id = ?').run(hashed, user.id);
    logAction(`PASSWORD_CHANGED: user=${user.id}`);
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: 'Erreur changement mot de passe' });
  }
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = (req.body || {}) as { email?: string; password?: string };
  if (!email || !password) {
    res.status(400).json({ error: 'Email et mot de passe requis' });
    return;
  }
  const normalizedEmail = email.trim().toLowerCase();
  try {
    const stmt = db.prepare('SELECT * FROM users WHERE email = ?');
    const user: any = stmt.get(normalizedEmail);
    const now = Date.now();

    if (user && user.bloque_jusqu_a && user.bloque_jusqu_a > now) {
      logAction(`LOGIN_BLOCKED: user=${user.id} ip=${req.ip}`);
      res.status(429).json({ error: 'Compte temporairement bloqué suite à trop d’échecs. Réessayez plus tard.' });
      return;
    }

    if (!user || !bcrypt.compareSync(password, user.mot_de_passe_haché)) {
      if (user) {
        const failCount = (user.tentatives_echouees || 0) + 1;
        if (failCount >= 5) {
          db.prepare('UPDATE users SET tentatives_echouees = ?, bloque_jusqu_a = ? WHERE id = ?').run(failCount, now + 15 * 60 * 1000, user.id);
          logAction(`ACCOUNT_LOCKOUT: user=${user.id} ip=${req.ip}`);
        } else {
          db.prepare('UPDATE users SET tentatives_echouees = ? WHERE id = ?').run(failCount, user.id);
        }
      }
      logAction(`LOGIN_FAIL: user=${user ? user.id : '?'} ip=${req.ip}`);
      res.status(401).json({ error: 'Email ou mot de passe incorrect' });
      return;
    }

    db.prepare('UPDATE users SET tentatives_echouees = 0, bloque_jusqu_a = 0 WHERE id = ?').run(user.id);
    logAction(`LOGIN_SUCCESS: user=${user.id} ip=${req.ip}`);

    const token = jwt.sign({ userId: user.id, email: user.email }, effectiveJwtSecret, { expiresIn: '7d' });
    res.cookie('rael_token', token, {
      httpOnly: true,
      secure: NODE_ENV === 'production' || req.secure || req.headers['x-forwarded-proto'] === 'https',
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({ success: true, user: { id: user.id, email: user.email } });
  } catch (err: unknown) {
    console.error('LOGIN ERROR:', err);
    logAction(`LOGIN_ERROR: user=? ip=${req.ip}`);
    res.status(500).json({ error: 'Erreur lors de la connexion' });
  }
});

app.post('/api/auth/logout', (req, res) => {
  const token = req.cookies?.rael_token;
  try {
    if (token) {
      const payload: any = jwt.verify(token, effectiveJwtSecret);
      logAction(`LOGOUT: user ${payload.userId}`);
    }
  } catch {}
  res.clearCookie('rael_token');
  res.json({ success: true });
});

app.get('/api/auth/me', (req, res) => {
  const token = req.cookies?.rael_token;
  if (!token) {
    res.status(401).json({ error: 'Non authentifié' });
    return;
  }
  try {
    const payload: any = jwt.verify(token, effectiveJwtSecret);
    const stmt = db.prepare('SELECT id, email, créé_le FROM users WHERE id = ?');
    const user = stmt.get(payload.userId);
    if (!user) {
      res.status(401).json({ error: 'Utilisateur introuvable' });
      return;
    }
    res.json({ user });
  } catch {
    res.status(401).json({ error: 'Jeton invalide' });
  }
});

// Santé du serveur : accessible sans authentification pour détecter si le
// serveur local est démarré (utile avant toute ouverture de fenêtre).
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    mode: RAEL_MODE,
    host: HOST,
    port: PORT,
    offline: RAEL_MODE === 'local',
    root: RAEL_ROOT,
    version: '0.1.0',
    features: {
      terminal: true,
      files: true,
      editor: true,
      aiLocal: true,
      aiRemote: RAEL_MODE !== 'local',
      gitRemote: RAEL_MODE !== 'local',
      packagesRemote: RAEL_MODE !== 'local',
      pushPull: RAEL_MODE !== 'local',
    },
  });
});

// --- Authentication Middleware for /api/* ---

app.use('/api', (req, res, next) => {
  if (req.path.startsWith('/health') || req.path.startsWith('/auth/')) {
    next();
    return;
  }
  const token = req.cookies?.rael_token;
  if (!token) {
    res.status(401).json({ error: 'Non authentifié (jeton manquant)' });
    return;
  }
  try {
    const payload: any = jwt.verify(token, effectiveJwtSecret);
    (req as any).user = payload;
    next();
  } catch {
    res.status(401).json({ error: 'Jeton invalide ou expiré' });
  }
});

app.get('/api/packages/cached', (_req, res) => {
  const cachedItems: Array<{ name: string; type: string; path: string }> = [];
  try {
    const npmCacheDir = path.join(process.env.HOME || '/root', '.npm', '_cacache');
    if (fs.existsSync(npmCacheDir)) {
      cachedItems.push({ name: 'npm-cache-store', type: 'npm', path: npmCacheDir });
    }
    const pipCacheDir = path.join(process.env.HOME || '/root', '.cache', 'pip');
    if (fs.existsSync(pipCacheDir)) {
      cachedItems.push({ name: 'pip-cache-store', type: 'pip', path: pipCacheDir });
    }
    const aptCacheDir = '/var/cache/apt/archives';
    if (fs.existsSync(aptCacheDir)) {
      cachedItems.push({ name: 'apt-archives', type: 'apt', path: aptCacheDir });
    }
  } catch {}
  res.json({ cached: cachedItems });
});

app.post('/api/projects/:id/prepare-offline', (req, res) => {
  const userId = (req as any).user.userId;
  const projDir = getProjectPath(userId, req.params.id);
  if (!projDir) {
    res.status(404).json({ error: 'Projet introuvable' });
    return;
  }
  const logs: string[] = [];
  try {
    logs.push(`Préparation hors ligne pour le projet ${req.params.id}...`);
    if (fs.existsSync(path.join(projDir, 'package.json'))) {
      try {
        execFileSync('npm', ['install', '--offline'], { cwd: projDir, timeout: 30000 });
        logs.push('Dépendances npm préparées (mode hors ligne).');
      } catch {
        execFileSync('npm', ['install'], { cwd: projDir, timeout: 30000 });
        logs.push('Dépendances npm téléchargées et mises en cache.');
      }
    }
    if (fs.existsSync(path.join(projDir, 'requirements.txt'))) {
      try {
        execFileSync('pip', ['download', '-r', 'requirements.txt', '-d', path.join(projDir, '.pip_cache')], { cwd: projDir, timeout: 30000 });
        logs.push('Paquets Python téléchargés dans le cache local du projet.');
      } catch (e: any) {
        logs.push(`Avertissement pip download: ${e.message}`);
      }
    }
    res.json({ success: true, logs });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur préparation hors ligne', logs });
  }
});


app.get('/api/projects', (req, res) => {
  const userId = (req as any).user.userId;
  const userRoot = getUserDir(userId);
  try {
    if (!fs.existsSync(userRoot)) {
      fs.mkdirSync(userRoot, { recursive: true });
    }
    const entries = fs.readdirSync(userRoot, { withFileTypes: true });
    const projects = entries
      .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
      .map((e) => ({
        id: e.name,
        name: e.name,
        path: path.join(userRoot, e.name),
      }));
    res.json({ projects, root: userRoot });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur liste projets' });
  }
});

app.post('/api/projects/create', (req, res) => {
  const userId = (req as any).user.userId;
  const userRoot = getUserDir(userId);
  const userProjects = fs.readdirSync(userRoot, { withFileTypes: true }).filter(e => e.isDirectory() && !e.name.startsWith('.')).length;
  if (userProjects >= 20) {
    res.status(400).json({ error: 'Limite de 20 projets atteinte pour cet utilisateur.' });
    return;
  }
  if (!checkDiskQuota(userId)) {
    res.status(400).json({ error: 'Quota disque dépassé (500 Mo).' });
    return;
  }

  const { name, template } = (req.body || {}) as { name?: string; template?: string };
  if (!name || typeof name !== 'string' || !/^[a-zA-Z0-9_\-]{1,50}$/.test(name)) {
    res.status(400).json({ error: 'Nom de projet invalide (1 à 50 caractères, lettres, chiffres, tirets, underscore).' });
    return;
  }
  const projectPath = path.join(userRoot, name);
  if (!projectPath.startsWith(userRoot)) {
    res.status(400).json({ error: 'Chemin hors du dossier utilisateur' });
    return;
  }
  if (fs.existsSync(projectPath)) {
    res.status(400).json({ error: 'Ce nom de projet existe déjà.' });
    return;
  }

  try {
    fs.mkdirSync(projectPath, { recursive: true });

    let filesToCreate: Record<string, string> = {};
    let requiredLangs: Array<{ id: string; version: string }> = [];

    const tpl = template || 'empty';
    if (tpl === 'website') {
      filesToCreate['index.html'] = '<!DOCTYPE html>\n<html>\n<head>\n  <title>' + name + '</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <h1>Bienvenue sur ' + name + '</h1>\n  <script src="script.js"></script>\n</body>\n</html>';
      filesToCreate['style.css'] = 'body { font-family: sans-serif; background: #0f1219; color: #fff; padding: 2rem; }';
      filesToCreate['script.js'] = 'console.log("Website loaded successfully");';
      requiredLangs.push({ id: 'html', version: 'latest' });
    } else if (tpl === 'node') {
      filesToCreate['package.json'] = JSON.stringify({ name, version: '1.0.0', main: 'index.js', scripts: { build: 'mkdir -p dist && cp index.js dist/' }, dependencies: {} }, null, 2);
      filesToCreate['index.js'] = 'console.log("Hello from Node.js project ' + name + '");';
      requiredLangs.push({ id: 'node', version: '20.0.0' });
    } else if (tpl === 'express') {
      filesToCreate['package.json'] = JSON.stringify({ name, version: '1.0.0', main: 'server.js', scripts: { build: 'mkdir -p dist && cp server.js dist/' }, dependencies: { express: '^4.19.2' } }, null, 2);
      filesToCreate['server.js'] = 'const express = require("express");\nconst app = express();\nconst port = 3000;\n\napp.get("/", (req, res) => res.send("Hello from Express API!"));\napp.listen(port, () => console.log("Server running on port " + port));';
      requiredLangs.push({ id: 'node', version: '20.0.0' });
    } else if (tpl === 'python') {
      filesToCreate['main.py'] = 'print("Hello from Python project ' + name + '")';
      filesToCreate['requirements.txt'] = '# requirements\n';
      requiredLangs.push({ id: 'python', version: '3.12.0' });
    } else if (tpl === 'flask') {
      filesToCreate['app.py'] = 'from flask import Flask\napp = Flask(__name__)\n\n@app.route("/")\ndef hello():\n    return "Hello from Flask!"\n\nif __name__ == "__main__":\n    app.run(host="0.0.0.0", port=5000)';
      filesToCreate['requirements.txt'] = 'flask==3.0.2\n';
      requiredLangs.push({ id: 'python', version: '3.12.0' });
    } else if (tpl === 'bot') {
      filesToCreate['bot.js'] = 'console.log("Bot started...");\nsetInterval(() => console.log("Bot heartbeat..."), 5000);';
      filesToCreate['package.json'] = JSON.stringify({ name, version: '1.0.0', main: 'bot.js', scripts: { build: 'mkdir -p dist && cp bot.js dist/' } }, null, 2);
      requiredLangs.push({ id: 'node', version: '20.0.0' });
    } else if (tpl === 'game') {
      filesToCreate['index.html'] = '<!DOCTYPE html>\n<html>\n<head><title>' + name + ' Game</title></head>\n<body style="background:#111;color:#fff;text-align:center;">\n  <canvas id="gameCanvas" width="800" height="600" style="background:#222;"></canvas>\n  <script src="game.js"></script>\n</body>\n</html>';
      filesToCreate['game.js'] = 'const canvas = document.getElementById("gameCanvas");\nconst ctx = canvas.getContext("2d");\nctx.fillStyle = "green";\nctx.fillRect(100, 100, 50, 50);';
      requiredLangs.push({ id: 'html', version: 'latest' });
    } else if (tpl === 'expo') {
      filesToCreate['package.json'] = JSON.stringify({ name, version: '1.0.0', main: 'index.js', dependencies: { expo: '~51.0.0', 'react-native': '0.74.1' } }, null, 2);
      filesToCreate['App.js'] = 'import { Text, View } from "react-native";\nexport default function App() {\n  return (<View style={{flex:1, justifyContent:"center", alignItems:"center"}}><Text>Open up App.js to start working on your app!</Text></View>);\n}';
      requiredLangs.push({ id: 'node', version: '20.0.0' });
    } else if (tpl === 'flutter') {
      filesToCreate['pubspec.yaml'] = 'name: ' + name + '\ndescription: "A new Flutter project."\npublish_to: "none"\nversion: 1.0.0+1\nenvironment:\n  sdk: ">=3.0.0 <4.0.0"\ndependencies:\n  flutter:\n    sdk: flutter\n';
      filesToCreate['lib/main.dart'] = 'import "package:flutter/material.dart";\nvoid main() => runApp(const MyApp());\nclass MyApp extends StatelessWidget {\n  const MyApp({super.key});\n  @override\n  Widget build(BuildContext context) {\n    return MaterialApp(home: Scaffold(body: Center(child: Text("Hello Flutter"))));\n  }\n}';
      requiredLangs.push({ id: 'flutter', version: '3.19.0' });
    } else if (tpl === 'capacitor') {
      filesToCreate['package.json'] = JSON.stringify({ name, version: '1.0.0', dependencies: { '@capacitor/core': '^6.0.0' } }, null, 2);
      filesToCreate['capacitor.config.json'] = JSON.stringify({ appId: 'com.example.' + name, appName: name, webDir: 'www' }, null, 2);
      filesToCreate['www/index.html'] = '<script>alert("Capacitor App");</script>';
      requiredLangs.push({ id: 'node', version: '20.0.0' });
    } else if (tpl === 'pwa') {
      filesToCreate['manifest.json'] = JSON.stringify({ name, short_name: name, start_url: '/', display: 'standalone' }, null, 2);
      filesToCreate['index.html'] = '<script>if("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");</script>';
      filesToCreate['sw.js'] = 'self.addEventListener("fetch", () => {});';
      requiredLangs.push({ id: 'html', version: 'latest' });
    } else if (tpl === 'tauri' || tpl === 'electron') {
      filesToCreate['package.json'] = JSON.stringify({ name, version: '1.0.0', main: 'main.js' }, null, 2);
      filesToCreate['main.js'] = 'const {app, BrowserWindow} = require("electron");\napp.whenReady().then(() => { new BrowserWindow(); });';
      requiredLangs.push({ id: 'node', version: '20.0.0' });
    } else if (tpl === 'go') {
      filesToCreate['go.mod'] = 'module ' + name + '\n\ngo 1.21';
      filesToCreate['main.go'] = 'package main\nimport "fmt"\nfunc main() { fmt.Println("Hello Go"); }';
      requiredLangs.push({ id: 'go', version: '1.21.0' });
    } else if (tpl === 'rust') {
      filesToCreate['Cargo.toml'] = '[package]\nname = "' + name + '"\nversion = "0.1.0"\nedition = "2021"';
      filesToCreate['src/main.rs'] = 'fn main() { println!("Hello Rust"); }';
      requiredLangs.push({ id: 'rust', version: '1.75.0' });
    } else if (tpl === 'cpp') {
      filesToCreate['CMakeLists.txt'] = 'cmake_minimum_required(VERSION 3.10)\nproject(' + name + ')\nadd_executable(' + name + ' main.cpp)';
      filesToCreate['main.cpp'] = '#include <iostream>\nint main() { std::cout << "Hello C++" << std::endl; return 0; }';
      requiredLangs.push({ id: 'c++', version: 'latest' });
    }

    filesToCreate['README.md'] = '# ' + name + '\n\nProjet créé avec le modèle ' + tpl + ' dans RAEL.';
    filesToCreate['rael.json'] = JSON.stringify({ langages: requiredLangs, paquets: {} }, null, 2);

    for (const [fname, fcontent] of Object.entries(filesToCreate)) {
      fs.writeFileSync(path.join(projectPath, fname), fcontent, 'utf8');
    }

    try {
      execFileSync('git', ['init'], { cwd: projectPath, timeout: 5000 });
      execFileSync('git', ['config', 'user.name', 'RAEL User'], { cwd: projectPath, timeout: 2000 });
      execFileSync('git', ['config', 'user.email', 'user@rael.local'], { cwd: projectPath, timeout: 2000 });
      execFileSync('git', ['add', '.'], { cwd: projectPath, timeout: 5000 });
      execFileSync('git', ['commit', '-m', 'Initial commit for ' + name], { cwd: projectPath, timeout: 5000 });
    } catch {}

    res.json({ success: true, id: name, name, path: projectPath, template: tpl });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur création projet' });
  }
});

function getProjectPath(userId: number, id: string): string | null {
  if (!id || typeof id !== 'string') return null;
  const userRoot = getUserDir(userId);
  const safeId = path.basename(id);
  const target = path.join(userRoot, safeId);
  if (!target.startsWith(userRoot) || !fs.existsSync(target) || !fs.statSync(target).isDirectory()) {
    return null;
  }
  return target;
}

app.get('/api/projects/:id/detect', (req, res) => {
  const userId = (req as any).user.userId;
  const projDir = getProjectPath(userId, req.params.id);
  if (!projDir) {
    res.status(404).json({ error: 'Projet introuvable' });
    return;
  }
  try {
    const files = fs.readdirSync(projDir);
    const detected: Array<{ id: string; name: string; version: string; marker: string }> = [];

    if (files.includes('package.json')) {
      let ver = '20.0.0';
      try {
        const pkg = JSON.parse(fs.readFileSync(path.join(projDir, 'package.json'), 'utf8'));
        if (pkg.engines && pkg.engines.node) ver = pkg.engines.node;
      } catch {}
      detected.push({ id: 'node', name: 'Node.js', version: ver, marker: 'package.json' });
    }
    if (files.includes('tsconfig.json')) {
      detected.push({ id: 'typescript', name: 'TypeScript', version: '5.0.0', marker: 'tsconfig.json' });
    }
    if (files.includes('requirements.txt') || files.includes('pyproject.toml')) {
      detected.push({ id: 'python', name: 'Python', version: '3.12.0', marker: files.includes('requirements.txt') ? 'requirements.txt' : 'pyproject.toml' });
    }
    if (files.includes('pom.xml') || files.includes('build.gradle')) {
      detected.push({ id: 'java', name: 'Java', version: '17.0.0', marker: files.includes('pom.xml') ? 'pom.xml' : 'build.gradle' });
    }
    if (files.includes('Cargo.toml')) {
      detected.push({ id: 'rust', name: 'Rust', version: '1.75.0', marker: 'Cargo.toml' });
    }
    if (files.includes('go.mod')) {
      detected.push({ id: 'go', name: 'Go', version: '1.21.0', marker: 'go.mod' });
    }
    if (files.includes('composer.json')) {
      detected.push({ id: 'php', name: 'PHP', version: '8.2.0', marker: 'composer.json' });
    }
    if (files.includes('Gemfile')) {
      detected.push({ id: 'ruby', name: 'Ruby', version: '3.2.0', marker: 'Gemfile' });
    }
    if (files.includes('CMakeLists.txt') || files.includes('Makefile')) {
      detected.push({ id: 'c++', name: 'C/C++', version: 'latest', marker: files.includes('CMakeLists.txt') ? 'CMakeLists.txt' : 'Makefile' });
    }

    res.json({ detected });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur détection' });
  }
});

app.get('/api/projects/:id/rael-json', (req, res) => {
  const userId = (req as any).user.userId;
  const projDir = getProjectPath(userId, req.params.id);
  if (!projDir) {
    res.status(404).json({ error: 'Projet introuvable' });
    return;
  }
  const jsonPath = path.join(projDir, 'rael.json');
  if (!fs.existsSync(jsonPath)) {
    res.json({ langages: [], paquets: {} });
    return;
  }
  try {
    const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    res.json(data);
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur lecture rael.json' });
  }
});

app.post('/api/projects/:id/rael-json', (req, res) => {
  const userId = (req as any).user.userId;
  const projDir = getProjectPath(userId, req.params.id);
  if (!projDir) {
    res.status(404).json({ error: 'Projet introuvable' });
    return;
  }
  const body = req.body;
  if (!body || typeof body !== 'object') {
    res.status(400).json({ error: 'Format invalide' });
    return;
  }
  const jsonPath = path.join(projDir, 'rael.json');
  try {
    fs.writeFileSync(jsonPath, JSON.stringify(body, null, 2), 'utf8');
    res.json({ success: true });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur écriture rael.json' });
  }
});

app.post('/api/projects/:id/apply-env', (req, res) => {
  const userId = (req as any).user.userId;
  const projDir = getProjectPath(userId, req.params.id);
  if (!projDir) {
    res.status(404).json({ error: 'Projet introuvable' });
    return;
  }
  const jsonPath = path.join(projDir, 'rael.json');
  let config: { langages?: Array<{ id: string; version: string }>; paquets?: any } = { langages: [] };
  if (fs.existsSync(jsonPath)) {
    try {
      config = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    } catch {}
  }

  const logs: string[] = [];
  try {
    logs.push(`Application de l'environnement pour le projet ${req.params.id}...`);
    const langages = config.langages || [];

    let hasMise = false;
    try {
      execFileSync('mise', ['--version'], { encoding: 'utf8', timeout: 2000 });
      hasMise = true;
    } catch {}

    for (const lang of langages) {
      const lid = lang.id.toLowerCase();
      const lver = lang.version || 'latest';

      if (lid === 'python') {
        const venvPath = path.join(projDir, '.venv');
        if (!fs.existsSync(venvPath)) {
          logs.push(`Création de l'environnement virtuel Python (.venv)...`);
          try {
            execFileSync('python3', ['-m', 'venv', '.venv'], { cwd: projDir, timeout: 15000 });
            logs.push(`.venv créé avec succès.`);
          } catch (e: any) {
            logs.push(`Erreur création .venv: ${e.message}`);
          }
        }
      } else if (lid === 'node' || lid === 'nodejs' || lid === 'typescript') {
        const modPath = path.join(projDir, 'node_modules');
        if (!fs.existsSync(modPath)) {
          logs.push(`Vérification node_modules...`);
          if (fs.existsSync(path.join(projDir, 'package.json'))) {
            try {
              execFileSync('npm', ['install'], { cwd: projDir, timeout: 30000 });
              logs.push(`Dépendances npm installées.`);
            } catch (e: any) {
              logs.push(`Erreur npm install: ${e.message}`);
            }
          }
        }
      } else {
        const runtimeDir = path.join(process.env.HOME || '/root', '.rael', 'runtimes', lid, lver);
        if (!fs.existsSync(runtimeDir)) {
          fs.mkdirSync(runtimeDir, { recursive: true });
          logs.push(`Rép runtime créé pour ${lid} ${lver}`);
        }
        if (hasMise) {
          try {
            execFileSync('mise', ['use', '-g', `${lid}@${lver}`], { timeout: 20000 });
            logs.push(`Mise a configuré ${lid}@${lver}`);
          } catch (e: any) {
            logs.push(`Mise warning: ${e.message}`);
          }
        }
      }
    }

    res.json({ success: true, logs });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur application env', logs });
  }
});

class BuildError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

class BuildCancelledError extends Error {
  constructor() {
    super('Build annulé');
  }
}

interface BuildRunResult {
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  cancelled: boolean;
  durationMs: number;
}

interface BuildControl {
  cancelled: boolean;
  onAbort: (() => void) | null;
}

interface BuildKind {
  id: string;
  label: string;
  family: 'node-web' | 'android' | 'python' | 'native';
  command: (target: string) => string;
}

const buildQueues = new Map<number, Promise<void>>();

function runQueuedBuild<T>(userId: number, fn: () => Promise<T>): Promise<T> {
  const prev = buildQueues.get(userId) || Promise.resolve();
  const next = prev.then(fn, fn);
  buildQueues.set(userId, next.then(() => undefined, () => undefined));
  return next;
}

function runBuildCommand(command: string, cwd: string, timeoutMs: number, control: BuildControl): Promise<BuildRunResult> {
  return new Promise((resolve) => {
    const started = Date.now();
    let stdout = '';
    let stderr = '';
    const MAX_BUFFER = 2 * 1024 * 1024;
    let timedOut = false;
    let settled = false;
    let child: any;

    const finish = (code: number | null) => {
      if (settled) return;
      settled = true;
      if (control.onAbort) control.onAbort = null;
      clearTimeout(timer);
      resolve({ code, stdout, stderr, timedOut, cancelled: control.cancelled, durationMs: Date.now() - started });
    };

    const killTree = () => {
      try {
        if (child && child.pid) process.kill(-child.pid, 'SIGKILL');
        else if (child) child.kill('SIGKILL');
      } catch {}
    };

    const timer = setTimeout(() => {
      timedOut = true;
      killTree();
    }, timeoutMs);

    try {
      child = spawn('bash', ['-c', command], {
        cwd,
        env: process.env,
        detached: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (err: unknown) {
      finish(null);
      stderr = err instanceof Error ? err.message : String(err);
      return;
    }

    child.stdout.on('data', (d: Buffer) => {
      if (stdout.length < MAX_BUFFER) stdout += d.toString();
    });
    child.stderr.on('data', (d: Buffer) => {
      if (stderr.length < MAX_BUFFER) stderr += d.toString();
    });
    child.on('error', (err: Error) => {
      stderr += err.message;
      finish(null);
    });
    child.on('close', (code: number | null) => finish(code));

    control.onAbort = () => {
      if (settled) return;
      killTree();
    };
  });
}

function findExecutable(dir: string): string | null {
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return null;
  }
  for (const e of entries) {
    if (!e.isFile()) continue;
    const full = path.join(dir, e.name);
    try {
      if (fs.statSync(full).mode & 0o111) return full;
    } catch {}
  }
  return null;
}

function findApk(dir: string): string | null {
  let best: string | null = null;
  let bestMtime = 0;
  const walk = (d: string) => {
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.name.endsWith('.apk') || e.name.endsWith('.aab')) {
        try {
          const m = fs.statSync(full).mtimeMs;
          if (m > bestMtime) {
            bestMtime = m;
            best = full;
          }
        } catch {}
      }
    }
  };
  walk(dir);
  return best;
}

function copyToBuilds(src: string, destName: string, buildsDir: string): string | null {
  try {
    if (!fs.existsSync(src)) return null;
    const dest = path.join(buildsDir, destName);
    fs.copyFileSync(src, dest);
    return dest;
  } catch {
    return null;
  }
}

function collectArtifact(
  projDir: string,
  kind: BuildKind,
  target: string,
  buildsDir: string,
  stamp: string,
): { relative: string; kind: string; files: string[] } | null {
  const artifactBase = `build_${stamp}_${target}`;
  const maybeArchive = (dir: string, name: string): { relative: string; kind: string; files: string[] } | null => {
    if (!fs.existsSync(dir)) return null;
    const out = path.join(buildsDir, `${artifactBase}.tar.gz`);
    try {
      execFileSync('tar', ['--exclude=builds', '-czf', out, '-C', projDir, dir], { timeout: 120000 });
      return { relative: path.relative(RAEL_ROOT, out), kind: 'archive', files: [out] };
    } catch {
      return null;
    }
  };

  switch (kind.id) {
    case 'node-build':
    case 'expo': {
      const dist = path.join(projDir, 'dist');
      const a = maybeArchive(dist, 'dist');
      if (a) return a;
      return null;
    }
    case 'python': {
      const cache = path.join(projDir, '__pycache__');
      let pyc: string | null = null;
      try {
        pyc = fs.readdirSync(cache)
          .filter((f) => f.endsWith('.pyc'))
          .map((f) => path.join(cache, f))
          .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0] || null;
      } catch {}
      if (!pyc) return null;
      const dest = copyToBuilds(pyc, `${artifactBase}.pyc`, buildsDir);
      return dest ? { relative: path.relative(RAEL_ROOT, dest), kind: 'bytecode', files: [dest] } : null;
    }
    case 'go': {
      const bin = path.join(buildsDir, `${artifactBase}.bin`);
      return fs.existsSync(bin) ? { relative: path.relative(RAEL_ROOT, bin), kind: 'binary', files: [bin] } : null;
    }
    case 'rust': {
      let pkgName = target;
      try {
        const cargo = fs.readFileSync(path.join(projDir, 'Cargo.toml'), 'utf8');
        const m = cargo.match(/^\s*name\s*=\s*"([^"]+)"/m);
        if (m) pkgName = m[1];
      } catch {}
      const candidates = [
        path.join(projDir, 'target', 'release', pkgName),
        path.join(projDir, 'target', 'release', `${pkgName}.exe`),
      ];
      for (const c of candidates) {
        if (fs.existsSync(c)) {
          const dest = copyToBuilds(c, `${artifactBase}.bin`, buildsDir);
          if (dest) return { relative: path.relative(RAEL_ROOT, dest), kind: 'binary', files: [dest] };
        }
      }
      return null;
    }
    case 'cpp': {
      const directBin = path.join(buildsDir, `${artifactBase}.bin`);
      if (fs.existsSync(directBin)) {
        return { relative: path.relative(RAEL_ROOT, directBin), kind: 'binary', files: [directBin] };
      }
      const buildDir = path.join(projDir, 'build');
      const exe = findExecutable(buildDir);
      if (!exe) return null;
      const dest = copyToBuilds(exe, `${artifactBase}.bin`, buildsDir);
      return dest ? { relative: path.relative(RAEL_ROOT, dest), kind: 'binary', files: [dest] } : null;
    }
    case 'flutter':
    case 'android':
    case 'capacitor': {
      const apkRoots = [
        path.join(projDir, 'build', 'app', 'outputs', 'flutter-apk'),
        path.join(projDir, 'android', 'app', 'build', 'outputs', 'apk'),
      ];
      for (const root of apkRoots) {
        const apk = findApk(root);
        if (apk) {
          const dest = copyToBuilds(apk, `${artifactBase}.apk`, buildsDir);
          if (dest) return { relative: path.relative(RAEL_ROOT, dest), kind: 'android-apk', files: [dest] };
        }
      }
      return null;
    }
    default:
      return null;
  }
}

function detectBuildKind(projDir: string): BuildKind | null {
  const pkgFile = path.join(projDir, 'package.json');
  let pkg: any = null;
  try {
    pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
  } catch {}

  if (fs.existsSync(path.join(projDir, 'pubspec.yaml'))) {
    return {
      id: 'flutter',
      label: 'Flutter (APK Android)',
      family: 'android',
      command: () => 'flutter build apk --release',
    };
  }

  if (fs.existsSync(path.join(projDir, 'build.gradle')) || fs.existsSync(path.join(projDir, 'settings.gradle'))) {
    const wrapper = path.join(projDir, 'gradlew');
    const cmd = fs.existsSync(wrapper) ? './gradlew assembleDebug' : 'gradle assembleDebug';
    return { id: 'android', label: 'Android (APK debug)', family: 'android', command: () => cmd };
  }

  if (fs.existsSync(path.join(projDir, 'go.mod'))) {
    return {
      id: 'go',
      label: 'Go binaire',
      family: 'native',
      command: (target) => `go build -o builds/${target}.bin .`,
    };
  }

  if (fs.existsSync(path.join(projDir, 'Cargo.toml'))) {
    return {
      id: 'rust',
      label: 'Rust binaire (release)',
      family: 'native',
      command: () => 'cargo build --release',
    };
  }

  if (fs.existsSync(path.join(projDir, 'CMakeLists.txt')) || fs.existsSync(path.join(projDir, 'Makefile'))) {
    return {
      id: 'cpp',
      label: 'C/C++ binaire',
      family: 'native',
      command: () => 'cmake -S . -B build -DCMAKE_BUILD_TYPE=Release && cmake --build build',
    };
  }

  if (pkg && pkg.dependencies && pkg.dependencies.expo) {
    return {
      id: 'expo',
      label: 'Expo (Web export)',
      family: 'node-web',
      command: () => 'npx expo export --platform web',
    };
  }

  if (pkg && pkg.scripts && typeof pkg.scripts.build === 'string') {
    return {
      id: 'node-build',
      label: 'Node (npm run build)',
      family: 'node-web',
      command: () => 'npm run build',
    };
  }

  if (fs.existsSync(path.join(projDir, 'capacitor.config.json')) || fs.existsSync(path.join(projDir, 'capacitor.config.ts'))) {
    return {
      id: 'capacitor',
      label: 'Capacitor (APK Android)',
      family: 'android',
      command: () => 'npx cap copy android && (cd android && (./gradlew assembleDebug || gradle assembleDebug))',
    };
  }

  const pyMain = fs.existsSync(path.join(projDir, 'main.py'))
    ? 'main.py'
    : fs.existsSync(path.join(projDir, 'app.py'))
      ? 'app.py'
      : null;
  if (pyMain) {
    return {
      id: 'python',
      label: 'Python (bytecode compilé)',
      family: 'python',
      command: () => `python3 -m py_compile ${pyMain}`,
    };
  }

  if (fs.existsSync(path.join(projDir, 'index.html'))) {
    return {
      id: 'static',
      label: 'Site statique (archive)',
      family: 'node-web',
      command: (target) => `tar --exclude=builds -czf builds/${target}.tar.gz .`,
    };
  }

  return null;
}

app.post('/api/projects/:id/build', async (req, res) => {
  const userId = (req as any).user.userId;
  const projDir = getProjectPath(userId, req.params.id);
  if (!projDir) {
    res.status(404).json({ error: 'Projet introuvable' });
    return;
  }
  if (NODE_ENV === 'production' && RAEL_ISOLATION !== 'docker') {
    res.status(403).json({ error: 'Build Docker requis en production (RAEL_ISOLATION=docker).' });
    return;
  }

  const kind = detectBuildKind(projDir);
  if (!kind) {
    res.status(400).json({ error: "Aucune commande de build détectée pour ce projet (package.json scripts.build, go.mod, Cargo.toml, CMakeLists.txt, pubspec.yaml, build.gradle, index.html...)." });
    return;
  }

  const body = (req.body || {}) as { target?: string; timeout?: number };
  const target = typeof body.target === 'string' && /^[A-Za-z0-9_.-]{1,60}$/.test(body.target) ? body.target : 'default';
  const requestedTimeout = Number(body.timeout);
  const timeoutMs = Number.isFinite(requestedTimeout) ? Math.min(Math.max(Math.floor(requestedTimeout), 10000), 1800000) : 300000;

  const buildsDir = path.join(projDir, 'builds');
  if (!fs.existsSync(buildsDir)) fs.mkdirSync(buildsDir, { recursive: true });

  const control: BuildControl = { cancelled: false, onAbort: null };
  const onAbort = () => {
    control.cancelled = true;
    if (control.onAbort) control.onAbort();
  };
  req.on('aborted', onAbort);

  const queuedAt = Date.now();
  try {
    const result = await runQueuedBuild(userId, async () => {
      if (control.cancelled) throw new BuildCancelledError();
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const logPath = path.join(buildsDir, `build_${stamp}_${target}.log`);
      const logs: string[] = [];
      const push = (s: string) => {
        logs.push(`[${new Date().toISOString()}] ${s}\n`);
        try {
          fs.appendFileSync(logPath, `[${new Date().toISOString()}] ${s}\n`, 'utf8');
        } catch {}
      };

      push(`RAEL build ${kind.label} (${kind.id}) — projet ${req.params.id}`);
      push(`Commande: ${kind.command(target)}`);
      push(`Limite: timeout ${Math.round(timeoutMs / 1000)}s, mémoire 2 Go (ulimit -v en mode dir / --memory 2g en docker), CPU 600 s (ulimit -t / --cpus 2).`);
      push(`File d'attente: une build par utilisateur, position déjà consommée au démarrage.`);

      if (RAEL_ISOLATION === 'docker') {
        const imageMap: Record<string, string> = {
          'node-web': 'rael/sandbox-node:latest',
          android: 'rael/sandbox-android:latest',
          python: 'rael/sandbox-python:latest',
          native: 'rael/sandbox-native:latest',
        };
        const image = imageMap[kind.family] || 'rael/sandbox-native:latest';
        push(`Mode Docker: image ${image}, --memory 2g --cpus 2 --pids-limit 512.`);
        const dockerCmd = `docker run --rm --memory 2g --cpus 2 --pids-limit 512 --user ${process.getuid?.() || 1000}:${process.getgid?.() || 1000} -v "${projDir}:/work" -w /work ${image} bash -lc ${JSON.stringify(kind.command(target))}`;
        const dockerResult = await runBuildCommand(dockerCmd, RAEL_ROOT, timeoutMs, control);
        push(dockerResult.stdout + dockerResult.stderr);
        if (dockerResult.cancelled) throw new BuildCancelledError();
        if (dockerResult.timedOut) throw new BuildError(504, `Build dépassé le timeout de ${Math.round(timeoutMs / 1000)}s.`);
        if (dockerResult.code !== 0) throw new BuildError(500, `Build échoué (code ${dockerResult.code}).`);
        const collected = collectArtifact(projDir, kind, target, buildsDir, stamp);
        if (!collected) throw new BuildError(500, 'Build réussi mais aucun artefact reconnu.');
        push(`Artefact: ${collected.relative}`);
        return { success: true, logs: logs.join(''), artifact: collected.relative, artifactKind: collected.kind, files: collected.files, durationMs: Date.now() - queuedAt, queueMs: Date.now() - queuedAt };
      }

      // Mode dir : ulimit mémoire/CPU appliqués via l'enveloppe bash dans runBuildCommand.
      const artifactBase = `build_${stamp}_${target}`;
      let result = await runBuildCommand(kind.command(target), projDir, timeoutMs, control);
      if (result.code !== 0 && kind.id === 'cpp' && !result.timedOut && !result.cancelled) {
        push('CMake a échoué dans cet environnement (détection Android/Proot). Repli: compilation g++ directe.');
        const src = fs.existsSync(path.join(projDir, 'main.cpp'))
          ? 'main.cpp'
          : (() => {
              try {
                return fs.readdirSync(projDir).find((f) => f.endsWith('.cpp')) || 'main.cpp';
              } catch {
                return 'main.cpp';
              }
            })();
        result = await runBuildCommand(`g++ -O2 -o builds/${artifactBase}.bin ${src}`, projDir, timeoutMs, control);
        push(result.stdout + result.stderr);
      }
      push(result.stdout + result.stderr);
      if (result.cancelled) throw new BuildCancelledError();
      if (result.timedOut) throw new BuildError(504, `Build dépassé le timeout de ${Math.round(timeoutMs / 1000)}s.`);
      if (result.code !== 0) throw new BuildError(500, `Build échoué (code ${result.code}). Voir les logs.`);

      const collected = collectArtifact(projDir, kind, target, buildsDir, stamp);
      if (!collected) {
        throw new BuildError(500, 'Build terminé mais aucun artefact valide (dist/, binaire, APK ou .pyc) trouvé.');
      }
      push(`Artefact: ${collected.relative} (${collected.kind})`);
      return {
        success: true,
        logs: logs.join(''),
        artifact: collected.relative,
        artifactKind: collected.kind,
        files: collected.files,
        durationMs: Date.now() - queuedAt,
        queueMs: Date.now() - queuedAt,
      };
    });

    res.json({ ...result, queued: false, buildMode: RAEL_ISOLATION });
  } catch (err: unknown) {
    if (err instanceof BuildCancelledError) {
      res.status(499).json({ error: 'Build annulé', cancelled: true });
      return;
    }
    const status = err instanceof BuildError ? err.status : 500;
    const message = err instanceof Error ? err.message : 'Erreur de build';
    const buildsDir = path.join(projDir, 'builds');
    let tail = '';
    try {
      const files = fs.readdirSync(buildsDir).filter((f) => f.startsWith('build_') && f.endsWith('.log')).sort();
      if (files.length > 0) {
        const last = fs.readFileSync(path.join(buildsDir, files[files.length - 1]), 'utf8');
        tail = last.slice(-4000);
      }
    } catch {}
    res.status(status).json({ error: message, logs: tail, buildMode: RAEL_ISOLATION });
  } finally {
    req.off('aborted', onAbort);
  }
});

app.get('/api/projects/:id/builds', (req, res) => {
  const userId = (req as any).user.userId;
  const projDir = getProjectPath(userId, req.params.id);
  if (!projDir) {
    res.status(404).json({ error: 'Projet introuvable' });
    return;
  }
  const buildsDir = path.join(projDir, 'builds');
  try {
    if (!fs.existsSync(buildsDir)) {
      res.json({ builds: [] });
      return;
    }
    const builds = fs.readdirSync(buildsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.endsWith('.log'))
      .map((e) => {
        const st = fs.statSync(path.join(buildsDir, e.name));
        return { name: e.name, size: st.size, modified: st.mtime.toISOString() };
      })
      .sort((a, b) => b.modified.localeCompare(a.modified));
    res.json({ builds });
  } catch {
    res.status(500).json({ error: 'Erreur liste builds' });
  }
});

app.get('/api/projects/:id/builds/download', (req, res) => {
  const userId = (req as any).user.userId;
  const projDir = getProjectPath(userId, req.params.id);
  const filename = typeof req.query.file === 'string' ? req.query.file : '';
  if (!projDir) {
    res.status(404).json({ error: 'Projet introuvable' });
    return;
  }
  if (!filename) {
    res.status(400).json({ error: 'Paramètres invalides' });
    return;
  }
  const safeFile = path.basename(filename);
  const buildsDir = path.join(projDir, 'builds');
  const filePath = path.join(buildsDir, safeFile);
  const realBuilds = fs.existsSync(buildsDir) ? fs.realpathSync(buildsDir) : buildsDir;
  const realFile = fs.existsSync(filePath) ? fs.realpathSync(filePath) : filePath;
  if (!realFile.startsWith(realBuilds + path.sep) || !fs.existsSync(realFile) || !fs.statSync(realFile).isFile()) {
    res.status(404).json({ error: 'Fichier introuvable' });
    return;
  }
  res.download(realFile);
});

// Export/import d'un projet en zip (BLOC 6 : synchronisation local <-> Cloud).
app.get('/api/projects/:id/export', (req, res) => {
  const userId = (req as any).user.userId;
  const projDir = getProjectPath(userId, req.params.id);
  if (!projDir) {
    res.status(404).json({ error: 'Projet introuvable' });
    return;
  }
  const name = `${req.params.id}.zip`;
  const tmp = path.join(os.tmpdir(), name);
  try {
    execFileSync('zip', ['-r', '-q', tmp, '.'], { cwd: projDir, timeout: 60000 });
    res.download(tmp, name, (err) => {
      if (err) res.status(500).json({ error: 'Erreur lors de l’export zip' });
      try { fs.rmSync(tmp, { force: true }); } catch {}
    });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur export zip' });
  }
});

app.post('/api/projects/import', (req, res) => {
  const userId = (req as any).user.userId;
  const userRoot = getUserDir(userId);
  const { name, zipBase64 } = (req.body || {}) as { name?: string; zipBase64?: string };
  if (!name || !/^[a-zA-Z0-9_\-]{1,50}$/.test(name)) {
    res.status(400).json({ error: 'Nom de projet invalide (1 à 50 caractères, lettres, chiffres, tirets, underscore).' });
    return;
  }
  if (!zipBase64) {
    res.status(400).json({ error: 'zipBase64 requis' });
    return;
  }
  const target = path.join(userRoot, name);
  if (fs.existsSync(target)) {
    res.status(400).json({ error: 'Ce nom de projet existe déjà.' });
    return;
  }
  try {
    fs.mkdirSync(target, { recursive: true });
    const tmpZip = path.join(os.tmpdir(), `rael-import-${Date.now()}.zip`);
    fs.writeFileSync(tmpZip, Buffer.from(zipBase64, 'base64'));
    execFileSync('unzip', ['-q', tmpZip, '-d', target], { timeout: 60000 });
    fs.rmSync(tmpZip, { force: true });
    res.json({ success: true, id: name, path: target });
  } catch (err: unknown) {
    try { fs.rmSync(target, { recursive: true, force: true }); } catch {}
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur import zip' });
  }
});

app.post('/api/packages/install', (req, res) => {
  const { name, version, scope, projectId } = (req.body || {}) as { name?: string; version?: string; scope?: 'project' | 'global'; projectId?: string };
  if (!name || !/^[a-zA-Z0-9_\-\.]+$/.test(name)) {
    res.status(400).json({ error: 'Nom de paquet invalide' });
    return;
  }
    const targetProj = scope === 'project' && projectId ? getProjectPath((req as any).user.userId, projectId) : getUserDir((req as any).user.userId);
  if (!targetProj) {
    res.status(400).json({ error: 'Dossier cible invalide' });
    return;
  }

  const offline = RAEL_MODE === 'local';
  try {
    let cmd = 'npm';
    let args = ['install', version ? `${name}@${version}` : name];
    if (scope === 'project' && fs.existsSync(path.join(targetProj, 'requirements.txt'))) {
      cmd = 'pip';
      args = ['install', version ? `${name}==${version}` : name];
    }
    if (offline) {
      // En mode local : on réutilise le cache de paquets (offline). Pas de téléchargement distant.
      args = cmd === 'pip' ? ['install', '--no-index', ...args.slice(1)] : ['install', '--offline', ...args.slice(1)];
    }

    const out = execFileSync(cmd, args, { cwd: targetProj, encoding: 'utf8', timeout: 45000 });
    res.json({ success: true, offline, output: out });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erreur installation';
    const hint = offline
      ? ' (mode local : paquet non disponible dans le cache hors ligne ; voir GET /api/packages/cached)'
      : ' (paquet indisponible pour l’architecture ARM64 ou échec du téléchargement)';
    res.status(500).json({ error: 'Erreur installation' + hint + ' : ' + msg });
  }
});

app.post('/api/mise/install', (_req, res) => {
  try {
    const out = execFileSync('bash', ['-c', 'curl https://mise.jdx.dev | sh || true'], { encoding: 'utf8', timeout: 30000 });
    res.json({ success: true, output: out });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur installation mise' });
  }
});

function resolveSecurePath(userPath: string): string | null {
  if (typeof userPath !== 'string') return null;
  const cleanPath = userPath.startsWith('/') ? userPath.slice(1) : userPath;
  const resolved = path.resolve(RAEL_ROOT, cleanPath);
  const realBase = fs.existsSync(RAEL_ROOT) ? fs.realpathSync(RAEL_ROOT) : RAEL_ROOT;
  let realTarget = resolved;
  try {
    if (fs.existsSync(resolved)) {
      realTarget = fs.realpathSync(resolved);
    } else {
      let parent = path.dirname(resolved);
      while (!fs.existsSync(parent) && parent !== realBase && parent !== '/') {
        parent = path.dirname(parent);
      }
      if (fs.existsSync(parent)) {
        realTarget = path.resolve(fs.realpathSync(parent), path.relative(parent, resolved));
      }
    }
  } catch {
    return null;
  }
  if (!realTarget.startsWith(realBase)) {
    return null;
  }
  return resolved;
}

// --- Sécurité : classification des commandes (TRD section 5) ---

type SecurityLevel = 'safe' | 'approval' | 'blocked';

const BLOCKED_PATTERNS: Array<{ re: RegExp; reason: string }> = [
  { re: /\brm\b.*-rf\b/, reason: 'rm -rf interdit (suppression récursive forcée)' },
  { re: /\bsudo\b/, reason: 'Élévation de privilèges (sudo) interdite' },
  { re: /\bmkfs\b/, reason: 'Formatage de disque (mkfs) interdit' },
  { re: /\bdd\b/, reason: 'Opération disque brute (dd) interdite' },
  { re: />\s*\/etc\//, reason: 'Redirection vers /etc/ interdite' },
  { re: />\s*\/root\//, reason: 'Redirection vers /root/ interdite' },
  { re: /;\s*(rm|mkfs|dd|sudo)\b/, reason: 'Chaînage de commande dangereuse interdit' },
  { re: /\|\s*(sh|bash|zsh|dash)\b/, reason: 'Exécution encodée via pipe vers shell interdite' },
  { re: /`.*`/, reason: 'Substitution shell (backticks) interdite' },
  { re: /\$\(.*\)/, reason: 'Substitution de commande ($()) interdite' },
  { re: /\beval\b/, reason: 'eval interdit' },
];

function classifyCommand(command: string): { level: SecurityLevel; reason?: string } {
  const cmd = (command || '').trim();
  if (!cmd) return { level: 'safe' };

  for (const p of BLOCKED_PATTERNS) {
    if (p.re.test(cmd)) {
      return { level: 'blocked', reason: p.reason };
    }
  }

  const safeFirst = cmd.split(/\s+/)[0];
  const safeCommands = ['npm', 'node', 'python3', 'pip', 'git', 'ls', 'cat', 'echo', 'mkdir', 'touch', 'cp', 'mv', 'find', 'grep', 'head', 'tail', 'wc', 'ps', 'whoami', 'pwd', 'date', 'which', 'tar', 'gzip', 'gunzip', 'unzip', 'zip', 'make', 'cmake', 'gcc', 'g++', 'go', 'rustc', 'cargo', 'flutter', 'gradle', 'java', 'php', 'ruby', 'sqlite3'];
  if (safeCommands.includes(safeFirst)) {
    return { level: 'safe' };
  }

  return { level: 'approval', reason: 'Commande non répertoriée, confirmation requise' };
}

app.get('/api/security/classify', (_req, res) => {
  const { command } = _req.query;
  if (typeof command !== 'string') {
    res.status(400).json({ error: 'Paramètre command requis' });
    return;
  }
  res.json(classifyCommand(command));
});

app.get('/api/security/allowed-commands', (_req, res) => {
  const commands = ['npm', 'node', 'python3', 'pip', 'git', 'ls', 'cat', 'echo', 'mkdir', 'touch', 'cp', 'mv', 'find', 'grep', 'head', 'tail', 'wc', 'ps', 'whoami', 'pwd', 'date', 'which', 'tar', 'gzip', 'gunzip', 'unzip', 'zip', 'make', 'cmake', 'gcc', 'g++', 'go', 'rustc', 'cargo', 'flutter', 'gradle', 'java', 'php', 'ruby', 'sqlite3'];
  res.json({ commands: commands.map((name) => ({ name, level: 'safe' as const })) });
});

function hasBlockedPattern(text: string): { blocked: boolean; reason?: string } {
  for (const p of BLOCKED_PATTERNS) {
    if (p.re.test(text)) {
      return { blocked: true, reason: p.reason };
    }
  }
  return { blocked: false };
}

app.get('/api/fs/list', (req, res) => {
  const userId = (req as any).user.userId;
  const p = typeof req.query.path === 'string' ? req.query.path : '';
  const securePath = resolveUserSecurePath(userId, p);
  const uDir = getUserDir(userId);
  if (!securePath || !fs.existsSync(securePath)) {
    res.status(400).json({ error: 'Chemin invalide' });
    return;
  }
  try {
    const stats = fs.statSync(securePath);
    if (!stats.isDirectory()) {
      res.status(400).json({ error: 'Ce n’est pas un dossier' });
      return;
    }
    const entries = fs.readdirSync(securePath, { withFileTypes: true }).map((entry) => {
      const rel = path.relative(uDir, path.join(securePath, entry.name));
      return {
        name: entry.name,
        path: '/' + rel.split(path.sep).join('/'),
        isDirectory: entry.isDirectory(),
      };
    });
    res.json({ entries });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur lecture dossier' });
  }
});

app.get('/api/fs/read', (req, res) => {
  const userId = (req as any).user.userId;
  const p = typeof req.query.path === 'string' ? req.query.path : '';
  const securePath = resolveUserSecurePath(userId, p);
  if (!securePath || !fs.existsSync(securePath)) {
    res.status(400).json({ error: 'Fichier introuvable' });
    return;
  }
  try {
    const content = fs.readFileSync(securePath, 'utf8');
    res.json({ content });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur lecture fichier' });
  }
});

app.post('/api/fs/write', (req, res) => {
  const userId = (req as any).user.userId;
  if (!checkDiskQuota(userId)) {
    res.status(400).json({ error: 'Quota disque dépassé (500 Mo).' });
    return;
  }
  const { path: p, content } = (req.body || {}) as { path?: string; content?: string };
  const securePath = resolveUserSecurePath(userId, p || '');
  if (!securePath || typeof content !== 'string') {
    res.status(400).json({ error: 'Paramètres invalides' });
    return;
  }
  try {
    fs.writeFileSync(securePath, content, 'utf8');
    res.json({ success: true });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur écriture fichier' });
  }
});

app.get('/api/proxy', async (req, res) => {
  const userId = (req as any).user.userId;
  const target = typeof req.query.url === 'string' ? req.query.url : '';
  if (!target) {
    res.status(400).json({ error: 'Paramètre url requis' });
    return;
  }
  try {
    let targetUrl: URL;
    try {
      targetUrl = new URL(target);
    } catch {
      res.status(400).json({ error: 'URL invalide' });
      return;
    }
    if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') {
      res.status(400).json({ error: 'Protocole non autorisé' });
      return;
    }

    const hostname = targetUrl.hostname;
    if (hostname !== '127.0.0.1') {
      res.status(403).json({ error: 'Adresse interdite (hostname must be 127.0.0.1)' });
      return;
    }

    const port = targetUrl.port ? parseInt(targetUrl.port, 10) : (targetUrl.protocol === 'https:' ? 443 : 80);
    if (port === 3001) {
      res.status(403).json({ error: 'Adresse interdite (port 3001)' });
      return;
    }

    const userPorts = Array.from(activeProcesses.values())
      .filter((p) => p.owner === userId && typeof p.port === 'number')
      .map((p) => p.port);

    if (!userPorts.includes(port)) {
      res.status(403).json({ error: 'Port d’aperçu non autorisé ou non lancé par l’utilisateur' });
      return;
    }

    const token = req.cookies?.rael_token;
    const headers: Record<string, string> = {};
    if (token) headers['Cookie'] = `rael_token=${token}`;
    headers['Referer'] = req.headers.referer || '';
    headers['User-Agent'] = req.headers['user-agent'] || 'RAEL-Proxy';

    const fetchRes = await fetch(targetUrl.toString(), { headers, redirect: 'manual' });
    if (fetchRes.status >= 300 && fetchRes.status < 400) {
      res.status(403).json({ error: 'Redirections interdites' });
      return;
    }
    const body = await fetchRes.arrayBuffer();
    res.status(fetchRes.status);
    for (const [key, values] of fetchRes.headers.entries()) {
      if (['set-cookie', 'connection', 'transfer-encoding', 'content-encoding'].includes(key.toLowerCase())) continue;
      res.setHeader(key, values);
    }
    res.send(Buffer.from(body));
  } catch (err: unknown) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Erreur proxy' });
  }
});

app.post('/api/fs/create', (req, res) => {
  const userId = (req as any).user.userId;
  if (!checkDiskQuota(userId)) {
    res.status(400).json({ error: 'Quota disque dépassé (500 Mo).' });
    return;
  }
  const { path: p, isDirectory } = (req.body || {}) as { path?: string; isDirectory?: boolean };
  const securePath = resolveUserSecurePath(userId, p || '');
  if (!securePath) {
    res.status(400).json({ error: 'Chemin invalide' });
    return;
  }
  try {
    if (isDirectory) {
      fs.mkdirSync(securePath, { recursive: true });
    } else {
      fs.writeFileSync(securePath, '', 'utf8');
    }
    res.json({ success: true });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur création' });
  }
});

app.post('/api/fs/rename', (req, res) => {
  const userId = (req as any).user.userId;
  const { oldPath, newPath } = (req.body || {}) as { oldPath?: string; newPath?: string };
  const secureOld = resolveUserSecurePath(userId, oldPath || '');
  const secureNew = resolveUserSecurePath(userId, newPath || '');
  if (!secureOld || !secureNew || !fs.existsSync(secureOld)) {
    res.status(400).json({ error: 'Chemin invalide' });
    return;
  }
  try {
    fs.renameSync(secureOld, secureNew);
    res.json({ success: true });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur renommage' });
  }
});

app.post('/api/fs/delete', (req, res) => {
  const userId = (req as any).user.userId;
  const { path: p } = (req.body || {}) as { path?: string };
  const securePath = resolveUserSecurePath(userId, p || '');
  if (!securePath || !fs.existsSync(securePath)) {
    res.status(400).json({ error: 'Chemin invalide' });
    return;
  }
  try {
    const stats = fs.statSync(securePath);
    if (stats.isDirectory()) {
      fs.rmSync(securePath, { recursive: true, force: true });
    } else {
      fs.unlinkSync(securePath);
    }
    res.json({ success: true });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur suppression' });
  }
});

app.get('/api/git/status', (req, res) => {
  const userId = (req as any).user.userId;
  const uDir = getUserDir(userId);
  const targetDir = typeof req.query.dir === 'string' ? resolveUserSecurePath(userId, req.query.dir) || uDir : uDir;
  try {
    const statusOut = execFileSync('git', ['status', '--porcelain'], { cwd: targetDir, encoding: 'utf8' });
    const branchOut = execFileSync('git', ['branch', '--show-current'], { cwd: targetDir, encoding: 'utf8' }).trim();
    const files = statusOut.split('\n').filter(Boolean).map((line) => {
      const status = line.slice(0, 2);
      const file = line.slice(3);
      return { status, file };
    });
    res.json({ branch: branchOut || 'main', files });
  } catch (err: unknown) {
    res.json({ branch: 'main', files: [], error: err instanceof Error ? err.message : 'Not a git repo' });
  }
});

app.get('/api/git/log', (req, res) => {
  const userId = (req as any).user.userId;
  const uDir = getUserDir(userId);
  const targetDir = typeof req.query.dir === 'string' ? resolveUserSecurePath(userId, req.query.dir) || uDir : uDir;
  try {
    const logOut = execFileSync('git', ['log', '-n', '20', '--oneline'], { cwd: targetDir, encoding: 'utf8' });
    const commits = logOut.split('\n').filter(Boolean).map((line) => {
      const parts = line.split(' ');
      return { hash: parts[0], message: parts.slice(1).join(' ') };
    });
    res.json({ commits });
  } catch {
    res.json({ commits: [] });
  }
});

app.post('/api/git/add', (req, res) => {
  const userId = (req as any).user.userId;
  const uDir = getUserDir(userId);
  const { files, dir } = (req.body || {}) as { files?: string[]; dir?: string };
  const targetDir = typeof dir === 'string' ? resolveUserSecurePath(userId, dir) || uDir : uDir;
  try {
    const args = ['add', ...(Array.isArray(files) && files.length > 0 ? files : ['.'])];
    execFileSync('git', args, { cwd: targetDir });
    res.json({ success: true });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Git add error' });
  }
});

app.post('/api/git/commit', (req, res) => {
  const userId = (req as any).user.userId;
  const uDir = getUserDir(userId);
  const { message, dir } = (req.body || {}) as { message?: string; dir?: string };
  const targetDir = typeof dir === 'string' ? resolveUserSecurePath(userId, dir) || uDir : uDir;
  if (!message || !message.trim()) {
    res.status(400).json({ error: 'Commit message required' });
    return;
  }
  try {
    execFileSync('git', ['commit', '-m', message], { cwd: targetDir });
    res.json({ success: true });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Git commit error' });
  }
});

app.post('/api/git/push', (req, res) => {
  if (RAEL_MODE === 'local' && process.env.RAEL_ALLOW_REMOTE !== 'true') {
    res.status(409).json({ error: 'Opération réseau désactivée en mode local (RAEL_MODE=local). Un push distant nécessite le mode Cloud.' });
    return;
  }
  const userId = (req as any).user.userId;
  const uDir = getUserDir(userId);
  const { dir } = (req.body || {}) as { dir?: string };
  const targetDir = typeof dir === 'string' ? resolveUserSecurePath(userId, dir) || uDir : uDir;
  try {
    execFileSync('git', ['push'], { cwd: targetDir });
    res.json({ success: true });
  } catch (err: unknown) {
    res.status(500).json({ error: 'Git push error' });
  }
});

app.post('/api/git/pull', (req, res) => {
  if (RAEL_MODE === 'local' && process.env.RAEL_ALLOW_REMOTE !== 'true') {
    res.status(409).json({ error: 'Opération réseau désactivée en mode local (RAEL_MODE=local). Un pull distant nécessite le mode Cloud.' });
    return;
  }
  const userId = (req as any).user.userId;
  const uDir = getUserDir(userId);
  const { dir } = (req.body || {}) as { dir?: string };
  const targetDir = typeof dir === 'string' ? resolveUserSecurePath(userId, dir) || uDir : uDir;
  try {
    execFileSync('git', ['pull'], { cwd: targetDir });
    res.json({ success: true });
  } catch (err: unknown) {
    res.status(500).json({ error: 'Git pull error' });
  }
});

app.get('/api/git/diff', (req, res) => {
  const userId = (req as any).user.userId;
  const uDir = getUserDir(userId);
  const { dir, file } = req.query;
  const targetDir = typeof dir === 'string' ? resolveUserSecurePath(userId, dir) || uDir : uDir;
  const targetFile = typeof file === 'string' ? file : '';
  if (!targetFile) {
    res.status(400).json({ error: 'Fichier requis' });
    return;
  }
  try {
    const diffOut = execFileSync('git', ['diff', '--', targetFile], { cwd: targetDir, encoding: 'utf8' });
    res.json({ file: targetFile, diff: diffOut });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Git diff error' });
  }
});

app.post('/api/git/restore', (req, res) => {
  const userId = (req as any).user.userId;
  const uDir = getUserDir(userId);
  const { dir, files } = (req.body || {}) as { dir?: string; files?: string[] };
  const targetDir = typeof dir === 'string' ? resolveUserSecurePath(userId, dir) || uDir : uDir;
  if (!Array.isArray(files) || files.length === 0) {
    res.status(400).json({ error: 'Fichiers requis' });
    return;
  }
  try {
    execFileSync('git', ['checkout', '--', ...files], { cwd: targetDir });
    res.json({ success: true });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Git restore error' });
  }
});

let runtimesCache: { data: any; timestamp: number } | null = null;

app.get('/api/runtimes', async (_req, res) => {
  const now = Date.now();
  if (runtimesCache && now - runtimesCache.timestamp < 5 * 60 * 1000) {
    res.json(runtimesCache.data);
    return;
  }

  const tools = ['node', 'python3', 'java', 'g++', 'gcc', 'go', 'rustc', 'php', 'ruby', 'sqlite3', 'git', 'gradle', 'android', 'flutter', 'cmake'];
  const results: Record<string, { installed: boolean; version: string; supportNote?: string }> = {};

  const execFileAsync = (cmd: string, args: string[]): Promise<string> => {
    return new Promise((resolve, reject) => {
      const child = spawn(cmd, args, { timeout: 3000 });
      let stdout = '';
      child.stdout.on('data', (d) => { stdout += d.toString(); });
      child.on('close', (code) => {
        if (code === 0) resolve(stdout.trim());
        else reject(new Error('Exit code ' + code));
      });
      child.on('error', (err) => reject(err));
    });
  };

  for (const tool of tools) {
    try {
      let out = '';
      if (tool === 'node') out = await execFileAsync('node', ['-v']);
      else if (tool === 'python3') out = await execFileAsync('python3', ['--version']);
      else if (tool === 'java') out = await execFileAsync('java', ['-version']);
      else if (tool === 'g++') out = (await execFileAsync('g++', ['--version'])).split('\n')[0];
      else if (tool === 'gcc') out = (await execFileAsync('gcc', ['--version'])).split('\n')[0];
      else if (tool === 'go') out = await execFileAsync('go', ['version']);
      else if (tool === 'rustc') out = await execFileAsync('rustc', ['--version']);
      else if (tool === 'php') out = (await execFileAsync('php', ['-v'])).split('\n')[0];
      else if (tool === 'ruby') out = await execFileAsync('ruby', ['-v']);
      else if (tool === 'sqlite3') out = await execFileAsync('sqlite3', ['-version']);
      else if (tool === 'git') out = await execFileAsync('git', ['--version']);
      else if (tool === 'gradle') out = (await execFileAsync('gradle', ['-v'])).split('\n')[0];
      else if (tool === 'android') {
        const androidHome = process.env.ANDROID_HOME;
        if (!androidHome || !fs.existsSync(path.join(androidHome, 'cmdline-tools')) && !fs.existsSync(path.join(androidHome, 'build-tools'))) {
          throw new Error('Android SDK absent');
        }
        out = 'Android SDK configured';
      }
      else if (tool === 'flutter') out = (await execFileAsync('flutter', ['--version'])).split('\n')[0];
      else if (tool === 'cmake') out = (await execFileAsync('cmake', ['--version'])).split('\n')[0];

      results[tool] = { installed: true, version: out || 'installed' };
    } catch {
      let note = '';
      if (tool === 'android' || tool === 'flutter') {
        note = 'non supporté dans cet environnement (Termux/proot)';
      } else {
        note = 'installez via apt ou gestionnaire de paquets';
      }
      results[tool] = { installed: false, version: '', supportNote: note };
    }
  }

  const payload = { runtimes: results };
  runtimesCache = { data: payload, timestamp: now };
  res.json(payload);
});

app.post('/api/run', (req, res) => {
  const { lang, code } = (req.body || {}) as { lang?: string; code?: string };
  if (!lang || typeof code !== 'string') {
    res.status(400).json({ error: 'Lang and code required' });
    return;
  }

  const blocked = hasBlockedPattern(code);
  if (blocked.blocked) {
    res.status(403).json({ error: 'Code refusé par la politique de sécurité : ' + (blocked.reason || '') });
    return;
  }

  const allowedLangs = ['node', 'python3', 'ruby', 'php'];
  if (!allowedLangs.includes(lang)) {
    res.status(400).json({ error: 'Langage non autorisé' });
    return;
  }

  const tmpDir = path.join(RAEL_ROOT, '.tmp_run');
  if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });

  let fileName = 'script.sh';
  let cmd = 'bash';
  let args = ['-c', code];

  if (lang === 'node') {
    fileName = 'script.js';
    cmd = 'node';
    args = ['-e', code];
  } else if (lang === 'python3') {
    fileName = 'script.py';
    cmd = 'python3';
    args = ['-c', code];
  } else if (lang === 'ruby') {
    fileName = 'script.rb';
    cmd = 'ruby';
    args = ['-e', code];
  } else if (lang === 'php') {
    fileName = 'script.php';
    cmd = 'php';
    args = ['-r', code];
  }

  const filePath = path.join(tmpDir, fileName);
  fs.writeFileSync(filePath, code, 'utf8');

  try {
    const output = execFileSync(cmd, lang === 'node' || lang === 'python3' || lang === 'ruby' || lang === 'php' ? args : [filePath], {
      cwd: tmpDir,
      timeout: 10000,
      encoding: 'utf8',
      maxBuffer: 1024 * 1024,
    });
    res.json({ output });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : 'Execution error';
    const stdout = (err as any).stdout || '';
    const stderr = (err as any).stderr || '';
    res.json({ output: stdout + '\n' + stderr + '\nError: ' + errorMsg });
  }
});

const activeProcesses = new Map<string, { child: any; logs: string[]; port?: number; owner: number }>();

function killProcessTree(child: any) {
  try {
    if (child && child.pid) process.kill(-child.pid, 'SIGKILL');
    else if (child) child.kill('SIGKILL');
  } catch {}
}

app.get('/api/proc/list', (_req, res) => {
  const list = Array.from(activeProcesses.entries()).map(([id, p]) => ({
    id,
    port: p.port,
    logs: p.logs.slice(-100),
  }));
  res.json({ processes: list });
});

app.post('/api/proc/start', (req, res) => {
  const { command, port } = (req.body || {}) as { command?: string; port?: number };
  if (!command || !command.trim()) {
    res.status(400).json({ error: 'Command required' });
    return;
  }

  const classification = classifyCommand(command);
  if (classification.level === 'blocked') {
    res.status(403).json({ error: 'Commande bloquée par la politique de sécurité : ' + (classification.reason || '') });
    return;
  }
  if (classification.level === 'approval') {
    logAction(`PROC_APPROVAL: command="${command}" userId=${(req as any).user.userId}`);
  }
  const id = String(Date.now());
  const logs: string[] = [];

  try {
    const child = spawn('bash', ['-c', command], {
      cwd: RAEL_ROOT,
      env: process.env,
      detached: true,
    });

    child.stdout.on('data', (chunk: Buffer) => {
      logs.push(chunk.toString());
      if (logs.length > 500) logs.shift();
    });
    child.stderr.on('data', (chunk: Buffer) => {
      logs.push(chunk.toString());
      if (logs.length > 500) logs.shift();
    });
    child.on('close', (code) => {
      logs.push(`\n[Process exited with code ${code}]\n`);
    });

    activeProcesses.set(id, { child, logs, port, owner: (req as any).user.userId });
    res.json({ success: true, id });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Start error' });
  }
});

app.post('/api/proc/stop', (req, res) => {
  const { id } = (req.body || {}) as { id?: string };
  const proc = activeProcesses.get(id || '');
  if (!proc) {
    res.status(404).json({ error: 'Process not found' });
    return;
  }
  try {
    killProcessTree(proc.child);
    activeProcesses.delete(id!);
    res.json({ success: true });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Stop error' });
  }
});

app.get('/api/proc/logs', (req, res) => {
  const id = typeof req.query.id === 'string' ? req.query.id : '';
  const proc = activeProcesses.get(id);
  if (!proc) {
    res.status(404).json({ error: 'Process not found' });
    return;
  }
  res.json({ logs: proc.logs });
});

const EXTENSIONS_DIR = path.join(process.env.HOME || '/root', '.rael', 'extensions');
if (!fs.existsSync(EXTENSIONS_DIR)) {
  fs.mkdirSync(EXTENSIONS_DIR, { recursive: true });
}

// Catalogue intégré de base et recherche Open VSX
const BUILTIN_MARKETPLACE_EXTENSIONS = [
  {
    id: 'rael-theme-dark',
    nom: 'RAEL Dark Theme',
    version: '1.0.0',
    auteur: 'RAEL',
    description: 'Thème sombre par défaut optimisé pour RAEL',
    catégorie: 'thème',
    telechargements: 15420,
    avertissementCode: false,
    déclenche: { langages: [], fichiers: [] },
    apporte: { thèmes: [{ id: 'dark', name: 'Dark', colors: { background: '#0f1219', foreground: '#e8eaf0' } }] },
  },
  {
    id: 'rael-theme-light',
    nom: 'RAEL Light Theme',
    version: '1.0.0',
    auteur: 'RAEL',
    description: 'Thème clair par défaut',
    catégorie: 'thème',
    telechargements: 8200,
    avertissementCode: false,
    déclenche: { langages: [], fichiers: [] },
    apporte: { thèmes: [{ id: 'light', name: 'Light', colors: { background: '#f5f5f5', foreground: '#111827' } }] },
  },
  {
    id: 'rael-prettier',
    nom: 'Prettier Formatter',
    version: '2.1.0',
    auteur: 'Prettier',
    description: 'Formateur de code pour JS, TS, CSS, HTML',
    catégorie: 'formateur',
    telechargements: 95000,
    avertissementCode: false,
    déclenche: { langages: ['javascript', 'typescript', 'css', 'html'], fichiers: [] },
    apporte: { formateurs: ['prettier'] },
  },
  {
    id: 'rael-eslint',
    nom: 'ESLint Linter',
    version: '3.4.0',
    auteur: 'OpenJS Foundation',
    description: 'Analyse statique pour JavaScript et TypeScript',
    catégorie: 'linter',
    telechargements: 72000,
    avertissementCode: true,
    déclenche: { langages: ['javascript', 'typescript'], fichiers: [] },
    apporte: { commandes: ['eslint'] },
  },
  {
    id: 'rael-python-pack',
    nom: 'Python Language Pack',
    version: '2024.1.0',
    auteur: 'Microsoft / RAEL',
    description: 'Support complet pour Python avec LSP pyright',
    catégorie: 'langage',
    telechargements: 110000,
    avertissementCode: false,
    déclenche: { langages: ['python'], fichiers: ['requirements.txt', 'pyproject.toml'] },
    apporte: { lsp: { commande: 'pyright-langserver', arguments: ['--stdio'], langages: ['python'] } },
  },
  {
    id: 'rael-typescript-pack',
    nom: 'TypeScript & JavaScript Language Features',
    version: '5.2.0',
    auteur: 'Microsoft / RAEL',
    description: 'Support LSP TypeScript / JavaScript',
    catégorie: 'langage',
    telechargements: 130000,
    avertissementCode: false,
    déclenche: { langages: ['typescript', 'javascript'], fichiers: ['package.json'] },
    apporte: { lsp: { commande: 'typescript-language-server', arguments: ['--stdio'], langages: ['typescript', 'javascript'] } },
  },
  {
    id: 'rael-go-pack',
    nom: 'Go Language Support',
    version: '0.38.0',
    auteur: 'Go Team / RAEL',
    description: 'Support linguistique et gopls pour Go',
    catégorie: 'langage',
    telechargements: 45000,
    avertissementCode: false,
    déclenche: { langages: ['go'], fichiers: ['go.mod'] },
    apporte: { lsp: { commande: 'gopls', arguments: [], langages: ['go'] } },
  },
  {
    id: 'rael-rust-pack',
    nom: 'Rust Analyzer Support',
    version: '0.1.0',
    auteur: 'Rust community',
    description: 'Support LSP rust-analyzer pour Rust',
    catégorie: 'langage',
    telechargements: 39000,
    avertissementCode: false,
    déclenche: { langages: ['rust'], fichiers: ['Cargo.toml'] },
    apporte: { lsp: { commande: 'rust-analyzer', arguments: [], langages: ['rust'] } },
  },
];

const VSIX_CACHE_DIR = path.join(process.env.HOME || '/root', '.rael', 'cache', 'vsix');
if (!fs.existsSync(VSIX_CACHE_DIR)) {
  fs.mkdirSync(VSIX_CACHE_DIR, { recursive: true });
}

app.get('/api/store/search', async (req, res) => {
  const query = typeof req.query.query === 'string' ? req.query.query.toLowerCase() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.toLowerCase() : '';
  const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'downloads';
  const offset = parseInt(typeof req.query.offset === 'string' ? req.query.offset : '0', 10) || 0;
  const size = parseInt(typeof req.query.size === 'string' ? req.query.size : '20', 10) || 20;

  try {
    let builtinResults = BUILTIN_MARKETPLACE_EXTENSIONS.filter((e) => {
      const matchQuery = e.nom.toLowerCase().includes(query) || e.description.toLowerCase().includes(query) || query === '';
      const matchCat = !category || category === 'tous' || e.catégorie === category;
      return matchQuery && matchCat;
    });

    let openVsxResults: any[] = [];
    try {
      let vsxUrl = `https://open-vsx.org/api/-/search?size=${size}&offset=${offset}`;
      if (query) vsxUrl += `&query=${encodeURIComponent(query)}`;
      const vsxRes = await (globalThis as any).fetch(vsxUrl);
      const vsxData = await vsxRes.json();
      if (vsxRes.ok && Array.isArray(vsxData.extensions)) {
        openVsxResults = vsxData.extensions.map((ext: any) => ({
          id: `${ext.namespace}.${ext.name}`,
          namespace: ext.namespace || '',
          nom: ext.displayName || ext.name,
          version: ext.version || '1.0.0',
          description: ext.description || '',
          téléchargements: ext.downloadCount || 0,
          note: ext.averageRating || 0,
          icône: ext.files?.icon || '',
          urlTéléchargement: ext.files?.download || '',
          catégories: ext.categories || ['Autres'],
        }));
      }
    } catch {}

    const combined = [...builtinResults.map(e => ({
      id: e.id,
      namespace: e.auteur,
      nom: e.nom,
      description: e.description,
      version: e.version,
      téléchargements: e.telechargements,
      note: 5.0,
      icône: '',
      urlTéléchargement: '',
      catégories: [e.catégorie || 'Autres'],
    })), ...openVsxResults];

    if (sortBy === 'downloads') {
      combined.sort((a, b) => b.téléchargements - a.téléchargements);
    } else if (sortBy === 'rating') {
      combined.sort((a, b) => b.note - a.note);
    }

    const paginated = combined.slice(offset, offset + size);
    res.json({ results: paginated, total: combined.length });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur recherche store', offlineBanner: true });
  }
});

app.get('/api/store/extension/:namespace/:name', async (req, res) => {
  const { namespace, name } = req.params;
  try {
    const vsxRes = await (globalThis as any).fetch(`https://open-vsx.org/api/${encodeURIComponent(namespace)}/${encodeURIComponent(name)}`);
    const vsxData = await vsxRes.json();
    if (!vsxRes.ok) {
      res.status(404).json({ error: 'Extension introuvable sur Open VSX' });
      return;
    }
    res.json({
      id: `${vsxData.namespace}.${vsxData.name}`,
      namespace: vsxData.namespace,
      nom: vsxData.displayName || vsxData.name,
      description: vsxData.description || '',
      version: vsxData.version || '1.0.0',
      téléchargements: vsxData.downloadCount || 0,
      note: vsxData.averageRating || 0,
      icône: vsxData.files?.icon || '',
      urlTéléchargement: vsxData.files?.download || '',
      catégories: vsxData.categories || ['Autres'],
      readme: vsxData.files?.readme || '',
    });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur détail store' });
  }
});

app.get('/api/extensions/marketplace/search', async (req, res) => {
  const query = typeof req.query.query === 'string' ? req.query.query.toLowerCase() : '';
  try {
    const builtinResults = BUILTIN_MARKETPLACE_EXTENSIONS.filter(
      (e) => e.nom.toLowerCase().includes(query) || e.description.toLowerCase().includes(query) || query === ''
    );

    let openVsxResults: any[] = [];
    if (query.trim().length > 0) {
      try {
        const vsxRes = await (globalThis as any).fetch(`https://open-vsx.org/api/-/search?query=${encodeURIComponent(query)}`);
        const vsxData = await vsxRes.json();
        if (vsxRes.ok && Array.isArray(vsxData.extensions)) {
          openVsxResults = vsxData.extensions.map((ext: any) => ({
            id: `${ext.namespace}.${ext.name}`,
            nom: ext.displayName || ext.name,
            version: ext.version || '1.0.0',
            auteur: ext.namespace || 'Inconnu',
            description: ext.description || '',
            catégorie: 'extension',
            telechargements: ext.downloadCount || 0,
            avertissementCode: true,
            sourceUrl: ext.files?.download || '',
            déclenche: { langages: [], fichiers: [] },
            apporte: {},
          }));
        }
      } catch {}
    }

    const combined = [...builtinResults, ...openVsxResults];
    res.json({ results: combined });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur recherche boutique' });
  }
});

app.post('/api/extensions/marketplace/install', async (req, res) => {
  const { extension } = (req.body || {}) as { extension?: any };
  if (!extension || !extension.id || !extension.nom) {
    res.status(400).json({ error: 'Extension invalide' });
    return;
  }
  const safeId = path.basename(extension.id);
  const edir = path.join(EXTENSIONS_DIR, safeId);

  try {
    if (!fs.existsSync(edir)) {
      fs.mkdirSync(edir, { recursive: true });
    }
    const manifest = {
      id: extension.id,
      nom: extension.nom,
      version: extension.version,
      auteur: extension.auteur,
      description: extension.description,
      catégorie: extension.catégorie,
      déclenche: extension.déclenche || { langages: [], fichiers: [] },
      apporte: extension.apporte || {},
    };
    fs.writeFileSync(path.join(edir, 'rael-extension.json'), JSON.stringify(manifest, null, 2), 'utf8');

    if (extension.sourceUrl) {
      try {
        const vsxFile = path.join(VSIX_CACHE_DIR, `${safeId}-${extension.version}.vsix`);
        if (!fs.existsSync(vsxFile)) {
          const fetchRes = await (globalThis as any).fetch(extension.sourceUrl);
          if (fetchRes.ok) {
            const buffer = await fetchRes.arrayBuffer();
            fs.writeFileSync(vsxFile, Buffer.from(buffer));
          }
        }
      } catch {}
    }

    res.json({ success: true, id: safeId });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur installation boutique' });
  }
});

// Assurer l'existence d'extensions par défaut validées dans ~/.rael/extensions
const DEFAULT_EXTS = [
  {
    id: 'rael-theme-dark',
    nom: 'RAEL Dark Theme',
    version: '1.0.0',
    auteur: 'RAEL',
    description: 'Thème sombre par défaut',
    catégorie: 'thème',
    déclenche: { langages: [], fichiers: [] },
    apporte: { thèmes: [{ id: 'dark', name: 'Dark', colors: { background: '#0f1219', foreground: '#e8eaf0' } }] },
  },
  {
    id: 'rael-prettier',
    nom: 'Prettier Formatter',
    version: '1.0.0',
    auteur: 'RAEL',
    description: 'Formateur de code pour JS, TS, CSS, HTML',
    catégorie: 'formateur',
    déclenche: { langages: ['javascript', 'typescript', 'css', 'html'], fichiers: [] },
    apporte: { formateurs: ['prettier'] },
  },
];

for (const ext of DEFAULT_EXTS) {
  const edir = path.join(EXTENSIONS_DIR, ext.id);
  if (!fs.existsSync(edir)) {
    fs.mkdirSync(edir, { recursive: true });
    fs.writeFileSync(path.join(edir, 'rael-extension.json'), JSON.stringify(ext, null, 2), 'utf8');
  }
}

// État global des extensions (activées ou non)
const EXTENSIONS_STATE_FILE = path.join(process.env.HOME || '/root', '.rael', 'extensions-state.json');
const SNAPSHOTS_DIR = path.join(process.env.HOME || '/root', '.rael', 'snapshots');
if (!fs.existsSync(SNAPSHOTS_DIR)) {
  fs.mkdirSync(SNAPSHOTS_DIR, { recursive: true });
}
if (!fs.existsSync(EXTENSIONS_STATE_FILE)) {
  fs.writeFileSync(EXTENSIONS_STATE_FILE, JSON.stringify({ disabled: [] }, null, 2), 'utf8');
}

function getExtensionsList() {
  const results = [];
  try {
    const dirs = fs.readdirSync(EXTENSIONS_DIR, { withFileTypes: true });
    const stateData = JSON.parse(fs.readFileSync(EXTENSIONS_STATE_FILE, 'utf8'));
    const disabledList: string[] = stateData.disabled || [];

    for (const d of dirs) {
      if (!d.isDirectory()) continue;
      const jsonPath = path.join(EXTENSIONS_DIR, d.name, 'rael-extension.json');
      if (fs.existsSync(jsonPath)) {
        try {
          const meta = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
          const isDisabled = disabledList.includes(meta.id);
          results.push({
            ...meta,
            status: isDisabled ? 'désactivée' : 'installée',
          });
        } catch {}
      }
    }
  } catch {}
  return results;
}

app.get('/api/extensions', (_req, res) => {
  try {
    const extensions = getExtensionsList();
    res.json({ extensions });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur extensions' });
  }
});

app.get('/api/extensions/:id', (req, res) => {
  try {
    const extId = path.basename(req.params.id);
    const edir = path.join(EXTENSIONS_DIR, extId);
    const jsonPath = path.join(edir, 'rael-extension.json');
    if (!fs.existsSync(jsonPath)) {
      res.status(404).json({ error: 'Extension introuvable' });
      return;
    }
    const meta = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    res.json(meta);
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur détail extension' });
  }
});

app.post('/api/extensions/install', (req, res) => {
  const { manifest, files } = (req.body || {}) as { manifest?: any; files?: Record<string, string> };
  if (!manifest || !manifest.id || !manifest.nom || typeof manifest.id !== 'string') {
    res.status(400).json({ error: 'Manifeste invalide' });
    return;
  }
  const safeId = path.basename(manifest.id);
  const edir = path.join(EXTENSIONS_DIR, safeId);

  // Valider la taille maximale et l'absence de chemins hors du dossier
  let totalSize = JSON.stringify(manifest).length;
  if (files && typeof files === 'object') {
    for (const [fpath, fcontent] of Object.entries(files)) {
      if (typeof fpath !== 'string' || typeof fcontent !== 'string') {
        res.status(400).json({ error: 'Fichiers invalides' });
        return;
      }
      if (fpath.includes('..') || path.isAbsolute(fpath)) {
        res.status(400).json({ error: 'Chemin non sécurisé détecté' });
        return;
      }
      totalSize += fcontent.length;
    }
  }

  if (totalSize > 10 * 1024 * 1024) {
    res.status(400).json({ error: 'Extension trop volumineuse (> 10 Mo)' });
    return;
  }

  try {
    if (!fs.existsSync(edir)) {
      fs.mkdirSync(edir, { recursive: true });
    }
    fs.writeFileSync(path.join(edir, 'rael-extension.json'), JSON.stringify(manifest, null, 2), 'utf8');

    if (files && typeof files === 'object') {
      for (const [fpath, fcontent] of Object.entries(files)) {
        const targetFile = path.resolve(edir, fpath);
        if (!targetFile.startsWith(edir)) {
          res.status(400).json({ error: 'Tentative d’écriture hors dossier' });
          return;
        }
        fs.mkdirSync(path.dirname(targetFile), { recursive: true });
        fs.writeFileSync(targetFile, fcontent, 'utf8');
      }
    }

    res.json({ success: true, id: safeId });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur installation extension' });
  }
});

app.post('/api/extensions/:id/toggle', (req, res) => {
  const extId = path.basename(req.params.id);
  const { enable } = (req.body || {}) as { enable?: boolean };
  try {
    const stateData = JSON.parse(fs.readFileSync(EXTENSIONS_STATE_FILE, 'utf8'));
    let disabledList: string[] = stateData.disabled || [];
    if (enable) {
      disabledList = disabledList.filter((i) => i !== extId);
    } else {
      if (!disabledList.includes(extId)) disabledList.push(extId);
    }
    fs.writeFileSync(EXTENSIONS_STATE_FILE, JSON.stringify({ disabled: disabledList }, null, 2), 'utf8');
    res.json({ success: true, enabled: !!enable });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur bascule extension' });
  }
});

app.post('/api/extensions/:id/uninstall', (req, res) => {
  const extId = path.basename(req.params.id);
  const edir = path.join(EXTENSIONS_DIR, extId);
  try {
    if (fs.existsSync(edir)) {
      fs.rmSync(edir, { recursive: true, force: true });
    }
    const stateData = JSON.parse(fs.readFileSync(EXTENSIONS_STATE_FILE, 'utf8'));
    const disabledList = (stateData.disabled || []).filter((i: string) => i !== extId);
    fs.writeFileSync(EXTENSIONS_STATE_FILE, JSON.stringify({ disabled: disabledList }, null, 2), 'utf8');
    res.json({ success: true });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Git restore error' });
  }
});

app.post('/api/snapshots/create', (req, res) => {
  const userId = (req as any).user.userId;
  const { projectId } = (req.body || {}) as { projectId?: string };
  const projDir = getProjectPath(userId, projectId || '');
  if (!projDir) {
    res.status(404).json({ error: 'Projet introuvable' });
    return;
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const snapDir = path.join(SNAPSHOTS_DIR, `${userId}-${projectId}-${stamp}`);
  try {
    fs.cpSync(projDir, snapDir, { recursive: true });
    res.json({ success: true, path: snapDir, stamp });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur création snapshot' });
  }
});

app.get('/api/snapshots/list', (req, res) => {
  const userId = (req as any).user.userId;
  try {
    const entries = fs.readdirSync(SNAPSHOTS_DIR, { withFileTypes: true }).filter((e) => e.isDirectory() && e.name.startsWith(`${userId}-`));
    const snaps = entries.map((e) => {
      const st = fs.statSync(path.join(SNAPSHOTS_DIR, e.name));
      return { name: e.name, path: path.join(SNAPSHOTS_DIR, e.name), modified: st.mtime.toISOString() };
    }).sort((a, b) => b.modified.localeCompare(a.modified));
    res.json({ snapshots: snaps });
  } catch {
    res.json({ snapshots: [] });
  }
});

app.post('/api/snapshots/restore', (req, res) => {
  const userId = (req as any).user.userId;
  const { snapshot, projectId } = (req.body || {}) as { snapshot?: string; projectId?: string };
  const projDir = getProjectPath(userId, projectId || '');
  if (!projDir) {
    res.status(404).json({ error: 'Projet introuvable' });
    return;
  }
  if (!snapshot || typeof snapshot !== 'string') {
    res.status(400).json({ error: 'Snapshot requis' });
    return;
  }
  const snapPath = path.join(SNAPSHOTS_DIR, snapshot);
  if (!fs.existsSync(snapPath) || !snapPath.startsWith(SNAPSHOTS_DIR)) {
    res.status(400).json({ error: 'Snapshot invalide' });
    return;
  }
  try {
    fs.rmSync(projDir, { recursive: true, force: true });
    fs.cpSync(snapPath, projDir, { recursive: true });
    res.json({ success: true });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur restauration snapshot' });
  }
});

app.get('/api/containers', (_req, res) => {
  try {
    const out = execFileSync('docker', ['ps', '-a', '--format', '{{.ID}}|{{.Names}}|{{.Status}}|{{.Image}}'], { encoding: 'utf8', timeout: 3000 });
    const containers = out.split('\n').filter(Boolean).map((line) => {
      const [id, name, status, image] = line.split('|');
      return { id, name, status, image };
    });
    res.json({ available: true, containers });
  } catch {
    try {
      const entries = fs.readdirSync(RAEL_ROOT, { withFileTypes: true }).filter((e) => e.isDirectory());
      const envs = entries.map((e) => ({
        id: e.name,
        name: e.name,
        status: 'actif (dossier isolé)',
        image: 'local-workspace',
      }));
      res.json({ available: false, containers: envs });
    } catch {
      res.json({ available: false, containers: [] });
    }
  }
});

app.post('/api/containers/action', (req, res) => {
  const { action, name } = (req.body || {}) as { action?: string; name?: string };
  if (!action || !name) {
    res.status(400).json({ error: 'Action and name required' });
    return;
  }
  try {
    if (action === 'create-env') {
      const target = path.join(RAEL_ROOT, name);
      if (!fs.existsSync(target)) fs.mkdirSync(target, { recursive: true });
      res.json({ success: true });
      return;
    }
    execFileSync('docker', [action, name], { timeout: 5000 });
    res.json({ success: true });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Container action error' });
  }
});

app.options('/api/ai/chat', (_req, res) => {
  res.status(204).end();
});

app.post('/api/ai/chat', async (req, res) => {
  const { message, lang = 'fr', projectId } = (req.body || {}) as Record<string, unknown>;
  const aiProvider = process.env.AI_PROVIDER || 'auto'; // gemini | local | auto
  const localAiPort = process.env.LOCAL_AI_PORT || '11434';
  const localAiModel = process.env.LOCAL_AI_MODEL || 'qwen2.5-coder:1.5b';
  const key = process.env.GEMINI_API_KEY;

  if (typeof message !== 'string' || !message.trim()) {
    const msg = lang === 'fr' ? 'Message requis.' : 'Message required.';
    res.status(400).json({ error: msg });
    return;
  }

  const systemInstruction =
    lang === 'fr'
      ? "Tu es un assistant intégré à RAEL, un environnement de terminal. Réponds toujours en français. Ne traduis jamais le contenu du terminal ni le code de l'utilisateur. Présente le code dans des blocs Markdown ```lang."
      : 'You are an assistant integrated into RAEL, a terminal environment. Always reply in English. Never translate terminal content or user code. Present code in Markdown ```lang blocks.';

  let projectContext = '';
  if (projectId) {
    const pDir = getProjectPath((req as any).user.userId, String(projectId));
    if (pDir) {
      let files: string[] = [];
      try {
        files = fs.readdirSync(pDir).slice(0, 100);
      } catch {}
      let langages: string[] = [];
      try {
        const cfg = JSON.parse(fs.readFileSync(path.join(pDir, 'rael.json'), 'utf8'));
        langages = ((cfg.langages || []) as Array<{ id: string; version: string }>).map((l) => `${l.id}@${l.version}`);
      } catch {}
      projectContext =
        '\n\nContexte projet (RAEL) :\n' +
        `- Projet: ${projectId}\n` +
        `- Fichiers (aperçu): ${files.join(', ') || '(vide)'}\n` +
        `- Langages configurés: ${langages.join(', ') || '(aucun)'}`;
    }
  }
  const fullSystem = systemInstruction + projectContext;
  const aiMessages = [
    { role: 'system', content: fullSystem },
    { role: 'user', content: message },
  ];
  const contextPayload = { system: fullSystem, messages: aiMessages };

  let useLocal = false;
  if (RAEL_MODE === 'local') {
    // En mode local, Gemini en ligne est désactivé : repli sur le modèle local (AI_PROVIDER=auto).
    useLocal = true;
  } else if (aiProvider === 'local') {
    useLocal = true;
  } else if (aiProvider === 'gemini') {
    if (!key) {
      res.status(401).json({ error: lang === 'fr' ? 'Clé API Gemini absente.' : 'Gemini API key missing.' });
      return;
    }
  } else {
    // auto
    if (!key) useLocal = true;
  }

  if (useLocal) {
    try {
      const localRes = await (globalThis as any).fetch(`http://localhost:${localAiPort}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: localAiModel,
          messages: aiMessages
        }),
        timeout: 10000,
      });
      if (!localRes.ok) throw new Error('Local AI not responding');
      const localData = await localRes.json();
      const text = localData?.choices?.[0]?.message?.content || '';
      res.json({ reply: text, provider: 'local', context: contextPayload });
      return;
    } catch {
      res.status(502).json({ error: lang === 'fr' ? 'Modèle local (Ollama/Llama.cpp) introuvable ou injoignable sur le port ' + localAiPort + '.' : 'Local AI model unreachable on port ' + localAiPort + '.' });
      return;
    }
  }

  try {
    const geminiRes = await (globalThis as any).fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=' +
        encodeURIComponent(key || ''),
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: `${fullSystem}\n\n${message}` }] }],
        }),
      },
    );
    const data = await geminiRes.json();
    if (!geminiRes.ok) {
      res.status(502).json({ error: data?.error?.message || String(geminiRes.statusText) });
      return;
    }
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    res.json({ reply: text, provider: 'gemini', context: contextPayload });
  } catch (err: unknown) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Erreur inconnue' });
  }
});

const httpServer = createServer(app);
const wss = new WebSocketServer({ noServer: true, path: '/ws' });

httpServer.on('upgrade', (req, socket, head) => {
  if (!isOriginAllowed(req.headers.origin)) {
    socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
    socket.destroy();
    return;
  }
  const cookies = parseCookieHeader(req.headers.cookie || '');
  const token = cookies.rael_token;
  if (!token) {
    socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
    socket.destroy();
    return;
  }
  try {
    const payload: any = jwt.verify(token, effectiveJwtSecret);
    (req as any).user = payload;
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  } catch {
    socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
    socket.destroy();
  }
});

interface ConnectedClient {
  ws: WebSocket;
  userId: number;
  isAlive: boolean;
}

const connectedClients = new Map<WebSocket, ConnectedClient>();

const getDistinctCount = () => {
  const ids = new Set<number>();
  for (const c of connectedClients.values()) {
    if (c.userId) ids.add(c.userId);
  }
  return ids.size;
};

const broadcastPresence = () => {
  const count = getDistinctCount();
  const message = JSON.stringify({ type: 'presence', count });
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
};

const pingInterval = setInterval(() => {
  wss.clients.forEach((ws) => {
    const clientInfo = connectedClients.get(ws);
    if (clientInfo) {
      if (!clientInfo.isAlive) {
        connectedClients.delete(ws);
        ws.terminate();
        broadcastPresence();
        return;
      }
      clientInfo.isAlive = false;
      try {
        ws.ping();
      } catch {
        connectedClients.delete(ws);
        ws.terminate();
        broadcastPresence();
      }
    }
  });
}, 20000);

wss.on('close', () => {
  clearInterval(pingInterval);
});

interface ShellSession {
  write(data: string): void;
  resize(cols: number, rows: number): void;
  kill(): void;
  onData(cb: (data: string) => void): void;
}

let ptyModule: any = null;
let ptyResolved = false;

async function loadPty(): Promise<any> {
  try {
    return (await import('node-pty')) as any;
  } catch {
    return null;
  }
}

async function getPty(): Promise<any> {
  if (!ptyResolved) {
    ptyModule = await loadPty();
    ptyResolved = true;
  }
  return ptyModule;
}

function createFallbackShell(cwdDir: string, customEnv: Record<string, string>): ShellSession {
  const shellInfo = resolveShell();
  const shellArgs = shellInfo.rcfile ? ['--rcfile', SHELL_RC_PATH] : [];
  try {
    execFileSync('script', ['--help'], { stdio: 'ignore' });
    const child = spawn('script', ['-qec', shellInfo.shell, ...shellArgs], {
      cwd: cwdDir,
      env: customEnv,
    });
    return {
      write: (data: string) => child.stdin.write(data),
      resize: () => {},
      kill: () => child.kill(),
      onData: (cb: (data: string) => void) => {
        child.stdout.on('data', (chunk: Buffer) => cb(chunk.toString()));
        child.stderr.on('data', (chunk: Buffer) => cb(chunk.toString()));
      },
    };
  } catch {
    const child = spawn(shellInfo.shell, shellArgs, {
      cwd: cwdDir,
      env: customEnv,
    });
    return {
      write: (data: string) => child.stdin.write(data),
      resize: () => {},
      kill: () => child.kill(),
      onData: (cb: (data: string) => void) => {
        child.stdout.on('data', (chunk: Buffer) => cb(chunk.toString()));
      },
    };
  }
}

const userShellCounts = new Map<number, number>();

wss.on('connection', async (ws: WebSocket, req: any) => {
  const urlObj = new URL(req.url || '', `http://${req.headers.host || 'localhost'}`);
  const rawSession = urlObj.searchParams.get('session');
  const sessionId = rawSession !== null && rawSession !== '' ? (isNaN(Number(rawSession)) ? rawSession : Number(rawSession)) : 1;
  const userId = req.user?.userId || 0;

  const currentCount = userShellCounts.get(userId) || 0;
  if (currentCount >= 3) {
    ws.close(4000, 'Limite de 3 shells simultanés atteinte.');
    return;
  }
  userShellCounts.set(userId, currentCount + 1);

  connectedClients.set(ws, { ws, userId, isAlive: true });
  ws.on('pong', () => {
    const c = connectedClients.get(ws);
    if (c) c.isAlive = true;
  });
  broadcastPresence();

  const uDir = getUserDir(userId);
  const projectParam = urlObj.searchParams.get('project');
  let cwdDir = uDir;
  let customEnv: Record<string, string> = {
    PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin',
    HOME: uDir,
    LANG: process.env.LANG || 'en_US.UTF-8',
    TERM: 'xterm-256color',
  };

  customEnv.PS1 = 'rael:\\w$ ';

  if (projectParam) {
    const pDir = getProjectPath(userId, projectParam);
    if (pDir) {
      cwdDir = pDir;
      const raelJsonPath = path.join(pDir, 'rael.json');
      if (fs.existsSync(raelJsonPath)) {
        try {
          const rcfg = JSON.parse(fs.readFileSync(raelJsonPath, 'utf8'));
          const pathsToAdd: string[] = [];
          if (fs.existsSync(path.join(pDir, '.venv', 'bin'))) {
            pathsToAdd.push(path.join(pDir, '.venv', 'bin'));
          }
          if (fs.existsSync(path.join(pDir, 'node_modules', '.bin'))) {
            pathsToAdd.push(path.join(pDir, 'node_modules', '.bin'));
          }
          if (pathsToAdd.length > 0) {
            customEnv.PATH = pathsToAdd.join(':') + ':' + customEnv.PATH;
          }
        } catch {}
      }
    }
  }

  const pty = await getPty();
  let shell: ShellSession;

  if (RAEL_ISOLATION === 'docker') {
    // Mode Docker sandbox non vérifié ici (pas de socket docker dispo en termux), fallback robuste sur dir sanitisé
  }

  if (pty) {
    const shellInfo = resolveShell();
    const instance = pty.spawn(shellInfo.shell, shellInfo.rcfile ? ['--rcfile', SHELL_RC_PATH] : [], {
      name: 'xterm-256color',
      cols: 80,
      rows: 24,
      cwd: cwdDir,
      env: customEnv,
    });
    shell = {
      write: (data: string) => instance.write(data),
      resize: (cols: number, rows: number) => instance.resize(cols, rows),
      kill: () => instance.kill(),
      onData: (cb: (data: string) => void) =>
        instance.on('data', (chunk: string | Buffer) => cb(String(chunk))),
    };
  } else {
    shell = createFallbackShell(cwdDir, customEnv);
  }

  let closed = false;
  let idleTimer: NodeJS.Timeout;
  function terminate() {
    if (!closed) {
      closed = true;
      clearTimeout(idleTimer);
      shell.kill();
      try {
        ws.close(1001, 'Shell inactif');
      } catch {}
    }
  }
  const resetIdle = () => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => terminate(), SHELL_IDLE_MS);
  };
  resetIdle();

  shell.onData((chunk) => {
    resetIdle();
    wss.clients.forEach((client) => {
      const clientInfo = connectedClients.get(client);
      if (clientInfo && clientInfo.userId === userId && client.readyState === WebSocket.OPEN) {
        client.send(JSON.stringify({ type: 'output', session: sessionId, data: chunk }));
      }
    });
  });

  ws.on('message', (raw: Buffer | string) => {
    if (raw.length > 1024 * 1024) {
      ws.close(1009, 'Message trop grande (limite 1 Mo)');
      return;
    }
    let message: unknown;
    try {
      message = JSON.parse(raw.toString());
    } catch {
      return;
    }
    if (typeof message !== 'object' || message === null) return;
    const m = message as Record<string, unknown>;
    if (m.type === 'input' && typeof m.data === 'string') {
      resetIdle();
      shell.write(m.data);
    } else if (
      m.type === 'input_session' &&
      typeof (m as any).data === 'string'
    ) {
      resetIdle();
      shell.write((m as any).data);
    } else if (
      m.type === 'resize' &&
      typeof m.cols === 'number' &&
      typeof m.rows === 'number'
    ) {
      shell.resize(m.cols, m.rows);
    } else {
      console.log(`[RAEL] Message WebSocket ignoré: type=${m.type}, session=${(m as any).sessionId || (m as any).session || '?'}`);
    }
  });

  let cleaned = false;
  const cleanupSession = (_eventSource: string, _code?: any, _reason?: any) => {
    if (cleaned) return;
    cleaned = true;
    terminate();
    const cnt = userShellCounts.get(userId) || 1;
    if (cnt <= 1) userShellCounts.delete(userId);
    else userShellCounts.set(userId, cnt - 1);

    connectedClients.delete(ws);
    let hasOtherSocket = false;
    for (const c of connectedClients.values()) {
      if (c.userId === userId) {
        hasOtherSocket = true;
        break;
      }
    }
    if (!hasOtherSocket) {
      for (const [id, p] of Array.from(activeProcesses)) {
        if (p.owner === userId) {
          killProcessTree(p.child);
          activeProcesses.delete(id);
        }
      }
    }
    broadcastPresence();
  };

  ws.on('close', (code, reason) => cleanupSession('close', code, reason));
  ws.on('error', (err) => cleanupSession('error', 'error', err));
});

// Gestion des serveurs LSP supervisés
const activeLspProcesses = new Map<string, { child: any; lastActive: number }>();

app.post('/api/lsp/start', (req, res) => {
  const { commande, arguments: args = [], langages = [] } = (req.body || {}) as { commande?: string; arguments?: string[]; langages?: string[] };
  if (!commande || typeof commande !== 'string') {
    res.status(400).json({ error: 'Commande LSP requise' });
    return;
  }
  const lspId = `${commande}-${langages.join('-')}`;
  if (activeLspProcesses.has(lspId)) {
    res.json({ success: true, lspId, status: 'already-running' });
    return;
  }

  try {
    const child = spawn(commande, Array.isArray(args) ? args : [], {
      cwd: RAEL_ROOT,
      env: process.env,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    const lspObj = { child, lastActive: Date.now() };
    activeLspProcesses.set(lspId, lspObj);

    child.on('close', () => {
      activeLspProcesses.delete(lspId);
    });

    res.json({ success: true, lspId, status: 'started' });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur démarrage LSP' });
  }
});

app.post('/api/lsp/stop', (req, res) => {
  const { lspId } = (req.body || {}) as { lspId?: string };
  const proc = activeLspProcesses.get(lspId || '');
  if (!proc) {
    res.status(404).json({ error: 'Processus LSP introuvable' });
    return;
  }
  try {
    proc.child.kill();
    activeLspProcesses.delete(lspId!);
    res.json({ success: true });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur arrêt LSP' });
  }
});

httpServer.listen(PORT, HOST, () => {
  const bind = HOST || '0.0.0.0';
  console.log(`[rael-server] mode=${RAEL_MODE} écoute sur http://${bind}:${PORT} (WS ${PORT}/ws) root=${RAEL_ROOT}`);
});

const shutdown = () => {
  try {
    fs.rmSync(SHELL_RC_PATH, { force: true });
  } catch {}
  for (const p of activeProcesses.values()) killProcessTree(p.child);
  activeProcesses.clear();
  for (const ws of connectedClients.keys()) {
    try {
      ws.close(1001, 'shutdown');
    } catch {}
  }
  connectedClients.clear();
  httpServer.close();
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
