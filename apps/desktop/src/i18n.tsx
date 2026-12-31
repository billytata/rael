type Lang = 'fr' | 'en';

const dictionaries: Record<Lang, Record<string, string>> = {
  fr: {
    // Onglets
    'tab.terminal': 'Terminal',
    'tab.editeur': 'Éditeur',
    'tab.fichiers': 'Fichiers',
    'tab.git': 'Git',
    'tab.conteneurs': 'Conteneurs',
    'tab.snapshots': 'Snapshots',
    'tab.extensions': 'Extensions',
    'tab.serveur': 'Serveur & Web',
    'tab.paquets': 'Paquets',

    // TopBar
    title: 'RAEL',
    langFr: 'FR',
    langEn: 'EN',
    install: 'Installer',

    // Auth
    'auth.loginTitle': 'Connexion à RAEL',
    'auth.registerTitle': 'Créer un compte RAEL',
    'auth.email': 'Email',
    'auth.password': 'Mot de passe',
    'auth.loginBtn': 'Se connecter',
    'auth.registerBtn': "Créer un compte",
    'auth.switchToRegister': "Vous n'avez pas de compte ? S'inscrire",
    'auth.switchToLogin': 'Vous avez déjà un compte ? Se connecter',
    'auth.logout': 'Déconnexion',
    help: 'Aide',
    settings: 'Réglages',
    ia: 'IA',
    onlineOne: 'développeur en ligne',
    onlineMany: 'développeurs en ligne',

    // Réglages
    'settings.theme': 'Thème',
    'settings.themeDark': 'Sombre',
    'settings.themeLight': 'Clair',
    'settings.fontSize': 'Taille de police du terminal',
    'settings.fontSizePx': 'px',
    'common.ok': 'OK',
    'common.backToTerminal': 'Retour au Terminal',
    'common.send': 'Envoyer',

    // Terminal
    'terminal.placeholder': 'Écrire commande ou code ici…',
    'terminal.enter': 'Entrée',
    'terminal.toolbar.new': 'Nouveau terminal',
    'terminal.toolbar.lock': 'Verrou',
    'terminal.toolbar.selection': 'Sélection',
    'terminal.toolbar.keyboard': 'Clavier',
    'terminal.toolbar.copy': 'Copier',
    'terminal.toolbar.paste': 'Coller',
    'terminal.toolbar.theme': 'Thème',
    'terminal.help': 'Commandes disponibles : help, clear, echo <texte>, date',
    'terminal.notFound': 'commande introuvable: {value}',
    'terminal.date': 'Date et heure',

    // Overlay de sélection
    'selection.copyAll': 'Tout copier',
    'selection.copyLast50': 'Copier les 50 dernières lignes',
    'selection.copySelection': 'Copier la sélection',
    'selection.close': 'Fermer',
    'copy.success': 'Copié',
    'copy.error': 'Échec de la copie',
    'copy.noSelection': 'Aucune sélection',
    'paste.error': 'Refus de permission du presse-papier',

    // Clavier virtuel
    'keyboard.essentials': 'Essentiels',
    'keyboard.symbols': 'Symboles',
    'keyboard.commands': 'Commandes',

    // Installation PWA
    'install.browserMenu': "Menu du navigateur → Ajouter à l'écran d'accueil",

    // IA
    'ia.panel': 'IA',
    'ia.chat': 'Discussion IA',
    'ia.messagePlaceholder': 'Écrivez votre message…',
    'ia.send': 'Envoyer',
    'ia.insert': 'Insérer dans le terminal',
    'ia.missingKey': 'Clé API Gemini absente. Définissez GEMINI_API_KEY côté serveur.',
    'ia.error': 'Erreur de l’IA : {message}',

    'error.tabCrash': 'Une erreur est survenue dans cet onglet.',
    'error.reloadTab': 'Recharger cet onglet',
    'terminal.maxSessions': 'Limite de 8 sessions atteinte.',
    'terminal.confirmClose': 'Une commande est en cours. Voulez-vous vraiment fermer cette session ?',
    'terminal.renamePrompt': 'Nouveau nom pour la session :',

    // Mode Hors Ligne
    'offline.online': 'En ligne',
    'offline.offline': 'Hors ligne',
    'offline.panelTitle': 'État de connexion & Hors ligne',
    'offline.available': 'Disponible hors ligne',
    'offline.needsInternet': 'Nécessite Internet',
    'offline.queue': "File d'attente des actions",
    'offline.queueEmpty': 'Aucune action en attente.',
    'offline.enqueue': 'Mettre en attente',
    'offline.offlineActionMsg': 'Action mise en attente (mode hors ligne).',
    'offline.prepareOffline': 'Préparer le mode hors ligne',
    'offline.cachedPackages': 'Paquets disponibles hors ligne',
    'update.available': 'Nouvelle version disponible !',
    'editor.draftRestored': 'Brouillon de l’éditeur restauré depuis la sauvegarde locale.',

    // Projets et Paquets (Langages par projet)
    'projects.title': 'Projet Actif',
    'projects.choose': 'Choisir un projet',
    'projects.create': 'Créer un projet',
    'projects.createPrompt': 'Nom du nouveau projet :',
    'projects.detected': 'Langages détectés',
    'projects.installDetected': 'Installer pour ce projet',
    'projects.installAll': 'Installer tout ce que ce projet demande',
    'projects.saveEnv': "Enregistrer l'environnement dans rael.json",
    'projects.readrael': 'Lire / Appliquer rael.json',
    'projects.miseInstall': 'Installer mise (gestionnaire de versions)',
    'projects.newProjectBtn': '+ Nouveau projet',
    'projects.wizardTitle': 'Assistant Nouveau Projet',
    'projects.step1Name': '1. Nom du projet (lettres, chiffres, tirets)',
    'projects.step2Model': '2. Choisir un modèle',
    'projects.step3Confirm': '3. Confirmation',
    'projects.model.empty': 'Vide',
    'projects.model.website': 'Site web (HTML/CSS/JS)',
    'projects.model.node': 'Node.js (package.json, index.js)',
    'projects.model.express': 'API Express',
    'projects.model.python': 'Python (main.py, requirements.txt)',
    'projects.model.flask': 'Python Flask',
    'projects.model.bot': 'Bot simple',
    'projects.model.game': 'Jeu JavaScript (canvas)',
    'projects.model.expo': 'Expo / React Native (TypeScript)',
    'projects.model.flutter': 'Flutter (Dart)',
    'projects.model.capacitor': 'Capacitor Android web-app',
    'projects.model.pwa': 'Progressive Web App installable',
    'projects.model.tauri': 'Bureau (Electron / Tauri)',
    'projects.model.go': 'Go (go.mod, main.go)',
    'projects.model.rust': 'Rust (Cargo.toml, main.rs)',
    'projects.model.cpp': 'C / C++ (CMakeLists.txt)',
    'projects.installRequired': 'Installer les langages requis',
    'projects.rename': 'Renommer',
    'projects.delete': 'Supprimer',
    'projects.confirmDelete': 'Voulez-vous vraiment supprimer ce projet ?',
    'projects.errorInvalidName': 'Nom de projet invalide (lettres, chiffres, tirets uniquement)',
    'projects.errorAlreadyExists': 'Ce nom de projet existe déjà.',
    'packages.catalog': 'Catalogue de paquets',
    'packages.downloadInstall': 'Télécharger et installer',
    'packages.scopeProject': 'Ce projet',
    'packages.scopeGlobal': 'Tout RAEL',
    'packages.version': 'Version',
    'packages.progress': 'Progression',
    'packages.logs': 'Journal',
    'packages.cancel': 'Annuler',
    'packages.errorArm64': 'Erreur : paquet indisponible pour l’architecture ARM64 ou échec du téléchargement.',
    'status.loading': 'Chargement en cours…',
    'status.empty': 'Aucun élément trouvé.',
    'status.error': 'Une erreur est survenue.',

    // Extensions store
    'store.tab.installed': 'Installées',
    'store.tab.browse': 'Boutique',
    'store.searchPlaceholder': 'Rechercher des extensions...',
    'store.offlineBanner': 'Résultats hors ligne (connexion perdue)',
    'store.category.all': 'Tous',
    'store.category.themes': 'Thèmes',
    'store.category.languages': 'Langages',
    'store.category.formatters': 'Formateurs',
    'store.category.linters': 'Linters',
    'store.category.snippets': 'Snippets',
    'store.category.debuggers': 'Débogueurs',
    'store.category.others': 'Autres',
    'store.sort.downloads': 'Populaires',
    'store.sort.rating': 'Mieux notées',
    'store.sort.recent': 'Récentes',
    'store.details': 'Détails & README',
    'store.install': 'Installer',
    'store.uninstall': 'Désinstaller',
    'store.downloads': 'Téléchargements',
    'store.rating': 'Note',

    // Assistant premier lancement
    'wizard.title': 'Premier lancement — RAEL',
    'wizard.subtitle': 'Configurez RAEL en moins d’une minute.',
    'wizard.stepLanguage': 'Langue',
    'wizard.stepWorkDir': 'Dossier de travail',
    'wizard.stepAI': 'Assistant IA',
    'wizard.stepFinish': 'Terminé',
    'wizard.aiOnline': 'IA en ligne (Gemini)',
    'wizard.aiLocal': 'IA locale (Ollama / Llama.cpp)',
    'wizard.aiBoth': 'En ligne et locale',
    'wizard.aiNone': 'Aucune IA',
    'wizard.workDirLinuxMac': '~/RAEL (Linux / Mac)',
    'wizard.workDirWindows': 'Documents\\\\RAEL (Windows)',
    'wizard.workDirPlaceholder': 'Chemin du dossier de travail',
    'wizard.btnNext': 'Suivant',
    'wizard.btnBack': 'Précédent',
    'wizard.btnFinish': 'Terminer',
    'wizard.openLastProject': 'Ouvrir le dernier projet',
    'wizard.modeLocal': 'Mode local (hors réseau)',
    'wizard.done': 'RAEL est prêt.',
  },
  en: {
    'auth.loginTitle': 'Sign in to RAEL',
    'auth.registerTitle': 'Sign up for RAEL',
    'auth.email': 'Email',
    'auth.password': 'Password',
    'auth.loginBtn': 'Sign In',
    'auth.registerBtn': 'Sign Up',
    'auth.switchToRegister': "No account? Sign up",
    'auth.switchToLogin': 'Already have an account? Sign in',
    'auth.logout': 'Sign Out',
    'tab.terminal': 'Terminal',
    'tab.editeur': 'Editor',
    'tab.fichiers': 'Files',
    'tab.git': 'Git',
    'tab.conteneurs': 'Containers',
    'tab.snapshots': 'Snapshots',
    'tab.extensions': 'Extensions',
    'tab.serveur': 'Server & Web',
    'tab.paquets': 'Packages',

    // TopBar
    title: 'RAEL',
    langFr: 'FR',
    langEn: 'EN',
    install: 'Install',
    help: 'Help',
    settings: 'Settings',
    ia: 'AI',
    onlineOne: 'developer online',
    onlineMany: 'developers online',

    // Réglages
    'settings.theme': 'Theme',
    'settings.themeDark': 'Dark',
    'settings.themeLight': 'Light',
    'settings.fontSize': 'Terminal font size',
    'settings.fontSizePx': 'px',
    'common.ok': 'OK',
    'common.backToTerminal': 'Back to Terminal',
    'common.send': 'Send',

    // Terminal
    'terminal.placeholder': 'Type command or code here…',
    'terminal.enter': 'Enter',
    'terminal.toolbar.new': 'New terminal',
    'terminal.toolbar.lock': 'Lock',
    'terminal.toolbar.selection': 'Selection',
    'terminal.toolbar.keyboard': 'Keyboard',
    'terminal.toolbar.copy': 'Copy',
    'terminal.toolbar.paste': 'Paste',
    'terminal.toolbar.theme': 'Theme',
    'terminal.help': 'Available commands: help, clear, echo <text>, date',
    'terminal.notFound': 'command not found: {value}',
    'terminal.date': 'Date and time',

    // Overlay de sélection
    'selection.copyAll': 'Copy all',
    'selection.copyLast50': 'Copy last 50 lines',
    'selection.copySelection': 'Copy selection',
    'selection.close': 'Close',
    'copy.success': 'Copied',
    'copy.error': 'Copy failed',
    'copy.noSelection': 'No selection',
    'paste.error': 'Clipboard permission denied',

    // Clavier virtuel
    'keyboard.essentials': 'Essentials',
    'keyboard.symbols': 'Symbols',
    'keyboard.commands': 'Commands',

    // Installation PWA
    'install.browserMenu': 'Browser menu → Add to home screen',

    // IA
    'ia.panel': 'AI',
    'ia.chat': 'AI chat',
    'ia.messagePlaceholder': 'Write your message…',
    'ia.send': 'Send',
    'ia.insert': 'Insert into terminal',
    'ia.missingKey': 'Gemini API key missing. Set GEMINI_API_KEY on the server.',
    'ia.error': 'AI error: {message}',

    'error.tabCrash': 'An error occurred in this tab.',
    'error.reloadTab': 'Reload this tab',
    'terminal.maxSessions': 'Reached the limit of 8 sessions.',
    'terminal.confirmClose': 'A command is running. Do you really want to close this session?',
    'terminal.renamePrompt': 'New name for the session:',

    // Offline mode
    'offline.online': 'Online',
    'offline.offline': 'Offline',
    'offline.panelTitle': 'Connection & Offline Status',
    'offline.available': 'Available offline',
    'offline.needsInternet': 'Requires Internet',
    'offline.queue': 'Action Queue',
    'offline.queueEmpty': 'No pending actions.',
    'offline.enqueue': 'Enqueue action',
    'offline.offlineActionMsg': 'Action enqueued (offline mode).',
    'offline.prepareOffline': 'Prepare offline mode',
    'offline.cachedPackages': 'Packages available offline',
    'update.available': 'New version available!',
    'editor.draftRestored': 'Editor draft restored from local storage.',

    // Projects and Packages (Project languages)
    'projects.title': 'Active Project',
    'projects.choose': 'Choose a project',
    'projects.create': 'Create a project',
    'projects.createPrompt': 'New project name:',
    'projects.detected': 'Detected Languages',
    'projects.installDetected': 'Install for this project',
    'projects.installAll': 'Install everything this project requests',
    'projects.saveEnv': 'Save environment to rael.json',
    'projects.readrael': 'Read / Apply rael.json',
    'projects.miseInstall': 'Install mise (version manager)',
    'projects.newProjectBtn': '+ New project',
    'projects.wizardTitle': 'New Project Wizard',
    'projects.step1Name': '1. Project name (letters, numbers, hyphens)',
    'projects.step2Model': '2. Choose a template',
    'projects.step3Confirm': '3. Confirmation',
    'projects.model.empty': 'Empty',
    'projects.model.website': 'Website (HTML/CSS/JS)',
    'projects.model.node': 'Node.js (package.json, index.js)',
    'projects.model.express': 'Express API',
    'projects.model.python': 'Python (main.py, requirements.txt)',
    'projects.model.flask': 'Python Flask',
    'projects.model.bot': 'Simple Bot',
    'projects.model.game': 'JavaScript Game (canvas)',
    'projects.model.expo': 'Expo / React Native (TypeScript)',
    'projects.model.flutter': 'Flutter (Dart)',
    'projects.model.capacitor': 'Capacitor Android web-app',
    'projects.model.pwa': 'Progressive Web App installable',
    'projects.model.tauri': 'Desktop (Electron / Tauri)',
    'projects.model.go': 'Go (go.mod, main.go)',
    'projects.model.rust': 'Rust (Cargo.toml, main.rs)',
    'projects.model.cpp': 'C / C++ (CMakeLists.txt)',
    'projects.installRequired': 'Install required languages',
    'projects.rename': 'Rename',
    'projects.delete': 'Delete',
    'projects.confirmDelete': 'Do you really want to delete this project?',
    'projects.errorInvalidName': 'Invalid project name (letters, numbers, hyphens only)',
    'projects.errorAlreadyExists': 'This project name already exists.',
    'packages.catalog': 'Package Catalog',
    'packages.downloadInstall': 'Download and Install',
    'packages.scopeProject': 'This project',
    'packages.scopeGlobal': 'All RAEL',
    'packages.version': 'Version',
    'packages.progress': 'Progress',
    'packages.logs': 'Logs',
    'packages.cancel': 'Cancel',
    'packages.errorArm64': 'Error: package unavailable for ARM64 architecture or download failed.',
    'status.loading': 'Loading…',
    'status.empty': 'No items found.',
    'status.error': 'An error occurred.',

    // Extensions store
    'store.tab.installed': 'Installed',
    'store.tab.browse': 'Store',
    'store.searchPlaceholder': 'Search extensions...',
    'store.offlineBanner': 'Offline results (connection lost)',
    'store.category.all': 'All',
    'store.category.themes': 'Themes',
    'store.category.languages': 'Languages',
    'store.category.formatters': 'Formatters',
    'store.category.linters': 'Linters',
    'store.category.snippets': 'Snippets',
    'store.category.debuggers': 'Debuggers',
    'store.category.others': 'Others',
    'store.sort.downloads': 'Popular',
    'store.sort.rating': 'Top Rated',
    'store.sort.recent': 'Recent',
    'store.details': 'Details & README',
    'store.install': 'Install',
    'store.uninstall': 'Uninstall',
    'store.downloads': 'Downloads',
    'store.rating': 'Rating',

    // Assistant premier lancement
    'wizard.title': 'First launch — RAEL',
    'wizard.subtitle': 'Set up RAEL in under a minute.',
    'wizard.stepLanguage': 'Language',
    'wizard.stepWorkDir': 'Working directory',
    'wizard.stepAI': 'AI assistant',
    'wizard.stepFinish': 'Done',
    'wizard.aiOnline': 'Online AI (Gemini)',
    'wizard.aiLocal': 'Local AI (Ollama / Llama.cpp)',
    'wizard.aiBoth': 'Online and local',
    'wizard.aiNone': 'No AI',
    'wizard.workDirLinuxMac': '~/RAEL (Linux / Mac)',
    'wizard.workDirWindows': 'Documents\\RAEL (Windows)',
    'wizard.workDirPlaceholder': 'Working directory path',
    'wizard.btnNext': 'Next',
    'wizard.btnBack': 'Back',
    'wizard.btnFinish': 'Finish',
    'wizard.openLastProject': 'Open last project',
    'wizard.modeLocal': 'Local mode (offline)',
    'wizard.done': 'RAEL is ready.',
  },
};

