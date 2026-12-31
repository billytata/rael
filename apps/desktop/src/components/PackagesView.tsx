import { useState, useEffect, useCallback, useRef } from 'react';
import { useT } from '../i18n';
import { apiFetch } from "../utils/api";

interface Project {
  id: string;
  name: string;
  path: string;
}

interface DetectedLang {
  id: string;
  name: string;
  version: string;
  marker: string;
}

interface RaelConfig {
  langages: Array<{ id: string; version: string }>;
  paquets?: Record<string, any>;
}

interface PackagesViewProps {
  onBackToTerminal?: () => void;
}

export default function PackagesView({ onBackToTerminal }: PackagesViewProps) {
  const { t } = useT();
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [loadingProjects, setLoadingProjects] = useState(false);

  const [detected, setDetected] = useState<DetectedLang[]>([]);
  const [detecting, setDetecting] = useState(false);

  const [raelConfig, setRaelConfig] = useState<RaelConfig>({ langages: [] });
  const [actionLogs, setActionLogs] = useState<string[]>([]);
  const [actionLoading, setActionLoading] = useState(false);

  // Suppression de la variable inutilisée packageQuery pour éviter les erreurs TypeScript
  const [packageQuery, _setPackageQuery] = useState('');
  const [selectedVersion, setSelectedVersion] = useState('latest');
  const [installScope, setInstallScope] = useState<'project' | 'global'>('project');
  const [installingPackage, setInstallingPackage] = useState(false);
  const [installError, setInstallError] = useState<string | null>(null);

  const catalog = [
    { id: 'express', name: 'Express.js', category: 'Node', defaultVersion: '4.19.2' },
    { id: 'fastapi', name: 'FastAPI', category: 'Python', defaultVersion: '0.110.0' },
    { id: 'lodash', name: 'Lodash', category: 'Node', defaultVersion: '4.17.21' },
    { id: 'requests', name: 'Requests', category: 'Python', defaultVersion: '2.31.0' },
    { id: 'axios', name: 'Axios', category: 'Node', defaultVersion: '1.6.8' },
    { id: 'flask', name: 'Flask', category: 'Python', defaultVersion: '3.0.2' },
  ];

  const loadProjects = useCallback(async () => {
    setLoadingProjects(true);
    try {
      const res = await apiFetch('http://localhost:3001/api/projects');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur projets');
      setProjects(data.projects || []);
      if ((data.projects || []).length > 0 && !activeProject) {
        setActiveProject(data.projects[0]);
      }
    } catch {
      // Erreur ou vide
    } finally {
      setLoadingProjects(false);
    }
  }, [activeProject]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const loadProjectData = useCallback(async (proj: Project) => {
    setDetecting(true);
    try {
      const resDetect = await apiFetch(`http://localhost:3001/api/projects/${proj.id}/detect`);
      const dataDetect = await resDetect.json();
      setDetected(dataDetect.detected || []);
    } catch {
      setDetected([]);
    } finally {
      setDetecting(false);
    }

    try {
      const resCfg = await apiFetch(`http://localhost:3001/api/projects/${proj.id}/rael-json`);
      const dataCfg = await resCfg.json();
      setRaelConfig(dataCfg);
    } catch {
      setRaelConfig({ langages: [] });
    }
  }, []);

  useEffect(() => {
    if (activeProject) {
      loadProjectData(activeProject);
    }
  }, [activeProject, loadProjectData]);

  const handleCreateProject = async () => {
    const name = prompt(t('projects.createPrompt'));
    if (!name || !name.trim()) return;
    try {
      const res = await apiFetch('http://localhost:3001/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      await loadProjects();
      const newProj = projects.find((p) => p.id === data.id) || { id: data.id, name: data.id, path: data.path };
      setActiveProject(newProj);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const handleInstallDetected = async () => {
    if (!activeProject || detected.length === 0) return;
    setActionLoading(true);
    setActionLogs([t('status.loading')]);
    try {
      const newLangs = detected.map((d) => ({ id: d.id, version: d.version }));
      const newConfig = { ...raelConfig, langages: newLangs };
      await apiFetch(`http://localhost:3001/api/projects/${activeProject.id}/rael-json`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newConfig),
      });
      setRaelConfig(newConfig);

      const res = await apiFetch(`http://localhost:3001/api/projects/${activeProject.id}/apply-env`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setActionLogs(data.logs || ['Environnement appliqué avec succès']);
    } catch (err: unknown) {
      setActionLogs([err instanceof Error ? err.message : 'Erreur application']);
    } finally {
      setActionLoading(false);
    }
  };

  const handleInstallAll = async () => {
    if (!activeProject) return;
    setActionLoading(true);
    setActionLogs([t('status.loading')]);
    try {
      const res = await apiFetch(`http://localhost:3001/api/projects/${activeProject.id}/apply-env`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setActionLogs(data.logs || ['Tous les langages et paquets demandés ont été installés']);
    } catch (err: unknown) {
      setActionLogs([err instanceof Error ? err.message : 'Erreur application']);
    } finally {
      setActionLoading(false);
    }
  };

  const handleSaveEnv = async () => {
    if (!activeProject) return;
    const currentLangs = detected.length > 0 ? detected.map((d) => ({ id: d.id, version: d.version })) : [{ id: 'node', version: '20.0.0' }];
    const newConfig = { ...raelConfig, langages: currentLangs };
    try {
      const res = await apiFetch(`http://localhost:3001/api/projects/${activeProject.id}/rael-json`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newConfig),
      });
      if (!res.ok) throw new Error('Erreur écriture');
      setRaelConfig(newConfig);
      alert('Environnement enregistré dans rael.json avec succès.');
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const handleInstallMise = async () => {
    setActionLoading(true);
    setActionLogs(['Installation de mise en cours...']);
    try {
      const res = await apiFetch('http://localhost:3001/api/mise/install', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setActionLogs([data.output || 'Mise installé avec succès.']);
    } catch (err: unknown) {
      setActionLogs([err instanceof Error ? err.message : 'Erreur installation mise']);
    } finally {
      setActionLoading(false);
    }
  };

  const handleInstallPackageCatalog = async (pkgName: string) => {
    if (!navigator.onLine) {
      setInstallError('Action impossible hors ligne (nécessite Internet).');
      return;
    }
    setInstallingPackage(true);
    setInstallError(null);
    try {
      const res = await apiFetch('http://localhost:3001/api/packages/install', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: pkgName,
          version: selectedVersion,
          scope: installScope,
          projectId: activeProject?.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || t('packages.errorArm64'));
      }
      alert(`Paquet ${pkgName} installé avec succès.`);
    } catch (err: unknown) {
      setInstallError(err instanceof Error ? err.message : t('packages.errorArm64'));
    } finally {
      setInstallingPackage(false);
    }
  };

  const [building, setBuilding] = useState(false);
  const [buildLogs, setBuildLogs] = useState<string[]>([]);
  const [buildArtifact, setBuildArtifact] = useState<string | null>(null);
  const buildAbortRef = useRef<AbortController | null>(null);

  const handleBuildProject = async () => {
    if (!activeProject) return;
    setBuilding(true);
    setBuildLogs(['Compilation en cours...']);
    setBuildArtifact(null);
    const controller = new AbortController();
    buildAbortRef.current = controller;

    try {
      const res = await apiFetch(`http://localhost:3001/api/projects/${activeProject.id}/build`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: 'default' }),
        signal: controller.signal,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur de compilation');
      setBuildLogs((prev) => [...prev, data.logs || 'Compilation terminée avec succès.']);
      setBuildArtifact(data.artifact);
    } catch (err: any) {
      if (err.name === 'AbortError') {
        setBuildLogs((prev) => [...prev, 'Compilation annulée par l’utilisateur.']);
      } else {
        setBuildLogs((prev) => [...prev, 'Erreur : ' + (err.message || 'Échec')]);
      }
    } finally {
      setBuilding(false);
      buildAbortRef.current = null;
    }
  };

  const handleCancelBuild = () => {
    if (buildAbortRef.current) {
      buildAbortRef.current.abort();
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: '#0f1219', color: '#e8eaf0', padding: '16px', overflowY: 'auto', gap: '20px' }}>
      {/* 1. En-tête / Projet Actif */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#111827', padding: '12px 16px', borderRadius: '8px', border: '1px solid #1f2937', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {onBackToTerminal && (
            <button
              onClick={onBackToTerminal}
              style={{ background: '#374151', color: '#fff', border: 'none', padding: '4px 8px', borderRadius: '4px', fontSize: '12px', cursor: 'pointer' }}
              title={t('common.backToTerminal')}
            >
              ←
            </button>
          )}
          <span style={{ fontWeight: 'bold', color: '#10b981' }}>{t('projects.title')}:</span>
          <select
            value={activeProject?.id || ''}
            onChange={(e) => {
              const p = projects.find((item) => item.id === e.target.value);
              if (p) setActiveProject(p);
            }}
            style={{ background: '#1f2937', color: '#fff', border: '1px solid #374151', padding: '6px 12px', borderRadius: '4px' }}
          >
            {loadingProjects && <option>{t('status.loading')}</option>}
            {!loadingProjects && projects.length === 0 && <option>{t('status.empty')}</option>}
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.path})
              </option>
            ))}
          </select>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button onClick={handleCreateProject} style={{ background: '#374151', color: '#fff', border: 'none', padding: '6px 12px', borderRadius: '4px', cursor: 'pointer' }}>
            {t('projects.create')}
          </button>
          <button onClick={handleInstallMise} style={{ background: '#2563eb', color: '#fff', border: 'none', padding: '6px 12px', borderRadius: '4px', cursor: 'pointer' }}>
            {t('projects.miseInstall')}
          </button>
        </div>
      </div>

      {/* 2. Détection de langages */}
      <div style={{ background: '#111827', padding: '16px', borderRadius: '8px', border: '1px solid #1f2937', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontWeight: 'bold', fontSize: '15px' }}>{t('projects.detected')}</div>
          <button onClick={() => activeProject && loadProjectData(activeProject)} style={{ background: '#374151', color: '#fff', border: 'none', padding: '4px 10px', borderRadius: '4px', cursor: 'pointer', fontSize: '12px' }}>
            Rafraîchir
          </button>
        </div>

        {detecting && <div style={{ color: '#9ca3af', fontSize: '13px' }}>{t('status.loading')}</div>}
        {!detecting && detected.length === 0 && <div style={{ color: '#9ca3af', fontSize: '13px' }}>{t('status.empty')}</div>}
        {!detecting && detected.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
            {detected.map((d) => (
              <div key={d.id} style={{ background: '#1f2937', padding: '8px 12px', borderRadius: '6px', border: '1px solid #374151', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ fontWeight: 'bold', color: '#10b981' }}>{d.name} ({d.version})</span>
                <span style={{ fontSize: '11px', color: '#9ca3af' }}>Marqueur : {d.marker}</span>
              </div>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', gap: '10px', marginTop: '8px' }}>
          <button onClick={handleInstallDetected} disabled={detected.length === 0 || actionLoading} style={{ background: '#10b981', color: '#fff', border: 'none', padding: '6px 14px', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}>
            {t('projects.installDetected')}
          </button>
          <button onClick={handleInstallAll} disabled={actionLoading} style={{ background: '#059669', color: '#fff', border: 'none', padding: '6px 14px', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}>
            {t('projects.installAll')}
          </button>
          <button onClick={handleSaveEnv} style={{ background: '#4b5563', color: '#fff', border: 'none', padding: '6px 14px', borderRadius: '4px', cursor: 'pointer' }}>
            {t('projects.saveEnv')}
          </button>
        </div>

        {/* Fichier rael.json et config */}
        <div style={{ fontSize: '12px', color: '#9ca3af', marginTop: '4px' }}>
          Langages configurés dans rael.json : {JSON.stringify(raelConfig.langages || [])}
        </div>
      </div>

      {/* Journal d'actions / installation */}
      {(actionLoading || actionLogs.length > 0) && (
        <div style={{ background: '#111827', padding: '12px', borderRadius: '8px', border: '1px solid #1f2937', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ fontWeight: 'bold', fontSize: '13px' }}>{t('packages.logs')}</div>
          <pre style={{ background: '#0f1219', padding: '8px', borderRadius: '4px', maxHeight: '120px', overflowY: 'auto', fontSize: '12px', fontFamily: 'monospace', margin: 0, color: '#34d399' }}>
            {actionLogs.join('\n')}
          </pre>
        </div>
      )}

      {/* 6. Catalogue & Téléchargement / Installation de paquets */}
      {/* 3. Section Compiler / Build */}
      <div style={{ background: '#111827', padding: '16px', borderRadius: '8px', border: '1px solid #1f2937', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ fontWeight: 'bold', fontSize: '15px' }}>Compiler / Livrer le projet</div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <button
            onClick={handleBuildProject}
            disabled={!activeProject || building}
            style={{ background: building ? '#374151' : '#2563eb', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '4px', cursor: building ? 'default' : 'pointer', fontWeight: 'bold' }}
          >
            {building ? 'Compilation en cours...' : 'Compiler'}
          </button>
          {building && (
            <button
              onClick={handleCancelBuild}
              style={{ background: '#7f1d1d', color: '#fca5a5', border: 'none', padding: '8px 16px', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}
            >
              Annuler
            </button>
          )}
          {buildArtifact && activeProject && (
            <a
              href={`http://localhost:3001/api/projects/${activeProject.id}/builds/download?file=${encodeURIComponent(buildArtifact)}`}
              target="_blank"
              rel="noreferrer"
              style={{ background: '#10b981', color: '#fff', padding: '8px 16px', borderRadius: '4px', textDecoration: 'none', fontWeight: 'bold', fontSize: '14px' }}
            >
              Télécharger l'artéfact
            </a>
          )}
        </div>

        {buildLogs.length > 0 && (
          <div style={{ background: '#0f1219', padding: '10px', borderRadius: '6px', maxHeight: '150px', overflowY: 'auto', fontFamily: 'monospace', fontSize: '12px', color: '#34d399' }}>
            {buildLogs.map((l, i) => (
              <div key={i}>{l}</div>
            ))}
          </div>
        )}
      </div>

      <div style={{ background: '#111827', padding: '16px', borderRadius: '8px', border: '1px solid #1f2937', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ fontWeight: 'bold', fontSize: '15px' }}>{t('packages.catalog')}</div>

        {installError && (
          <div style={{ background: '#7f1d1d', color: '#fca5a5', padding: '8px 12px', borderRadius: '4px', fontSize: '13px' }}>
            {installError}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '12px' }}>
          {catalog.map((pkg) => (
            <div key={pkg.id} style={{ background: '#1f2937', padding: '12px', borderRadius: '6px', border: '1px solid #374151', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 'bold' }}>{pkg.name}</span>
                <span style={{ fontSize: '11px', background: '#111827', padding: '2px 6px', borderRadius: '4px', color: '#9ca3af' }}>{pkg.category}</span>
              </div>
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center', fontSize: '12px' }}>
                <span>{t('packages.version')}:</span>
                <input
                  type="text"
                  value={selectedVersion}
                  onChange={(e) => setSelectedVersion(e.target.value)}
                  style={{ background: '#111827', border: '1px solid #4b5563', color: '#fff', padding: '2px 6px', borderRadius: '4px', width: '80px' }}
                />
                <select
                  value={installScope}
                  onChange={(e) => setInstallScope(e.target.value as 'project' | 'global')}
                  style={{ background: '#111827', color: '#fff', border: '1px solid #4b5563', padding: '2px 6px', borderRadius: '4px' }}
                >
                  <option value="project">{t('packages.scopeProject')}</option>
                  <option value="global">{t('packages.scopeGlobal')}</option>
                </select>
              </div>
              <button
                onClick={() => handleInstallPackageCatalog(pkg.id)}
                disabled={installingPackage}
                style={{ background: '#10b981', color: '#fff', border: 'none', padding: '6px', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold', marginTop: '4px' }}
              >
                {installingPackage ? t('status.loading') : t('packages.downloadInstall')}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
