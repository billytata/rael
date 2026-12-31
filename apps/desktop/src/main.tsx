import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { I18nProvider } from './i18n';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <I18nProvider>
      <App />
    </I18nProvider>
  </React.StrictMode>,
);

if (import.meta.env.DEV) {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then((registrations) => {
      for (const registration of registrations) {
        registration.unregister();
      }
    });
  }
  if ('caches' in window) {
    caches.keys().then((keys) => {
      for (const key of keys) {
        caches.delete(key);
      }
    });
  }
  if (!sessionStorage.getItem('dev_sw_cleared')) {
    sessionStorage.setItem('dev_sw_cleared', 'true');
    window.location.reload();
  }
} else {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .register('/sw.js')
      .then(() => {
        // Service worker enregistré (cache de la coque applicative).
      })
      .catch(() => {
        // En contexte Electron (file://) l'enregistrement peut être ignoré silencieusement.
      });
  }
}
