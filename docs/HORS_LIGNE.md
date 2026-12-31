# Mode Hors Ligne et En Ligne — RAEL

Le serveur expose **`/api/health`** (sans authentification) pour détecter s'il est démarré et en quel
mode (`local` / `cloud`). En mode local (`RAEL_MODE=local`, défaut), il est lié à **127.0.0.1** et les
fonctions réseau sont désactivées proprement.

## Garde-fous serveur (mode local)
- `GET /api/health` → `{ status:'ok', mode, host:'127.0.0.1', features:{...} }`.
- `POST /api/git/push` et `/api/git/pull` → **409** avec message explicite (sauf `RAEL_ALLOW_REMOTE=true`).
- `POST /api/ai/chat` → en mode local, **Gemini en ligne est désactivé** : repli sur le modèle local
  (`AI_PROVIDER=auto` : Gemini en ligne, modèle local sinon). Si le modèle local est absent → erreur explicite.
- `POST /api/packages/install` → en mode local, **`npm install --offline` / `pip install --no-index`** :
  réutilise le cache de paquets ; si absent, message indiquant de consulter `/api/packages/cached`.
- Cache de paquets : `GET /api/packages/cached` (npm `_cacache`, pip cache, apt archives).

## Table : marche / ne marche pas hors ligne (par appareil)
| Fonction | Desktop (Electron local) | Android (Termux/proot) | iOS (PWA Cloud) |
|---|---|---|---|
| Interface / PWA installable | Oui (cache SW) | Oui (PWA dans Termux) | Oui (écran d'accueil) |
| Terminal local (node-pty) | Oui | Oui (dans Ubuntu proot) | **Non** (pas de terminal local) |
| Éditeur / fichiers locaux | Oui | Oui | Non (fichiers Cloud uniquement) |
| Édition / fichiers Cloud | Oui (via serveur) | Oui | Oui (Cloud) |
| Build local | Oui (selon langage) | Oui (dans proot) | Non (pas de build local) |
| IA locale (Ollama/Llama.cpp) | Oui si modèle local | Oui si modèle local dans proot | Oui si le serveur Cloud la fournit |
| IA Gemini en ligne | Non désactivée en local (offline) | Non désactivée en local | Oui (Cloud) |
| Git pull/push distant | Non (409 en local) | Non (409 en local) | Oui (Cloud) |
| Installation de paquets distants | Non (offline cache) | Non (offline cache) | Oui (Cloud) |
| Sync local <-> Cloud (Git/zip) | Oui (manuel/zip) | Oui (manuel/zip) | Oui (Cloud) |
| File de sync + conflits (copie locale fichiers ouverts) | Oui (`offlineSync`) | Oui (offlineSync) | Partiel (cache PWA + Cloud) |

Légende : **Oui** = fonctionne hors ligne (ou en Cloud selon la colonne), **Non** = nécessite Internet/serveur
ou non disponible sur cet appareil.

## Synchronisation hors ligne (desktop / Termux)
- Quand la connexion est perdue, les fichiers ouverts du projet actif sont copiés localement (snapshot) :
  `apps/desktop/src/offlineSync.ts`.
- Au retour en ligne, les brouillons locaux sont réappliqués (file de sync) ; les conflits (fichier modifié
  côté serveur et localement) sont conservés dans `<fichier>.raelsync-conflict` sans écrasement silencieux.
- Synchronisation complète local <-> Cloud : Git (pull/push) ou export/import zip — voir `docs/SYNCHRONISATION.md`.

## État du réseau (interface)
L'indicateur « En ligne / Hors ligne » est rafraîchi via `/api/health` (et l'événement `online`/`offline`
du navigateur). Les actions réseau en mode local sont refusées avec un message explicite plutôt que silencieuses.

> Ce qui n'est pas exécuté ici (builds, termux, iOS) est marqué « non compilé ici / à tester à la main ».
