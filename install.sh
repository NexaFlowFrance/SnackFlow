#!/usr/bin/env bash
# =============================================================================
#  SnackFlow by NexaFlow : installation en une commande
#
#  Sur un serveur Linux (Ubuntu ou Debian), lancez simplement :
#
#    curl -fsSL https://raw.githubusercontent.com/NexaFlowFrance/snackflow/main/install.sh | sudo bash
#
#  Le script installe tout ce qu'il faut (Docker, base de données, HTTPS),
#  vous pose quelques questions, puis démarre SnackFlow.
#  Relancez-le à tout moment pour mettre SnackFlow à jour.
#
#  Installation automatisée (sans questions) : définissez SNACKFLOW_EMAIL,
#  et éventuellement SNACKFLOW_DOMAIN et SNACKFLOW_PASSWORD, avant de lancer.
# =============================================================================
set -euo pipefail

REPO_URL="${SNACKFLOW_REPO:-https://github.com/NexaFlowFrance/snackflow.git}"
INSTALL_DIR="${SNACKFLOW_DIR:-/opt/snackflow}"
BRANCH="${SNACKFLOW_BRANCH:-main}"

# --- Affichage ---------------------------------------------------------------
if [ -t 1 ]; then
  ROSE=$'\e[38;5;204m'; VIOLET=$'\e[38;5;141m'; VERT=$'\e[32m'; JAUNE=$'\e[33m'
  ROUGE=$'\e[31m'; GRAS=$'\e[1m'; FIN=$'\e[0m'
else
  ROSE=""; VIOLET=""; VERT=""; JAUNE=""; ROUGE=""; GRAS=""; FIN=""
fi
etape()  { printf '\n%s▶ %s%s\n' "$VIOLET$GRAS" "$1" "$FIN"; }
ok()     { printf '  %s✔%s %s\n' "$VERT" "$FIN" "$1"; }
info()   { printf '  %s\n' "$1"; }
alerte() { printf '  %s⚠ %s%s\n' "$JAUNE" "$1" "$FIN"; }
erreur() { printf '\n%s✖ %s%s\n\n' "$ROUGE$GRAS" "$1" "$FIN" >&2; exit 1; }

# Les questions sont lues sur le terminal, même quand le script arrive par « curl | bash »
demander() { # demander "Question" "valeur par défaut" -> REPONSE
  local q="$1" def="${2:-}"
  if [ -n "$def" ]; then printf '  %s %s[%s]%s : ' "$q" "$VIOLET" "$def" "$FIN"; else printf '  %s : ' "$q"; fi
  IFS= read -r REPONSE </dev/tty || REPONSE=""
  REPONSE="${REPONSE:-$def}"
}
demander_secret() { # demander_secret "Question" -> REPONSE
  printf '  %s : ' "$1"
  IFS= read -rs REPONSE </dev/tty || REPONSE=""
  printf '\n'
}

