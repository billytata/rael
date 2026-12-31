import { useEffect, useState } from 'react';

interface DebugInfo {
  tag: string;
  className: string;
  id: string;
  position: string;
  zIndex: string;
  pointerEvents: string;
  touchAction: string;
}

export function useDebugBanner() {
  const [debugInfo, setDebugInfo] = useState<DebugInfo | null>(null);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('debug') === '1') {
      setEnabled(true);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const handlePointerDown = (e: PointerEvent) => {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      if (!el) {
        setDebugInfo(null);
        return;
      }
      const comp = window.getComputedStyle(el);
      setDebugInfo({
        tag: el.tagName.toLowerCase(),
        className: typeof el.className === 'string' ? el.className : '',
        id: el.id || '',
        position: comp.position,
        zIndex: comp.zIndex,
        pointerEvents: comp.pointerEvents,
        touchAction: comp.touchAction,
      });
    };

    window.addEventListener('pointerdown', handlePointerDown, { capture: true });
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, { capture: true });
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 99999,
        background: 'rgba(15, 18, 25, 0.95)',
        color: '#10b981',
        borderBottom: '1px solid #10b981',
        padding: '6px 12px',
        fontSize: '11px',
        fontFamily: 'monospace',
        display: 'flex',
        flexWrap: 'wrap',
        gap: '12px',
        alignItems: 'center',
        boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
        pointerEvents: 'none',
      }}
    >
      <span style={{ fontWeight: 'bold', color: '#fff' }}>[DEBUG ?debug=1]</span>
      {debugInfo ? (
        <>
          <span>tag: &lt;{debugInfo.tag}&gt;</span>
          <span>id: #{debugInfo.id || 'none'}</span>
          <span>class: .{debugInfo.className || 'none'}</span>
          <span>pos: {debugInfo.position}</span>
          <span>z-index: {debugInfo.zIndex}</span>
          <span>pointer-events: {debugInfo.pointerEvents}</span>
          <span>touch-action: {debugInfo.touchAction}</span>
        </>
      ) : (
        <span style={{ color: '#94a0b0' }}>Click anywhere to inspect elementFromPoint</span>
      )}
    </div>
  );
}
