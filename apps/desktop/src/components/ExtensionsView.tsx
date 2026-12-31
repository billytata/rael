import { useState, useEffect, useCallback, useRef } from 'react';
import { useT } from '../i18n';
import { apiFetch } from "../utils/api";

interface ExtensionItem {
  id: string;
  namespace: string;
  nom: string;
  description: string;
  version: string;
  téléchargements: number;
  note: number;
  icône: string;
  urlTéléchargement: string;
  catégories: string[];
  status?: string;
  readme?: string;
}

interface ExtensionsViewProps {
  onBackToTerminal?: () => void;
}

export default function ExtensionsView({ onBackToTerminal }: ExtensionsViewProps) {
  const { t } = useT();
  const [tab, setTab] = useState<'installed' | 'store'>('installed');
  const [installedList, setInstalledList] = useState<ExtensionItem[]>([]);
  const [storeList, setStoreList] = useState<ExtensionItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [sortBy, setSortBy] = useState('downloads');
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [offlineBanner, setOfflineBanner] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState<ExtensionItem | null>(null);

  const observerRef = useRef<HTMLDivElement | null>(null);

  // Anti-rebond 300ms sur la recherche
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery);
      setOffset(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const loadInstalled = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('http://localhost:3001/api/extensions');
      const data = await res.json();
      if (res.ok && Array.isArray(data.extensions)) {
        setInstalledList(
          data.extensions.map((e: any) => ({
            id: e.id,
            namespace: e.auteur || 'RAEL',
            nom: e.nom,
            description: e.description,
            version: e.version,
            téléchargements: e.telechargements || 0,
            note: 5.0,
            icône: '',
            urlTéléchargement: '',
            catégories: [e.catégorie || 'Autres'],
            status: e.status,
          }))
        );
      }
    } catch {}
    setLoading(false);
  }, []);

  const loadStore = useCallback(async (reset: boolean = false) => {
    setLoading(true);
    const currentOffset = reset ? 0 : offset;
    try {
      const catParam = selectedCategory !== 'all' ? `&category=${encodeURIComponent(selectedCategory)}` : '';
      const res = await apiFetch(`http://localhost:3001/api/store/search?query=${encodeURIComponent(debouncedQuery)}&sortBy=${sortBy}&offset=${currentOffset}&size=20${catParam}`);
      const data = await res.json();
      if (res.ok) {
        if (data.offlineBanner) setOfflineBanner(true);
        else setOfflineBanner(false);

        const results = data.results || [];
        if (reset || currentOffset === 0) {
          setStoreList(results);
        } else {
          setStoreList((prev) => [...prev, ...results]);
        }
        if (results.length < 20) {
          setHasMore(false);
        } else {
          setHasMore(true);
        }
      }
    } catch {
      setOfflineBanner(true);
    }
    setLoading(false);
  }, [debouncedQuery, selectedCategory, sortBy, offset]);

  useEffect(() => {
    if (tab === 'installed') {
      loadInstalled();
    } else {
      loadStore(true);
    }
  }, [tab, debouncedQuery, selectedCategory, sortBy, loadInstalled, loadStore]);

  // Défilement infini Intersection Observer
  useEffect(() => {
    if (tab !== 'store') return;
    const el = observerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && !loading && hasMore) {
        setOffset((prev) => prev + 20);
      }
    }, { threshold: 0.1 });

    observer.observe(el);
    return () => observer.disconnect();
  }, [tab, loading, hasMore]);

  useEffect(() => {
    if (offset > 0 && tab === 'store') {
      loadStore(false);
    }
  }, [offset, tab, loadStore]);

  const handleInstall = async (ext: ExtensionItem) => {
    try {
      const res = await apiFetch('http://localhost:3001/api/extensions/marketplace/install', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ extension: { id: ext.id, nom: ext.nom, version: ext.version, auteur: ext.namespace, description: ext.description, catégorie: ext.catégories[0] || 'Autres', sourceUrl: ext.urlTéléchargement } }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      alert(`Extension ${ext.nom} installée avec succès !`);
      setTab('installed');
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erreur installation');
    }
  };

  const handleUninstall = async (id: string) => {
    if (!window.confirm('Voulez-vous désinstaller cette extension ?')) return;
    try {
      await apiFetch(`http://localhost:3001/api/extensions/${encodeURIComponent(id)}/uninstall`, { method: 'POST' });
      loadInstalled();
    } catch {}
  };

  const fetchDetail = async (namespace: string, name: string) => {
    try {
      const res = await apiFetch(`http://localhost:3001/api/store/extension/${encodeURIComponent(namespace)}/${encodeURIComponent(name)}`);
      const data = await res.json();
      if (res.ok) {
        setSelectedDetail(data);
      }
    } catch {}
  };

  const categories = [
    { id: 'all', label: t('store.category.all') },
    { id: 'themes', label: t('store.category.themes') },
    { id: 'languages', label: t('store.category.languages') },
    { id: 'formatters', label: t('store.category.formatters') },
    { id: 'linters', label: t('store.category.linters') },
    { id: 'snippets', label: t('store.category.snippets') },
    { id: 'debuggers', label: t('store.category.debuggers') },
    { id: 'others', label: t('store.category.others') },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: '#0f1219', color: '#e8eaf0', padding: '16px', gap: '16px', overflowY: 'auto' }}>
      {offlineBanner && (
        <div style={{ background: '#7f1d1d', color: '#fca5a5', padding: '8px 12px', borderRadius: '4px', fontSize: '13px', fontWeight: 'bold', textAlign: 'center' }}>
          ⚠️ {t('store.offlineBanner')}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #1f2937', paddingBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
          {onBackToTerminal && (
            <button
              onClick={onBackToTerminal}
              style={{ background: '#374151', color: '#fff', border: 'none', padding: '6px 10px', borderRadius: '4px', fontSize: '12px', cursor: 'pointer' }}
            >
              ←
            </button>
          )}
          <button
            onClick={() => setTab('installed')}
            style={{
              background: tab === 'installed' ? '#10b981' : 'transparent',
              color: '#fff',
              border: 'none',
              padding: '6px 14px',
              borderRadius: '4px',
              cursor: 'pointer',
              fontWeight: 'bold',
            }}
          >
            {t('store.tab.installed')} ({installedList.length})
          </button>
          <button
            onClick={() => setTab('store')}
            style={{
              background: tab === 'store' ? '#10b981' : 'transparent',
              color: '#fff',
              border: 'none',
              padding: '6px 14px',
              borderRadius: '4px',
              cursor: 'pointer',
              fontWeight: 'bold',
            }}
          >
            {t('store.tab.browse')}
          </button>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          {tab === 'store' && (
            <>
              <select
                value={selectedCategory}
                onChange={(e) => { setSelectedCategory(e.target.value); setOffset(0); }}
                style={{ background: '#111827', color: '#fff', border: '1px solid #374151', padding: '6px 8px', borderRadius: '4px', fontSize: '12px' }}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
              <select
                value={sortBy}
                onChange={(e) => { setSortBy(e.target.value); setOffset(0); }}
                style={{ background: '#111827', color: '#fff', border: '1px solid #374151', padding: '6px 8px', borderRadius: '4px', fontSize: '12px' }}
              >
                <option value="downloads">{t('store.sort.downloads')}</option>
                <option value="rating">{t('store.sort.rating')}</option>
                <option value="recent">{t('store.sort.recent')}</option>
              </select>
            </>
          )}
          <input
            type="text"
            placeholder={t('store.searchPlaceholder')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ width: '220px', background: '#111827', border: '1px solid #374151', color: '#fff', padding: '6px 12px', borderRadius: '4px', fontSize: '13px' }}
          />
        </div>
      </div>

      {tab === 'installed' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
          {installedList.map((ext) => (
            <div key={ext.id} style={{ background: '#111827', padding: '16px', borderRadius: '6px', border: '1px solid #1f2937', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '12px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: 'bold' }}>{ext.nom}</span>
                  <span style={{ fontSize: '11px', color: '#9ca3af' }}>v{ext.version}</span>
                </div>
                <div style={{ fontSize: '12px', color: '#9ca3af' }}>{ext.description}</div>
                <div style={{ fontSize: '10px', color: '#10b981' }}>Statut : {ext.status}</div>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  onClick={() => handleUninstall(ext.id)}
                  style={{ background: '#7f1d1d', color: '#fca5a5', border: 'none', padding: '6px 12px', borderRadius: '4px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold' }}
                >
                  {t('store.uninstall')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'store' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '16px' }}>
          {storeList.map((ext) => {
            const parts = ext.id.split('.');
            const ns = parts[0] || ext.namespace || 'unknown';
            const nm = parts.slice(1).join('.') || ext.id;
            return (
              <div key={ext.id} style={{ background: '#111827', padding: '16px', borderRadius: '6px', border: '1px solid #1f2937', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '12px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontWeight: 'bold', fontSize: '14px' }}>{ext.nom}</span>
                    <span style={{ fontSize: '11px', color: '#9ca3af' }}>v{ext.version}</span>
                  </div>
                  <div style={{ fontSize: '11px', color: '#34d399' }}>{ext.namespace} • 📥 {ext.téléchargements} • ⭐ {ext.note.toFixed(1)}</div>
                  <div style={{ fontSize: '12px', color: '#9ca3af' }}>{ext.description}</div>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    onClick={() => handleInstall(ext)}
                    style={{ flex: 1, background: '#10b981', color: '#fff', border: 'none', padding: '6px 12px', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold', fontSize: '12px' }}
                  >
                    {t('store.install')}
                  </button>
                  <button
                    onClick={() => fetchDetail(ns, nm)}
                    style={{ background: '#374151', color: '#fff', border: 'none', padding: '6px 12px', borderRadius: '4px', cursor: 'pointer', fontSize: '12px' }}
                  >
                    {t('store.details')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {loading && <div style={{ textAlign: 'center', color: '#9ca3af', padding: '12px' }}>Chargement…</div>}
      <div ref={observerRef} style={{ height: '20px' }} />

      {selectedDetail && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.8)', zIndex: 9999, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '24px' }}>
          <div style={{ background: '#111827', color: '#fff', padding: '24px', borderRadius: '8px', width: '700px', maxHeight: '85vh', border: '1px solid #374151', display: 'flex', flexDirection: 'column', gap: '16px', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontSize: '18px', fontWeight: 'bold' }}>{selectedDetail.nom} (v{selectedDetail.version})</div>
              <button onClick={() => setSelectedDetail(null)} style={{ background: 'transparent', border: 'none', color: '#fff', fontSize: '18px', cursor: 'pointer' }}>×</button>
            </div>
            <div style={{ fontSize: '13px', color: '#34d399' }}>Éditeur : {selectedDetail.namespace} • 📥 {selectedDetail.téléchargements}</div>
            <div style={{ fontSize: '13px', color: '#9ca3af' }}>{selectedDetail.description}</div>
            {selectedDetail.readme ? (
              <div style={{ background: '#1f2937', padding: '12px', borderRadius: '6px', fontSize: '12px', fontFamily: 'monospace', whiteSpace: 'pre-wrap' }}>
                {selectedDetail.readme}
              </div>
            ) : (
              <div style={{ color: '#9ca3af', fontStyle: 'italic' }}>Aucun README disponible.</div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button
                onClick={() => { handleInstall(selectedDetail); setSelectedDetail(null); }}
                style={{ background: '#10b981', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}
              >
                {t('store.install')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
