import { useState, useEffect, useRef, useImperativeHandle, forwardRef, useCallback } from 'react';
import TerminalToolbar, { SelectionOverlay, SessionInfo } from './TerminalToolbar';
import TerminalScreen, { type TerminalScreenHandle } from './TerminalScreen';
import VirtualKeyboard from './VirtualKeyboard';
import { copyText, pasteText } from '../utils/clipboard';
import { useT } from '../i18n';

export interface TerminalViewRef {
  insertText: (text: string) => void;
  focus: () => void;
}

interface Session extends SessionInfo {
  bufferText: string;
}

interface TerminalViewProps {
  fontSize?: number;
  onFontSizeChange?: (size: number) => void;
  onTheme?: () => void;
}

const TerminalView = forwardRef<TerminalViewRef, TerminalViewProps>((props, ref) => {
  const { fontSize: propFontSize, onFontSizeChange: propOnFontSizeChange, onTheme: propOnTheme } = props;
  const [sessions, setSessions] = useState<Session[]>([
    { id: '1', name: 'bash', bufferText: '' },
  ]);
  const [activeSessionId, setActiveSessionId] = useState('1');
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [selectionActive, setSelectionActive] = useState(false);
  const [dimensionsText, setDimensionsText] = useState('37×20');
  const [locked, setLocked] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [commandText, setCommandText] = useState('');
  const [scrollMode, setScrollModeState] = useState<boolean>(() => {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem('rael-scroll-mode') === 'true';
  });

  const { t } = useT();
  const screenRefs = useRef<Record<string, TerminalScreenHandle | null>>({});

  const [fontSize, setFontSizeState] = useState<number>(() => {
    if (typeof localStorage === 'undefined') return 14;
    const stored = localStorage.getItem('rael-term-fontsize');
    return stored ? Number(stored) : 14;
  });

  const effectiveFontSize = propFontSize ?? fontSize;

  const handleFontSizeChange = useCallback((size: number) => {
    setFontSizeState(size);
    try {
      localStorage.setItem('rael-term-fontsize', String(size));
    } catch {}
    screenRefs.current[activeSessionId]?.setFontSize(size);
    if (propOnFontSizeChange) propOnFontSizeChange(size);
  }, [activeSessionId, propOnFontSizeChange]);

  const handleScrollModeToggle = useCallback((active: boolean) => {
    setScrollModeState(active);
    try {
      localStorage.setItem('rael-scroll-mode', String(active));
    } catch {}
  }, []);

  const activeSession = sessions.find((s) => s.id === activeSessionId) || sessions[0];

  const focusTerminal = useCallback(() => {
    screenRefs.current[activeSessionId]?.focus();
  }, [activeSessionId]);

  useEffect(() => {
    focusTerminal();
  }, [activeSessionId, focusTerminal]);

  const handleNewSession = () => {
    const newId = String(Date.now());
    const newSession: Session = {
      id: newId,
      name: `bash-${sessions.length + 1}`,
      bufferText: '',
    };
    setSessions((prev) => [...prev, newSession]);
    setActiveSessionId(newId);
  };

  const handleCloseSession = (id: string) => {
    if (sessions.length <= 1) return;
    const remaining = sessions.filter((s) => s.id !== id);
    setSessions(remaining);
    if (activeSessionId === id) {
      setActiveSessionId(remaining[0].id);
    }
  };

  const handleRenameSession = (id: string, newName: string) => {
    setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, name: newName } : s)));
  };

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 2000);
  }, []);

  const handleCopyAll = useCallback(async () => {
    const text = screenRefs.current[activeSessionId]?.getAllLinesText() || '';
    const success = await copyText(text);
    showToast(success ? t('copy.success') : t('copy.error'));
  }, [activeSessionId, showToast, t]);

  const handleCopyLast50 = useCallback(async () => {
    const text = screenRefs.current[activeSessionId]?.getLast50LinesText() || '';
    const success = await copyText(text);
    showToast(success ? t('copy.success') : t('copy.error'));
  }, [activeSessionId, showToast, t]);

  const handleCopySelection = useCallback(async () => {
    const success = await screenRefs.current[activeSessionId]?.copySelection() || false;
    showToast(success ? t('copy.success') : t('copy.noSelection'));
  }, [activeSessionId, showToast, t]);

  const handleCopy = () => {
    setSelectionActive(true);
  };

  const handlePaste = useCallback(async () => {
    try {
      await screenRefs.current[activeSessionId]?.paste();
    } catch (err: any) {
      showToast(err.message || t('paste.error'));
    }
  }, [activeSessionId, showToast, t]);

  const handleSendCommand = useCallback((text: string) => {
    if (!text.trim()) return;
    const finalData = text.endsWith('\r') ? text : (text.endsWith('\n') ? text.slice(0, -1) + '\r' : text + '\r');
    screenRefs.current[activeSessionId]?.sendInput(finalData);
    setCommandText('');
  }, [activeSessionId]);

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendCommand(e.currentTarget.value);
    }
  };

  const handleTheme = () => {
    if (propOnTheme) propOnTheme();
  };

  const handleLock = (isLocked: boolean) => {
    setLocked(isLocked);
  };

  useImperativeHandle(
    ref,
    () => ({
      insertText: (text: string) => {
        setCommandText((prev) => prev + text);
        focusTerminal();
      },
      focus: focusTerminal,
    }),
    [focusTerminal]
  );

  return (
    <div
      className="terminal-view"
      style={{
        pointerEvents: locked ? 'none' : 'auto',
        opacity: locked ? 0.7 : 1,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <TerminalToolbar
        sessions={sessions}
        activeSessionId={activeSessionId}
        onSelectSession={setActiveSessionId}
        onNew={handleNewSession}
        onCloseSession={handleCloseSession}
        onRenameSession={handleRenameSession}
        onToggleKeyboard={() => setKeyboardOpen(!keyboardOpen)}
        onTheme={propOnTheme}
        onCopy={handleCopy}
        onPaste={handlePaste}
        onLock={handleLock}
        selectionActive={selectionActive}
        onSelectionToggle={setSelectionActive}
        dimensionsText={dimensionsText}
        fontSize={effectiveFontSize}
        onFontSizeChange={handleFontSizeChange}
        scrollMode={scrollMode}
        onScrollModeToggle={handleScrollModeToggle}
      />
      <div className="terminal-body" style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        {sessions.map((s) => (
          <div
            key={s.id}
            style={{
              display: s.id === activeSessionId ? 'block' : 'none',
              width: '100%',
              height: '100%',
            }}
          >
            <TerminalScreen
              ref={(el) => {
                screenRefs.current[s.id] = el;
              }}
              sessionId={s.id}
              isActive={s.id === activeSessionId}
              onDimensionsChange={(c, r) => setDimensionsText(`${c}×${r}`)}
              selectionActive={selectionActive}
              onSelectionToggle={setSelectionActive}
              fontSize={effectiveFontSize}
              scrollMode={scrollMode}
              onShowToast={showToast}
            />
          </div>
        ))}
        <SelectionOverlay
          open={selectionActive}
          onClose={() => setSelectionActive(false)}
          onCopyAll={handleCopyAll}
          onCopyLast50={handleCopyLast50}
          onCopySelection={handleCopySelection}
          toastMessage={toastMessage}
          getBufferText={() => screenRefs.current[activeSessionId]?.getAllLinesText() || ''}
        />
      </div>
      {keyboardOpen && (
        <VirtualKeyboard
          visible={keyboardOpen}
          onKeyPress={(text) => {
            screenRefs.current[activeSessionId]?.sendInput(text);
          }}
        />
      )}

      <div className="terminal-input-bar" style={{ touchAction: 'auto' }}>
        <textarea
          className="terminal-textarea"
          value={commandText}
          onChange={(e) => setCommandText(e.target.value)}
          onKeyDown={handleInputKeyDown}
          placeholder={t('terminal.placeholder')}
          rows={1}
          style={{
            width: '100%',
            minHeight: '44px',
            maxHeight: '120px',
            padding: '8px 10px',
            fontFamily: 'inherit',
            fontSize: '14px',
            resize: 'none',
            overflow: 'hidden',
            touchAction: 'auto',
          }}
        />
        <div style={{ display: 'flex', gap: '6px', padding: '4px 8px', justifyContent: 'flex-end', touchAction: 'auto' }}>
          <button
            className="terminal-btn-ctrlc"
            onClick={() => {
              screenRefs.current[activeSessionId]?.sendInput('\x03');
              setCommandText('');
            }}
            title={t('terminal.toolbar.lock')}
            style={{
              background: '#ef4444',
              color: '#fff',
              border: 'none',
              borderRadius: '6px',
              padding: '6px 10px',
              fontSize: '12px',
              cursor: 'pointer',
              fontWeight: 'bold',
              touchAction: 'auto',
            }}
          >
            Ctrl+C
          </button>
          <button
            className="terminal-btn-send"
            onClick={() => handleSendCommand(commandText)}
            disabled={!commandText.trim()}
            style={{
              background: commandText.trim() ? '#10b981' : '#374151',
              color: '#fff',
              border: 'none',
              borderRadius: '6px',
              padding: '6px 12px',
              fontSize: '14px',
              cursor: commandText.trim() ? 'pointer' : 'default',
              fontWeight: 'bold',
              touchAction: 'auto',
            }}
          >
            {t('common.send')}
          </button>
        </div>
      </div>
    </div>
  );
});

export default TerminalView;
