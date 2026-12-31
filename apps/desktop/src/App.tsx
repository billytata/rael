import { useEffect, useRef, useState, useCallback } from 'react';
import { useT } from './i18n';
import TopBar from './components/TopBar';
import TabBar from './components/TabBar';
import TerminalView, { type TerminalViewRef } from './components/TerminalView';
import FilesEditorView from './components/FilesEditorView';
import GitView from './components/GitView';
import PackagesView from './components/PackagesView';
import ServerWebView from './components/ServerWebView';
import ExtensionsView from './components/ExtensionsView';
import ContainersView from './components/ContainersView';
import AIChatPanel from './components/AIChatPanel';
import SnapshotsView from './components/SnapshotsView';
import AuthModal from './components/AuthModal';
import FirstLaunchWizard from './FirstLaunchWizard';
import { snapshotProject, restoreProject } from './offlineSync';
import { usePwaInstall } from './usePwaInstall';
import { shell } from './shell';
import { useDebugBanner } from './debugBanner';
import { apiFetch } from "./utils/api";
import { idbGetProjects, StoredProject } from "./utils/idb";

interface Project {
  id: string;
  name: string;
  path: string;
}

type RaelConfig = {
  lang: 'fr' | 'en';
  workDir: string;
  aiProvider: 'online' | 'local' | 'both' | 'none';
  firstLaunchDone: boolean;
  lastProject: { id: string; name: string; path: string } | null;
};

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia(query).matches;
  });
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

