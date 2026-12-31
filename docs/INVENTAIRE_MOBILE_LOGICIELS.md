# Inventaire Mobile & Logiciels

| Capacité | Statut | Fichiers (chemin:ligne) | Décision |
|---|---|---|---|
| 1. Modèles de projet (Expo, Flutter, Capacitor, Tauri, Python/PyInstaller, Java, Go, Rust, C/C++) | Partielle | `apps/server/src/server.ts:180` (templates de base existants) | Renforcer (ajouter les nouveaux templates dans le registre existant) |
| 2. Détection d'outils (Node, Python, JDK, Gradle, Android SDK, Flutter, Go, Rust, gcc/cmake) | Partielle | `apps/server/src/server.ts:850` (`/api/runtimes`) | Renforcer (étendre aux outils manquants avec message d'environnement non supporté) |
| 3. Pipeline de build unique (bouton "Compiler", file d'attente, logs live) | Absente | `apps/server/src/server.ts`, `PackagesView.tsx` | Créer |
| 4. Livraison sécurisée (dossier builds/, téléchargement authentifié, pas de clé en clair) | Absente | `apps/server/src/server.ts` | Créer |
| 5. Aperçu mobile / simulation | Partielle | `ServerWebView.tsx` | Renforcer |
| 6. Support iOS | Absente | `docs/ENVIRONNEMENTS_BUILD.md` | Documenter (nécessite Mac) |
| 7. Images Docker sandbox par famille d'outils | Absente | `docs/ENVIRONNEMENTS_BUILD.md` | Créer |
| 8. Contexte IA enrichi (/api/ai/chat) | Partielle | `apps/server/src/server.ts:1610` | Renforcer |
| 9. Tests de build / compilation | Partielle | Tests locaux exécutables | Renforcer |
