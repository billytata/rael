import React, { Component, type ReactNode, type ErrorInfo } from 'react';
import { useT } from '../i18n';

interface Props {
  children: ReactNode;
  onBackToTerminal?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class TabErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('TabErrorBoundary caught an error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return <ErrorBoundaryFallback error={this.state.error} onReload={() => this.setState({ hasError: false, error: null })} onBack={this.props.onBackToTerminal} />;
    }
    return this.props.children;
  }
}

function ErrorBoundaryFallback({ error, onReload, onBack }: { error: Error | null; onReload: () => void; onBack?: () => void }) {
  const { t } = useT();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', width: '100%', background: '#0f1219', color: '#e8eaf0', padding: '24px', gap: '16px', textAlign: 'center', overflowY: 'auto' }}>
      <div style={{ fontSize: '18px', fontWeight: 'bold', color: '#f87171' }}>{t('error.tabCrash') || 'Une erreur est survenue dans cet onglet.'}</div>
      <div style={{ fontSize: '13px', color: '#9ca3af', maxWidth: '400px', wordBreak: 'break-word' }}>{error?.message || 'Erreur inconnue'}</div>
      <div style={{ display: 'flex', gap: '12px' }}>
        <button onClick={onReload} style={{ background: '#10b981', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}>
          {t('error.reloadTab') || 'Recharger cet onglet'}
        </button>
        {onBack && (
          <button onClick={onBack} style={{ background: '#374151', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer' }}>
            {t('common.backToTerminal') || 'Retour au Terminal'}
          </button>
        )}
      </div>
    </div>
  );
}
