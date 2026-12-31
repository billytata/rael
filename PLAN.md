# RAEL 1.0 — PLAN

## 1. Existant réutilisable (lot6/7)
- Frontend React+TS+Vite (`apps/desktop`) avec Monaco, xterm, i18n FR/EN, PWA manifest+sw.js, offlineSync.
- Backend Express local (`apps/server`) SQLite, auth, tests Vitest.
- Electron desktop, workflow build-desktop.yml.
- Termux install script + docs.
- Aucun compte obligatoire déjà partiellement ; télémétrie absente.

## 2. Écart vers RAEL 1.0 Web (PWA)
- Passer de Monaco à CodeMirror 6 (à vérifier : @codemirror/* versions).
- Projets multi-fichiers + IndexedDB autosave + import/export ZIP (jszip, idb).
- Bac à sable isolé : iframe sandbox + Web Worker; Python via Pyodide (à vérifier versions, hébergé localement).
- Modèles : site web, script Python, app web.
- Service worker complet offline-first, toutes libs hébergées (pas de CDN).
- Tests auto : sauvegarde, exécution, offline, import/export.

## 3. Écart vers RAEL Android
- Fork termux-app (GPLv3) applicationId com.rael.dev, Android 7+, targetSdk 28.
- Terminal multi-sessions, clavier virtuel, éditeur/preview intégrés.
- Bootstrap/paquets via termux-packages + GitHub Actions ; liste minimale bash, coreutils, git, python, nodejs, clang.
- Gestionnaire paquets online download, offline run.

## 4. Phases (une étape à la fois)
1. Audit dépendances et versions (à vérifier) + choix versions CodeMirror/Pyodide/IndexedDB.
2. Web : migration éditeur CodeMirror 6.
3. Web : IndexedDB projets + autosave.
4. Web : sandbox iframe/worker + aperçu live.
5. Web : Python Pyodide + console + stop.
6. Web : modèles + import/export ZIP.
7. Web : service worker offline-first + assets locaux.
8. Web : tests auto + PWA install.
9. Web (À VÉRIFIER, pas encore) : plusieurs sessions de consoles JavaScript et Python en onglets (créer, renommer, changer, fermer), sans les présenter comme Bash. Réutiliser le code terminal actuel.
10. Android : fork termux-app + build GitHub Actions.
11. Android : vrai Bash avec plusieurs sessions simultanées, maintenues par un service de premier plan.
12. À VÉRIFIER (ne pas installer) : shell Linux dans le navigateur (WebAssembly) — faisabilité, taille, hors ligne, licence.
13. Déploiement : GitHub Pages, Releases, F-Droid, docs/licence/privacy.
14. Validation finale critères.

## 5. Contraintes
- Pas de secrets dans Git.
- Français UI, tests avant "terminé".
- Attente validation après chaque étape.

En attente de validation pour démarrer la phase 1.
