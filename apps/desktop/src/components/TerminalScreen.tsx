import { forwardRef, useEffect, useImperativeHandle, useRef, useState, useCallback } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { copyText, pasteText } from '../utils/clipboard';
import { useT } from '../i18n';

export interface TerminalScreenHandle {
  focus: () => void;
  sendInput: (data: string) => void;
  getSelectionText: () => string;
  getLast50LinesText: () => string;
  getAllLinesText: () => string;
  selectAll: () => void;
  clearSelection: () => void;
  copySelection: () => Promise<boolean>;
  paste: () => Promise<void>;
  setFontSize: (size: number) => void;
  getFontSize: () => number;
}

interface TerminalScreenProps {
  sessionId: string;
  onDimensionsChange?: (cols: number, rows: number) => void;
  selectionActive?: boolean;
  onSelectionToggle?: (active: boolean) => void;
  isActive?: boolean;
  fontSize: number;
  scrollMode: boolean;
  onShowToast: (msg: string) => void;
}

export function getAllLinesText(term: Terminal): string {
  const buffer = term.buffer.active;
  const lines: string[] = [];
  let currentLine = '';
  for (let i = 0; i < buffer.length; i++) {
    const line = buffer.getLine(i);
    if (line) {
      const text = line.translateToString(true);
      if (line.isWrapped) {
        currentLine += text;
      } else {
        if (currentLine !== '') {
          lines.push(currentLine);
        }
        currentLine = text;
      }
    }
  }
  if (currentLine !== '') {
    lines.push(currentLine);
  }
  return lines.join('\n');
}

