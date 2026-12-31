import { useCallback, useEffect, useRef } from 'react';
import { useT } from '../i18n';

const TABS = [
  { id: 'terminal', icon: '🖥️', key: 'tab.terminal' },
  { id: 'editeur', icon: '📝', key: 'tab.editeur' },
  { id: 'fichiers', icon: '📁', key: 'tab.fichiers' },
  { id: 'git', icon: '🌿', key: 'tab.git' },
  { id: 'conteneurs', icon: '🐳', key: 'tab.conteneurs' },
  { id: 'snapshots', icon: '📸', key: 'tab.snapshots' },
  { id: 'extensions', icon: '🧩', key: 'tab.extensions' },
  { id: 'serveur', icon: '🌐', key: 'tab.serveur' },
  { id: 'paquets', icon: '📦', key: 'tab.paquets' },
];

interface TabBarProps {
  activeTab: string;
  onTabChange: (id: string) => void;
  isWeb?: boolean;
}

export default function TabBar({ activeTab, onTabChange, isWeb = false }: TabBarProps) {
  const { t } = useT();
  const containerRef = useRef<HTMLDivElement>(null);

  const SERVER_TABS = new Set(['terminal', 'git', 'conteneurs', 'serveur', 'paquets']);

  const tabs = TABS.filter((tab) => !(isWeb && SERVER_TABS.has(tab.id)));

  const centerActive = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    const active = container.querySelector<HTMLElement>('.tab.active');
    if (active) {
      active.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, []);

  useEffect(() => {
    centerActive();
  }, [activeTab, t]);

  return (
    <nav className="tabbar" ref={containerRef}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          className={`tab ${activeTab === tab.id ? 'active' : ''}`}
          onClick={() => onTabChange(tab.id)}
          aria-pressed={activeTab === tab.id}
        >
          <span className="tab-icon" aria-hidden="true">
            {tab.icon}
          </span>
          <span className="tab-label">{t(tab.key)}</span>
        </button>
      ))}
    </nav>
  );
}
