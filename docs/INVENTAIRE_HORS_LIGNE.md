# Inventaire du Mode Hors Ligne de RAEL

| Capacité | Statut | Fichiers concernés (chemin:ligne) | Décision |
|---|---|---|---|
| 1. Fournisseur d'IA (Gemini, local, bascule auto) | Partielle | `apps/server/src/server.ts:1530`, `apps/desktop/src/components/AIChatPanel.tsx:1` | Renforcer |
| 2. PWA / service worker / manifest / cache | Partielle | `apps/desktop/src/main.tsx:35`, `apps/desktop/src/usePwaInstall.ts:1` | Renforcer |
| 3. Indicateur en ligne / hors ligne | Complète | `apps/desktop/src/components/TopBar.tsx:42`, `apps/desktop/src/components/TopBar.tsx:223` | Ne rien faire |
| 4. Désactivation des boutons exigeant Internet | Partielle | `apps/desktop/src/components/TopBar.tsx:260`, `apps/desktop/src/components/PackagesView.tsx:1` | Renforcer |
| 5. Cache local npm/pip | Complète | `apps/server/src/server.ts:320` (`/api/packages/cached`) | Ne rien faire |
| 6. Authentification sans Internet | Partielle | `apps/server/src/server.ts:100` (SQLite `rael_auth.db`) | Renforcer |
