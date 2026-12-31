import { useState, useEffect, useCallback } from 'react';
import CodeMirrorEditor from './CodeMirrorEditor';
import { useT } from '../i18n';
import NewProjectModal from './NewProjectModal';
import { apiFetch } from "../utils/api";
import { idbGetProjects, idbGetProject, idbSaveProject, idbDeleteProject, StoredProject } from "../utils/idb";

interface FileEntry {
  name: string;
  path: string;
  isDirectory: boolean;
}

interface OpenFile {
  path: string;
  name: string;
  content: string;
  originalContent: string;
  loading: boolean;
}

interface FilesEditorViewProps {
  activeProject?: { id: string; name: string; path: string } | null;
  onProjectSelect?: (project: { id: string; name: string; path: string } | null) => void;
  onProjectCreated?: (project: { id: string; name: string; path: string }) => void;
  onInstallRequired?: (projectId: string) => void;
  installingRequired?: boolean;
  onBackToTerminal?: () => void;
  isWeb?: boolean;
}

export default function FilesEditorView({
  activeProject,
  onProjectSelect,
  onProjectCreated,
  onInstallRequired,
  installingRequired = false,
  onBackToTerminal,
  isWeb = false,
}: FilesEditorViewProps) {
  const { t } = useT();
  const [currentPath, setCurrentPath] = useState('/');
  const [entries, setEntries] = useState<FileEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newProjectModalOpen, setNewProjectModalOpen] = useState(false);

  const [missingLangInfo, setMissingLangInfo] = useState<{ extName: string; langId: string } | null>(() => {
    try {
      const ignored = localStorage.getItem('rael-ignored-langs');
      return ignored ? JSON.parse(ignored) : null;
    } catch {
      return null;
    }
  });
  const [ignoredLangs, setIgnoredLangs] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('rael-ignored-langs-list');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [projectMeta, setProjectMeta] = useState<{ langages?: Array<{ id: string; version: string }>; paquets?: any } | null>(null);

  const checkLangExtension = async (filename: string) => {
    const ext = filename.split('.').pop()?.toLowerCase();
    if (!ext) return;
    const langMap: Record<string, { extId: string; extName: string }> = {
      py: { extId: 'rael-python-pack', extName: 'Python Language Pack' },
      ts: { extId: 'rael-typescript-pack', extName: 'TypeScript & JavaScript Language Features' },
      js: { extId: 'rael-typescript-pack', extName: 'TypeScript & JavaScript Language Features' },
      go: { extId: 'rael-go-pack', extName: 'Go Language Support' },
      rs: { extId: 'rael-rust-pack', extName: 'Rust Analyzer Support' },
    };

    const target = langMap[ext];
    if (!target || ignoredLangs.includes(target.extId)) return;

    try {
      const res = await apiFetch('http://localhost:3001/api/extensions');
      const data = await res.json();
      if (res.ok && Array.isArray(data.extensions)) {
        const found = data.extensions.find((e: any) => e.id === target.extId && e.status === 'installée');
        if (!found) {
          setMissingLangInfo({ extName: target.extName, langId: target.extId });
        } else {
          setMissingLangInfo(null);
        }
      }
    } catch {}
  };

  const handleInstallMissingLang = async () => {
    if (!missingLangInfo) return;
    try {
      const res = await apiFetch('http://localhost:3001/api/extensions/marketplace/install', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          extension: {
            id: missingLangInfo.langId,
            nom: missingLangInfo.extName,
            version: '1.0.0',
            auteur: 'RAEL',
            description: 'Pack de langage requis',
            catégorie: 'langage',
          },
        }),
      });
      if (!res.ok) throw new Error('Erreur');
      alert(`Extension ${missingLangInfo.extName} installée avec succès !`);
      setMissingLangInfo(null);
    } catch {
      alert('Erreur lors de l’installation.');
    }
  };

  const handleIgnoreMissingLang = () => {
    if (!missingLangInfo) return;
    const updated = [...ignoredLangs, missingLangInfo.langId];
    setIgnoredLangs(updated);
    try {
      localStorage.setItem('rael-ignored-langs-list', JSON.stringify(updated));
    } catch {}
    setMissingLangInfo(null);
  };

  const [openFiles, setOpenFiles] = useState<OpenFile[]>(() => {
    try {
      const saved = localStorage.getItem('rael-editor-drafts');
      if (saved) {
        return JSON.parse(saved);
      }
    } catch {}
    return [];
  });
  const [webProjects, setWebProjects] = useState<StoredProject[]>([]);
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameInput, setRenameInput] = useState('');
  const [activeFilePath, setActiveFilePath] = useState<string | null>(() => {
    try {
      const savedActive = localStorage.getItem('rael-editor-active');
      return savedActive || null;
    } catch {}
    return null;
  });

  const loadProjectMeta = useCallback(async (projectId: string) => {
    try {
      const res = await apiFetch(`http://localhost:3001/api/projects/${projectId}/rael-json`);
      const data = await res.json();
      if (res.ok) setProjectMeta(data);
    } catch {
      setProjectMeta(null);
    }
  }, []);

  useEffect(() => {
    if (activeProject) {
      setCurrentPath('/' + activeProject.id);
      loadProjectMeta(activeProject.id);
    } else {
      setCurrentPath('/');
      setProjectMeta(null);
    }
  }, [activeProject, loadProjectMeta]);

  useEffect(() => {
    if (!isWeb) return;
    idbGetProjects()
      .then(setWebProjects)
      .catch(() => setWebProjects([]));
  }, [isWeb]);

  useEffect(() => {
    try {
      localStorage.setItem('rael-editor-drafts', JSON.stringify(openFiles.map(f => ({ path: f.path, name: f.name, content: f.content, originalContent: f.originalContent, loading: false }))));
      if (activeFilePath) {
        localStorage.setItem('rael-editor-active', activeFilePath);
      }
    } catch {}
  }, [openFiles, activeFilePath]);

  const loadDirectory = useCallback(async (dirPath: string) => {
    setLoading(true);
    setError(null);
    try {
      if (isWeb) {
        const proj = activeProject ? await idbGetProject(activeProject.id) : null;
        if (!proj) {
          setEntries([]);
          setCurrentPath(dirPath);
          setLoading(false);
          return;
        }
        const files = proj.files;
        const entries: FileEntry[] = [];
        const prefix = dirPath === '/' ? '' : dirPath.slice(1) + '/';
        const seenDirs = new Set<string>();
        for (const [filePath] of Object.entries(files)) {
          if (!filePath.startsWith(prefix)) continue;
          const rest = filePath.slice(prefix.length);
          if (!rest) continue;
          const slashIdx = rest.indexOf('/');
          if (slashIdx >= 0) {
            const dirName = rest.slice(0, slashIdx);
            if (!seenDirs.has(dirName)) {
              seenDirs.add(dirName);
              entries.push({ name: dirName, path: prefix + dirName + '/', isDirectory: true });
            }
          } else {
            entries.push({ name: rest, path: filePath, isDirectory: false });
          }
        }
        entries.sort((a, b) => (b.isDirectory ? 1 : 0) - (a.isDirectory ? 1 : 0) || a.name.localeCompare(b.name));
        setEntries(entries);
        setCurrentPath(dirPath);
      } else {
        const res = await apiFetch(`http://localhost:3001/api/fs/list?path=${encodeURIComponent(dirPath)}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur');
        setEntries(data.entries || []);
        setCurrentPath(dirPath);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement');
    } finally {
      setLoading(false);
    }
  }, [activeProject, isWeb]);

  useEffect(() => {
    loadDirectory(currentPath);
  }, [currentPath, loadDirectory]);

  const openFile = async (filePath: string, fileName: string) => {
    const existing = openFiles.find((f) => f.path === filePath);
    if (existing) {
      setActiveFilePath(filePath);
      return;
    }

    const newFile: OpenFile = {
      path: filePath,
      name: fileName,
      content: '',
      originalContent: '',
      loading: true,
    };
    setOpenFiles((prev) => [...prev, newFile]);
    setActiveFilePath(filePath);

    try {
      if (isWeb) {
        const proj = activeProject ? await idbGetProject(activeProject.id) : null;
        const content = proj?.files[filePath]?.content || '';
        setOpenFiles((prev) =>
          prev.map((f) => (f.path === filePath ? { ...f, content, originalContent: content, loading: false } : f))
        );
      } else {
        const res = await apiFetch(`http://localhost:3001/api/fs/read?path=${encodeURIComponent(filePath)}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur');
        setOpenFiles((prev) =>
          prev.map((f) => (f.path === filePath ? { ...f, content: data.content, originalContent: data.content, loading: false } : f))
        );
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur lecture');
      setOpenFiles((prev) => prev.filter((f) => f.path !== filePath));
    }
  };

  const handleSave = async (filePath: string) => {
    const file = openFiles.find((f) => f.path === filePath);
    if (!file) return;
    try {
      if (isWeb) {
        const proj = activeProject ? await idbGetProject(activeProject.id) : null;
        if (!proj) throw new Error('Projet introuvable');
        const next = { ...proj, files: { ...proj.files, [filePath]: { content: file.content, updatedAt: Date.now() } }, updatedAt: Date.now() };
        await idbSaveProject(next);
      } else {
        const res = await apiFetch('http://localhost:3001/api/fs/write', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: filePath, content: file.content }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur');
      }
      setOpenFiles((prev) =>
        prev.map((f) => (f.path === filePath ? { ...f, originalContent: f.content } : f))
      );
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erreur sauvegarde');
    }
  };

  const handleCreate = async (isDirectory: boolean) => {
    const name = window.prompt(isDirectory ? 'Nom du dossier :' : 'Nom du fichier :');
    if (!name) return;
    const newPath = currentPath === '/' ? `/${name}` : `${currentPath}/${name}`;
    try {
      const res = await apiFetch('http://localhost:3001/api/fs/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: newPath, isDirectory }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      loadDirectory(currentPath);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erreur création');
    }
  };

  const handleDelete = async (filePath: string) => {
    if (!window.confirm('Voulez-vous vraiment supprimer cet élément ?')) return;
    try {
      const res = await apiFetch('http://localhost:3001/api/fs/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: filePath }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      setOpenFiles((prev) => prev.filter((f) => f.path !== filePath));
      if (activeFilePath === filePath) {
        const remaining = openFiles.filter((f) => f.path !== filePath);
        setActiveFilePath(remaining.length > 0 ? remaining[0].path : null);
      }
      loadDirectory(currentPath);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erreur suppression');
    }
  };

  const handleRename = async (filePath: string, currentName: string) => {
    setRenamingPath(filePath);
    setRenameInput(currentName);
  };

  const handleSubmitRename = async () => {
    if (!renamingPath || !renameInput.trim()) {
      setRenamingPath(null);
      return;
    }
    const newName = renameInput.trim();
    const parts = renamingPath.split('/');
    parts.pop();
    const newPath = parts.join('/') + '/' + newName;
    try {
      const res = await apiFetch('http://localhost:3001/api/fs/rename', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ oldPath: renamingPath, newPath }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      setOpenFiles((prev) => prev.map((f) => f.path === renamingPath ? { ...f, path: newPath, name: newName } : f));
      if (activeFilePath === renamingPath) setActiveFilePath(newPath);
      setRenamingPath(null);
      setRenameInput('');
      loadDirectory(currentPath);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erreur renommage');
    }
  };

  const cancelRename = () => {
    setRenamingPath(null);
    setRenameInput('');
  };

  const activeFile = openFiles.find((f) => f.path === activeFilePath);

  const getLanguage = (filename: string) => {
    if (filename.endsWith('.ts') || filename.endsWith('.tsx')) return 'typescript';
    if (filename.endsWith('.js') || filename.endsWith('.jsx')) return 'javascript';
    if (filename.endsWith('.json')) return 'json';
    if (filename.endsWith('.css')) return 'css';
    if (filename.endsWith('.html')) return 'html';
    if (filename.endsWith('.py')) return 'python';
    if (filename.endsWith('.md')) return 'markdown';
    return 'plaintext';
  };

  const rootLimit = activeProject ? `/${activeProject.id}` : '/';

  return (
    <div style={{ display: 'flex', width: '100%', height: '100%', overflow: 'hidden', background: '#0f1219', color: '#e8eaf0' }}>
      {/* Sidebar Fichiers */}
      <div style={{ width: '300px', borderRight: '1px solid #1f2937', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '8px 12px', borderBottom: '1px solid #1f2937', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
            {onBackToTerminal && (
              <button
                onClick={onBackToTerminal}
                style={{ background: '#374151', color: '#fff', border: 'none', padding: '2px 6px', borderRadius: '4px', fontSize: '11px', cursor: 'pointer', flexShrink: 0 }}
                title={t('common.backToTerminal')}
              >
                ←
              </button>
            )}
            <span style={{ fontWeight: 'bold', fontSize: '13px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={currentPath}>{currentPath}</span>
          </div>
          <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
            <button
              onClick={() => setNewProjectModalOpen(true)}
              style={{ background: '#10b981', color: '#fff', border: 'none', padding: '2px 8px', borderRadius: '4px', fontSize: '11px', cursor: 'pointer', fontWeight: 'bold' }}
            >
              {t('projects.newProjectBtn')}
            </button>
            <button onClick={() => {
              const parts = currentPath.split('/').filter(Boolean);
              parts.pop();
              loadDirectory('/' + parts.join('/'));
            }} disabled={currentPath === '/' || currentPath === rootLimit} style={{ background: 'none', border: 'none', color: '#e8eaf0', cursor: 'pointer' }}>⬆</button>
            <button onClick={() => handleCreate(false)} style={{ background: 'none', border: 'none', color: '#10b981', cursor: 'pointer', fontSize: '16px' }} title="Nouveau fichier">+</button>
            <button onClick={() => handleCreate(true)} style={{ background: 'none', border: 'none', color: '#10b981', cursor: 'pointer', fontSize: '16px' }} title="Nouveau dossier">📁</button>
          </div>
        </div>

        {activeProject && (
          <div style={{ padding: '8px 12px', background: '#111827', borderBottom: '1px solid #1f2937', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '12px', color: '#10b981', fontWeight: 'bold' }}>Projet : {activeProject.name}</span>
            <button
              onClick={() => onInstallRequired && onInstallRequired(activeProject.id)}
              disabled={installingRequired}
              style={{ background: '#2563eb', color: '#fff', border: 'none', padding: '4px 8px', borderRadius: '4px', fontSize: '11px', cursor: 'pointer', fontWeight: 'bold' }}
            >
              {installingRequired ? t('status.loading') : t('projects.installRequired')}
            </button>
          </div>
        )}

        {activeProject && projectMeta && (
          <div style={{ padding: '8px 12px', background: '#111827', borderBottom: '1px solid #1f2937', fontSize: '11px', color: '#9ca3af' }}>
            <div style={{ fontWeight: 'bold', color: '#10b981', marginBottom: '4px' }}>Métadonnées (rael.json)</div>
            {projectMeta.langages && projectMeta.langages.length > 0 ? (
              <div>Langages : {projectMeta.langages.map((l) => `${l.id}@${l.version}`).join(', ')}</div>
            ) : (
              <div>Aucun langage configuré</div>
            )}
          </div>
        )}

        <div style={{ flex: 1, overflowY: 'auto', padding: '8px' }}>
          {loading && <div style={{ padding: '12px', color: '#9ca3af', textAlign: 'center' }}>Chargement…</div>}
          {error && <div style={{ padding: '12px', color: '#ef4444', textAlign: 'center' }}>{error}</div>}
          {!loading && !error && entries.length === 0 && (
            <div style={{ padding: '12px', color: '#9ca3af', textAlign: 'center' }}>Dossier vide</div>
          )}
          {!loading && !error &&
            entries.map((entry) => (
                <div
                  key={entry.path}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '6px 8px',
                      cursor: 'pointer',
                      borderRadius: '4px',
                    }}
                  onClick={() => {
                    if (entry.isDirectory) {
                      loadDirectory(entry.path);
                    } else {
                      openFile(entry.path, entry.name);
                      checkLangExtension(entry.name);
                    }
                  }}
                >
                      {renamingPath === entry.path ? (
                        <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                          <input
                            value={renameInput}
                            onChange={(e) => setRenameInput(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') handleSubmitRename(); if (e.key === 'Escape') cancelRename(); }}
                            style={{ background: '#1f2937', border: '1px solid #10b981', color: '#fff', padding: '2px 6px', borderRadius: '4px', fontSize: '12px', width: '120px' }}
                            autoFocus
                          />
                          <button onClick={handleSubmitRename} style={{ background: '#10b981', color: '#fff', border: 'none', padding: '2px 6px', borderRadius: '4px', cursor: 'pointer', fontSize: '11px' }}>OK</button>
                          <button onClick={cancelRename} style={{ background: '#374151', color: '#fff', border: 'none', padding: '2px 6px', borderRadius: '4px', cursor: 'pointer', fontSize: '11px' }}>Annuler</button>
                        </div>
                      ) : (
                        <span>{entry.isDirectory ? '📁 ' : '📄 '} {entry.name}</span>
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(entry.path);
                        }}
                        style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '12px' }}
                      >
                        ×
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRename(entry.path, entry.name);
                        }}
                        style={{ background: 'none', border: 'none', color: '#10b981', cursor: 'pointer', fontSize: '11px', marginLeft: '4px' }}
                        title="Renommer"
                      >
                        ✎
                      </button>
                </div>
            ))}
        </div>
      </div>

      {/* Éditeur Principal */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {openFiles.length > 0 && (
          <div style={{ display: 'flex', background: '#111827', borderBottom: '1px solid #1f2937', overflowX: 'auto' }}>
            {openFiles.map((file) => {
              const isModified = file.content !== file.originalContent;
              const isActive = file.path === activeFilePath;
              return (
                <div
                  key={file.path}
                  onClick={() => setActiveFilePath(file.path)}
                  style={{
                    padding: '8px 16px',
                    background: isActive ? '#0f1219' : 'transparent',
                    borderRight: '1px solid #1f2937',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    cursor: 'pointer',
                    fontSize: '13px',
                    borderTop: isActive ? '2px solid #10b981' : '2px solid transparent',
                  }}
                >
                  <span>{file.name}</span>
                  {isModified && <span style={{ color: '#10b981', fontSize: '10px' }}>●</span>}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      const next = openFiles.filter((f) => f.path !== file.path);
                      setOpenFiles(next);
                      if (activeFilePath === file.path) {
                        setActiveFilePath(next.length > 0 ? next[next.length - 1].path : null);
                      }
                    }}
                    style={{ background: 'none', border: 'none', color: '#9ca3af', cursor: 'pointer' }}
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <div style={{ flex: 1, position: 'relative', display: 'flex', flexDirection: 'column' }}>
          {missingLangInfo && (
            <div style={{ background: '#1e3a8a', color: '#bfdbfe', padding: '8px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px', borderBottom: '1px solid #1d4ed8' }}>
              <span>Installer l'extension <b>{missingLangInfo.extName}</b> pour ce langage ?</span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  onClick={handleInstallMissingLang}
                  style={{ background: '#10b981', color: '#fff', border: 'none', padding: '4px 10px', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}
                >
                  Installer
                </button>
                <button
                  onClick={handleIgnoreMissingLang}
                  style={{ background: '#374151', color: '#fff', border: 'none', padding: '4px 10px', borderRadius: '4px', cursor: 'pointer' }}
                >
                  Ignorer
                </button>
              </div>
            </div>
          )}
          {activeFile ? (
            <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
              <div style={{ padding: '6px 12px', background: '#1f2937', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  onClick={() => handleSave(activeFile.path)}
                  disabled={activeFile.content === activeFile.originalContent}
                  style={{
                    background: activeFile.content === activeFile.originalContent ? '#374151' : '#10b981',
                    color: '#fff',
                    border: 'none',
                    padding: '4px 12px',
                    borderRadius: '4px',
                    cursor: activeFile.content === activeFile.originalContent ? 'default' : 'pointer',
                    fontSize: '12px',
                  }}
                >
                  Enregistrer
                </button>
              </div>
              <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
                <CodeMirrorEditor
                  value={activeFile.content}
                  fileName={activeFile.name}
                  onChange={(newVal) => {
                    setOpenFiles((prev) =>
                      prev.map((f) => (f.path === activeFile.path ? { ...f, content: newVal } : f))
                    );
                  }}
                />
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#9ca3af' }}>
              Aucun fichier ouvert
            </div>
          )}
        </div>
      </div>

      <NewProjectModal
        open={newProjectModalOpen}
        onClose={() => setNewProjectModalOpen(false)}
        onProjectCreated={(proj) => {
          if (onProjectCreated) onProjectCreated(proj);
        }}
      />
    </div>
  );
}
