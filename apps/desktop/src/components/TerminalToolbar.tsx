import { useState, useRef } from 'react';
import { useT } from '../i18n';

export interface SessionInfo {
  id: string;
  name: string;
  hasRunningCommand?: boolean;
}

interface TerminalToolbarProps {
  sessions: SessionInfo[];
  activeSessionId: string;
  onSelectSession: (id: string) => void;
  onNew: () => void;
  onCloseSession: (id: string) => void;
  onRenameSession: (id: string, newName: string) => void;
  onToggleKeyboard: () => void;
  onTheme?: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onLock: (locked: boolean) => void;
  selectionActive: boolean;
  onSelectionToggle: (active: boolean) => void;
  dimensionsText?: string;
  fontSize: number;
  onFontSizeChange: (size: number) => void;
  scrollMode: boolean;
  onScrollModeToggle: (active: boolean) => void;
}

interface SelectionOverlayProps {
  open: boolean;
  onClose: () => void;
  onCopyAll: () => void;
  onCopyLast50: () => void;
  onCopySelection: () => void;
  toastMessage: string | null;
  getBufferText: () => string;
}

export function SelectionOverlay({ open, onClose, onCopyAll, onCopyLast50, onCopySelection, toastMessage, getBufferText }: SelectionOverlayProps) {
  if (!open) return null;
  const { t } = useT();

  return (
    <div className="selection-overlay" style={{ touchAction: 'auto' }}>
      <div className="selection-toolbar">
        <button className="selection-btn" title={t('selection.copyAll')} onClick={onCopyAll}>
          {t('selection.copyAll')}
        </button>
        <button
          className="selection-btn"
          title={t('selection.copyLast50')}
          onClick={onCopyLast50}
        >
          {t('selection.copyLast50')}
        </button>
        <button className="selection-btn" title={t('selection.copySelection')} onClick={onCopySelection}>
          {t('selection.copySelection')}
        </button>
        <button className="selection-btn selection-close" title={t('selection.close')} onClick={onClose}>
          {t('selection.close')}
        </button>
      </div>
      {toastMessage && (
        <div style={{ background: '#10b981', color: '#fff', padding: '6px 12px', borderRadius: '4px', textAlign: 'center', fontSize: '13px', margin: '4px 8px', fontWeight: 'bold' }}>
          {toastMessage}
        </div>
      )}
      <pre className="selection-buffer" style={{ touchAction: 'auto' }}>
        {getBufferText()}
      </pre>
    </div>
  );
}

