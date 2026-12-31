import { useCallback, useEffect, useRef, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

declare global {
  interface WindowEventMap {
    'beforeinstallprompt': BeforeInstallPromptEvent;
  }
}

export interface PwaInstall {
  available: boolean;
  installed: boolean;
  install: () => void;
}

export function usePwaInstall(): PwaInstall {
  const [available, setAvailable] = useState(false);
  const [installed, setInstalled] = useState(false);
  const deferred = useRef<BeforeInstallPromptEvent | null>(null);

  const install = useCallback(async () => {
    const prompt = deferred.current;
    if (!prompt) return;
    try {
      await prompt.prompt();
      const { outcome } = await prompt.userChoice;
      if (outcome === 'accepted') setInstalled(true);
    } catch {}
    deferred.current = null;
    setAvailable(false);
  }, []);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      const pe = e as BeforeInstallPromptEvent;
      pe.preventDefault();
      deferred.current = pe;
      setAvailable(true);
    };

    const onAppInstalled = () => {
      setInstalled(true);
      setAvailable(false);
      deferred.current = null;
    };

    const standalone = window.matchMedia('(display-mode: standalone)');
    setInstalled(standalone.matches || ('standalone' in navigator && (navigator as any).standalone === true));

    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  return { available, installed, install };
}
