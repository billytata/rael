# Installation de RAEL sur Android (Termux) — pas à pas

> Cette version propose **RAEL dans Termux via proot-distro (Ubuntu)**.
> Un **APK tout-en-un avec Linux intégré est hors périmètre** de cette version.

## Prérequis
- **Termux** installé depuis **F-Droid** (pas depuis le Play Store, qui est périmé pour Termux).
- En option, le plugin **Termux:API** (pour le wakelock et certains appels matériels).
- De la place disque (~1–2 Go) et une connexion Internet pour l'installation.

## 1. Installer en une commande
Dans Termux :

```bash
# Récupère le script (à adapter : chemin du fichier install-termux.sh sur votre appareil)
# Puis, depuis le dossier contenant install-termux.sh :
bash install-termux.sh
```

Le script :
1. met à jour les paquets Termux et installe `proot-distro`, `nodejs`, `git`, `curl`, `python3` ;
2. installe **Ubuntu** via `proot-distro` ;
3. installe/configure Node dans l'Ubuntu proot ;
4. build le serveur RAEL (`apps/server`) ;
5. crée la commande globale **`rael`** (`start` / `stop` / `status` / `update`) dans `$PREFIX/bin`.

Si le code RAEL n'est pas présent, placez-le dans `~/rael` ou définissez `RAEL_REPO_URL` avant de lancer le script :

```bash
RAEL_REPO_URL=<votre-depot-git> bash install-termux.sh
```

## 2. Démarrer / arrêter / vérifier

```bash
rael start      # lance le serveur local et affiche http://127.0.0.1:3001
rael status     # vérifie si le serveur est en ligne
rael stop       # arrête le serveur
```

- Adresse : **http://127.0.0.1:3001** (le serveur est lié à `127.0.0.1`, mode local, hors ligne).
- Ouvrez cette adresse dans le navigateur de Termux ou dans un navigateur externe sur le même appareil.
- Pour une interface **installable**, utilisez « Ajouter à l'écran d'accueil » (PWA) dans le navigateur.

## 3. Wakelock Termux (empêcher l'extinction)
Le wakelock évite que Termux/le doze suspende le serveur quand l'écran s'éteint.

- Le script active le wakelock si le plugin **Termux:API** est présent (`termux-wake-lock`).
- Pour l'activer manuellement :
  ```bash
  termux-wake-lock
  ```
- Pour le désactiver :
  ```bash
  termux-wake-unlock
  ```
- Sans Termux:API, le wakelock ne peut pas être activé par le script (message d'avertissement).

## 4. Mise à jour
```bash
rael update     # met à jour le code et le build du serveur
# ou, après modification du code :
cd ~/rael && git pull --ff-only && npm run build --workspace=rael-server
```

## 5. Interface tablette et clavier physique
- La PWA est **installable** (manifest, service worker). Sur écran large (≥ 900 px), l'interface affiche **deux panneaux** : fichiers/éditeur à gauche et terminal à droite.
- Le **clavier physique** (Bluetooth/USB) fonctionne avec le terminal ; le clavier virtuel tactile reste disponible via le terminal.
- L'orientation du manifeste est `any` (portrait/landscape) pour les tablettes.

## 6. Dépannage
- **`proot-distro` introuvable** : `pkg install proot-distro`.
- **Node absent dans Ubuntu** : le script installe NodeSource ; vérifiez avec `proot-distro login ubuntu -- node -v`.
- **Build échoue** : `proot-distro login ubuntu -- cd ~/rael && npm install --omit=dev && npm run build --workspace=rael-server`.
- **Port déjà utilisé** : `RAEL_PORT=3002 rael start`.
- **Serveur arrêté après suspension** : activez le wakelock (section 3) et gardez Termux en arrière-plan.

## Hors périmètre (cette version)
- **APK tout-en-un avec Linux intégré** (sans Termux/proot) : non distribué dans cette version.
- Build natif d'une APK via Android SDK/Android Studio : non compilé ici (nécessite un environnement Android).
