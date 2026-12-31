# Guide d'Installation de l'IA Locale dans RAEL (Ollama / Llama.cpp)

## 1. Installation de Ollama (Recommandé)
Sur un environnement Linux / Ubuntu / Termux compatible :
```bash
curl -fsSL https://ollama.com/install.sh | sh
```
Lancez le service Ollama en arrière-plan :
```bash
ollama serve &
```
Téléchargez un modèle de code léger (ex. `deepseek-coder:1.3b` ou `qwen2.5-coder:1.5b`) :
```bash
ollama run qwen2.5-coder:1.5b
```

## 2. Test avec curl
```bash
curl -s -X POST http://localhost:11434/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{"model": "qwen2.5-coder:1.5b", "messages": [{"role": "user", "content": "Write hello world in python"}]}'
```

## 3. Configuration dans RAEL
Définissez les variables d'environnement dans le fichier `.env` du serveur :
```env
AI_PROVIDER=auto
LOCAL_AI_PORT=11434
LOCAL_AI_MODEL=qwen2.5-coder:1.5b
```
Si l'API Gemini (`GEMINI_API_KEY`) est absente ou si le réseau est coupé, RAEL basculera automatiquement sur le modèle local Ollama.
