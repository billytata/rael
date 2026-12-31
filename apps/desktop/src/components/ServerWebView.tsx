import { useState, useEffect, useCallback, useRef } from 'react';
import { useT } from '../i18n';
import { apiFetch } from "../utils/api";

interface ProcessInfo {
  id: string;
  port?: number;
  logs: string[];
}

type DeviceFrame = 'none' | 'iphone' | 'android' | 'tablet' | 'desktop';

interface ServerWebViewProps {
  onBackToTerminal?: () => void;
}

const DEVICE_FRAMES: Array<{ id: DeviceFrame; label: string; width: number; height: number }> = [
  { id: 'none', label: 'Aucun cadre', width: 0, height: 0 },
  { id: 'iphone', label: 'iPhone', width: 390, height: 844 },
  { id: 'android', label: 'Android', width: 360, height: 640 },
  { id: 'tablet', label: 'Tablette', width: 768, height: 1024 },
  { id: 'desktop', label: 'Ordinateur', width: 1024, height: 768 },
];

export default function ServerWebView({ onBackToTerminal }: ServerWebViewProps) {
  const { t } = useT();
  const [processes, setProcesses] = useState<ProcessInfo[]>([]);
  const [command, setCommand] = useState('');
  const [port, setPort] = useState<number>(3000);
  const [previewPort, setPreviewPort] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [device, setDevice] = useState<DeviceFrame>('none');
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [zoom, setZoom] = useState(100);
  const [autoReload, setAutoReload] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const reloadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadProcesses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch('http://localhost:3001/api/proc/list');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      setProcesses(data.processes || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur chargement');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProcesses();
    const interval = setInterval(loadProcesses, 3000);
    return () => clearInterval(interval);
  }, [loadProcesses]);

  const handleStart = async () => {
    if (!command.trim()) return;
    try {
      const classRes = await apiFetch(`http://localhost:3001/api/security/classify?command=${encodeURIComponent(command)}`);
      const classData = await classRes.json();
      if (classData.level === 'blocked') {
        alert('Commande bloquée : ' + (classData.reason || 'Raison inconnue'));
        return;
      }
      if (classData.level === 'approval') {
        if (!window.confirm('Cette commande nécessite une confirmation : ' + (classData.reason || '') + '\n\nContinuer ?')) {
          return;
        }
      }
      const res = await apiFetch('http://localhost:3001/api/proc/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command, port }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      setCommand('');
      loadProcesses();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erreur démarrage');
    }
  };

  const handleStop = async (id: string) => {
    try {
      const res = await apiFetch('http://localhost:3001/api/proc/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      loadProcesses();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erreur arrêt');
    }
  };

  const handleReload = useCallback(() => {
    if (iframeRef.current) {
      iframeRef.current.src = iframeRef.current.src;
    }
  }, []);

  useEffect(() => {
    if (reloadTimerRef.current) clearTimeout(reloadTimerRef.current);
    if (autoReload && previewPort) {
      reloadTimerRef.current = setTimeout(() => {
        if (iframeRef.current) iframeRef.current.src = iframeRef.current.src;
        reloadTimerRef.current = setTimeout(handleReload, 5000);
      }, 5000);
    }
    return () => {
      if (reloadTimerRef.current) clearTimeout(reloadTimerRef.current);
    };
  }, [autoReload, previewPort, handleReload]);

  const deviceInfo = DEVICE_FRAMES.find((d) => d.id === device);
  const frameW = deviceInfo?.width || 0;
  const frameH = deviceInfo?.height || 0;

  return (
    <div style={{ display: 'flex', width: '100%', height: '100%', background: '#0f1219', color: '#e8eaf0', overflow: 'hidden' }}>
      <div style={{ width: '450px', borderRight: '1px solid #1f2937', display: 'flex', flexDirection: 'column', padding: '16px', gap: '16px', overflowY: 'auto', minWidth: '320px', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {onBackToTerminal && (
            <button
              onClick={onBackToTerminal}
              style={{ background: '#374151', color: '#fff', border: 'none', padding: '4px 8px', borderRadius: '4px', fontSize: '12px', cursor: 'pointer' }}
              title="Retour terminal"
            >
              ←
            </button>
          )}
          <div style={{ fontSize: '16px', fontWeight: 'bold' }}>Serveur & Processus</div>
        </div>

        <div style={{ background: '#111827', padding: '12px', borderRadius: '6px', border: '1px solid #1f2937', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ fontWeight: 'bold', fontSize: '13px' }}>Lancer une commande / serveur</div>
          <input
            type="text"
            placeholder="ex: npm run dev ou python3 -m http.server 3000"
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            style={{ background: '#0f1219', border: '1px solid #374151', color: '#fff', padding: '6px 8px', borderRadius: '4px' }}
          />
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <span style={{ fontSize: '12px', color: '#9ca3af' }}>Port :</span>
            <input
              type="number"
              value={port}
              onChange={(e) => setPort(Number(e.target.value))}
              style={{ width: '80px', background: '#0f1219', border: '1px solid #374151', color: '#fff', padding: '4px 6px', borderRadius: '4px' }}
            />
            <button onClick={handleStart} disabled={!command.trim()} style={{ background: '#10b981', color: '#fff', border: 'none', padding: '6px 16px', borderRadius: '4px', cursor: 'pointer', flex: 1 }}>
              Démarrer
            </button>
          </div>
        </div>

        <div style={{ background: '#111827', padding: '12px', borderRadius: '6px', border: '1px solid #1f2937', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ fontWeight: 'bold', fontSize: '13px' }}>Cadre d'appareil</div>
          <div style={{ display: 'flex', gap: '6px', overflowX: 'auto' }}>
            {DEVICE_FRAMES.map((d) => (
              <button
                key={d.id}
                onClick={() => setDevice(d.id)}
                style={{
                  background: device === d.id ? '#10b981' : '#1f2937',
                  color: '#fff',
                  border: 'none',
                  padding: '4px 10px',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '12px',
                  whiteSpace: 'nowrap',
                }}
              >
                {d.label}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: '6px', marginTop: '8px', alignItems: 'center' }}>
            <button onClick={() => setRotation(0)} style={{ background: rotation === 0 ? '#374151' : '#1f2937', color: '#fff', border: 'none', padding: '2px 8px', borderRadius: '4px', cursor: 'pointer', fontSize: '11px' }}>0°</button>
            <button onClick={() => setRotation(90)} style={{ background: rotation === 90 ? '#374151' : '#1f2937', color: '#fff', border: 'none', padding: '2px 8px', borderRadius: '4px', cursor: 'pointer', fontSize: '11px' }}>90°</button>
            <button onClick={() => setRotation(180)} style={{ background: rotation === 180 ? '#374151' : '#1f2937', color: '#fff', border: 'none', padding: '2px 8px', borderRadius: '4px', cursor: 'pointer', fontSize: '11px' }}>180°</button>
            <button onClick={() => setRotation(270)} style={{ background: rotation === 270 ? '#374151' : '#1f2937', color: '#fff', border: 'none', padding: '2px 8px', borderRadius: '4px', cursor: 'pointer', fontSize: '11px' }}>270°</button>
          </div>
          <div style={{ display: 'flex', gap: '6px', marginTop: '8px', alignItems: 'center' }}>
            <span style={{ fontSize: '12px', color: '#9ca3af' }}>Zoom :</span>
            <button onClick={() => setZoom(Math.max(50, zoom - 25))} style={{ background: '#1f2937', color: '#fff', border: 'none', padding: '2px 8px', borderRadius: '4px', cursor: 'pointer', fontSize: '11px' }}>−</button>
            <span style={{ fontSize: '12px', minWidth: '24px', textAlign: 'center', color: '#fff' }}>{zoom}%</span>
            <button onClick={() => setZoom(Math.min(200, zoom + 25))} style={{ background: '#1f2937', color: '#fff', border: 'none', padding: '2px 8px', borderRadius: '4px', cursor: 'pointer', fontSize: '11px' }}>+</button>
          </div>
          <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input
              id="autoreload"
              type="checkbox"
              checked={autoReload}
              onChange={() => setAutoReload(!autoReload)}
              style={{ accentColor: '#10b981' }}
            />
            <label htmlFor="autoreload" style={{ fontSize: '12px', color: '#9ca3af', cursor: 'pointer' }}>Rechargement automatique</label>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
          <div style={{ fontWeight: 'bold', fontSize: '13px' }}>Processus actifs ({processes.length})</div>
          {loading && <div style={{ color: '#9ca3af', textAlign: 'center' }}>Chargement…</div>}
          {error && <div style={{ color: '#ef4444', textAlign: 'center' }}>{error}</div>}
          {!loading && !error && processes.length === 0 && (
            <div style={{ color: '#9ca3af', textAlign: 'center', padding: '16px', background: '#111827', borderRadius: '6px' }}>Aucun processus en cours</div>
          )}
          {!loading && !error &&
            processes.map((p) => (
              <div key={p.id} style={{ background: '#111827', padding: '12px', borderRadius: '6px', border: '1px solid #1f2937', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '12px', color: '#10b981', fontWeight: 'bold' }}>ID: {p.id} {p.port ? `(Port ${p.port})` : ''}</span>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    {p.port && (
                      <>
                        <button onClick={() => setPreviewPort(p.port!)} style={{ background: '#374151', color: '#fff', border: 'none', padding: '2px 8px', borderRadius: '4px', cursor: 'pointer', fontSize: '11px' }}>Aperçu</button>
                        <button onClick={() => window.open(`http://localhost:${p.port}`, '_blank')} style={{ background: '#10b981', color: '#fff', border: 'none', padding: '2px 8px', borderRadius: '4px', cursor: 'pointer', fontSize: '11px' }}>Externe</button>
                      </>
                    )}
                    <button onClick={() => handleStop(p.id)} style={{ background: '#ef4444', color: '#fff', border: 'none', padding: '2px 8px', borderRadius: '4px', cursor: 'pointer', fontSize: '11px' }}>Arrêter</button>
                  </div>
                </div>
                <pre style={{ background: '#0f1219', padding: '6px', borderRadius: '4px', height: '100px', overflowY: 'auto', fontFamily: 'monospace', fontSize: '11px', margin: 0, color: '#9ca3af' }}>
                  {p.logs.join('') || 'En attente de logs…'}
                </pre>
              </div>
            ))}
        </div>
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', background: '#000' }}>
        <div style={{ padding: '8px 16px', background: '#111827', borderBottom: '1px solid #1f2937', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>Aperçu Web {previewPort ? `(http://localhost:${previewPort})` : ''}</span>
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
            {previewPort && (
              <>
                <button onClick={handleReload} style={{ background: '#374151', color: '#fff', border: 'none', padding: '2px 8px', borderRadius: '4px', cursor: 'pointer', fontSize: '11px' }}>Recharger</button>
                <button onClick={() => setPreviewPort(null)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}>Fermer</button>
              </>
            )}
          </div>
        </div>
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', overflow: 'hidden' }}>
          {previewPort ? (
            <div style={{
              position: 'relative',
              width: device !== 'none' ? frameW : '100%',
              height: device !== 'none' ? frameH : '100%',
              background: device !== 'none' ? '#111827' : 'transparent',
              borderRadius: device === 'iphone' || device === 'android' ? '24px' : device === 'tablet' ? '12px' : 0,
              border: device !== 'none' ? '8px solid #0f1219' : 'none',
              boxSizing: 'border-box',
              overflow: 'hidden',
              transform: `rotate(${rotation}deg) scale(${zoom / 100})`,
              transformOrigin: 'center',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <iframe
                ref={iframeRef}
                src={previewPort ? `/api/proxy?url=http://localhost:${previewPort}/` : ''}
                style={{
                  width: device !== 'none' ? '100%' : '100%',
                  height: device !== 'none' ? '100%' : '100%',
                  border: 'none',
                  background: '#fff',
                  display: 'block',
                }}
                sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
                referrerPolicy="no-referrer"
              />
            </div>
          ) : (
            <div style={{ color: '#9ca3af', textAlign: 'center' }}>Sélectionnez un processus avec un port pour l'aperçu web en direct.</div>
          )}
        </div>
      </div>
    </div>
  );
}