const DEFAULT_LANG: Lang = 'fr';

const storedLang = (): Lang => {
  if (typeof localStorage === 'undefined') return DEFAULT_LANG;
  const raw = localStorage.getItem('rael-lang');
  return raw === 'fr' || raw === 'en' ? raw : DEFAULT_LANG;
};

interface I18nContextType {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: string, values?: Record<string, string | number>) => string;
}

import { createContext, useContext, useCallback, useEffect, useMemo, useState, ReactNode } from 'react';

const I18nContext = createContext<I18nContextType | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(DEFAULT_LANG);

  useEffect(() => {
    setLangState(storedLang());
  }, []);

  const setLang = useCallback(
    (next: Lang) => {
      setLangState(next);
      try {
        localStorage.setItem('rael-lang', next);
      } catch {}
    },
    [],
  );

  const dict = useMemo(() => dictionaries[lang], [lang]);

  const t = useCallback(
    (key: string, values?: Record<string, string | number>): string => {
      let text = dict[key] ?? key;
      if (values) {
        text = text.replace(/\{(\w+)\}/g, (_match, name) => String(values[name] ?? ''));
      }
      return text;
    },
    [dict],
  );

  return (
    <I18nContext.Provider value={{ lang, setLang, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useT(): I18nContextType {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useT must be used within an I18nProvider');
  }
  return ctx;
}

export type { Lang };
export { I18nContext };
