# Guide des Plateformes et Emballages Natifs — RAEL

## 1. Support Multi-Plateforme (Web, Desktop, Mobile)
- **Responsive Web & PWA** : Interface adaptée pour téléphones, tablettes et ordinateurs. Navigation tactile et souris optimisée. Clavier virtuel intégré pour les environnements tactiles (`VirtualKeyboard.tsx`).
- **PWA Installable** :
  - **Android / Windows / Mac / Linux (Chrome, Edge, Firefox)** : Installable directement depuis le navigateur via le prompt PWA (géré par `usePwaInstall.ts`) ou le menu du navigateur (« Installer l'application »).
  - **iOS (iPhone / iPad)** : Ouvrir le site dans Safari, toucher le bouton de partage (icône de partage), puis sélectionner « Sur l'écran d'accueil ».

## 2. Emballages Natifs (Configurations — Non compilé ici)
- **Android (APK / AAB)** : Support via Capacitor (`capacitor.config.json`) ou TWA. (Compilation nécessitant le SDK Android natif ou un service cloud, marqué « non compilé ici »).
- **Windows, Mac et Linux (Desktop)** : Emballage natif via Electron (`npm run start` / `electron .`) ou Tauri. Le script Electron est pleinement opérationnel dans `apps/desktop`.
- **iOS (macOS / iOS)** : L'application iOS exige un Mac avec Xcode (marqué « non compilé ici » sur l'environnement Linux actuel).
- **Déploiement Serveur / Cloud (VPS)** : Déploiement via Docker et Docker Compose (voir `Dockerfile` et `docker-compose.yml`).

## 3. Desktop (Electron) — emballage natif
- **Serveur local embarqué** : le processus Electron (`apps/desktop/electron/main.ts`) lance le serveur Express buildé (`apps/server/dist/server.js`) en `RAEL_MODE=local` sur `127.0.0.1`, attend `/api/health`, puis ouvre la fenêtre. Pas de CDN, pas d'accessibilité réseau en local.
- **Installateurs** : `electron-builder` (config `apps/desktop/electron-builder.json`) produit :
  - Windows : NSIS (`nsis`, avec choix de dossier) + portable (`portable`).
  - Mac : `dmg` (+ `zip`).
  - Linux : `AppImage` + `deb`.
  - Sortie : `apps/desktop/dist-electron/`.
- **Icônes** : `apps/desktop/build/icons/` (PNG + `icon.ico` générés par `build/generate-icons.cjs`). L'`.icns` est produit sur macOS via `iconutil` depuis un `iconset` (non compilé sur Linux).
- **node-pty** : compilation native selon le système (`node-gyp` + toolchain). En production, le module doit être présent dans le runtime ; à l'installation, utiliser des binaires précompilés ou compiler sur la machine cible. En cas d'échec, le serveur bascule sur un fallback `script`/`bash`.
- **Mise à jour automatique désactivable** : `electron-updater` est présent mais **désactivée par défaut** ; active via `RAEL_AUTO_UPDATE=true`. Le download/install sont désactivés (`autoDownload=false`, `autoInstallOnAppUpdate=false`).
- **Choix du shell** : détection par système (PowerShell par défaut sur Windows, `bash` si WSL/Git Bash détecté, `zsh` si présent puis `bash` sur Linux/Mac), surchargeable via `RAEL_SHELL` / réglages (`~/.config/.../rael-config.json` ou `userData/rael-config.json`). Testée à la main sur chaque plateforme.

## 4. Signature des installateurs (étape humaine)
La signature des installateurs (certificats) est une **étape humaine** obligatoire avant publication :
- **Windows** : code signing avec un certificat Authenticode (OV/EV) fourni par l'éditeur. Les variables de signature (compte de signature, certificat) sont saisies par l'humain ; aucune clé n'est stockée dans le dépôt.
- **Mac** : développeur Apple + certificat de signature « Developer ID Application » + notarisation (Apple notary). Le `.dmg` doit être signé et notarisé pour éviter les avertissements Gatekeeper.
- **Linux** : signage GPG/Sigstore selon le dépôt (facultatif selon le distributeur).
- Procedure : générer/exporter le certificat côté humain, définir les variables d'environnement de signature dans le pipeline CI (secrets GitHub), construire avec le profil de signature correspondant. Aucun secret ou clé n'est committé.

## 5. Workflow CI
`.github/workflows/build-desktop.yml` : matrice `windows-latest`, `macos-latest`, `ubuntu-latest`, construit le serveur + desktop puis les installateurs et upload les artefacts. **Marqué « non exécuté ici »** (build CI non exécuté dans cet environnement).

## 6. Build local
- Serveur : `npm --prefix apps/server run build` (`tsc` → `apps/server/dist`).
- Desktop : `npm run build` (compile Electron `dist-electron/`, build serveur, Vite `dist/`).
- Installateurs : `npx electron-builder --publish never` dans `apps/desktop`.

