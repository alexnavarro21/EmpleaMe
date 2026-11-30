# Se carga desde ./empleame. Reemplaza los datos de producción.
ARCHIVO="${1:-}"; [[ -f "$ARCHIVO" ]] || { echo "Indique un archivo de respaldo existente"; exit 1; }
gzip -t "$ARCHIVO" || { echo "El archivo está dañado"; exit 2; }
DESTINO="${DESTINO:-/var/backups/empleame}"
read -r -p "Se reemplazará la base de datos de producción. Escriba RESTAURAR para continuar: " r
[[ "$r" == "RESTAURAR" ]] || { echo "Cancelado"; exit 1; }

compose stop api
gzip -dc "$ARCHIVO" | docker run --rm -i --network empleame_default \
  --env-file <(echo "DB_HOST=${DB_HOST_EXTERNO:-db}"; echo "DB_USER=$(leer DB_USER)"; echo "MYSQL_PWD=$(leer DB_PASSWORD)") \
  mysql:8.4 sh -c 'exec mysql -h "$DB_HOST" -u "${DB_USER:-empleame}" --default-character-set=utf8mb4 empleame'
if [[ -d "$DESTINO/archivos" ]]; then
  docker run --rm --network empleame_default --user "$(id -u):$(id -g)" -e HOME=/tmp \
    --env-file <(echo AWS_ACCESS_KEY_ID=empleame; echo "AWS_SECRET_ACCESS_KEY=$(leer S3_SECRET_ACCESS_KEY)"; echo AWS_DEFAULT_REGION=us-east-1) \
    -v "$DESTINO/archivos:/archivos:ro" amazon/aws-cli:2.42.6 \
    s3 sync /archivos s3://empleame --endpoint-url http://s3:8333 --only-show-errors
fi
compose up -d api
echo "Restauración terminada. Ejecute: empleame verificar"
