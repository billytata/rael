# RAEL — Technical Requirements Document

## 1. Décision technique initiale

Monolithe Electron modulaire : processus principal, preload, rendu React. Aucun service réseau obligatoire au démarrage.

- Frontend : React + TypeScript + Vite
- Desktop : Electron
- Éditeur : Monaco Editor
- Backend local : processus principal Electron
- Terminal : `node-pty` peut être ajouté après validation de sa compilation sur Android/Linux
- Données locales : SQLite uniquement si un stockage persistant est nécessaire
- Fichiers : File System API via IPC Electron contrôlé
- Tests : Vitest + Playwright

## 2. Processus Electron

```text
Renderer React
  -> contextBridge (API typée)
  -> IPC allowlist
  -> Main process
  -> services locaux (files, terminal, git, preview)
```

Le rendu ne reçoit jamais `require`, `process`, `child_process`, ni accès natif direct.

## 3. Modules du MVP

- `workspace`: ouverture, arborescence, métadonnées
- `editor`: onglets, Monaco, sauvegarde
- `terminal`: création, sortie, arrêt
- `git`: statut, diff, restauration
- `preview`: lancement et arrêt de prévisualisation locale
- `ai`: conversation, plan, diff, autorisations
- `memory`: contexte et décisions locales
- `snapshots`: restauration avant modification
- `security`: validation des chemins et allowlist des commandes

## 4. Contrats IPC

Chaque canal possède une enveloppe versionnée :

```ts
interface IpcResponse<T> {
  ok: boolean;
  data?: T;
  error?: { code: string; message: string };
}
```

- `workspace.open`, `workspace.tree`, `workspace.read`, `workspace.write`
- `git.status`, `git.diff`
- `terminal.executeApproved`
- `preview.start`, `preview.stop`
- `ai.plan`, `ai.applyDiff`

Les chemins sont résolus et validés sous le workspace autorisé. Toute écriture hors workspace est refusée.

## 5. Politique de commandes

Chaque commande possède un niveau : `safe`, `approval`, `blocked`.

Interdit par défaut : élévation de privilèges, `rm -rf`, formatage disque, suppression hors workspace, exécution encodée, substitution shell, redirections vers fichiers sensibles.

## 6. Modification IA

Toute modification passe par :

1. plan structuré;
2. snapshot;
3. diff;
4. autorisation utilisateur;
5. application;
6. tests;
7. rapport réel.

Aucune modification n'est annoncée réussie sans validation du diff et des commandes exécutées.

## 7. Séparation Electron / futurs moteurs EDAN

Une interface `ProviderPort` permettra ensuite d'utiliser un moteur local ou EDAN. Elle ne sera pas activée tant qu'il n'existe pas de contrat EDAN versionné accessible depuis ce dépôt.

## 8. Structure cible

```text
rael/
  apps/desktop/
    electron/
    src/
  contracts/
  docs/
  tests/
```

## 9. Critères techniques MVP

- démarrage Electron sans erreur;
- chargement de l'interface de renderer;
- build TypeScript;
- tests unitaires passants;
- aucun secret exposé au renderer;
- lecture/écriture limitée au workspace;
- terminal désactivable en configuration;
- aucune prétention de résultat sans sortie du processus exécuté.
