# Installation de RAEL sur iPhone / iPad (PWA — mode Cloud uniquement)

> **Limite importante** : sur iOS il n'y a **pas de terminal local**. RAEL s'utilise en **mode Cloud**
> (interface PWA installée, connexion à un serveur RAEL hébergé). Aucun APK/IPA natif avec terminal
> n'est fourni dans cette version.

## Prérequis
- Un appareil iPhone / iPad récent (Safari).
- Un **serveur RAEL accessible** (déploiement cloud / VPS). Sans serveur, la PWA ne peut pas
  connecter les fonctionnalités Cloud (fichiers distants, IA en ligne, etc.).
- Un compte RAEL (sur le serveur Cloud).

## 1. Ajouter RAEL à l'écran d'accueil
1. Ouvrez l'URL de RAEL dans **Safari** (pas dans un autre navigateur : iOS ne installe pas la PWA ailleurs).
2. Touchez le bouton **Partager** (icône carrée avec flèche vers le haut).
3. Sélectionnez **« Sur l'écran d'accueil »**.
4. Touchez **Ajouter**. L'icône RAEL apparaît sur l'écran d'accueil.

- Le manifeste (`manifest.webmanifest`), les balises Apple (`apple-mobile-web-app-capable`,
  `apple-mobile-web-app-title`, `apple-touch-icon`) et les icônes sont prévus pour ce mode.
- Icône écran d'accueil : `apple-touch-icon` (180 px) ; le manifeste fournit les icônes SVG/PNG.

## 2. Premier lancement
- Ouvrez l'icône RAEL depuis l'écran d'accueil (mode standalone).
- Connectez-vous (ou créez un compte) sur le serveur Cloud.
- L'assistant de premier lancement (langue, dossier de travail, IA) peut apparaître ; sur iOS le
  « dossier de travail » local n'existe pas : le travail se fait sur les fichiers du serveur Cloud.
- L'interface s'adapte à l'écran (iPhone portrait, iPad). Le clavier physique/iPad clavier reste utilisable
  pour la saisie, mais **pas de terminal natif**.

## 3. Fonctionnalités et limites
- **Disponible (Cloud)** : interface, fichiers distants, éditeur, IA en ligne (si configurée sur le serveur),
  Git (si le serveur Cloud le permet), PWA installable.
- **Non disponible (pas de terminal local sur iOS)** : terminal interactif local, `node-pty`, commandes
  locales, build local, install de paquets locaux. Ces fonctions nécessitent un serveur/terminal côté serveur
  ou un appareil non-iOS (desktop/Android Termux).

## 4. Mise à jour
- RAEL est mis à jour côté serveur/nuage ; l'interface PWA se met à jour via le service worker.
- Rechargez l'app (ou fermez/rouvrez) pour récupérer la nouvelle version.

## 5. Dépannage
- **L'icône ne s'installe pas** : utilisez Safari (pas Chrome/Firefox sur iOS) et vérifiez que le site est
  en HTTPS avec un manifeste/valides icônes.
- **Écran blanc / cache** : videz le cache Safari (Réglages > Safari > Effacer les données) et rouvrez.
- **Pas de terminal** : normal, voir la limite ci-dessus.

## Hors périmètre (cette version)
- App IPA native compilée avec Xcode / Swift : non distribuée ici (nécessite un Mac + Xcode).
