import { useState } from 'react';
import { useT } from '../i18n';
import { apiFetch } from "../utils/api";

interface NewProjectModalProps {
  open: boolean;
  onClose: () => void;
  onProjectCreated: (project: { id: string; name: string; path: string }) => void;
}

const MODELS = [
  { id: 'empty', key: 'projects.model.empty', desc: 'Dossier vide avec README.md et rael.json' },
  { id: 'website', key: 'projects.model.website', desc: 'Site web HTML/CSS/JS' },
  { id: 'node', key: 'projects.model.node', desc: 'Node.js (package.json, index.js)' },
  { id: 'express', key: 'projects.model.express', desc: 'API Express' },
  { id: 'python', key: 'projects.model.python', desc: 'Python (main.py, requirements.txt)' },
  { id: 'flask', key: 'projects.model.flask', desc: 'Python Flask' },
  { id: 'bot', key: 'projects.model.bot', desc: 'Bot simple' },
  { id: 'game', key: 'projects.model.game', desc: 'Jeu JavaScript (canvas)' },
  { id: 'expo', key: 'projects.model.expo', desc: 'Expo / React Native (TypeScript)' },
  { id: 'flutter', key: 'projects.model.flutter', desc: 'Flutter (Dart)' },
  { id: 'capacitor', key: 'projects.model.capacitor', desc: 'Capacitor Android web-app' },
  { id: 'pwa', key: 'projects.model.pwa', desc: 'Progressive Web App installable' },
  { id: 'tauri', key: 'projects.model.tauri', desc: 'Bureau (Electron / Tauri)' },
  { id: 'go', key: 'projects.model.go', desc: 'Go (go.mod, main.go)' },
  { id: 'rust', key: 'projects.model.rust', desc: 'Rust (Cargo.toml, main.rs)' },
  { id: 'cpp', key: 'projects.model.cpp', desc: 'C / C++ (CMakeLists.txt)' },
];

export default function NewProjectModal({ open, onClose, onProjectCreated }: NewProjectModalProps) {
  const { t } = useT();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState('');
  const [model, setModel] = useState('empty');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const validateName = (val: string) => {
    return /^[a-zA-Z0-9_\-]+$/.test(val) && !val.includes('..');
  };

  const handleNextStep1 = () => {
    const trimmed = name.trim();
    if (!trimmed || !validateName(trimmed)) {
      setError(t('projects.errorInvalidName'));
      return;
    }
    setError(null);
    setStep(2);
  };

  const handleCreate = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch('http://localhost:3001/api/projects/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), template: model }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erreur création');
      }
      onProjectCreated({ id: data.id, name: data.name, path: data.path });
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.7)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ background: '#111827', color: '#fff', padding: '24px', borderRadius: '8px', width: '500px', border: '1px solid #374151', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontSize: '18px', fontWeight: 'bold' }}>{t('projects.wizardTitle')}</div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#9ca3af', fontSize: '18px', cursor: 'pointer' }}>×</button>
        </div>

        {error && (
          <div style={{ background: '#7f1d1d', color: '#fca5a5', padding: '8px 12px', borderRadius: '4px', fontSize: '13px' }}>
            {error}
          </div>
        )}

        {/* Étape 1 : Nom */}
        {step === 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ fontWeight: 'bold', fontSize: '14px' }}>{t('projects.step1Name')}</div>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="mon-super-projet"
              style={{ background: '#1f2937', border: '1px solid #374151', color: '#fff', padding: '8px 12px', borderRadius: '4px', fontSize: '14px' }}
              autoFocus
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '10px' }}>
              <button onClick={onClose} style={{ background: '#374151', color: '#fff', border: 'none', padding: '6px 16px', borderRadius: '4px', cursor: 'pointer' }}>
                {t('common.cancel')}
              </button>
              <button onClick={handleNextStep1} style={{ background: '#10b981', color: '#fff', border: 'none', padding: '6px 16px', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}>
                {t('common.ok')}
              </button>
            </div>
          </div>
        )}

        {/* Étape 2 : Modèle */}
        {step === 2 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ fontWeight: 'bold', fontSize: '14px' }}>{t('projects.step2Model')}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '250px', overflowY: 'auto' }}>
              {MODELS.map((m) => (
                <label key={m.id} style={{ display: 'flex', alignItems: 'center', gap: '10px', background: model === m.id ? '#1f2937' : '#0f1219', padding: '8px 12px', borderRadius: '4px', cursor: 'pointer', border: model === m.id ? '1px solid #10b981' : '1px solid #374151' }}>
                  <input type="radio" name="model" checked={model === m.id} onChange={() => setModel(m.id)} />
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <span style={{ fontWeight: 'bold' }}>{t(m.key)}</span>
                    <span style={{ fontSize: '11px', color: '#9ca3af' }}>{m.desc}</span>
                  </div>
                </label>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '10px' }}>
              <button onClick={() => setStep(1)} style={{ background: '#374151', color: '#fff', border: 'none', padding: '6px 16px', borderRadius: '4px', cursor: 'pointer' }}>
                Retour
              </button>
              <button onClick={() => setStep(3)} style={{ background: '#10b981', color: '#fff', border: 'none', padding: '6px 16px', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}>
                {t('common.ok')}
              </button>
            </div>
          </div>
        )}

        {/* Étape 3 : Confirmation */}
        {step === 3 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ fontWeight: 'bold', fontSize: '14px' }}>{t('projects.step3Confirm')}</div>
            <div style={{ background: '#1f2937', padding: '12px', borderRadius: '6px', display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '14px' }}>
              <div><b>Nom :</b> {name}</div>
              <div><b>Modèle :</b> {t(MODELS.find(m => m.id === model)?.key || model)}</div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '10px' }}>
              <button onClick={() => setStep(2)} style={{ background: '#374151', color: '#fff', border: 'none', padding: '6px 16px', borderRadius: '4px', cursor: 'pointer' }}>
                Retour
              </button>
              <button onClick={handleCreate} disabled={loading} style={{ background: '#10b981', color: '#fff', border: 'none', padding: '6px 16px', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}>
                {loading ? t('status.loading') : 'Créer le projet'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}