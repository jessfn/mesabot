#!/usr/bin/env bash
# Instala o actualiza MesaBot en el VPS. Ejecutar como root: bash deploy/instalar.sh
set -euo pipefail

DIR=/var/www/mesabot
APP=mesadeservicio.geodatos.com.mx
API=apimesaservicio.geodatos.com.mx
BASE=mesaservicio
PUERTO=4100

paso() { printf '\n== %s\n' "$1"; }
fallar() { echo "ERROR: $1" >&2; exit 1; }

[ "$(id -u)" = 0 ] || fallar "ejecuta este script como root."
[ -f "$DIR/package.json" ] || fallar "el repositorio debe estar en $DIR."
for c in node npm nginx psql curl ss; do command -v "$c" >/dev/null || fallar "falta instalar '$c'."; done
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 22 ] || fallar "se requiere Node 22 o superior (tienes $(node -v))."
NODE=$(readlink -f "$(command -v node)")
case "$NODE" in /root/*) fallar "Node está instalado dentro de /root (nvm). Instálalo para todo el sistema.";; esac
cd "$DIR"

paso "Configuración"
if [ ! -f backend/.env ]; then
  read -rp "Usuario de PostgreSQL: " PGU
  read -rsp "Contraseña de PostgreSQL (no se muestra): " PGP; echo
  case "$PGP" in *"'"*) fallar "la contraseña no puede contener comillas simples.";; esac
  (umask 077; cat > backend/.env <<ENV
NODE_ENV=production
HOST=127.0.0.1
PORT=$PUERTO
CORS_ORIGIN=https://$APP
PGHOST=127.0.0.1
PGPORT=5432
PGDATABASE=$BASE
PGUSER=$PGU
PGPASSWORD='$PGP'
ENV
  )
  unset PGP
fi
PGU=$(sed -n 's/^PGUSER=//p' backend/.env)

paso "Base de datos $BASE"
if ! runuser -u postgres -- psql -tAc "SELECT 1 FROM pg_database WHERE datname='$BASE'" | grep -q 1; then
  runuser -u postgres -- createdb -O "$PGU" "$BASE"
fi

paso "Dependencias y compilación"
npm ci --no-audit --no-fund
VITE_API_URL="https://$API" npm run build

paso "Carpeta de archivos"
install -d -o www-data -g www-data -m 750 backend/data backend/data/archivos

paso "Servicio de la API"
if ! systemctl is-active --quiet mesabot-api && ss -ltn | grep -q ":$PUERTO "; then
  fallar "el puerto $PUERTO ya lo usa otro programa."
fi
sed "s|__NODE__|$NODE|" deploy/mesabot-api.service > /etc/systemd/system/mesabot-api.service
systemctl daemon-reload
systemctl enable --quiet mesabot-api
systemctl restart mesabot-api
for i in $(seq 1 20); do
  curl -fsS "http://127.0.0.1:$PUERTO/api/salud" >/dev/null 2>&1 && break
  [ "$i" = 20 ] && { journalctl -u mesabot-api -n 30 --no-pager; fallar "la API no arrancó."; }
  sleep 1
done
echo "API en marcha."

paso "Nginx"
# Solo se crea la primera vez, para no borrar lo que agrega certbot.
if [ ! -f /etc/nginx/sites-available/mesaservicio ]; then
  cp deploy/nginx.conf /etc/nginx/sites-available/mesaservicio
fi
sed -i 's/client_max_body_size 2m;/client_max_body_size 10m;/' /etc/nginx/sites-available/mesaservicio
ln -sf /etc/nginx/sites-available/mesaservicio /etc/nginx/sites-enabled/mesaservicio
nginx -t
systemctl reload nginx

paso "Certificado HTTPS"
if [ -d "/etc/letsencrypt/live/$APP" ]; then
  echo "Ya existe."
elif command -v certbot >/dev/null; then
  certbot --nginx --redirect --cert-name "$APP" -d "$APP" -d "$API"
else
  fallar "instala certbot (apt install certbot python3-certbot-nginx) y vuelve a ejecutar."
fi

paso "Listo"
echo "App:   https://$APP"
echo "Panel: https://$APP/administracion/"
echo "API:   https://$API/api/salud"
echo "Para crear cuentas: cd $DIR && npm run usuario"
