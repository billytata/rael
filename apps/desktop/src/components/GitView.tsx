import { useState, useEffect, useCallback } from 'react';
import { useT } from '../i18n';
import { apiFetch } from "../utils/api";

interface GitFile {
  status: string;
  file: string;
}

interface GitCommit {
  hash: string;
  message: string;
}

interface GitViewProps {
  onBackToTerminal?: () => void;
}

export default function GitView({ onBackToTerminal }: GitViewProps) {
  const { t } = useT();
  const [branch, setBranch] = useState('main');
  const [files, setFiles] = useState<GitFile[]>([]);
  const [selectedFiles, setSelectedFiles] = useState<Record<string, boolean>>({});
  const [commits, setCommits] = useState<GitCommit[]>([]);
  const [commitMessage, setCommitMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [diffFile, setDiffFile] = useState<{ path: string; diff: string } | null>(null);

  const loadGitStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch('http://localhost:3001/api/git/status');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur status');
      setBranch(data.branch || 'main');
      setFiles(data.files || []);
      const sel: Record<string, boolean> = {};
      (data.files || []).forEach((f: GitFile) => {
        sel[f.file] = true;
      });
      setSelectedFiles(sel);

      const logRes = await apiFetch('http://localhost:3001/api/git/log');
      const logData = await logRes.json();
      setCommits(logData.commits || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur chargement Git');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGitStatus();
  }, [loadGitStatus]);

  const handleAddAndCommit = async () => {
    if (!commitMessage.trim()) return;
    const filesToStage = Object.keys(selectedFiles).filter((k) => selectedFiles[k]);
    try {
      const addRes = await apiFetch('http://localhost:3001/api/git/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ files: filesToStage }),
      });
      if (!addRes.ok) throw new Error('Erreur git add');

      const commitRes = await apiFetch('http://localhost:3001/api/git/commit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: commitMessage }),
      });
      const commitData = await commitRes.json();
      if (!commitRes.ok) throw new Error(commitData.error || 'Erreur git commit');

      setCommitMessage('');
      loadGitStatus();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erreur commit');
    }
  };

  const isOnline = navigator.onLine;

  const handlePush = async () => {
    if (!isOnline) {
      alert('Action impossible hors ligne (nécessite Internet).');
      return;
    }
    try {
      const res = await apiFetch('http://localhost:3001/api/git/push', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur push');
      alert('Push réussi !');
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erreur push');
    }
  };

  const handlePull = async () => {
    if (!isOnline) {
      alert('Action impossible hors ligne (nécessite Internet).');
      return;
    }
    try {
      const res = await apiFetch('http://localhost:3001/api/git/pull', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur pull');
      loadGitStatus();
      alert('Pull réussi !');
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erreur pull');
    }
  };

  const handleViewDiff = async (filePath: string) => {
    try {
      const res = await apiFetch(`http://localhost:3001/api/git/diff?file=${encodeURIComponent(filePath)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur diff');
      setDiffFile({ path: filePath, diff: data.diff || '' });
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erreur diff');
    }
  };

  const handleRestoreFile = async (filePath: string) => {
    if (!window.confirm('Restaurer ce fichier et annuler ses modifications ?')) return;
    try {
      const res = await apiFetch('http://localhost:3001/api/git/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ files: [filePath] }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur restauration');
      loadGitStatus();
      setDiffFile(null);
      alert('Fichier restauré.');
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erreur restauration');
    }
  };

  const closeDiff = () => setDiffFile(null);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: '#0f1219', color: '#e8eaf0', padding: '16px', overflowY: 'auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1px solid #1f2937', paddingBottom: '12px' }}>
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
          <div style={{ fontSize: '16px', fontWeight: 'bold' }}>Branche courante : <span style={{ color: '#10b981' }}>{branch}</span></div>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button onClick={loadGitStatus} style={{ background: '#374151', color: '#fff', border: 'none', padding: '6px 12px', borderRadius: '4px', cursor: 'pointer' }}>Actualiser</button>
          <button onClick={handlePull} title={!isOnline ? 'Nécessite Internet' : ''} style={{ background: '#1f2937', color: isOnline ? '#10b981' : '#6b7280', border: '1px solid ' + (isOnline ? '#10b981' : '#374151'), padding: '6px 12px', borderRadius: '4px', cursor: isOnline ? 'pointer' : 'not-allowed' }}>Pull</button>
          <button onClick={handlePush} title={!isOnline ? 'Nécessite Internet' : ''} style={{ background: isOnline ? '#10b981' : '#374151', color: '#fff', border: 'none', padding: '6px 12px', borderRadius: '4px', cursor: isOnline ? 'pointer' : 'not-allowed' }}>Push</button>
        </div>
      </div>

      {loading && <div style={{ padding: '24px', textAlign: 'center', color: '#9ca3af' }}>Chargement…</div>}
      {error && <div style={{ padding: '24px', textAlign: 'center', color: '#ef4444' }}>{error}</div>}

      {!loading && !error && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', flex: 1 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ fontWeight: 'bold', fontSize: '14px' }}>Fichiers modifiés ({files.length})</div>
            {files.length === 0 ? (
              <div style={{ color: '#9ca3af', padding: '12px', background: '#111827', borderRadius: '4px' }}>Aucun changement</div>
            ) : (
              <div style={{ background: '#111827', borderRadius: '4px', padding: '8px', maxHeight: '200px', overflowY: 'auto' }}>
                {files.map((f) => (
                  <label key={f.file} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '4px 0' }}>
                    <input
                      type="checkbox"
                      checked={!!selectedFiles[f.file]}
                      onChange={(e) => setSelectedFiles({ ...selectedFiles, [f.file]: e.target.checked })}
                    />
                    <span style={{ color: '#f59e0b', fontSize: '12px', fontFamily: 'monospace' }}>{f.status}</span>
                    <span style={{ flex: 1, minWidth: 0 }}>{f.file}</span>
                    <button
                      onClick={(e) => { e.stopPropagation(); handleViewDiff(f.file); }}
                      style={{ background: 'none', border: 'none', color: '#3b82f6', cursor: 'pointer', fontSize: '11px', padding: '2px 6px' }}
                    >
                      Diff
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); handleRestoreFile(f.file); }}
                      style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '11px', padding: '2px 6px' }}
                    >
                      Restaurer
                    </button>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ fontWeight: 'bold', fontSize: '14px' }}>Historique récent</div>
            <div style={{ background: '#111827', borderRadius: '4px', padding: '8px', flex: 1, maxHeight: '350px', overflowY: 'auto', fontFamily: 'monospace', fontSize: '13px' }}>
              {commits.length === 0 ? (
                <div style={{ color: '#9ca3af', textAlign: 'center', padding: '12px' }}>Aucun commit</div>
              ) : (
                commits.map((c) => (
                  <div key={c.hash} style={{ padding: '4px 0', borderBottom: '1px solid #1f2937' }}>
                    <span style={{ color: '#10b981', marginRight: '8px' }}>{c.hash}</span>
                    <span style={{ color: '#e8eaf0' }}>{c.message}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {diffFile && (
        <div style={{ background: '#111827', borderRadius: '4px', padding: '10px', marginTop: '12px', maxHeight: '300px', overflowY: 'auto', fontFamily: 'monospace', fontSize: '12px', border: '1px solid #374151' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontWeight: 'bold' }}>Diff : {diffFile.path}</span>
            <button onClick={closeDiff} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}>Fermer</button>
          </div>
          <pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{diffFile.diff || '(aucune différence)'}</pre>
        </div>
      )}
    </div>
  );
}
