# Inventaire Lot 6 — Installation de RAEL sur tous les appareils

| Capacité | Statut | Fichiers (chemin:ligne) | Décision |
|---|---|---|---|
| a. Serveur local embarqué (portable, hors réseau) | Absente | `apps/server/src/server.ts:3115` (`httpServer.listen(PORT)` — toutes interfaces), `apps/server/src/server.ts:49` (`RAEL_ROOT` = `~/rael`) | Créer/renforcer |
| b. `RAEL_MODE` (local par défaut, liaison 127.0.0.1) | Absente | N/A | Créer |
| c. Assets embarqués sans CDN (polices, icônes, Monaco) | Partielle | `apps/desktop/index.html:13-14` (Google Fonts CDN), `apps/desktop/public/manifest.webmanifest:1`, `apps/desktop/public/icons/*.svg` | Renforcer |
| d. Assistant premier lancement (langue, dossier de travail, IA, dernier projet) | Absente | `apps/desktop/src/App.tsx:1` | Créer |
| e. Processus Electron principal (`apps/desktop/electron/`) | Vide | `apps/desktop/electron/` (répertoire vide), `apps/desktop/package.json:5` (`main: dist-electron/main.js` inexistant) | Créer |
| f. Script `dev:electron` | Présente | `apps/desktop/package.json:9` | Conserver |
| g. electron-builder / installateurs (NSIS, portable, dmg, AppImage, deb) | Absente | `apps/desktop/package.json` (dépendance `electron` uniquement) | Créer |
| h. Icônes natives (.icns, .ico, .png) | Partielle | `apps/desktop/public/icons/*.svg` (SVG uniquement) | Générer/png + ico |
| i. Mise à jour automatique désactivable | Absente | N/A | Créer |
| j. Détection du shell par système (bash/zsh, PowerShell, WSL/Git Bash) | Absente | `apps/server/src/server.ts:2931` (PS1 fixe, pas de détection shell) | Créer |
| k. Compilation de node-pty par système | Partielle | `apps/server/package.json:24` (`optionalDependencies: node-pty`), `apps/server/src/server.ts:2849` (chargement différé, fallback) | Renforcer |
| l. Workflow GitHub `build-desktop.yml` (matrice windows/mac/ubuntu) | Absente | N/A | Créer |
| m. Documentation signature (certificats) dans docs/PLATEFORMES.md | Partielle | `docs/PLATEFORMES.md:1` | Renforcer |
| n. Script Termux en une commande `install-termux.sh` | Absente | N/A | Créer |
| o. Commande `rael start` / `rael stop` | Absente | N/A | Créer |
| p. Interface tablette (deux panneaux) et clavier physique | Partielle | `apps/desktop/src/components/VirtualKeyboard.tsx:1`, `apps/desktop/index.html:5` (`maximum-scale=1.0`) | Renforcer |
| q. PWA installable (interface) | Présente | `apps/desktop/public/sw.js:1`, `apps/desktop/src/usePwaInstall.ts:1`, `apps/desktop/src/main.tsx:35` | Renforcer |
| r. docs/INSTALL_TERMUX.md + wakelock Termux | Absente | N/A | Créer |
| s. iOS : PWA écran d'accueil (manifest, icônes Apple, meta tags) | Partielle | `apps/desktop/index.html:7-9` (meta Apple partielles), `docs/PLATEFORMES.md:7` | Renforcer |
| t. docs/INSTALL_IOS.md + limite pas de terminal local iOS | Absente | N/A | Créer |
| u. Indicateur réel via /api/health | Absente | N/A | Créer |
| v. Fonctions réseau désactivées proprement hors ligne (push, pull, paquets distants, Gemini) | Partielle | `apps/server/src/server.ts:2658` (`/api/ai/chat` AI_PROVIDER=auto), `apps/server/src/server.ts:1813` (`/api/git/push`), `apps/server/src/server.ts:1826` (`/api/git/pull`), `apps/server/src/server.ts:1433` (`/api/packages/install`) | Renforcer |
| w. `AI_PROVIDER=auto` (Gemini en ligne, modèle local sinon) | Présente | `apps/server/src/server.ts:2660` | Conserver |
| x. Cache de paquets réutilisé | Présente | `apps/server/src/server.ts:516` (`/api/packages/cached`) | Conserver |
| xb. Mode Cloud : copie locale fichiers ouverts + file de synchro + conflits | Absente | N/A | Créer |
| y. docs/HORS_LIGNE.md (tableau marche / ne marche pas par appareil) | Présente (à mettre à jour) | `docs/HORS_LIGNE.md:1` | Renforcer |
| z. Synchronisation local <-> cloud (Git ou export/import zip) | Absente | `apps/server/src/server.ts:1748` (routes `/api/git/*` existantes) | Créer |
| {. docs/SYNCHRONISATION.md | Absente | N/A | Créer |
| |. Page de téléchargement statique (bouton par système, Termux, lien web, prérequis) | Absente | N/A | Créer |
| }. Fichier de versions `latest.json` lu par la mise à jour | Absente | N/A | Créer |
| ~. CHANGELOG.md | Absente | N/A | Créer |
| ¤. docs/AUDIT_COMPLET.md (Appareil | Mode | Statut | Preuve + Étapes humaines restantes) | Présente (Lot 3) | `docs/AUDIT_COMPLET.md:1` | Mettre à jour |
| ·. Dockerfile / docker-compose / nginx.conf (serveur cloud) | Présentes | `Dockerfile:1`, `docker-compose.yml:1`, `nginx.conf:1` | Conserver |

Décisions globales :
- Pas de deuxième configuration d'emballage ni deuxième serveur : on renforce `apps/desktop` (Electron) et `apps/server` (Express) existants.
- `RAEL_MODE=local` par défaut ; serveur lié à `127.0.0.1` en mode local.
- Pas de `.env`, ni clé, ni jeton dans le dépôt.
- Ce qui ne peut pas être exécuté ici est marqué « non compilé ici » ou « à tester à la main ».
- Pas de `git push` ni `git reset` ; commit `lot6 N` après chaque bloc.
