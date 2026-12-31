import { useCallback, useEffect, useRef, useState } from 'react';
import { useT } from './i18n';

type Step = 'language' | 'workdir' | 'ai' | 'finish';

interface RaelConfig {
  lang: 'fr' | 'en';
  workDir: string;
  aiProvider: 'online' | 'local' | 'both' | 'none';
  firstLaunchDone: boolean;
  lastProject: { id: string; name: string; path: string } | null;
}

const DEFAULT_CONFIG: RaelConfig = {
  lang: 'fr',
  workDir: '',
  aiProvider: 'both',
  firstLaunchDone: false,
  lastProject: null,
};

function readConfig(): RaelConfig {
  try {
    const raw = localStorage.getItem('rael-config');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<RaelConfig>;
      return { ...DEFAULT_CONFIG, ...parsed };
    }
  } catch {}
  return { ...DEFAULT_CONFIG };
}

function writeConfig(config: RaelConfig): void {
  try {
    localStorage.setItem('rael-config', JSON.stringify(config));
  } catch {}
}

export default function FirstLaunchWizard({ onFinish }: { onFinish: (config: RaelConfig) => void }) {
  const { lang, setLang, t } = useT();
  const [step, setStep] = useState<Step>('language');
  const [config, setConfig] = useState<RaelConfig>(() => readConfig());
  const [workDir, setWorkDir] = useState(config.workDir || '');
  const [aiProvider, setAiProvider] = useState(config.aiProvider || 'both');
  const [selectedLang, setSelectedLang] = useState(config.lang || 'fr');
  const [error, setError] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLang(selectedLang);
    setConfig({ ...config, lang: selectedLang, workDir, aiProvider });
  }, [selectedLang, workDir, aiProvider, config, setLang]);

  const isWindows = typeof navigator !== 'undefined' && /Win32|Win64|Windows/.test(navigator.userAgent || '');
  const defaultWorkDir = isWindows ? 'Documents\\RAEL' : '~/RAEL';

  const goNext = useCallback(() => {
    setError('');
    if (step === 'language') {
      setStep('workdir');
    } else if (step === 'workdir') {
      const dir = workDir.trim() || defaultWorkDir;
      setWorkDir(dir);
      setStep('ai');
    } else if (step === 'ai') {
      setStep('finish');
    }
  }, [step, workDir, defaultWorkDir]);

  const goBack = useCallback(() => {
    setError('');
    if (step === 'workdir') setStep('language');
    else if (step === 'ai') setStep('workdir');
    else if (step === 'finish') setStep('ai');
  }, [step]);

  const handleFinish = useCallback(() => {
    setError('');
    const next: RaelConfig = {
      ...config,
      lang: selectedLang,
      workDir: workDir.trim() || defaultWorkDir,
      aiProvider,
      firstLaunchDone: true,
    };
    writeConfig(next);
    onFinish(next);
  }, [config, selectedLang, workDir, aiProvider, defaultWorkDir, onFinish]);

  return (
    <div
      ref={scrollRef}
      style={{
        position: 'fixed',
        inset: 0,
        background: '#0f1219',
        color: '#e8eaf0',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10000,
        padding: '16px',
        overflowY: 'auto',
      }}
    >
      <div
        style={{
          background: '#161a24',
          border: '1px solid #242a36',
          borderRadius: '12px',
          padding: '32px 28px',
          width: 'min(480px, 92vw)',
          maxHeight: '90vh',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '24px',
        }}
      >
        <div style={{ fontSize: '20px', fontWeight: '700', letterSpacing: '0.05em' }}>{t('wizard.title')}</div>
        <div style={{ fontSize: '13px', color: '#94a0b0', lineHeight: 1.5 }}>{t('wizard.subtitle')}</div>

        {step === 'language' && (
          <>
            <div style={{ fontSize: '14px', fontWeight: '600', marginBottom: '10px' }}>{t('wizard.stepLanguage')}</div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                onClick={() => setSelectedLang('fr')}
                className={selectedLang === 'fr' ? 'accent-btn' : ''}
                style={{
                  flex: 1,
                  padding: '10px',
                  borderRadius: '8px',
                  border: selectedLang === 'fr' ? '1px solid #10b981' : '1px solid #242a36',
                  background: selectedLang === 'fr' ? '#065f46' : '#0f1219',
                  color: '#fff',
                  cursor: 'pointer',
                  fontWeight: '600',
                }}
              >
                FR
              </button>
              <button
                onClick={() => setSelectedLang('en')}
                className={selectedLang === 'en' ? 'accent-btn' : ''}
                style={{
                  flex: 1,
                  padding: '10px',
                  borderRadius: '8px',
                  border: selectedLang === 'en' ? '1px solid #10b981' : '1px solid #242a36',
                  background: selectedLang === 'en' ? '#065f46' : '#0f1219',
                  color: '#fff',
                  cursor: 'pointer',
                  fontWeight: '600',
                }}
              >
                EN
              </button>
            </div>
            {error && <div style={{ color: '#f87171', fontSize: '12px', marginTop: '8px' }}>{error}</div>}
            <div style={{ marginTop: '6px', fontSize: '12px', color: '#94a0b0' }}>{t('wizard.modeLocal')}</div>
          </>
        )}

        {step === 'workdir' && (
          <>
            <div style={{ fontSize: '14px', fontWeight: '600', marginBottom: '10px' }}>{t('wizard.stepWorkDir')}</div>
            <div style={{ fontSize: '12px', color: '#94a0b0', marginBottom: '8px' }}>{isWindows ? t('wizard.workDirWindows') : t('wizard.workDirLinuxMac')}</div>
            <input
              value={workDir}
              onChange={(e) => setWorkDir(e.target.value)}
              placeholder={t('wizard.workDirPlaceholder')}
              style={{
                width: '100%',
                padding: '8px 10px',
                borderRadius: '8px',
                border: '1px solid #242a36',
                background: '#0f1219',
                color: '#e8eaf0',
                fontSize: '13px',
              }}
            />
            {error && <div style={{ color: '#f87171', fontSize: '12px', marginTop: '8px' }}>{error}</div>}
          </>
        )}

        {step === 'ai' && (
          <>
            <div style={{ fontSize: '14px', fontWeight: '600', marginBottom: '10px' }}>{t('wizard.stepAI')}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {[
                { id: 'online', label: t('wizard.aiOnline'), desc: 'Gemini (nécessite Internet + clé API)' },
                { id: 'local', label: t('wizard.aiLocal'), desc: 'Modèle local Ollama / Llama.cpp (hors ligne)' },
                { id: 'both', label: t('wizard.aiBoth'), desc: 'Gemini en ligne, repli sur le modèle local' },
                { id: 'none', label: t('wizard.aiNone'), desc: 'Sans assistant IA' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setAiProvider(opt.id as any)}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: aiProvider === opt.id ? '1px solid #10b981' : '1px solid #242a36',
                    background: aiProvider === opt.id ? '#065f46' : '#0f1219',
                    color: '#e8eaf0',
                    cursor: 'pointer',
                    textAlign: 'left',
                    fontSize: '13px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '2px',
                  }}
                >
                  <div style={{ fontWeight: '600' }}>{opt.label}</div>
                  <div style={{ fontSize: '11px', color: '#94a0b0' }}>{opt.desc}</div>
                </button>
              ))}
            </div>
          </>
        )}

        {step === 'finish' && (
          <>
            <div style={{ fontSize: '14px', fontWeight: '600', marginBottom: '10px' }}>{t('wizard.stepFinish')}</div>
            <div style={{ color: '#34d399', fontSize: '13px', marginBottom: '6px' }}>{t('wizard.done')}</div>
            <div style={{ background: '#0f1219', border: '1px solid #242a36', borderRadius: '8px', padding: '12px', fontSize: '12px', color: '#94a0b0' }}>
              <div>{t('wizard.stepWorkDir')} : {config.workDir || defaultWorkDir}</div>
              <div>{t('wizard.stepAI')} : {aiProvider}</div>
              <div>{t('wizard.stepLanguage')} : {selectedLang === 'fr' ? 'FR' : 'EN'}</div>
            </div>
            <div style={{ marginTop: '10px', fontSize: '12px', color: '#94a0b0' }}>{t('wizard.openLastProject')}</div>
          </>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px' }}>
          {step !== 'language' && (
            <button
              onClick={goBack}
              style={{
                padding: '8px 14px',
                borderRadius: '8px',
                border: '1px solid #242a36',
                background: '#0f1219',
                color: '#e8eaf0',
                cursor: 'pointer',
                fontSize: '13px',
              }}
            >
              {t('wizard.btnBack')}
            </button>
          )}
          {step === 'finish' ? (
            <button
              onClick={handleFinish}
              style={{
                padding: '8px 18px',
                borderRadius: '8px',
                border: '1px solid #10b981',
                background: '#065f46',
                color: '#fff',
                cursor: 'pointer',
                fontWeight: '600',
                fontSize: '13px',
              }}
            >
              {t('wizard.btnFinish')}
            </button>
          ) : (
            <button
              onClick={goNext}
              style={{
                padding: '8px 18px',
                borderRadius: '8px',
                border: '1px solid #10b981',
                background: '#065f46',
                color: '#fff',
                cursor: 'pointer',
                fontWeight: '600',
                fontSize: '13px',
              }}
            >
              {t('wizard.btnNext')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
