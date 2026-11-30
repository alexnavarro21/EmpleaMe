#!/usr/bin/env bash
# Genera docker.env con claves aleatorias. No sobrescribe uno existente.
set -euo pipefail
[[ ! -f docker.env ]] || { echo "docker.env ya existe, no se modifica."; exit 1; }

DOMINIO="${1:-}"
if [[ -n "$DOMINIO" ]]; then
  [[ "$DOMINIO" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || { echo "Dominio no válido: $DOMINIO"; exit 1; }
  # El frontend elimina "/api" de la URL para construir las rutas de archivos
  [[ "$DOMINIO" != api* ]] || { echo "El dominio no puede comenzar con 'api'."; exit 1; }
  URL="https://$DOMINIO"; SITIO="$DOMINIO"
else
  IP="$(curl -fsS -m 10 https://checkip.amazonaws.com)"
  URL="http://$IP"; SITIO=":80"
fi

umask 077
cat > docker.env <<FIN
PUBLIC_URL=$URL
SITE_ADDRESS=$SITIO
DB_PASSWORD=$(openssl rand -hex 16)
JWT_SECRET=$(openssl rand -hex 48)
S3_SECRET_ACCESS_KEY=$(openssl rand -hex 20)
GEMINI_API_KEY=
API_REPLICAS=1
FIN
echo "docker.env creado. URL de la plataforma: $URL"