export default function TerminalToolbar({
  sessions,
  activeSessionId,
  onSelectSession,
  onNew,
  onCloseSession,
  onRenameSession,
  onToggleKeyboard,
  onTheme,
  onCopy,
  onPaste,
  onLock,
  selectionActive,
  onSelectionToggle,
  dimensionsText = '37×20',
  fontSize,
  onFontSizeChange,
  scrollMode,
  onScrollModeToggle,
}: TerminalToolbarProps) {
  const { t } = useT();
  const [locked, setLocked] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleTouchStart = (s: SessionInfo) => {
    longPressTimer.current = setTimeout(() => {
      setEditingId(s.id);
      setEditName(s.name);
    }, 600);
  };

  const handleTouchEnd = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  const handleMouseDown = (s: SessionInfo) => {
    longPressTimer.current = setTimeout(() => {
      setEditingId(s.id);
      setEditName(s.name);
    }, 600);
  };

  const handleMouseUp = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  const commitRename = (id: string) => {
    if (editName.trim()) {
      onRenameSession(id, editName.trim());
    }
    setEditingId(null);
  };

  return (
    <div className="terminal-toolbar" style={{ display: 'flex', alignItems: 'center', padding: '4px 8px', background: 'var(--bg-surface)', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
      <div className="toolbar-left" style={{ display: 'flex', overflowX: 'auto', flex: 1, gap: '4px', alignItems: 'center' }}>
        {sessions.map((s) => {
          const isActive = s.id === activeSessionId;
          const isEditing = editingId === s.id;

          return (
            <div
              key={s.id}
              className={`toolbar-tab-wrapper ${isActive ? 'active' : ''}`}
              style={{ display: 'flex', alignItems: 'center', background: isActive ? 'var(--bg-active, #1f2937)' : 'transparent', borderRadius: '4px', padding: '0 8px', minWidth: '44px' }}
              onTouchStart={() => handleTouchStart(s)}
              onTouchEnd={handleTouchEnd}
              onMouseDown={() => handleMouseDown(s)}
              onMouseUp={handleMouseUp}
              onContextMenu={(e) => {
                e.preventDefault();
                setEditingId(s.id);
                setEditName(s.name);
              }}
            >
              {isEditing ? (
                <input
                  type="text"
                  value={editName}
                  autoFocus
                  onChange={(e) => setEditName(e.target.value)}
                  onBlur={() => commitRename(s.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitRename(s.id);
                    if (e.key === 'Escape') setEditingId(null);
                  }}
                  style={{ background: 'transparent', border: '1px solid #10b981', color: 'inherit', fontSize: 'inherit', width: '90px' }}
                />
              ) : (
                <button
                  className="toolbar-tab"
                  aria-current={isActive}
                  onClick={() => onSelectSession(s.id)}
                  style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: '4px 2px' }}
                >
                  {s.name}
                </button>
              )}
              {sessions.length > 1 && !isEditing && (
                <button
                  className="toolbar-tab-close"
                  title="Fermer"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseSession(s.id);
                  }}
                  style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', marginLeft: '4px', fontSize: '12px', opacity: 0.7 }}
                >
                  ×
                </button>
              )}
            </div>
          );
        })}
        <button className="toolbar-btn" title={t('terminal.toolbar.new')} onClick={onNew} style={{ flexShrink: 0 }}>
          +
        </button>
      </div>
      <div className="toolbar-right" style={{ display: 'flex', alignItems: 'center', flexShrink: 0, marginLeft: '8px', gap: '4px' }}>
        <button
          className={`toolbar-btn ${scrollMode ? 'active' : ''}`}
          title="Mode défilement"
          onClick={() => onScrollModeToggle(!scrollMode)}
          style={{ fontSize: '14px' }}
        >
          📜
        </button>
        <button
          className="toolbar-btn"
          title="Diminuer police (A−)"
          onClick={() => onFontSizeChange(Math.max(9, fontSize - 1))}
          style={{ fontSize: '12px', fontWeight: 'bold' }}
        >
          A−
        </button>
        <button
          className="toolbar-btn"
          title="Augmenter police (A+)"
          onClick={() => onFontSizeChange(Math.min(24, fontSize + 1))}
          style={{ fontSize: '12px', fontWeight: 'bold' }}
        >
          A+
        </button>
        <button
          className={`toolbar-btn ${locked ? 'active' : ''}`}
          title={t('terminal.toolbar.lock')}
          aria-pressed={locked}
          onClick={() => {
            const next = !locked;
            setLocked(next);
            onLock(next);
          }}
        >
          🔒
        </button>
        <button
          className={`toolbar-btn ${selectionActive ? 'active' : ''}`}
          title={t('terminal.toolbar.selection')}
          aria-pressed={selectionActive}
          onClick={() => onSelectionToggle(!selectionActive)}
        >
          📑
        </button>
        <button className="toolbar-btn" title={t('terminal.toolbar.keyboard')} onClick={onToggleKeyboard}>
          ⌨
        </button>
        <button className="toolbar-btn" title={t('terminal.toolbar.copy')} onClick={onCopy}>
          📋
        </button>
        <button className="toolbar-btn" title={t('terminal.toolbar.paste')} onClick={onPaste}>
          📎
        </button>
        <button className="toolbar-btn" title={t('terminal.toolbar.theme')} onClick={onTheme}>
          🌓
        </button>
        <span
          className="terminal-dimensions-indicator"
          style={{
            fontSize: '11px',
            color: 'var(--text-muted)',
            fontFamily: 'monospace',
            padding: '0 4px',
            userSelect: 'none',
            whiteSpace: 'nowrap',
          }}
        >
          {dimensionsText}
        </span>
      </div>
    </div>
  );
}
