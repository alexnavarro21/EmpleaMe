# Se carga desde ./empleame. Base de datos comprimida y copia incremental de los archivos.
DESTINO="${DESTINO:-/var/backups/empleame}"; RETENCION="${RETENCION:-14}"
umask 077
mkdir -p "$DESTINO/archivos"
ARCHIVO="$DESTINO/empleame_backup_$(date +%Y%m%d_%H%M%S).sql.gz"

credenciales() {
  echo "DB_HOST=${DB_HOST_EXTERNO:-db}"; echo "DB_USER=$(leer DB_USER)"; echo "MYSQL_PWD=$(leer DB_PASSWORD)"
}
volcado='exec mysqldump -h "$DB_HOST" -u "${DB_USER:-empleame}" --single-transaction --quick --routines --triggers --no-tablespaces --set-gtid-purged=OFF --default-character-set=utf8mb4 empleame'
if ! docker run --rm --network empleame_default --env-file <(credenciales) mysql:8.4 sh -c "$volcado" | gzip -9 > "$ARCHIVO"; then
  rm -f "$ARCHIVO"; echo "ERROR: falló el volcado de la base"; exit 2
fi
gzip -dc "$ARCHIVO" | tail -n 1 | grep -q "Dump completed" || { echo "ERROR: respaldo incompleto: $ARCHIVO"; exit 3; }
echo "[$(date '+%F %T')] OK base de datos: $ARCHIVO ($(du -h "$ARCHIVO" | cut -f1))"

docker run --rm --network empleame_default --user "$(id -u):$(id -g)" -e HOME=/tmp \
  --env-file <(echo AWS_ACCESS_KEY_ID=empleame; echo "AWS_SECRET_ACCESS_KEY=$(leer S3_SECRET_ACCESS_KEY)"; echo AWS_DEFAULT_REGION=us-east-1) \
  -v "$DESTINO/archivos:/archivos" amazon/aws-cli:2.42.6 \
  s3 sync s3://empleame /archivos --endpoint-url http://s3:8333 --only-show-errors
echo "[$(date '+%F %T')] OK archivos: $DESTINO/archivos ($(find "$DESTINO/archivos" -type f | wc -l) archivos)"
find "$DESTINO" -maxdepth 1 -name 'empleame_backup_*.sql.gz' -mtime +"$RETENCION" -delete