banniere() {
  printf '\n%s' "$ROSE$GRAS"
  cat <<'EOF'
   ____                   _     _____ _
  / ___| _ __   __ _  ___| | __|  ___| | _____      __
  \___ \| '_ \ / _` |/ __| |/ /| |_  | |/ _ \ \ /\ / /
   ___) | | | | (_| | (__|   < |  _| | | (_) \ V  V /
  |____/|_| |_|\__,_|\___|_|\_\|_|   |_|\___/ \_/\_/
EOF
  printf '%s' "$FIN"
  printf '  %sCommandes en ligne sans commission%s · by %sNexaFlow%s\n' "$GRAS" "$FIN" "$VIOLET$GRAS" "$FIN"
}

# --- Vérifications -------------------------------------------------------------
banniere

[ "$(id -u)" -eq 0 ] || erreur "Lancez ce script en administrateur : ajoutez « sudo » devant la commande."
[ "$(uname -s)" = "Linux" ] || erreur "Ce script s'utilise sur un serveur Linux (Ubuntu ou Debian conseillés)."
# Mode automatique si SNACKFLOW_EMAIL est fourni, sinon questions sur le terminal
AUTO=0; [ -n "${SNACKFLOW_EMAIL:-}" ] && AUTO=1
if [ "$AUTO" = 0 ] && [ ! -f "$INSTALL_DIR/.env" ] && ! { : </dev/tty; } 2>/dev/null; then
  erreur "Aucun terminal disponible pour répondre aux questions (ou définissez SNACKFLOW_EMAIL)."
fi

compose() { docker compose "$@"; }

ip_publique() {
  curl -fsS --max-time 5 https://api.ipify.org 2>/dev/null \
    || curl -fsS --max-time 5 https://ifconfig.me 2>/dev/null \
    || hostname -I 2>/dev/null | awk '{print $1}'
}

# --- 1. Logiciels nécessaires ---------------------------------------------------
etape "Installation des logiciels nécessaires"

if command -v apt-get >/dev/null 2>&1; then
  export DEBIAN_FRONTEND=noninteractive
  manquants=""
  for p in curl git openssl ca-certificates; do
    dpkg -s "$p" >/dev/null 2>&1 || manquants="$manquants $p"
  done
  if [ -n "$manquants" ]; then
    apt-get update -qq >/dev/null
    # shellcheck disable=SC2086
    apt-get install -y -qq $manquants >/dev/null
  fi
fi
for c in curl git openssl; do
  command -v "$c" >/dev/null 2>&1 || erreur "La commande « $c » est introuvable. Installez-la puis relancez le script."
done
ok "Outils de base"

if ! command -v docker >/dev/null 2>&1; then
  info "Installation de Docker (quelques minutes)…"
  curl -fsSL https://get.docker.com | sh >/dev/null 2>&1 || erreur "L'installation de Docker a échoué."
fi
systemctl enable --now docker >/dev/null 2>&1 || true
docker compose version >/dev/null 2>&1 || erreur "Docker Compose est absent. Installez le paquet « docker-compose-plugin »."
ok "Docker $(docker version --format '{{.Server.Version}}' 2>/dev/null || echo '')"

# --- 2. Code de SnackFlow --------------------------------------------------------
etape "Téléchargement de SnackFlow"

if [ -d "$INSTALL_DIR/.git" ]; then
  git -C "$INSTALL_DIR" fetch -q origin "$BRANCH"
  git -C "$INSTALL_DIR" reset -q --hard "origin/$BRANCH"
  ok "Mis à jour dans $INSTALL_DIR"
else
  mkdir -p "$(dirname "$INSTALL_DIR")"
  git clone -q --depth 1 --branch "$BRANCH" "$REPO_URL" "$INSTALL_DIR" \
    || erreur "Impossible de télécharger SnackFlow depuis $REPO_URL"
  ok "Installé dans $INSTALL_DIR"
fi
cd "$INSTALL_DIR"

# --- 3. Configuration (première installation uniquement) ------------------------
MISE_A_JOUR=0
if [ -f .env ]; then
  MISE_A_JOUR=1
  etape "Configuration existante conservée"
  ok "Fichier $INSTALL_DIR/.env"
else
  etape "Quelques questions pour configurer votre restaurant"
  IP=$(ip_publique || true)

  if [ "$AUTO" = 1 ]; then
    REPONSE="${SNACKFLOW_DOMAIN:-}"
  else
    echo
    info "${GRAS}Adresse du site${FIN} : un nom de domaine (ex. ${VIOLET}commande.mon-snack.fr${FIN}) permet"
    info "d'avoir un site sécurisé en HTTPS. Il doit déjà pointer vers ce serveur (${IP:-son adresse IP})."
    info "Laissez vide pour utiliser simplement l'adresse IP (sans HTTPS)."
    demander "Nom de domaine" ""
  fi
  DOMAINE=$(printf '%s' "$REPONSE" | tr '[:upper:]' '[:lower:]' | sed -E 's#^https?://##; s#/.*$##; s/[[:space:]]//g')

  [ "$AUTO" = 1 ] || echo
  while :; do
    if [ "$AUTO" = 1 ]; then REPONSE="$SNACKFLOW_EMAIL"; else demander "Votre email (pour vous connecter)" ""; fi
    EMAIL_ADMIN="$REPONSE"
    [[ "$EMAIL_ADMIN" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]] && break
    [ "$AUTO" = 1 ] && erreur "SNACKFLOW_EMAIL n'est pas une adresse email valide."
    alerte "Adresse email invalide, réessayez."
  done

  if [ "$AUTO" = 1 ]; then
    MDP_ADMIN="${SNACKFLOW_PASSWORD:-}"
    if [ -z "$MDP_ADMIN" ]; then MDP_ADMIN=$(openssl rand -base64 18 | tr -d '/+=' | cut -c1-16); MDP_GENERE=1; fi
  else
  echo
  info "Choisissez un mot de passe (10 caractères minimum)."
  info "Laissez vide pour en générer un automatiquement."
  while :; do
    demander_secret "Mot de passe"
    MDP_ADMIN="$REPONSE"
    if [ -z "$MDP_ADMIN" ]; then
      MDP_ADMIN=$(openssl rand -base64 18 | tr -d '/+=' | cut -c1-16)
      MDP_GENERE=1
      break
    fi
    if [ "${#MDP_ADMIN}" -lt 10 ]; then alerte "Trop court : 10 caractères minimum."; continue; fi
    demander_secret "Confirmez le mot de passe"
    [ "$REPONSE" = "$MDP_ADMIN" ] && break
    alerte "Les deux mots de passe sont différents, réessayez."
  done
  fi

  if [ -n "$DOMAINE" ]; then
    URL="https://$DOMAINE"
    IP_DOMAINE=$(getent ahostsv4 "$DOMAINE" 2>/dev/null | awk 'NR==1{print $1}' || true)
    if [ -n "$IP" ] && [ "$IP_DOMAINE" != "$IP" ]; then
      alerte "$DOMAINE pointe vers « ${IP_DOMAINE:-rien} » et non vers ce serveur ($IP)."
      alerte "Le certificat HTTPS sera obtenu dès que le domaine pointera ici."
    fi
  else
    URL="http://${IP:-localhost}"
  fi

  secret() { openssl rand -base64 48 | tr -d '\n/+=' | cut -c1-48; }

  umask 077
  cat > .env <<EOF
# =============================================================================
#  SnackFlow by NexaFlow : configuration générée par install.sh le $(date '+%d/%m/%Y')
#  Ne partagez jamais ce fichier : il contient vos secrets.
#  Toutes les options sont décrites dans .env.example
# =============================================================================

DEPLOYMENT_MODE=STANDALONE
# Fuseau horaire du restaurant (horaires, créneaux)
TZ=Europe/Paris
APP_URL=$URL

# Compte administrateur (créé au premier démarrage)
MASTER_ADMIN_EMAIL=$EMAIL_ADMIN
MASTER_ADMIN_PASSWORD=$MDP_ADMIN

# Secrets générés automatiquement : ne les modifiez pas
POSTGRES_PASSWORD=$(secret)
JWT_SECRET=$(secret)
ENCRYPTION_KEY=$(secret)
ENCRYPTION_KEY_VERSION=1

# Emails de confirmation de commande (optionnel, voir .env.example)
SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASSWORD=
SMTP_FROM_EMAIL=
SMTP_FROM_NAME=SnackFlow
EOF
  if [ -n "$DOMAINE" ]; then
    cat >> .env <<EOF

# HTTPS automatique avec Caddy (certificat Let's Encrypt)
DOMAIN=$DOMAINE
COMPOSE_PROFILES=https
SNACKFLOW_BIND=127.0.0.1
EOF
  else
    cat >> .env <<EOF

# Accès direct par l'adresse IP, sans HTTPS
SNACKFLOW_PORT=80
EOF
  fi
  umask 022
  ok "Configuration enregistrée dans $INSTALL_DIR/.env"
fi

# --- 4. Démarrage ----------------------------------------------------------------
etape "Démarrage de SnackFlow"

if compose pull -q app >/dev/null 2>&1; then
  ok "Image SnackFlow téléchargée"
else
  info "Image prête à l'emploi indisponible : compilation sur ce serveur (5 à 10 minutes)…"
  memoire=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo 2>/dev/null || echo 4096)
  if [ "$memoire" -lt 2048 ] && [ -z "$(swapon --show 2>/dev/null)" ]; then
    info "Mémoire faible (${memoire} Mo) : ajout d'un fichier d'échange de 2 Go."
    if [ ! -f /swapfile ]; then
      fallocate -l 2G /swapfile 2>/dev/null || dd if=/dev/zero of=/swapfile bs=1M count=2048 status=none
      chmod 600 /swapfile && mkswap /swapfile >/dev/null
      grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
    fi
    swapon /swapfile 2>/dev/null || true
  fi
  compose build -q app || erreur "La compilation a échoué. Relancez le script ; si le problème persiste, ouvrez une issue sur GitHub."
  ok "SnackFlow compilé"
