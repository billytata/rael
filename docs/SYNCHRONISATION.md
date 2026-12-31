# Synchronisation local <-> Cloud (RAEL)

Deux mécanismes sont disponibles, tous deux sans second serveur/emballage :
1. **Git** (déjà exposé par l'application) : `status`, `log`, `add`, `commit`, `push`, `pull`, `diff`, `restore`.
2. **Export/import d'un projet en zip** (nouveau) : `GET /api/projects/:id/export` et `POST /api/projects/import`.

En mode local (`RAEL_MODE=local`), `push`/`pull` distants sont désactivés (409) ; l'export/import zip et le
Git local fonctionnent. Le mode Cloud active push/pull distants.

## 1. Git (déjà implémenté)
Routes (serveur, authentifiées) :
- `GET  /api/git/status?dir=<chemin>`
- `GET  /api/git/log?dir=<chemin>`
- `POST /api/git/add`      `{ dir?, files? }`
- `POST /api/git/commit`   `{ dir?, message }`
- `POST /api/git/push`     `{ dir? }`  (mode Cloud uniquement ; 409 en local)
- `POST /api/git/pull`     `{ dir? }`  (mode Cloud uniquement ; 409 en local)
- `GET  /api/git/diff?dir=&file=`
- `POST /api/git/restore`  `{ dir?, files? }`

Exemple (Cloud) :
```bash
curl -X POST http://localhost:3001/api/git/commit \
  -H 'Content-Type: application/json' \
  -b cookies.txt \
  -d '{"dir":"/mon-projet","message":"mise a jour"}'
curl -X POST http://localhost:3001/api/git/push -b cookies.txt -d '{"dir":"/mon-projet"}'
curl -X POST http://localhost:3001/api/git/pull -b cookies.txt -d '{"dir":"/mon-projet"}'
```

## 2. Export / import zip (projet entier)
### Export (télécharger un projet en zip)
```bash
curl -OJ -b cookies.txt http://localhost:3001/api/projects/mon-projet/export
# -> mon-projet.zip
```

### Import (déposer un zip comme nouveau projet)
Le body est JSON : `{ "name": "mon-projet", "zipBase64": "<contenu base64 du zip>" }`.
```bash
ZIP_B64=$(base64 -w0 mon-projet.zip)
curl -X POST http://localhost:3001/api/projects/import \
  -H 'Content-Type: application/json' \
  -b cookies.txt \
  -d "{\"name\":\"mon-projet\",\"zipBase64\":\"$ZIP_B64\"}"
```
Le zip est décompressé dans un nouveau dossier utilisateur (`~/RAEL/<nom>` ou `~/RAEL/users/<id>/<nom>`
selon la racine configurée). Le nom doit respecter `[a-zA-Z0-9_-]{1,50}` et ne doit pas exister.

> `zip`/`unzip` sont requis (ajoutés au `Dockerfile`). Si absents, installez-les (`apt install zip unzip`).

## 3. Procédure recommandée
- **local -> cloud** : export zip (`/api/projects/:id/export`) puis upload/import sur le serveur Cloud
  (`/api/projects/import`), ou push Git si le dépôt distant est configuré (mode Cloud).
- **cloud -> local** : export zip côté Cloud puis import localement, ou pull Git (mode Cloud).
- **Conflits** : en cas de modification simultanée, le zip est une copie complète (pas de fusion auto).
  Sauvegardez/commitez avant d'importer; un import avec un nom existant est refusé (pas d'écrasement).
  Pour une fusion fine, utilisez Git (commit/pull/push) et résolvez les conflits Git.
- **Hors ligne** : l'export/import zip et le Git local fonctionnent en mode local (pas de réseau distant).

## 4. Synchronisation automatique des fichiers ouverts (desktop)
Quand la connexion est perdue, les fichiers ouverts du projet actif sont copiés localement
(`apps/desktop/src/offlineSync.ts`); au retour en ligne, les brouillons sont réappliqués et les conflits
sont conservés dans `<fichier>.raelsync-conflict` (sans écrasement silencieux).

> Exécution des builds/CI, Termux et iOS : voir docs correspondantes ; non compilé ici / à tester à la main.
