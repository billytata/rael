# Changelog — RAEL

Format : [Version] — Date. Lots Lot 6 (installation sur tous les appareils).

## [0.1.0] — 2026-12-23 — LOT 6

### Ajouté
- **BLOC 0** : `docs/INVENTAIRE_LOT6.md` (inventaire Capacité | Statut | Fichiers | Décision).
- **BLOC 1 — Mode local portable** : serveur lié à `127.0.0.1` par défaut (`RAEL_MODE=local`),
  `RAEL_ROOT` par défaut `~/RAEL` (Linux/Mac) / `Documents\RAEL` (Windows), route `/api/health`,
  suppression du CDN Google Fonts, assistant de premier lancement (langue, dossier de travail, IA, dernier projet).
- **BLOC 2 — Ordinateurs** : processus Electron principal (`electron/main.ts`, `preload.ts`), config
  electron-builder (NSIS/portable Windows, dmg/zip Mac, AppImage/deb Linux), icônes natives (PNG/ICO générés),
  détection de shell par système (PowerShell/WSL/Git Bash/zsh/bash), mise à jour automatique désactivée
  (`RAEL_AUTO_UPDATE`), workflow `.github/workflows/build-desktop.yml` (matrice windows/mac/ubuntu),
  documentation de la signature (étape humaine) dans `docs/PLATEFORMES.md`.
- **BLOC 3 — Android (Termux)** : `install-termux.sh` (proot-distro Ubuntu, Node, build, commande `rael
  start/stop/status/update`), `docs/INSTALL_TERMUX.md` (wakelock Termux:API), layout tablette deux panneaux
  (>= 900 px) dans l'UI, PWA installable (orientation `any`, apple-touch-icon). Note : APK tout-en-un hors périmètre.
- **BLOC 4 — iPhone/iPad** : PWA mode Cloud (meta `mobile-web-app-capable`, apple-touch-icon),
  `docs/INSTALL_IOS.md` (limite : pas de terminal local).
- **BLOC 5 — Hors ligne / en ligne** : `/api/health` réel, désactivation propre de push/pull/Gemini/packages
  distants en mode local (409/messages), `AI_PROVIDER=auto` (Gemini en ligne, modèle local sinon),
  `npm install --offline`/cache en local, service de sync (`offlineSync.ts` : copie locale fichiers ouverts,
  file de sync, conflits `.raelsync-conflict`), `docs/HORS_LIGNE.md` (tableau par appareil).
- **BLOC 6 — Synchronisation** : endpoints export/import zip (`/api/projects/:id/export`,
  `/api/projects/import`), `zip`/`unzip` ajoutés au Dockerfile, `docs/SYNCHRONISATION.md` (Git + zip).
- **BLOC 7 — Distribution** : page de téléchargement statique `download.html`, fichier `latest.json`,
  `CHANGELOG.md`.
- **BLOC 8 — Audit** : `docs/AUDIT_COMPLET.md` mis à jour (Appareil | Mode | Statut | Preuve + étapes humaines).

### Modifié
- `apps/server/src/server.ts` : `RAEL_MODE`/liage 127.0.0.1, dossier par défaut, `/api/health`,
  détection shell, guards push/pull/Gemini/packages, export/import zip.
- `apps/desktop` : `index.html` (sans CDN, Apple meta), `App.tsx` (assistant, split tablette, sync offline),
  `i18n.tsx` (clés assistant), `offlineSync.ts` (nouveau), manifest (orientation `any`), icônes.

### Non compilé ici / à tester à la main
- Build/installateurs Electron réels (NSIS, dmg, AppImage, deb) et la CI workflow.
- Signatures des installateurs (certificats), tests sur machines Windows/Mac/Linux réelles.
- Installation Termux sur téléphones/tablettes réels, iOS (PWA) sur iPhone/iPad réels.

## [0.1.0] — lots précédents (résumé)
- LOT 3 : isolation, authentification, proxy sécurisé, tests unitaires (voir `docs/AUDIT_COMPLET.md`).
- LOT 4 : hors ligne/PWA, `AI_PROVIDER=auto`, cache de paquets (voir `docs/INVENTAIRE_LOT4.md`).
