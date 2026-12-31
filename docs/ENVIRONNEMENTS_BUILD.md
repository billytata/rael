# Environnements de Build & Images Docker pour RAEL

Pour le mode de production `RAEL_ISOLATION=docker`, RAEL s'appuie sur des images sandbox spécialisées par famille d'outils :

1. **node-web** (`rael/sandbox-node:latest`) : Node.js 22, pnpm, npm, yarn, Vite, TypeScript, Capacitor. (RAM requise : 512 Mo, Disque : 1 Go).
2. **android** (`rael/sandbox-android:latest`) : OpenJDK 17, Android SDK 34, Gradle 8, outils Flutter / Expo CLI. (RAM requise : 2 Go, Disque : 4 Go).
3. **python** (`rael/sandbox-python:latest`) : Python 3.12, pip, venv, PyInstaller, Poetry. (RAM requise : 512 Mo, Disque : 1 Go).
4. **native** (`rael/sandbox-native:latest`) : GCC, G++, CMake, Make, Rust, Go. (RAM requise : 1 Go, Disque : 2 Go).

## Spécificité iOS
La compilation iOS (`.ipa`, Xcode) nécessite obligatoirement macOS et un certificat de signature Apple. RAEL fournit le projet configuré (Expo/Capacitor/React Native) dans `builds/`, mais la compilation effective doit être effectuée sur un Mac ou via un service CI/CD tiers (ex. EAS Build, GitHub Actions macOS runner).
