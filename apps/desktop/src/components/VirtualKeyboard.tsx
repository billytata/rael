import {
  useState,
  useCallback,
  useRef,
  useEffect,
  type PointerEvent as ReactPointerEvent,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import { useT } from '../i18n';

const ESSENTIELS: string[][] = [
  ['ESC', '/', '-', 'HOME', '↑', 'END', '|'],
  ['TAB', 'CTRL', 'ALT', '←', '↓', '→', '~'],
];

const SYMBOLES: string[][] = [
  ['!', '@', '#', '$', '%', '&', '*'],
  ['(', ')', '_', '+', '=', '{', '}'],
  ['[', ']', '|', '\\', ':', ';', '"'],
  ["'", '<', ',', '.', '>', '?', '`'],
];

const COMMANDES: string[][] = [
  ['ls', 'cd', 'pwd', 'mkdir', 'rm', 'cp', 'mv'],
  ['cat', 'grep', 'find', 'sudo', 'apt', 'git', 'npm'],
  ['node', 'docker', 'clear', 'help', 'date', 'exit', 'bash'],
];

const PAGES = [
  { id: 'essentiels', labelKey: 'keyboard.essentials', keys: ESSENTIELS },
  { id: 'symboles', labelKey: 'keyboard.symbols', keys: SYMBOLES },
  { id: 'commandes', labelKey: 'keyboard.commands', keys: COMMANDES },
];

interface VirtualKeyboardProps {
  visible: boolean;
  onKeyPress: (text: string) => void;
}

export default function VirtualKeyboard({ visible, onKeyPress }: VirtualKeyboardProps) {
  const { t } = useT();
  const [page, setPage] = useState(0);
  const [ctrlActive, setCtrlActive] = useState(false);
  const [altActive, setAltActive] = useState(false);
  const [startX, setStartX] = useState(0);

  const repeatTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repeatIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearRepeat = useCallback(() => {
    if (repeatTimerRef.current) {
      clearTimeout(repeatTimerRef.current);
      repeatTimerRef.current = null;
    }
    if (repeatIntervalRef.current) {
      clearInterval(repeatIntervalRef.current);
      repeatIntervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearRepeat();
  }, [clearRepeat]);

  const sendKey = useCallback(
    (key: string) => {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(10);
        } catch {}
      }

      if (key === 'CTRL') {
        setCtrlActive((prev) => !prev);
        return;
      }
      if (key === 'ALT') {
        setAltActive((prev) => !prev);
        return;
      }

      let payload = key;
      if (key === 'ESC') payload = '\x1b';
      else if (key === 'TAB') payload = '\t';
      else if (key === 'HOME') payload = '\x1b[H';
      else if (key === 'END') payload = '\x1b[F';
      else if (key === '↑') payload = '\x1b[A';
      else if (key === '↓') payload = '\x1b[B';
      else if (key === '→') payload = '\x1b[C';
      else if (key === '←') payload = '\x1b[D';

      if (ctrlActive) {
        if (payload.length === 1) {
          const code = payload.charCodeAt(0);
          const ctrlCode = code & 31;
          payload = String.fromCharCode(ctrlCode);
        }
        setCtrlActive(false);
      } else if (altActive) {
        payload = '\x1b' + payload;
        setAltActive(false);
      }

      onKeyPress(payload);
    },
    [ctrlActive, altActive, onKeyPress]
  );

  const handlePointerDown = (e: ReactPointerEvent<HTMLButtonElement>, key: string) => {
    e.preventDefault();
    sendKey(key);

    if (['↑', '↓', '→', '←'].includes(key)) {
      clearRepeat();
      repeatTimerRef.current = setTimeout(() => {
        repeatIntervalRef.current = setInterval(() => {
          sendKey(key);
        }, 80);
      }, 400);
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    clearRepeat();
  };

  const handlePointerLeave = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    clearRepeat();
  };

  const goTo = (index: number) => setPage(index);

  const handleTouchStart = (e: ReactTouchEvent) => setStartX(e.touches[0].clientX);

  const handleTouchEnd = (e: ReactTouchEvent) => {
    const diff = startX - e.changedTouches[0].clientX;
    if (diff > 40 && page < PAGES.length - 1) goTo(page + 1);
    else if (diff < -40 && page > 0) goTo(page - 1);
  };

  if (!visible) return null;

  return (
    <div className="virtual-keyboard">
      <div className="keyboard-tabs">
        {PAGES.map((p, i) => (
          <button
            key={p.id}
            className={`keyboard-tab ${i === page ? 'active' : ''}`}
            onPointerDown={(e) => {
              e.preventDefault();
              goTo(i);
            }}
          >
            {t(p.labelKey)}
          </button>
        ))}
      </div>
      <div className="keyboard-viewport" onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
        <div className="keyboard-pages" style={{ transform: `translateX(${-page * (100 / 3)}%)` }}>
          {PAGES.map((p) => (
            <div key={p.id} className="keyboard-page">
              <div className="keyboard-rows">
                {p.keys.map((row) => (
                  <div key={row.join('-')} className="keyboard-row">
                    {row.map((key) => {
                      const isMod = key === 'CTRL' || key === 'ALT';
                      const isActiveSticky =
                        (key === 'CTRL' && ctrlActive) || (key === 'ALT' && altActive);
                      return (
                        <button
                          key={key}
                          className={`key ${isMod ? 'modifier' : ''} ${isActiveSticky ? 'sticky' : ''}`}
                          onPointerDown={(e) => handlePointerDown(e, key)}
                          onPointerUp={handlePointerUp}
                          onPointerLeave={handlePointerLeave}
                          title={key}
                        >
                          {key}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="keyboard-nav">
        {PAGES.map((_, i) => (
          <button
            key={i}
            className={`page-dot ${i === page ? 'active' : ''}`}
            onPointerDown={(e) => {
              e.preventDefault();
              goTo(i);
            }}
            aria-label={`Page ${i + 1}`}
          />
        ))}
      </div>
    </div>
  );
}