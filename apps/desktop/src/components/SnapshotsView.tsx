import { useState, useEffect, useCallback } from 'react';
import { useT } from '../i18n';
import { apiFetch } from "../utils/api";

interface Snapshot {
  name: string;
  path: string;
  modified: string;
}

interface SnapshotsViewProps {
  activeProject?: { id: string; name: string; path: string } | null;
}

export default function SnapshotsView({ activeProject }: SnapshotsViewProps) {
  const { t } = useT();
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSnapshots = useCallback(async () => {
    if (!activeProject) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch('http://localhost:3001/api/snapshots/list');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      const all = Array.isArray(data.snapshots) ? data.snapshots : [];
      const filtered = all.filter((s: Snapshot) => s.name.startsWith(`${activeProject.id}-`));
      setSnapshots(filtered);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur chargement snapshots');
    } finally {
      setLoading(false);
    }
  }, [activeProject]);

  useEffect(() => {
    loadSnapshots();
  }, [loadSnapshots]);

  const handleCreate = async () => {
    if (!activeProject) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch('http://localhost:3001/api/snapshots/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: activeProject.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      await loadSnapshots();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur création snapshot');
    } finally {
      setLoading(false);
    }
  };

  const handleRestore = async (name: string) => {
    if (!activeProject) return;
    if (!window.confirm('Restaurer ce snapshot et écraser le projet actuel ?')) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch('http://localhost:3001/api/snapshots/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ snapshot: name, projectId: activeProject.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      await loadSnapshots();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur restauration');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: '#0f1219', color: '#e8eaf0', padding: '16px', overflowY: 'auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
        <div style={{ fontSize: '16px', fontWeight: 'bold' }}>Snapshots du projet</div>
        {activeProject && (
          <button
            onClick={handleCreate}
            disabled={loading}
            style={{ background: '#10b981', color: '#fff', border: 'none', padding: '6px 14px', borderRadius: '4px', cursor: loading ? 'default' : 'pointer', fontWeight: 'bold' }}
          >
            {loading ? 'Création…' : 'Créer un snapshot'}
          </button>
        )}
      </div>

      {error && <div style={{ padding: '12px', color: '#ef4444', background: '#7f1d1d', borderRadius: '4px' }}>{error}</div>}

      {loading && <div style={{ padding: '24px', textAlign: 'center', color: '#9ca3af' }}>Chargement…</div>}

      {!loading && !error && snapshots.length === 0 && (
        <div style={{ padding: '24px', textAlign: 'center', color: '#9ca3af', background: '#111827', borderRadius: '4px' }}>
          Aucun snapshot pour ce projet.
        </div>
      )}

      {!loading && !error && snapshots.length > 0 && (
        <div style={{ background: '#111827', borderRadius: '4px', overflowY: 'auto', maxHeight: '400px' }}>
          <div style={{ padding: '10px 12px', borderBottom: '1px solid #1f2937', fontWeight: 'bold', fontSize: '13px' }}>
            <span style={{ flex: 1 }}>Nom</span>
            <span style={{ width: '160px', textAlign: 'right' }}>Date</span>
            <span style={{ width: '100px', textAlign: 'right' }}>Action</span>
          </div>
          {snapshots.map((s) => {
            const date = new Date(s.modified).toLocaleString();
            return (
              <div key={s.name} style={{ display: 'flex', alignItems: 'center', padding: '8px 12px', borderBottom: '1px solid #1f2937', gap: '10px' }}>
                <span style={{ flex: 1, fontSize: '13px', fontFamily: 'monospace', color: '#e8eaf0' }}>{s.name}</span>
                <span style={{ width: '160px', textAlign: 'right', fontSize: '12px', color: '#9ca3af' }}>{date}</span>
                <button
                  onClick={() => handleRestore(s.name)}
                  style={{ width: '100px', background: '#3b82f6', color: '#fff', border: 'none', padding: '4px 8px', borderRadius: '4px', cursor: 'pointer', fontSize: '12px' }}
                >
                  Restaurer
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