const TerminalScreen = forwardRef<TerminalScreenHandle, TerminalScreenProps>(function TerminalScreen(
  { sessionId, onDimensionsChange, selectionActive, onSelectionToggle, isActive = true, fontSize, scrollMode, onShowToast },
  ref,
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const isActiveRef = useRef(isActive);
  const initialPromptSentRef = useRef(false);
  const sendResizeRef = useRef<(() => void) | null>(null);

  const [showReconnectBtn, setShowReconnectBtn] = useState(false);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimerRef = useRef<any>(null);
  const successStableTimerRef = useRef<any>(null);
  const isVoluntaryCloseRef = useRef(false);

  const [hasSelection, setHasSelection] = useState(false);
  const [wsStatus, setWsStatus] = useState<string>('CONNECTING');
  const [sendClickCount, setSendClickCount] = useState<number>(0);
  const [lastSentMsg, setLastSentMsg] = useState<string>('');
  const [lastReceivedMsg, setLastReceivedMsg] = useState<string>('');
  const [sentSessionId, setSentSessionId] = useState<string>(sessionId);
  const [receivedSessionId, setReceivedSessionId] = useState<string>('');
  const [jsErrors, setJsErrors] = useState<string[]>([]);

  useEffect(() => {
    setSentSessionId(sessionId);
  }, [sessionId]);

  useEffect(() => {
    const handleError = (e: ErrorEvent) => {
      setJsErrors((prev) => [...prev.slice(-4), e.message || String(e)]);
    };
    const handleRejection = (e: PromiseRejectionEvent) => {
      setJsErrors((prev) => [...prev.slice(-4), e.reason?.message || String(e.reason)]);
    };
    window.addEventListener('error', handleError);
    window.addEventListener('unhandledrejection', handleRejection);
    return () => {
      window.removeEventListener('error', handleError);
      window.removeEventListener('unhandledrejection', handleRejection);
    };
  }, []);
  const [floatingPos, setFloatingPos] = useState<{ top: number; left: number } | null>(null);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [scrollbarThumb, setScrollbarThumb] = useState({ top: 0, height: 20 });

  const isDraggingRef = useRef(false);
  const dragStartCoordsRef = useRef<{ col: number; row: number } | null>(null);
  const lastTouchYRef = useRef<number>(0);
  const lastTouchXRef = useRef<number>(0);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());

  useEffect(() => {
    isActiveRef.current = isActive;
  }, [isActive]);

  const updateScrollbar = useCallback(() => {
    const term = termRef.current;
    if (!term || !containerRef.current) return;
    const buffer = term.buffer.active;
    const totalLines = buffer.length;
    const visibleRows = term.rows;
    const viewportY = buffer.viewportY;

    if (totalLines <= visibleRows) {
      setScrollbarThumb({ top: 0, height: containerRef.current.clientHeight });
      setIsAtBottom(true);
      return;
    }

    const containerHeight = containerRef.current.clientHeight;
    const thumbHeight = Math.max(30, (visibleRows / totalLines) * containerHeight);
    const maxScroll = totalLines - visibleRows;
    const scrollRatio = maxScroll > 0 ? viewportY / maxScroll : 1;
    const thumbTop = scrollRatio * (containerHeight - thumbHeight);

    setScrollbarThumb({ top: thumbTop, height: thumbHeight });
    setIsAtBottom(viewportY >= maxScroll - 1);
  }, []);

  const handleManualReconnect = () => {
    setShowReconnectBtn(false);
    reconnectAttemptsRef.current = 0;
    initialPromptSentRef.current = false;
    isVoluntaryCloseRef.current = false;
    termRef.current?.write('\r\n\x1b[32m[Reconnexion manuelle…]\x1b[0m\r\n');
    connectFnRef.current?.();
  };

  const connectFnRef = useRef<(() => void) | null>(null);

  // Le useEffect de connexion ne dépend que de sessionId (pas de fontSize, selectionActive, etc.)
  useEffect(() => {
    isVoluntaryCloseRef.current = false;
    if (!containerRef.current) return;

    // Fermer proprement tout WS existant avant d'en ouvrir un nouveau
    if (wsRef.current) {
      isVoluntaryCloseRef.current = true;
      wsRef.current.close(1000, 'Re-initializing');
      wsRef.current = null;
      isVoluntaryCloseRef.current = false;
    }

    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: 'block',
      fontFamily: 'Cascadia Mono, Fira Code, Courier New, monospace',
      fontSize: fontSize,
      scrollback: 20000,
      theme: {
        background: '#0f1219',
        foreground: '#e8eaf0',
        cursor: '#10b981',
      },
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(containerRef.current);
    termRef.current = term;
    fitAddonRef.current = fitAddon;

    if (isActiveRef.current) {
      try {
        fitAddon.fit();
      } catch {}
    }

    if (onDimensionsChange) {
      onDimensionsChange(term.cols, term.rows);
    }

    term.onSelectionChange(() => {
      const active = term.hasSelection();
      setHasSelection(active);
      if (active) {
        if (onSelectionToggle) onSelectionToggle(true);
        const sel = term.getSelectionPosition();
        if (sel && containerRef.current) {
          const rect = containerRef.current.getBoundingClientRect();
          const cellH = rect.height / term.rows;
          const top = Math.max(10, sel.start.y * cellH - 45);
          setFloatingPos({ top, left: Math.min(rect.width - 250, Math.max(10, sel.start.x * (rect.width / term.cols))) });
        }
      } else {
        setFloatingPos(null);
      }
    });

    term.onScroll(() => {
      updateScrollbar();
    });

    let promptTimeout: any = null;

    const connect = () => {
      if (isVoluntaryCloseRef.current) return;
      if (wsRef.current) {
        try {
          wsRef.current.close(1000, 'Reconnecting');
        } catch {}
        wsRef.current = null;
      }

      const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${wsProtocol}//${window.location.host}/ws?session=${encodeURIComponent(sessionId)}&terminal=1`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      let receivedData = false;

      const sendResize = () => {
        if (ws.readyState !== WebSocket.OPEN) return;
        if (fitAddonRef.current && termRef.current && !termRef.current.hasSelection()) {
          try {
            fitAddonRef.current.fit();
          } catch {}
          ws.send(
            JSON.stringify({
              type: 'resize',
              cols: termRef.current.cols,
              rows: termRef.current.rows,
            })
          );
        }
      };

      sendResizeRef.current = sendResize;

      ws.onopen = () => {
        setWsStatus('OPEN');
        setShowReconnectBtn(false);
        if (successStableTimerRef.current) clearTimeout(successStableTimerRef.current);
        successStableTimerRef.current = setTimeout(() => {
          reconnectAttemptsRef.current = 0;
        }, 5000);

        if (isActiveRef.current) {
          sendResize();
        }
        promptTimeout = setTimeout(() => {
          if (!receivedData && ws.readyState === WebSocket.OPEN && !initialPromptSentRef.current) {
            ws.send(JSON.stringify({ type: 'input_session', session: sessionId, data: '\r' }));
            initialPromptSentRef.current = true;
          }
        }, 1500);
      };

      ws.onmessage = (event) => {
        setWsStatus('OPEN');
        receivedData = true;
        if (promptTimeout) {
          clearTimeout(promptTimeout);
          promptTimeout = null;
        }
        setLastReceivedMsg(typeof event.data === 'string' ? event.data : '[binary data]');
        try {
          const msg = JSON.parse(event.data);
          if (msg.sessionId || msg.session) {
            setReceivedSessionId(String(msg.sessionId || msg.session));
          }
          if (msg.type === '401' || msg.status === 401 || (msg.data && msg.data.includes('401'))) {
            window.dispatchEvent(new CustomEvent('rael:unauthorized'));
            return;
          }
          if (msg.type === 'output' || msg.type === 'data') {
            if (msg.data) {
              term.write(msg.data);
            }
          } else if (msg.type === 'presence') {
            // Ignorer
          } else if (msg.type === 'data' && msg.data) {
            term.write(msg.data);
          } else if (!msg.type && typeof event.data === 'string') {
            term.write(event.data);
          }
        } catch {
          term.write(event.data);
        }
        updateScrollbar();
      };

      ws.onerror = (_err) => {
        setWsStatus('ERROR');
      };

      ws.onclose = (e) => {
        setWsStatus(`CLOSED (${e.code})`);
        if (successStableTimerRef.current) clearTimeout(successStableTimerRef.current);
        if (isVoluntaryCloseRef.current) {
          return;
        }
        if (e.code === 401 || e.reason?.includes('401')) {
          window.dispatchEvent(new CustomEvent('rael:unauthorized'));
          return;
        }
        if (e.code === 1000) return;

        if (reconnectAttemptsRef.current < 3) {
          const delays = [1000, 3000, 6000];
          const delay = delays[reconnectAttemptsRef.current];
          reconnectAttemptsRef.current += 1;
          term.write(`\r\n\x1b[33m[Connexion perdue, reconnexion… (${reconnectAttemptsRef.current}/3)]\x1b[0m\r\n`);

          if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
          reconnectTimerRef.current = setTimeout(() => {
            initialPromptSentRef.current = false;
            receivedData = false;
            connect();
          }, delay);
        } else {
          term.write(`\r\n\x1b[31m[Échec de la reconnexion après 3 tentatives]\x1b[0m\r\n`);
          setShowReconnectBtn(true);
        }
      };
    };

    connectFnRef.current = connect;
    connect();

    term.onData((data) => {
      setSendClickCount((prev) => prev + 1);
      const payload = JSON.stringify({ type: 'input_session', session: sessionId, data });
      setLastSentMsg(payload);
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(payload);
      }
    });

    const handlePasteEvent = (e: ClipboardEvent) => {
      const text = e.clipboardData?.getData('text');
      if (text) {
        setSendClickCount((prev) => prev + 1);
        const payload = JSON.stringify({ type: 'input_session', session: sessionId, data: text });
        setLastSentMsg(payload);
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(payload);
        }
      }
    };

    const containerEl = containerRef.current;
    containerEl?.addEventListener('paste', handlePasteEvent as EventListener);

    let fitTimeout: any = null;
    const handleResize = () => {
      if (fitTimeout) clearTimeout(fitTimeout);
      fitTimeout = setTimeout(() => {
        if (fitAddonRef.current && termRef.current && !termRef.current.hasSelection()) {
          try {
            fitAddonRef.current.fit();
            if (onDimensionsChange) {
              onDimensionsChange(termRef.current.cols, termRef.current.rows);
            }
            if (wsRef.current?.readyState === WebSocket.OPEN) {
              wsRef.current.send(
                JSON.stringify({
                  type: 'resize',
                  cols: termRef.current.cols,
                  rows: termRef.current.rows,
                })
              );
            }
          } catch {}
        }
      }, 150);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      isVoluntaryCloseRef.current = true;
      window.removeEventListener('resize', handleResize);
      containerEl?.removeEventListener('paste', handlePasteEvent as EventListener);
      if (fitTimeout) clearTimeout(fitTimeout);
      if (promptTimeout) clearTimeout(promptTimeout);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (successStableTimerRef.current) clearTimeout(successStableTimerRef.current);
      if (wsRef.current) {
        wsRef.current.close(1000, 'Voluntary cleanup');
        wsRef.current = null;
      }
      term.dispose();
    };
  }, [sessionId]);

  // Appliquer les changements de taille de police sans rouvrir le WebSocket
  useEffect(() => {
    if (termRef.current) {
      termRef.current.options.fontSize = fontSize;
      if (fitAddonRef.current && !termRef.current.hasSelection()) {
        try {
          fitAddonRef.current.fit();
          if (onDimensionsChange) {
            onDimensionsChange(termRef.current.cols, termRef.current.rows);
          }
        } catch {}
      }
    }
  }, [fontSize, onDimensionsChange]);

  const getCellCoords = (clientX: number, clientY: number) => {
    if (!containerRef.current || !termRef.current) return null;
    const rect = containerRef.current.getBoundingClientRect();
    const term = termRef.current;
    const cellWidth = rect.width / term.cols;
    const cellHeight = rect.height / term.rows;
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const col = Math.max(0, Math.min(term.cols - 1, Math.floor(x / cellWidth)));
    const row = Math.max(0, Math.min(term.rows - 1, Math.floor(y / cellHeight)));
    const bufferRow = row + term.buffer.active.viewportY;
    return { col, row: bufferRow };
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    lastTouchXRef.current = e.clientX;
    lastTouchYRef.current = e.clientY;

    const term = termRef.current;
    if (!term) return;

    if (scrollMode || activePointersRef.current.size >= 2) {
      return;
    }

    const coords = getCellCoords(e.clientX, e.clientY);
    if (!coords) return;

    isDraggingRef.current = true;
    dragStartCoordsRef.current = coords;
    term.clearSelection();
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    const term = termRef.current;
    if (!term || !containerRef.current) return;

    if (scrollMode || activePointersRef.current.size >= 2) {
      const deltaY = lastTouchYRef.current - e.clientY;
      if (Math.abs(deltaY) > 2) {
        const lines = Math.round(deltaY / 15);
        term.scrollLines(lines);
        updateScrollbar();
      }
      lastTouchXRef.current = e.clientX;
      lastTouchYRef.current = e.clientY;
      return;
    }

    if (!isDraggingRef.current || !dragStartCoordsRef.current) return;

    const coords = getCellCoords(e.clientX, e.clientY);
    if (!coords) return;

    const rect = containerRef.current.getBoundingClientRect();
    const relY = e.clientY - rect.top;
    if (relY < 30) {
      term.scrollLines(-1);
    } else if (relY > rect.height - 30) {
      term.scrollLines(1);
    }

    const start = dragStartCoordsRef.current;
    const end = coords;

    let startCol = start.col;
    let startRow = start.row;
    let endCol = end.col;
    let endRow = end.row;

    if (startRow > endRow || (startRow === endRow && startCol > endCol)) {
      [startCol, startRow, endCol, endRow] = [endCol, endRow, startCol, startRow];
    }

    const length = (endRow - startRow) * term.cols + (endCol - startCol) + 1;
    term.select(startCol, startRow, Math.max(1, length));
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    activePointersRef.current.delete(e.pointerId);
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    dragStartCoordsRef.current = null;

    const term = termRef.current;
    if (term && !term.hasSelection()) {
      term.focus();
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    const term = termRef.current;
    if (!term) return;
    term.scrollLines(e.deltaY > 0 ? 3 : -3);
    updateScrollbar();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    const term = termRef.current;
    if (!term) return;
    if (e.ctrlKey || e.metaKey) {
      if (e.key === 'c' || e.key === 'C') {
        if (term.hasSelection() || e.shiftKey) {
          e.preventDefault();
          const text = term.getSelection();
          if (text) {
            copyText(text).then((success) => {
              onShowToast(success ? 'Copié' : 'Échec de la copie');
            });
          }
          return;
        }
      } else if (e.key === 'v' || e.key === 'V') {
        e.preventDefault();
        pasteText()
          .then((text) => {
            if (text && wsRef.current?.readyState === WebSocket.OPEN) {
              wsRef.current.send(JSON.stringify({ type: 'input', data: text }));
              onShowToast('Copié');
            }
          })
          .catch((err) => {
            onShowToast(err.message || 'Refus de permission du presse-papier');
          });
        return;
      }
    }
  };

  useImperativeHandle(
    ref,
    () => ({
      focus: () => {
        if (fitAddonRef.current && !termRef.current?.hasSelection()) {
          try {
            fitAddonRef.current.fit();
          } catch {}
        }
        termRef.current?.focus();
      },
      sendInput: (data: string) => {
        setSendClickCount((prev) => prev + 1);
        const payload = JSON.stringify({ type: 'input_session', session: sessionId, data });
        setLastSentMsg(payload);
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(payload);
        }
      },
      getSelectionText: () => {
        return termRef.current?.getSelection() || '';
      },
      getLast50LinesText: () => {
        const term = termRef.current;
        if (!term) return '';
        const buffer = term.buffer.active;
        const lines: string[] = [];
        const startLine = Math.max(0, buffer.baseY + buffer.cursorY - 49);
        const endLine = Math.min(buffer.length - 1, buffer.baseY + buffer.cursorY);
        for (let i = startLine; i <= endLine; i++) {
          const line = buffer.getLine(i);
          if (line) {
            lines.push(line.translateToString(true));
          }
        }
        while (lines.length > 0 && lines[lines.length - 1] === '') {
          lines.pop();
        }
        return lines.join('\n');
      },
      getAllLinesText: () => {
        const term = termRef.current;
        if (!term) return '';
        return getAllLinesText(term);
      },
      selectAll: () => {
        termRef.current?.selectAll();
      },
      clearSelection: () => {
        termRef.current?.clearSelection();
      },
      copySelection: async () => {
        const text = termRef.current?.getSelection() || '';
        if (!text) return false;
        return await copyText(text);
      },
      paste: async () => {
        try {
          const text = await pasteText();
          if (text && wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({ type: 'input', data: text }));
            onShowToast('Copié');
          }
        } catch (err: any) {
          onShowToast(err.message || 'Refus de permission du presse-papier');
        }
      },
      setFontSize: (sz: number) => {
        if (termRef.current) {
          termRef.current.options.fontSize = sz;
        }
      },
      getFontSize: () => {
        return termRef.current?.options.fontSize || 14;
      },
    }),
    [onShowToast]
  );

  return (
    <div
      className="terminal-screen-wrapper"
      style={{
        width: '100%',
        height: '100%',
        position: 'relative',
        display: 'flex',
        overflow: 'hidden',
        touchAction: 'none',
        overscrollBehavior: 'none',
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
      onKeyDown={handleKeyDown}
      onContextMenu={(e) => {
        e.preventDefault();
        if (termRef.current?.hasSelection()) {
          const rect = containerRef.current?.getBoundingClientRect();
          if (rect) {
            setFloatingPos({ top: e.clientY - rect.top - 40, left: e.clientX - rect.left - 100 });
          }
        } else {
          termRef.current?.selectAll();
        }
      }}
    >
      <div
        className="terminal-screen"
        ref={containerRef}
        style={{
          width: '100%',
          height: '100%',
          overflow: 'hidden',
          position: 'relative',
          flex: 1,
        }}
      />

      {/* Barre de défilement verticale */}
      <div
        style={{
          position: 'absolute',
          right: 2,
          top: 0,
          bottom: 0,
          width: 12,
          background: 'rgba(255,255,255,0.03)',
          zIndex: 40,
          pointerEvents: 'auto',
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
          const term = termRef.current;
          if (!term || !containerRef.current) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const y = e.clientY - rect.top;
          const ratio = y / rect.height;
          const targetLine = Math.floor(ratio * term.buffer.active.length);
          term.scrollToLine(targetLine);
          updateScrollbar();
        }}
      >
        <div
          style={{
            position: 'absolute',
            right: 2,
            width: 8,
            top: scrollbarThumb.top,
            height: scrollbarThumb.height,
            background: 'rgba(16, 185, 129, 0.6)',
            borderRadius: 4,
          }}
        />
      </div>

      {/* Bouton ↓ Bas */}
      {(!isAtBottom || hasSelection) && (
        <button
          onClick={() => {
            termRef.current?.scrollToBottom();
            termRef.current?.clearSelection();
            setIsAtBottom(true);
          }}
          style={{
            position: 'absolute',
            bottom: 12,
            right: 24,
            background: '#10b981',
            color: '#fff',
            border: 'none',
            borderRadius: '20px',
            padding: '6px 12px',
            fontSize: '12px',
            fontWeight: 'bold',
            cursor: 'pointer',
            boxShadow: '0 2px 8px rgba(0,0,0,0.4)',
            zIndex: 55,
          }}
        >
          ↓ Bas
        </button>
      )}

      {/* Boîte de dialogue / barre flottante de sélection */}
      {hasSelection && floatingPos && (
        <div
          style={{
            position: 'absolute',
            top: Math.max(10, floatingPos.top),
            left: Math.max(10, floatingPos.left),
            background: '#1f2937',
            border: '1px solid #10b981',
            borderRadius: '8px',
            padding: '6px 10px',
            display: 'flex',
            gap: '8px',
            zIndex: 60,
            boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
            alignItems: 'center',
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            onClick={async () => {
              const text = termRef.current?.getSelection() || '';
              const success = await copyText(text);
              onShowToast(success ? 'Copié' : 'Échec de la copie');
              termRef.current?.clearSelection();
            }}
            style={{ background: '#10b981', color: '#fff', border: 'none', padding: '4px 8px', borderRadius: '4px', fontSize: '12px', cursor: 'pointer', fontWeight: 'bold' }}
          >
            Copier
          </button>
          <button
            onClick={async () => {
              try {
                const text = await pasteText();
                if (text && wsRef.current?.readyState === WebSocket.OPEN) {
                  wsRef.current.send(JSON.stringify({ type: 'input_session', session: sessionId, data: text }));
                  onShowToast('Copié');
                }
              } catch (err: any) {
                onShowToast(err.message || 'Refus de permission du presse-papier');
              }
            }}
            style={{ background: '#374151', color: '#fff', border: 'none', padding: '4px 8px', borderRadius: '4px', fontSize: '12px', cursor: 'pointer' }}
          >
            Coller
          </button>
          <button
            onClick={() => termRef.current?.selectAll()}
            style={{ background: '#374151', color: '#fff', border: 'none', padding: '4px 8px', borderRadius: '4px', fontSize: '12px', cursor: 'pointer' }}
          >
            Tout sélectionner
          </button>
          <button
            onClick={() => termRef.current?.clearSelection()}
            style={{ background: '#ef4444', color: '#fff', border: 'none', padding: '4px 8px', borderRadius: '4px', fontSize: '12px', cursor: 'pointer' }}
          >
            Annuler
          </button>
        </div>
      )}

      {showReconnectBtn && (
        <div style={{ position: 'absolute', top: '10px', right: '24px', zIndex: 50 }}>
          <button
            onClick={handleManualReconnect}
            style={{
              background: '#10b981',
              color: '#fff',
              border: 'none',
              padding: '6px 14px',
              borderRadius: '6px',
              fontWeight: 'bold',
              cursor: 'pointer',
              fontSize: '12px',
              boxShadow: '0 2px 4px rgba(0,0,0,0.3)',
            }}
          >
            Reconnecter
          </button>
        </div>
      )}

      {/* Panneau de diagnostic */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          background: 'rgba(15, 18, 25, 0.9)',
          borderBottom: '1px solid #374151',
          padding: '6px 10px',
          fontSize: '11px',
          color: '#e8eaf0',
          zIndex: 100,
          fontFamily: 'monospace',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '12px',
          alignItems: 'center',
          pointerEvents: 'auto',
        }}
      >
        <div><strong>WS:</strong> <span style={{ color: wsStatus === 'OPEN' ? '#10b981' : '#ef4444' }}>{wsStatus}</span></div>
        <div><strong>Clics Envoyer:</strong> {sendClickCount}</div>
        <div><strong>Dernier envoyé:</strong> {lastSentMsg || '(aucun)'}</div>
        <div><strong>Dernier reçu:</strong> {lastReceivedMsg || '(aucun)'}</div>
        <div><strong>ID Envoyé:</strong> {sentSessionId}</div>
        <div><strong>ID Reçu:</strong> {receivedSessionId || '(aucun)'}</div>
        <div><strong>Erreurs JS:</strong> {jsErrors.length > 0 ? jsErrors.join(' | ') : 'Aucune'}</div>
      </div>
    </div>
  );
});

export default TerminalScreen;
