import { apiFetch } from './utils/api';

const QUEUE_KEY = 'rael-sync-queue';
const SNAP_PREFIX = 'rael-snap-';
const CONFLICT_PREFIX = 'rael-conflict-';

export type SyncAction = {
  id: string;
  type: 'push' | 'pull' | 'install' | 'ai' | 'write';
  payload: Record<string, unknown>;
  createdAt: number;
};

export interface Snapshot {
  projectId: string;
  savedAt: number;
  files: Record<string, string>;
}

function readQueue(): SyncAction[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? (JSON.parse(raw) as SyncAction[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(queue: SyncAction[]): void {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  } catch {}
}

export function enqueue(action: Omit<SyncAction, 'id' | 'createdAt'>): void {
  const queue = readQueue();
  queue.push({ ...action, id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, createdAt: Date.now() });
  writeQueue(queue);
}

export function listQueue(): SyncAction[] {
  return readQueue();
}

export function clearQueue(): void {
  try {
    localStorage.removeItem(QUEUE_KEY);
  } catch {}
}

function snapshotKey(projectId: string): string {
  return SNAP_PREFIX + projectId;
}

async function walkProject(projectId: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const base = '/' + projectId;

  async function walk(absPath: string): Promise<void> {
    const res = await apiFetch(`http://localhost:3001/api/fs/list?path=${encodeURIComponent(absPath)}`);
    if (!res.ok) return;
    const data = (await res.json()) as { entries?: Array<{ path: string; isDirectory: boolean }> };
    for (const entry of data.entries || []) {
      if (entry.isDirectory) {
        await walk(entry.path);
      } else {
        const r = await apiFetch(`http://localhost:3001/api/fs/read?path=${encodeURIComponent(entry.path)}`);
        if (r.ok) {
          const d = (await r.json()) as { content: string };
          out[entry.path] = d.content;
        }
      }
    }
  }

  await walk(base);
  return out;
}

export async function snapshotProject(projectId: string): Promise<Snapshot | null> {
  try {
    const files = await walkProject(projectId);
    const snap: Snapshot = { projectId, savedAt: Date.now(), files };
    localStorage.setItem(snapshotKey(projectId), JSON.stringify(snap));
    return snap;
  } catch {
    return null;
  }
}

export function loadSnapshot(projectId: string): Snapshot | null {
  try {
    const raw = localStorage.getItem(snapshotKey(projectId));
    return raw ? (JSON.parse(raw) as Snapshot) : null;
  } catch {
    return null;
  }
}

/**
 * Restaure les fichiers du projet depuis le snapshot local.
 * Détecte les conflits (fichier modifié côté serveur vs snapshot) et les conserve
 * sans écrasement silencieux : le contenu local est sauvegardé en *.raelsync-conflict.
 */
export async function restoreProject(projectId: string): Promise<{ restored: string[]; conflicts: string[] }> {
  const snap = loadSnapshot(projectId);
  if (!snap) return { restored: [], conflicts: [] };
  const restored: string[] = [];
  const conflicts: string[] = [];

  for (const [filePath, content] of Object.entries(snap.files)) {
    try {
      const res = await apiFetch(`http://localhost:3001/api/fs/read?path=${encodeURIComponent(filePath)}`);
      if (!res.ok) continue;
      const d = (await res.json()) as { content: string };
      if (d.content === content) continue; // identique : rien à faire

      // Le serveur diffère du snapshot local : conflit potentiel.
      const conflictPath = filePath + '.raelsync-conflict';
      await apiFetch(`http://localhost:3001/api/fs/write`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: conflictPath, content: `RAEL CONFLIT avec ${filePath} (snapshot ${new Date(snap.savedAt).toISOString()})\n\n--- LOCAL ---\n${content}\n\n--- DISTANT (serveur) ---\n${d.content}` }),
      });
      conflicts.push(filePath);

      // On pousse le contenu local (file de synchronisation) : la copie locale est prioritaire
      // pour les brouillons de l'utilisateur, et le conflit est conservé côté disque.
      await apiFetch(`http://localhost:3001/api/fs/write`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: filePath, content }),
      });
      restored.push(filePath);
    } catch {
      // ignore les erreurs individuelles
    }
  }

  return { restored, conflicts };
}

export function resolveConflict(local: string, remote: string): 'local' | 'remote' {
  const lt = Number(localStorage.getItem('rael-sync-ts') || 0);
  const rt = Number(localStorage.getItem('rael-sync-remote-ts') || 0);
  if (lt === 0 && rt === 0) return 'local';
  return lt >= rt ? 'local' : 'remote';
}

export function getOpenFilesSize(): number {
  let total = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith(SNAP_PREFIX) || k === QUEUE_KEY)) total += (localStorage.getItem(k) || '').length;
    }
  } catch {}
  return total;
}
