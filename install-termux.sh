#!/usr/bin/env bash
# install-termux.sh — Installe RAEL dans Termux (proot-distro Ubuntu), en une commande.
# Usage :
#   bash install-termux.sh            # installation (ou mise à jour si déjà présent)
#   bash install-termux.sh --update   # mise à jour explicite
#   RAEL_REPO_URL=<url> bash install-termux.sh   # clone le dépôt GitHub privé (si fourni)
#
# Prérequis : Termux (F-Droid), et en option le plugin Termux:API pour le wakelock.
# Hors périmètre de cette version : un APK tout-en-un avec Linux intégré.
set -euo pipefail

RED=$'\033[0;31m'; GRN=$'\033[0;32m'; YEL=$'\033[0;33m'; RST=$'\033[0m'
info() { printf '%s%s%s\n' "$GRN" "$*" "$RST"; }
warn() { printf '%s%s%s\n' "$YEL" "$*" "$RST"; }
err()  { printf '%s%s%s\n' "$RED" "$*" "$RST" >&2; }

RAEL_HOME="${RAEL_HOME:-$HOME/rael}"
PORT="${RAEL_PORT:-3001}"

if ! command -v proot-distro >/dev/null 2>&1 && [ "${1:-}" != "--update" ]; then
  err "Termux détecté ? Ce script doit s'exécuter dans Termux (pkg)."
  err "Installez Termux depuis F-Droid, puis relancez : pkg update && pkg install proot-distro"
  exit 1
fi

update_mode=0
for arg in "$@"; do
  case "$arg" in
    --update) update_mode=1 ;;
  esac
done

info "==> Mise à jour des paquets Termux..."
pkg update -y >/dev/null 2>&1 || true
pkg install -y proot-distro nodejs git curl python >/dev/null 2>&1 || {
  err "Échec de l'installation des paquets Termux (proot-distro, nodejs, git, curl, python)."
  exit 1
}
info "==> Paquets Termux installés."

# Wakelock (plugin Termux:API optionnel)
if command -v termux-wake-lock >/dev/null 2>&1; then
  termux-wake-lock 2>/dev/null || warn "wakelock non activé (Termux:API)"
  info "==> Wakelock activé (le terminal reste allumé)."
else
  warn "Termux:API absent : wakelock non activé. Installez le plugin 'Termux:API' pour activer le wakelock."
fi

info "==> Mise à jour de Ubuntu (proot-distro)..."
if ! proot-distro list | grep -q '^ *ubuntu'; then
  proot-distro install ubuntu
else
  info "Distribution Ubuntu déjà présente."
fi

setup_ubuntu() {
  proot-distro login ubuntu -- bash -lc '
    set -e
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -y >/dev/null 2>&1 || true
    apt-get install -y curl ca-certificates git python3 >/dev/null 2>&1 || true
    if ! command -v node >/dev/null 2>&1; then
      # Node via NodeSource si apt ne fournit pas de version récente.
      curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >/dev/null 2>&1 || true
      apt-get install -y nodejs >/dev/null 2>&1 || true
    fi
    node -v || true
    npm -v || true
  '
}

info "==> Configuration de Ubuntu dans proot-distro..."
setup_ubuntu

# Préparation du code RAEL dans Ubuntu.
ensure_code() {
  proot-distro login ubuntu -- bash -lc "
    set -e
    mkdir -p '$RAEL_HOME'
    if [ -f '$RAEL_HOME/apps/server/package.json' ]; then
      echo 'Code RAEL présent.'
    elif [ -n \"\${RAEL_REPO_URL:-}\" ]; then
      if [ ! -d '$RAEL_HOME/.git' ]; then
        git clone '\$RAEL_REPO_URL' '$RAEL_HOME'
      else
        cd '$RAEL_HOME' && git pull --ff-only || true
      fi
    else
      echo '__NO_CODE__'
    fi
  "
}

if [ "$(ensure_code)" = "__NO_CODE__" ]; then
  warn "Code RAEL introuvable dans $RAEL_HOME."
  info "Placez la source RAEL dans $RAEL_HOME (ex: git clone <votre dépôt> $RAEL_HOME),"
  info "ou définissez RAEL_REPO_URL avant de relancer. Rien n'est installé côté code."
  exit 1
fi

info "==> Build du serveur RAEL dans Ubuntu..."
proot-distro login ubuntu -- bash -lc "
  set -e
  cd '$RAEL_HOME'
  npm ci --omit=dev 2>/dev/null || npm install --omit=dev
  npm run build --workspace=rael-server
"

# Commande globale `rael` (start / stop / status / update).
mkdir -p "$PREFIX/bin"
cat > "$PREFIX/bin/rael" <<EOF
#!/usr/bin/env bash
set -euo pipefail
RAEL_HOME="$RAEL_HOME"
PORT="$PORT"

ensure_ubuntu() {
  command -v proot-distro >/dev/null 2>&1 || { echo "proot-distro manquant." >&2; exit 1; }
  proot-distro list | grep -q '^ *ubuntu' || proot-distro install ubuntu
}

start() {
  ensure_ubuntu
  if curl -sf "http://127.0.0.1:\$PORT/api/health" >/dev/null 2>&1; then
    echo "RAEL déjà en cours d'exécution sur http://127.0.0.1:\$PORT"
    return 0
  fi
  proot-distro login ubuntu -- bash -lc \
    "cd '$RAEL_HOME' && RAEL_MODE=local RAEL_ROOT='$RAEL_HOME/RAEL' PORT=$PORT NODE_ENV=production nohup node apps/server/dist/server.js > '$RAEL_HOME/server.log' 2>&1 &"
  for i in \$(seq 1 40); do
    if curl -sf "http://127.0.0.1:\$PORT/api/health" >/dev/null 2>&1; then
      echo "RAEL démarré : http://127.0.0.1:$PORT"
      echo "Ouvrez RAEL dans le navigateur (ou installez la PWA)."
      return 0
    fi
    sleep 1
  done
  echo "Échec du démarrage. Journal : $RAEL_HOME/server.log" >&2
  exit 1
}

stop() {
  ensure_ubuntu
  proot-distro login ubuntu -- bash -lc "pkill -f 'apps/server/dist/server.js' 2>/dev/null || true"
  echo "RAEL arrêté."
}

status() {
  if curl -sf "http://127.0.0.1:\$PORT/api/health" >/dev/null 2>&1; then
    echo "RAEL en ligne : http://127.0.0.1:$PORT"
  else
    echo "RAEL arrêté."
  fi
}

case "\${1:-start}" in
  start) start ;;
  stop) stop ;;
  status) status ;;
  update)
    bash "\$HOME/rael/install-termux.sh" --update
    ;;
  *) echo "Usage : rael {start|stop|status|update}" >&2; exit 1 ;;
esac
EOF
chmod +x "$PREFIX/bin/rael"
info "==> Commande 'rael' créée dans \$PREFIX/bin (start/stop/status/update)."

if [ "$update_mode" = "1" ]; then
  info "==> Mise à jour demandée : mise à jour du code et du build."
  proot-distro login ubuntu -- bash -lc "cd '$RAEL_HOME' && git pull --ff-only || true && npm run build --workspace=rael-server" || true
  info "==> Mise à jour terminée. Utilisez : rael restart (voir rael start)."
fi

info ""
info "Terminé. Pour démarrer RAEL :  rael start"
info "Pour l'arrêter :               rael stop"
info "Pour vérifier :                rael status"
info "Adresse : http://127.0.0.1:$PORT"
info "Installez la PWA depuis le navigateur pour une interface installable."
