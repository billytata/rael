# Inventaire Lot 4 — Hors Ligne et Résilience

| Capacité | Statut | Fichiers (chemin:ligne) | Décision |
|---|---|---|---|
| a. PWA | Partielle | `apps/desktop/public/sw.js:1`, `apps/desktop/public/manifest.webmanifest:1`, `apps/desktop/src/main.tsx:35`, `apps/desktop/src/usePwaInstall.ts:1` | Renforcer |
| b. Fichiers hors ligne (IndexedDB cache & queue) | Absente | N/A | Créer |
| c. Indicateur En ligne/Hors ligne | Complète | `apps/desktop/src/components/TopBar.tsx:42`, `apps/desktop/src/components/TopBar.tsx:223` | Ne rien faire |
| d. IA (`AI_PROVIDER=auto` & local fallback) | Partielle | `apps/server/src/server.ts:2538`, `docs/IA_LOCALE.md:1` | Renforcer |
| e. `docs/HORS_LIGNE.md` | Absente | N/A | Créer |
