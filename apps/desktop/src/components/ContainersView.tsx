import { useState, useEffect, useCallback } from 'react';
import { useT } from '../i18n';
import { apiFetch } from "../utils/api";

interface ContainerItem {
  id: string;
  name: string;
  status: string;
  image: string;
}

interface ContainersViewProps {
  onBackToTerminal?: () => void;
}

export default function ContainersView({ onBackToTerminal }: ContainersViewProps) {
  const { t } = useT();
  const [available, setAvailable] = useState(true);
  const [containers, setContainers] = useState<ContainerItem[]>([]);
  const [newEnvName, setNewEnvName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadContainers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch('http://localhost:3001/api/containers');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      setAvailable(data.available);
      setContainers(data.containers || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur chargement');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadContainers();
  }, [loadContainers]);

  const handleAction = async (action: string, name: string) => {
    try {
      const res = await apiFetch('http://localhost:3001/api/containers/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      loadContainers();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erreur action');
    }
  };

  const handleCreateEnv = async () => {
    if (!newEnvName.trim()) return;
    await handleAction('create-env', newEnvName.trim());
    setNewEnvName('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: '#0f1219', color: '#e8eaf0', padding: '16px', gap: '16px', overflowY: 'auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #1f2937', paddingBottom: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {onBackToTerminal && (
            <button
              onClick={onBackToTerminal}
              style={{ background: '#374151', color: '#fff', border: 'none', padding: '4px 8px', borderRadius: '4px', fontSize: '12px', cursor: 'pointer' }}
              title={t('common.backToTerminal')}
            >
              ←
            </button>
          )}
          <div style={{ fontSize: '16px', fontWeight: 'bold' }}>{available ? 'Conteneurs Docker' : 'Environnements Isolés'}</div>
        </div>
        <button onClick={loadContainers} style={{ background: '#374151', color: '#fff', border: 'none', padding: '6px 12px', borderRadius: '4px', cursor: 'pointer' }}>Actualiser</button>
      </div>

      {!available && (
        <div style={{ background: '#1f2937', padding: '12px 16px', borderRadius: '6px', borderLeft: '4px solid #f59e0b', fontSize: '13px' }}>
          Docker n'est pas disponible dans cet environnement. RAEL vous propose des « environnements isolés » (dossiers de travail séparés avec leur propre shell).
        </div>
      )}

      {!available && (
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <input
            type="text"
            placeholder="Nom du nouvel environnement..."
            value={newEnvName}
            onChange={(e) => setNewEnvName(e.target.value)}
            style={{ background: '#111827', border: '1px solid #374151', color: '#fff', padding: '6px 12px', borderRadius: '4px', flex: 1 }}
          />
          <button onClick={handleCreateEnv} disabled={!newEnvName.trim()} style={{ background: '#10b981', color: '#fff', border: 'none', padding: '6px 16px', borderRadius: '4px', cursor: 'pointer' }}>
            Créer l'environnement
          </button>
        </div>
      )}

      {loading && <div style={{ textAlign: 'center', color: '#9ca3af' }}>Chargement…</div>}
      {error && <div style={{ textAlign: 'center', color: '#ef4444' }}>{error}</div>}

      {!loading && !error && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {containers.length === 0 ? (
            <div style={{ textAlign: 'center', color: '#9ca3af', padding: '24px', background: '#111827', borderRadius: '6px' }}>Aucun élément trouvé</div>
          ) : (
            containers.map((c) => (
              <div key={c.id || c.name} style={{ background: '#111827', padding: '12px 16px', borderRadius: '6px', border: '1px solid #1f2937', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <span style={{ fontWeight: 'bold' }}>{c.name}</span>
                  <span style={{ fontSize: '12px', color: '#9ca3af' }}>{c.image} — {c.status}</span>
                </div>
                {available && (
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button onClick={() => handleAction('start', c.name)} style={{ background: '#10b981', color: '#fff', border: 'none', padding: '4px 12px', borderRadius: '4px', cursor: 'pointer', fontSize: '12px' }}>Démarrer</button>
                    <button onClick={() => handleAction('stop', c.name)} style={{ background: '#ef4444', color: '#fff', border: 'none', padding: '4px 12px', borderRadius: '4px', cursor: 'pointer', fontSize: '12px' }}>Arrêter</button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
