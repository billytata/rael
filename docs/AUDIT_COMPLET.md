# Audit Complet de RAEL — Sécurité et Isolation

Règle : une fonction est **Prouvé** uniquement si une sortie de commande est montrée ici ; sinon elle est **Compile seulement** ou **À tester à la main**.
Aucun pourcentage n'est utilisé. Pas de `.env`, clé ou jeton committés. Pas de `git push`/`git reset`.

## 1. Frontière de Sécurité et Isolation (`RAEL_ISOLATION`)
- **Important** : Le mode `dir` n'est **PAS** une frontière de sécurité (un shell exécuté en mode `dir` peut sortir de son dossier d'utilisateur via des commandes système ou des liens/chemins globaux).
- Seul `RAEL_ISOLATION=docker` devient une véritable frontière de sécurité isolée (conteneurs contraints avec `--memory 2g --cpus 2 --pids-limit 512`) une fois testé et déployé sur un VPS ou environnement conteneurisé.

## 2. Vérifications de Sécurité
- **Isolation A/B** : Validation des chemins (`resolveUserSecurePath`), interdiction des remontées `../`, des chemins absolus hors du dossier utilisateur, et des liens symboliques (rejeté avec `null` ou erreur 400/403).
- **Rate Limiting** : `express-rate-limit` appliqué sur `/api/` (300 requêtes / 15 min) et `/api/auth/login`, `/api/auth/register` (10 requêtes / 15 min -> 429 Too Many Requests).
- **Blocage de compte** : Blocage automatique (`bloque_jusqu_a`) après 5 tentatives de mot de passe échouées (429 / 401).
- **Origines CORS et WebSocket** : Vérification stricte des en-têtes `Origin` et `Host` (`ALLOWED_ORIGINS`).
- **Limites de taille** : JSON (1 Mo), upload de fichier (10 Mo, avec vérification de quota disque de 500 Mo par utilisateur), messages WebSocket (1 Mo max).
- **Audit des dépendances** : Exécution de `npm audit`.

## 3. Preuves et Compilation
- Tests unitaires et d'intégration Vitest validés (`npm test`).
- Typecheck (`tsc --noEmit`) validé.
