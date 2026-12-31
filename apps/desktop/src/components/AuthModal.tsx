import { useState } from 'react';
import { useT } from '../i18n';
import { apiFetch } from "../utils/api";

interface AuthModalProps {
  onSuccess: (user: { id: number; email: string }) => void;
}

export default function AuthModal({ onSuccess }: AuthModalProps) {
  const { lang, setLang, t } = useT();
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login';
    try {
      const res = await apiFetch(`http://localhost:3001${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur authentification');
      if (data.user) {
        onSuccess(data.user);
      }
    } catch (err: any) {
      setError(err.message || 'Erreur réseau');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: '#0f1219', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ background: '#161a24', padding: '32px', borderRadius: '12px', border: '1px solid #242a36', width: '400px', display: 'flex', flexDirection: 'column', gap: '20px', color: '#e8eaf0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ fontSize: '20px', fontWeight: 'bold' }}>{isRegister ? t('auth.registerTitle') : t('auth.loginTitle')}</h2>
          <div style={{ display: 'flex', gap: '4px' }}>
            <button className={`lang ${lang === 'fr' ? 'active' : ''}`} onClick={() => setLang('fr')}>FR</button>
            <button className={`lang ${lang === 'en' ? 'active' : ''}`} onClick={() => setLang('en')}>EN</button>
          </div>
        </div>

        {error && (
          <div style={{ background: '#7f1d1d', color: '#fca5a5', padding: '10px', borderRadius: '6px', fontSize: '13px' }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label style={{ fontSize: '13px', color: '#94a0b0' }}>{t('auth.email')}</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={{ background: '#0f1219', border: '1px solid #242a36', padding: '10px', borderRadius: '6px', color: '#e8eaf0', fontSize: '14px' }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label style={{ fontSize: '13px', color: '#94a0b0' }}>{t('auth.password')}</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{ background: '#0f1219', border: '1px solid #242a36', padding: '10px', borderRadius: '6px', color: '#e8eaf0', fontSize: '14px' }}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            style={{ background: '#10b981', color: '#fff', border: 'none', padding: '10px', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer', marginTop: '6px' }}
          >
            {loading ? '...' : (isRegister ? t('auth.registerBtn') : t('auth.loginBtn'))}
          </button>
        </form>

        <button
          onClick={() => setIsRegister(!isRegister)}
          style={{ background: 'none', border: 'none', color: '#38bdf8', fontSize: '13px', cursor: 'pointer', textAlign: 'center' }}
        >
          {isRegister ? t('auth.switchToLogin') : t('auth.switchToRegister')}
        </button>
      </div>
    </div>
  );
}
