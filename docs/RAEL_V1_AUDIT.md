# RAEL 1.0 — Audit versions (phase 1)

## Éditeur
- @codemirror/state 6.7.6
- @codemirror/view 6.44.5
- @codemirror/lang-html 6.4.12
- @codemirror/lang-css 6.3.1
- @codemirror/lang-javascript 6.2.5
- @codemirror/lang-python 6.2.1 (paquet officiel CodeMirror, support Python)

## Stockage / ZIP
- idb 8.0.4
- jszip 3.10.2

## Python navigateur
- pyodide : dist-tag stable-0.29 = 0.29.5 (choisi pour stabilité hors ligne; évite le tag latest 314.0.8 qui est une version de pré-release/numérotation atypique et moins testée pour le mode hors ligne)
- latest = 314.0.8 (à éviter pour offline)

## Décisions
- Web statique uniquement (GitHub Pages) : masquer fonctions serveur Express/SQLite sans supprimer le code.
- Aucun CDN : héberger CodeMirror, Pyodide, idb, jszip avec l'app.
- Bac à sable : iframe sandbox + Web Worker.

## À vérifier
- Versions exactes @codemirror/lang-python (ou alternative).
- Taille bundle Pyodide pour offline.
