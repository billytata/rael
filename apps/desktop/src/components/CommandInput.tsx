import { useState, FormEvent } from 'react';
import { useT } from '../i18n';

interface CommandInputProps {
  onSendCommand: (cmd: string) => void;
  disabled?: boolean;
}

export default function CommandInput({ onSendCommand, disabled = false }: CommandInputProps) {
  const { t } = useT();
  const [input, setInput] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!input.trim() || disabled) return;
    onSendCommand(input.trim());
    setInput('');
  };

  return (
    <form className="command-input" onSubmit={handleSubmit}>
      <input
        type="text"
        className="command-field"
        placeholder={t('terminal.placeholder') || 'Entrer une commande...'}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        disabled={disabled}
      />
      <button type="submit" className="command-btn" disabled={disabled || !input.trim()}>
        {t('common.send') || 'Envoyer'}
      </button>
    </form>
  );
}