export default function App() {
  const { lang, t } = useT();
  const isWeb = typeof window !== 'undefined' && window.location.protocol !== 'file:';
  const [currentUser, setCurrentUser] = useState<{ id: number; email: string } | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [activeTab, setActiveTab] = useState(isWeb ? 'editeur' : 'terminal');
  const [online, setOnline] = useState<number | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const { available: installAvailable, installed: pwaInstalled, install: installPwa } = usePwaInstall();
  const terminalRef = useRef<TerminalViewRef>(null);

  const [theme, setThemeState] = useState<'dark' | 'light'>(() => {
    if (typeof localStorage === 'undefined') return 'dark';
    const stored = localStorage.getItem('rael-theme');
    return stored === 'light' ? 'light' : 'dark';
  });
  const [fontSize, setFontSizeState] = useState<number>(() => {
    if (typeof localStorage === 'undefined') return 14;
    const stored = localStorage.getItem('rael-term-fontsize');
    return stored ? Number(stored) : 14;
  });

  const setTheme = useCallback((next: 'dark' | 'light') => {
    setThemeState(next);
    try {
      localStorage.setItem('rael-theme', next);
      document.documentElement.dataset.theme = next;
    } catch {}
  }, []);

  const setFontSize = useCallback((size: number) => {
    setFontSizeState(size);
    try {
      localStorage.setItem('rael-term-fontsize', String(size));
    } catch {}
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const [projects, setProjects] = useState<Project[]>([]);
  const [webProjects, setWebProjects] = useState<Project[]>([]);
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [installingRequired, setInstallingRequired] = useState(false);
  const [config, setConfig] = useState<RaelConfig | null>(() => {
    try {
      const raw = localStorage.getItem('rael-config');
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<RaelConfig>;
        return {
          lang: parsed.lang === 'en' ? 'en' : 'fr',
          workDir: parsed.workDir || '',
          aiProvider: parsed.aiProvider || 'both',
          firstLaunchDone: !!parsed.firstLaunchDone,
          lastProject: parsed.lastProject || null,
        };
      }
    } catch {}
    if (isWeb) {
      return {
        lang: 'fr',
        workDir: '',
        aiProvider: 'none',
        firstLaunchDone: true,
        lastProject: null,
      };
    }
    return null;
  });
  const [firstLaunch, setFirstLaunch] = useState(() => !(config as RaelConfig | null)?.firstLaunchDone);
  const debugBanner = useDebugBanner();
  const isWide = useMediaQuery('(min-width: 900px)');

  const persistLastProject = useCallback((proj: Project | null) => {
    if (!config) return;
    const next = { ...config, lastProject: proj ? { id: proj.id, name: proj.name, path: proj.path } : null };
    setConfig(next);
    try {
      localStorage.setItem('rael-config', JSON.stringify(next));
    } catch {}
  }, [config]);

  useEffect(() => {
    if (config && activeProject) {
      persistLastProject(activeProject);
    }
  }, [activeProject, config, persistLastProject]);

  const handleWizardFinish = useCallback((finished: RaelConfig) => {
    setConfig(finished);
    setFirstLaunch(false);
  }, []);

  useEffect(() => {
    const projectId = activeProject?.id;
    if (!projectId) return;
    const onOffline = () => { void snapshotProject(projectId); };
    const onOnline = () => { void restoreProject(projectId); };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [activeProject?.id]);


  useEffect(() => {
    const handleUnauthorized = () => setCurrentUser(null);
    window.addEventListener('rael:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('rael:unauthorized', handleUnauthorized);
  }, []);

  useEffect(() => {
    if (!isWeb) {
      apiFetch('http://localhost:3001/api/auth/me', { credentials: 'include' })
        .then((res) => {
          if (res.ok) return res.json();
          throw new Error('Not auth');
        })
        .then((data) => {
          if (data.user) setCurrentUser(data.user);
        })
        .catch(() => {})
        .finally(() => setAuthChecking(false));
    } else {
      setAuthChecking(false);
    }
  }, []);

  useEffect(() => {
    if (!isWeb) return;
    idbGetProjects()
      .then((stored) => {
        const mapped: Project[] = stored.map((p) => ({ id: p.id, name: p.name, path: p.id }));
        setWebProjects(mapped);
        if (mapped.length > 0 && !activeProject) {
          setActiveProject(mapped[0]);
        }
      })
      .catch(() => setWebProjects([]));
  }, [isWeb, activeProject]);

  const loadProjects = useCallback(async () => {
    if (!currentUser && !isWeb) return;
    if (isWeb) {
      setProjects(webProjects);
      if (webProjects.length > 0 && !activeProject) {
        setActiveProject(webProjects[0]);
      }
      return;
    }
    try {
      const res = await apiFetch('http://localhost:3001/api/projects', { credentials: 'include' });
      const data = await res.json();
      if (res.ok && Array.isArray(data.projects)) {
        setProjects(data.projects);
        if (data.projects.length > 0 && !activeProject) {
          setActiveProject(data.projects[0]);
        }
      }
    } catch {}
  }, [activeProject, currentUser, isWeb, webProjects]);

  useEffect(() => {
    if (!isWeb && currentUser) {
      loadProjects();
    }
  }, [loadProjects, currentUser, isWeb]);

  useEffect(() => {
    if (!currentUser && !isWeb) return;
    if (isWeb) return;
    const unsub = shell.onMessage((msg) => {
      if (msg.type === 'presence') setOnline(msg.count);
    });
    shell.connect('1');
    return unsub;
  }, [currentUser, isWeb]);

  const handleLogout = async () => {
    try {
      await apiFetch('http://localhost:3001/api/auth/logout', { method: 'POST', credentials: 'include' });
      setCurrentUser(null);
    } catch {}
  };

  const handleProjectCreated = (newProj: Project) => {
    setProjects((prev) => [...prev, newProj]);
    setActiveProject(newProj);
    setActiveTab('fichiers');
  };

  const handleProjectDeleted = (projId: string) => {
    setProjects((prev) => {
      const filtered = prev.filter((p) => p.id !== projId);
      if (activeProject?.id === projId) {
        setActiveProject(filtered.length > 0 ? filtered[0] : null);
      }
      return filtered;
    });
  };

  const handleProjectRenamed = (projId: string, newName: string) => {
    setProjects((prev) =>
      prev.map((p) => (p.id === projId ? { ...p, id: newName, name: newName, path: p.path.replace(projId, newName) } : p))
    );
    if (activeProject?.id === projId) {
      setActiveProject({ id: newName, name: newName, path: activeProject.path.replace(projId, newName) });
    }
  };

  const handleTabChange = (tab: string) => {
    setActiveTab(tab);
    if (tab === 'terminal') {
      requestAnimationFrame(() => terminalRef.current?.focus());
    }
  };

  const handleInstallRequired = async (projectId: string) => {
    setInstallingRequired(true);
    try {
      const res = await apiFetch(`http://localhost:3001/api/projects/${projectId}/apply-env`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      alert('Langages et environnements requis installés avec succès.');
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erreur installation');
    } finally {
      setInstallingRequired(false);
    }
  };

  if (authChecking) {
    return <div style={{ background: '#0f1219', color: '#fff', height: '100dvh', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>Chargement...</div>;
  }

  if (firstLaunch) {
    return <FirstLaunchWizard onFinish={handleWizardFinish} />;
  }

  if (!currentUser && !isWeb) {
    return <AuthModal onSuccess={(user) => setCurrentUser(user)} />;
  }

  return (
    <div className="app" style={{ pointerEvents: 'auto', touchAction: 'auto' }}>
      {!isWeb && debugBanner}
      <TopBar
        online={online}
        installAvailable={installAvailable && !pwaInstalled}
        onInstall={installPwa}
        onIA={() => setAiOpen(true)}
        onTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        theme={theme}
        setTheme={setTheme}
        fontSize={fontSize}
        setFontSize={setFontSize}
        activeProject={activeProject}
        projects={isWeb ? webProjects : projects}
        onSelectProject={setActiveProject}
        onProjectCreated={handleProjectCreated}
        onProjectDeleted={handleProjectDeleted}
        onProjectRenamed={handleProjectRenamed}
        onLogout={handleLogout}
        currentUser={currentUser}
        isWeb={isWeb}
      />
      <main className="main" style={{ pointerEvents: 'auto', touchAction: 'auto' }}>
        {isWide && (activeTab === 'terminal' || activeTab === 'fichiers' || activeTab === 'editeur') ? (
          <div className="split-view">
            <div className="split-pane split-left">
              <FilesEditorView
                activeProject={activeProject}
                onProjectSelect={setActiveProject}
                onProjectCreated={handleProjectCreated}
                onInstallRequired={handleInstallRequired}
                installingRequired={installingRequired}
                isWeb={isWeb}
              />
            </div>
            <div className="split-pane split-right">
              <TerminalView ref={terminalRef} fontSize={fontSize} onFontSizeChange={setFontSize} onTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />
            </div>
          </div>
        ) : (
          <>
            {activeTab === 'terminal' ? (
              <TerminalView ref={terminalRef} fontSize={fontSize} onFontSizeChange={setFontSize} onTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />
            ) : activeTab === 'fichiers' || activeTab === 'editeur' ? (
              <FilesEditorView
                activeProject={activeProject}
                onProjectSelect={setActiveProject}
                onProjectCreated={handleProjectCreated}
                onInstallRequired={handleInstallRequired}
                installingRequired={installingRequired}
                isWeb={isWeb}
              />
            ) : activeTab === 'git' ? (
              <GitView />
            ) : activeTab === 'paquets' ? (
              <PackagesView />
            ) : activeTab === 'serveur' ? (
              <ServerWebView />
            ) : activeTab === 'extensions' ? (
              <ExtensionsView />
            ) : activeTab === 'conteneurs' ? (
              <ContainersView />
            ) : activeTab === 'snapshots' ? (
              <SnapshotsView activeProject={activeProject} />
            ) : (
              <div className="placeholder"><p>{t(`tab.${activeTab}`)}</p></div>
            )}
          </>
        )}
      </main>
      <TabBar activeTab={activeTab} onTabChange={handleTabChange} isWeb={isWeb} />
      <AIChatPanel
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        lang={lang}
        onInsert={(code) => terminalRef.current?.insertText(code)}
      />
    </div>
  );
}
