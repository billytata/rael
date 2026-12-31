import { useState, useEffect, useCallback } from 'react';
import { useT } from '../i18n';
import NewProjectModal from './NewProjectModal';
import { apiFetch } from "../utils/api";

interface Project {
  id: string;
  name: string;
  path: string;
}

interface TopBarProps {
  online?: number | null;
  installAvailable?: boolean;
  onInstall?: () => void;
  onIA?: () => void;
  onTheme?: () => void;
  theme?: 'dark' | 'light';
  setTheme?: (t: 'dark' | 'light') => void;
  fontSize?: number;
  setFontSize?: (size: number) => void;
  activeProject?: Project | null;
  projects?: Project[];
  onSelectProject?: (project: Project) => void;
  onProjectCreated?: (project: Project) => void;
  onProjectDeleted?: (projectId: string) => void;
  onProjectRenamed?: (projectId: string, newName: string) => void;
  onLogout?: () => void;
  currentUser?: { id: number; email: string } | null;
  isWeb?: boolean;
}

export default function TopBar({
  online = null,
  installAvailable = false,
  onInstall,
  onIA,
  onTheme,
  theme = 'dark',
  setTheme,
  fontSize = 14,
  setFontSize,
  activeProject,
  projects = [],
  onSelectProject,
  onProjectCreated,
  onProjectDeleted,
  onProjectRenamed,
  onLogout,
  currentUser,
  isWeb = false,
}: TopBarProps) {
  const { lang, setLang, t } = useT();
  const countLabel = online === 1 ? t('onlineOne') : t('onlineMany');
  const presenceText = online === null ? '...' : online === -1 ? 'hors ligne' : `${online} ${countLabel}`;

  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [offlineModalOpen, setOfflineModalOpen] = useState(false);
  const [helpModalOpen, setHelpModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [pendingQueue, _setPendingQueue] = useState<Array<{ id: string; action: string; timestamp: number }>>([]);
  const [newVersionAvailable, setNewVersionAvailable] = useState(false);
  const [newProjectModalOpen, setNewProjectModalOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Fermer le menu au clic extérieur ou touche Échap
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setOfflineModalOpen(false);
        setNewProjectModalOpen(false);
        setHelpModalOpen(false);
        setSettingsModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleRename = useCallback(async () => {
    if (!activeProject) return;
    const newName = window.prompt(t('projects.createPrompt'), activeProject.name);
    if (!newName || !newName.trim() || !/^[a-zA-Z0-9_\-]+$/.test(newName.trim())) return;
    const trimmed = newName.trim();
    try {
      const res = await apiFetch('http://localhost:3001/api/fs/rename', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ oldPath: '/' + activeProject.id, newPath: '/' + trimmed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (onProjectRenamed) onProjectRenamed(activeProject.id, trimmed);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erreur renommage');
    }
  }, [activeProject, onProjectRenamed, t]);

  const handleDelete = useCallback(async () => {
    if (!activeProject) return;
    if (!window.confirm(t('projects.confirmDelete'))) return;
    try {
      const res = await apiFetch('http://localhost:3001/api/fs/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: '/' + activeProject.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (onProjectDeleted) onProjectDeleted(activeProject.id);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erreur suppression');
    }
  }, [activeProject, onProjectDeleted, t]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const checkServerHealth = async () => {
      if (isWeb) return;
      try {
        const res = await apiFetch('http://localhost:3001/api/health');
        if (res.ok) setIsOnline(true);
        else setIsOnline(false);
      } catch {
        setIsOnline(false);
      }
    };

    const interval = setInterval(checkServerHealth, 10000);

    // Vérifier Service Worker / mise à jour
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready.then((registration) => {
        registration.onupdatefound = () => {
          const installingWorker = registration.installing;
          if (installingWorker) {
            installingWorker.onstatechange = () => {
              if (installingWorker.state === 'installed' && navigator.serviceWorker.controller) {
                setNewVersionAvailable(true);
              }
            };
          }
        };
      });
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(interval);
    };
  }, []);

  return (
    <>
      <header className="topbar">
        <div className="brand" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span>{t('title')}</span>
          {!isWeb && (
            <span className="presence">● {presenceText}</span>
          )}

          {/* Sélecteur de projet actif dans la TopBar */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginLeft: '8px' }}>
            <select
              value={activeProject?.id || ''}
              onChange={(e) => {
                const found = projects.find((p) => p.id === e.target.value);
                if (found && onSelectProject) onSelectProject(found);
              }}
              style={{ background: '#1f2937', color: '#fff', border: '1px solid #374151', padding: '2px 8px', borderRadius: '4px', fontSize: '12px' }}
            >
              {projects.length === 0 && <option value="">Aucun projet</option>}
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <button
              onClick={() => setNewProjectModalOpen(true)}
              style={{ background: '#10b981', color: '#fff', border: 'none', padding: '2px 8px', borderRadius: '4px', fontSize: '12px', cursor: 'pointer', fontWeight: 'bold' }}
              title={t('projects.newProjectBtn')}
            >
              +
            </button>

            {!isWeb && activeProject && (
              <>
                <button
                  onClick={handleRename}
                  style={{ background: '#374151', color: '#fff', border: 'none', padding: '2px 6px', borderRadius: '4px', fontSize: '11px', cursor: 'pointer' }}
                  title={t('projects.rename')}
                >
                  ✎
                </button>
                <button
                  onClick={handleDelete}
                  style={{ background: '#7f1d1d', color: '#fca5a5', border: 'none', padding: '2px 6px', borderRadius: '4px', fontSize: '11px', cursor: 'pointer' }}
                  title={t('projects.delete')}
                >
                  ×
                </button>
              </>
            )}
          </div>

          <div className="lang-switch" style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
            <button className={`lang ${lang === 'fr' ? 'active' : ''}`} onClick={() => setLang('fr')}>
              {t('langFr')}
            </button>
            <button className={`lang ${lang === 'en' ? 'active' : ''}`} onClick={() => setLang('en')}>
              {t('langEn')}
            </button>
          </div>

          <button
            onClick={() => setOfflineModalOpen(true)}
            style={{
              background: isOnline ? '#065f46' : '#991b1b',
              color: '#fff',
              border: 'none',
              padding: '2px 8px',
              borderRadius: '12px',
              fontSize: '11px',
              cursor: 'pointer',
              fontWeight: 'bold',
            }}
          >
            {isOnline ? t('offline.online') : t('offline.offline')}
          </button>
          {newVersionAvailable && (
            <span style={{ fontSize: '11px', background: '#d97706', color: '#fff', padding: '2px 6px', borderRadius: '4px' }}>
              {t('update.available')}
            </span>
          )}
        </div>

        <div className="right">
          <button
            className="ghost"
            title="Recharger l'interface"
            onClick={async () => {
              if ('serviceWorker' in navigator) {
                const registrations = await navigator.serviceWorker.getRegistrations();
                for (const registration of registrations) {
                  await registration.unregister();
                }
              }
              if ('caches' in window) {
                const keys = await caches.keys();
                for (const key of keys) {
                  await caches.delete(key);
                }
              }
              window.location.reload();
            }}
          >
            🔄
          </button>
          <button className="ghost" title={t('help')} onClick={() => setHelpModalOpen(true)}>
            ?
          </button>
          <button className="ghost" title={t('settings')} onClick={() => setSettingsModalOpen(true)}>
            ⚙
          </button>
          <button className="ghost" title="Thème" onClick={() => { if (onTheme) onTheme(); }}>
            🌓
          </button>
          <button className="ia" onClick={onIA}>
            {t('ia')}
          </button>
          {installAvailable && onInstall ? (
            <button className="install" onClick={onInstall}>
              {t('install')}
            </button>
          ) : null}
        </div>
      </header>

      <NewProjectModal
        open={newProjectModalOpen}
        onClose={() => setNewProjectModalOpen(false)}
        onProjectCreated={(proj) => {
          if (onProjectCreated) onProjectCreated(proj);
        }}
      />

      {helpModalOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.7)', zIndex: 9999, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <div style={{ background: '#111827', color: '#fff', padding: '24px', borderRadius: '8px', width: '450px', border: '1px solid #374151', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ fontSize: '18px', fontWeight: 'bold' }}>{t('help')} - RAEL</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px', color: '#d1d5db' }}>
            <div style={{ borderBottom: '1px solid #374151', paddingBottom: '6px' }}>
              <div style={{ fontWeight: 'bold', marginBottom: '4px', color: '#fff' }}>Commandes</div>
              <div>• <b>ls</b> — lister les fichiers</div>
              <div>• <b>cd &lt;dossier&gt;</b> — changer de dossier</div>
              <div>• <b>pwd</b> — afficher le dossier courant</div>
              <div>• <b>clear</b> — vider le terminal</div>
              <div>• <b>date</b> — date et heure</div>
              <div>• <b>echo &lt;texte&gt;</b> — afficher du texte</div>
              <div>• <b>cat &lt;fichier&gt;</b> — lire un fichier</div>
              <div>• <b>mkdir &lt;nom&gt;</b> — créer un dossier</div>
              <div>• <b>git status / git log</b> — état du dépôt</div>
            </div>
            <div style={{ borderBottom: '1px solid #374151', paddingBottom: '6px' }}>
              <div style={{ fontWeight: 'bold', marginBottom: '4px', color: '#fff' }}>Raccourcis clavier</div>
              <div>• <b>Ctrl + C</b> — interrompre la commande en cours</div>
              <div>• <b>Ctrl + L</b> — effacer l'écran</div>
              <div>• <b>Tab</b> — autocomplétion de commande</div>
              <div>• <b>Flèches haut/bas</b> — historique des commandes</div>
              <div>• <b>Échap</b> — fermer un panneau ou une modale</div>
            </div>
            <div>
              <div style={{ fontWeight: 'bold', marginBottom: '4px', color: '#fff' }}>Panneaux</div>
              <div>• <b>?</b> — cette aide (raccourcis et commandes)</div>
              <div>• <b>⚙</b> — réglages (langue, thème, taille de police du terminal)</div>
              <div>• <b>🌓</b> — basculer le thème sombre/clair</div>
            </div>
          </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
              <button
                onClick={() => setHelpModalOpen(false)}
                style={{ background: '#374151', color: '#fff', border: 'none', padding: '6px 16px', borderRadius: '4px', cursor: 'pointer' }}
              >
                {t('common.ok')}
              </button>
            </div>
          </div>
        </div>
      )}

      {settingsModalOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.7)', zIndex: 9999, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <div style={{ background: '#111827', color: '#fff', padding: '24px', borderRadius: '8px', width: '450px', border: '1px solid #374151', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ fontSize: '18px', fontWeight: 'bold' }}>{t('settings')} - RAEL</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '14px', color: '#d1d5db' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>{t('settings.theme')} :</span>
                <div style={{ display: 'flex', gap: '4px' }}>
                  <button
                    className={`lang ${theme === 'dark' ? 'active' : ''}`}
                    onClick={() => { if (setTheme) setTheme('dark'); }}
                  >
                    {t('settings.themeDark')}
                  </button>
                  <button
                    className={`lang ${theme === 'light' ? 'active' : ''}`}
                    onClick={() => { if (setTheme) setTheme('light'); }}
                  >
                    {t('settings.themeLight')}
                  </button>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>{t('settings.fontSize')} :</span>
                <input
                  type="range"
                  min="9"
                  max="24"
                  step="1"
                  value={String(fontSize)}
                  onChange={(e) => { if (setFontSize) setFontSize(Number(e.target.value)); }}
                  style={{ width: '120px', accentColor: '#10b981' }}
                />
                <span style={{ fontSize: '12px', color: '#9ca3af' }}>{fontSize}{t('settings.fontSizePx')}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Langue :</span>
                <div style={{ display: 'flex', gap: '4px' }}>
                  <button className={`lang ${lang === 'fr' ? 'active' : ''}`} onClick={() => setLang('fr')}>FR</button>
                  <button className={`lang ${lang === 'en' ? 'active' : ''}`} onClick={() => setLang('en')}>EN</button>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Compte :</span>
                <span style={{ fontSize: '13px', color: '#34d399' }}>{currentUser?.email || ''}</span>
              </div>
              {!isWeb && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>Session :</span>
                  <button
                    onClick={() => { if (onLogout) onLogout(); }}
                    style={{ background: '#7f1d1d', color: '#fca5a5', border: 'none', padding: '4px 10px', borderRadius: '4px', cursor: 'pointer' }}
                  >
                    {t('auth.logout')}
                  </button>
                </div>
              )}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
              <button
                onClick={() => setSettingsModalOpen(false)}
                style={{ background: '#374151', color: '#fff', border: 'none', padding: '6px 16px', borderRadius: '4px', cursor: 'pointer' }}
              >
                {t('common.ok')}
              </button>
            </div>
          </div>
        </div>
      )}
      {offlineModalOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.7)', zIndex: 9999, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <div style={{ background: '#111827', color: '#fff', padding: '24px', borderRadius: '8px', width: '450px', border: '1px solid #374151', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ fontSize: '18px', fontWeight: 'bold' }}>{t('offline.panelTitle')}</div>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '14px' }}>
              <div style={{ color: '#34d399' }}>✓ {t('offline.available')} : Terminal, Éditeur, Fichiers locaux, Git local, Conteneurs / dossiers isolés, Rael.json, Runtimes locaux</div>
              <div style={{ color: '#f87171' }}>✗ {t('offline.needsInternet')} : Installation de paquets en ligne, IA Gemini, Git push/pull distant</div>
            </div>

            <div style={{ borderTop: '1px solid #374151', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ fontWeight: 'bold' }}>{t('offline.queue')}</div>
              {pendingQueue.length === 0 ? (
                <div style={{ color: '#9ca3af', fontSize: '13px' }}>{t('offline.queueEmpty')}</div>
              ) : (
                pendingQueue.map((item) => (
                  <div key={item.id} style={{ background: '#1f2937', padding: '6px 8px', borderRadius: '4px', fontSize: '12px' }}>
                    {item.action} ({new Date(item.timestamp).toLocaleTimeString()})
                  </div>
                ))
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
              <button
                onClick={() => setOfflineModalOpen(false)}
                style={{ background: '#374151', color: '#fff', border: 'none', padding: '6px 16px', borderRadius: '4px', cursor: 'pointer' }}
              >
                {t('common.ok')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