fi

compose up -d --remove-orphans >/dev/null 2>&1 || compose up -d --remove-orphans
info "Attente du démarrage…"
for _ in $(seq 1 60); do
  if compose exec -T app node -e "fetch('http://127.0.0.1:3000').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1; then
    PRET=1; break
  fi
  sleep 3
done
[ "${PRET:-0}" = 1 ] || { compose logs --tail 30 app; erreur "SnackFlow ne répond pas. Les dernières lignes du journal sont affichées ci-dessus."; }
ok "SnackFlow est en ligne"

# --- 5. Récapitulatif --------------------------------------------------------------
URL_FINALE=$(grep -E '^APP_URL=' .env | cut -d= -f2-)
EMAIL_FINAL=$(grep -E '^MASTER_ADMIN_EMAIL=' .env | cut -d= -f2-)

printf '\n%s══════════════════════════════════════════════════════════════%s\n' "$ROSE" "$FIN"
if [ "$MISE_A_JOUR" = 1 ]; then
  printf '  %sSnackFlow est à jour !%s\n\n' "$GRAS" "$FIN"
else
  printf '  %sSnackFlow est installé !%s\n\n' "$GRAS" "$FIN"
fi
printf '  Votre site          %s%s%s\n' "$VIOLET$GRAS" "$URL_FINALE" "$FIN"
printf '  Espace restaurateur %s%s/login%s\n' "$VIOLET" "$URL_FINALE" "$FIN"
printf '  Identifiant         %s\n' "$EMAIL_FINAL"
if [ "${MDP_GENERE:-0}" = 1 ]; then
  printf '  Mot de passe        %s%s%s  %s(notez-le bien !)%s\n' "$GRAS" "$MDP_ADMIN" "$FIN" "$JAUNE" "$FIN"
fi
if [ "$MISE_A_JOUR" = 0 ]; then
  printf '\n  %sÀ faire maintenant%s\n' "$GRAS" "$FIN"
  printf '  1. Ouvrez votre site : il vous demande le nom de votre restaurant.\n'
  printf '  2. Connectez-vous sur /login et créez votre menu.\n'
  printf '  3. Partagez le lien (ou le QR code) à vos clients !\n'
fi
printf '\n  Mettre à jour  : relancez simplement la même commande d'"'"'installation\n'
printf '  Fichiers       : %s\n' "$INSTALL_DIR"
printf '  Aide           : https://github.com/NexaFlowFrance/snackflow\n'
printf '%s══════════════════════════════════════════════════════════════%s\n' "$ROSE" "$FIN"
printf '  SnackFlow by %sNexaFlow%s · https://snackflow.fr\n\n' "$VIOLET$GRAS" "$FIN"
