# Se carga desde ./empleame. Restaura en un MySQL temporal que se elimina al terminar.
ARCHIVO="${1:-}"; [[ -f "$ARCHIVO" ]] || { echo "Indique un archivo de respaldo existente"; exit 1; }
N="empleame-prueba-respaldo"
trap 'docker rm -fv $N >/dev/null 2>&1' EXIT
docker run -d --name $N -e MYSQL_ALLOW_EMPTY_PASSWORD=yes -e MYSQL_DATABASE=prueba mysql:8.4 >/dev/null
for _ in $(seq 60); do docker exec $N mysql -h 127.0.0.1 -uroot -e 'SELECT 1' prueba >/dev/null 2>&1 && break; sleep 2; done
gzip -dc "$ARCHIVO" | docker exec -i $N mysql -h 127.0.0.1 -uroot --default-character-set=utf8mb4 prueba
docker exec $N mysql -h 127.0.0.1 -uroot -N prueba -e "SELECT CONCAT('OK: ',(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='prueba'),' tablas y ',(SELECT COUNT(*) FROM usuarios),' usuarios')"
