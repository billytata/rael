import { useCallback, useEffect, useRef, useState } from 'react';
import { useT } from '../i18n';
import type { Lang } from '../i18n';
import { apiFetch } from "../utils/api";

type Message = { role: 'user' | 'ai'; text: string };

interface AIChatPanelProps {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  onInsert: (code: string) => void;
}

function splitCode(text: string): { type: 'text' | 'code'; content: string }[] {
  const parts: { type: 'text' | 'code'; content: string }[] = [];
  const chunks = text.split(/```([\w+-]*)\n([\s\S]*?)```/g);
  for (let i = 0; i < chunks.length; i++) {
    if (i % 4 === 0) {
      if (chunks[i]) parts.push({ type: 'text', content: chunks[i] });
    } else if (i % 4 === 2) {
      parts.push({ type: 'code', content: chunks[i] });
    }
  }
  if (parts.length === 0) parts.push({ type: 'text', content: text });
  return parts;
}

export default function AIChatPanel({ open, onClose, lang, onInsert }: AIChatPanelProps) {
  const { t } = useT();
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [open, messages]);

  const send = useCallback(async () => {
    const value = input.trim();
    if (!value || loading) return;
    setMessages((prev) => [...prev, { role: 'user', text: value }]);
    setInput('');
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch('http://localhost:3001/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: value, lang }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || t('ia.error', { message: String(res.status) }));
      }
      setMessages((prev) => [...prev, { role: 'ai', text: data.reply || '' }]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('ia.error', { message: 'inconnue' }));
    } finally {
      setLoading(false);
    }
  }, [input, loading, messages, lang, t]);

  if (!open) return null;

  return (
    <div className="ai-panel">
      <div className="ai-header">
        {t('ia.chat')}
        <button className="ai-close" title={t('common.cancel')} onClick={onClose}>
          ✕
        </button>
      </div>
      <div className="ai-history">
        {messages.map((m, i) => (
          <div key={i} className={`ai-message ai-${m.role}`}>
            {m.role === 'user' ? (
              <p className="ai-text">{m.text}</p>
            ) : (
              splitCode(m.text).map((part, j) =>
                part.type === 'text' ? (
                  <p key={j} className="ai-text">{part.content}</p>
                ) : (
                  <div key={j} className="ai-code">
                    <pre>{part.content}</pre>
                    <button className="ai-insert" type="button" onClick={() => onInsert(part.content)}>
                      {t('ia.insert')}
                    </button>
                  </div>
                )
              )
            )}
          </div>
        ))}
        {error && <div className="ai-error">{error}</div>}
        <div ref={endRef} />
      </div>
      <div className="ai-input">
        <input
          className="ai-field"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t('ia.messagePlaceholder')}
          disabled={loading}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !loading) send();
          }}
        />
        <button className="ai-send" disabled={loading} type="button" onClick={send}>
          {t('ia.send')}
        </button>
      </div>
    </div>
  );
}
