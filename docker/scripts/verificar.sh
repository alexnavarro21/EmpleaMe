# Se carga desde ./empleame. Termina con código 1 si hay errores.
set +e
ERRORES=0; AVISOS=0
ok()    { printf '  [OK]    %s\n' "$1"; }
error() { printf '  [ERROR] %s\n' "$1"; ERRORES=$((ERRORES+1)); }
aviso() { printf '  [AVISO] %s\n' "$1"; AVISOS=$((AVISOS+1)); }

echo "EmpleaMe - verificación del sistema ($(date '+%F %T'))"
for v in PUBLIC_URL SITE_ADDRESS DB_PASSWORD JWT_SECRET S3_SECRET_ACCESS_KEY; do
  [[ -n "$(leer "$v")" ]] || error "Variable vacía en docker.env: $v"
done
[[ -n "$(leer GEMINI_API_KEY)" ]] || aviso "GEMINI_API_KEY vacía: las funciones de IA están desactivadas"

servicios=(caddy web api s3)
[[ -n "$DB_HOST_EXTERNO" ]] || servicios+=(db)
for s in "${servicios[@]}"; do
  if compose ps --status running --services 2>/dev/null | grep -qx "$s"; then ok "Contenedor $s en ejecución"
  else error "Contenedor $s detenido"; fi
done

consulta=$(compose exec -T api node -e '
  const db=require("./src/db"); const t=Date.now();
  db.query("SELECT COUNT(*) n FROM usuarios").then(([[r]])=>console.log("ok "+r.n+" "+(Date.now()-t)))
    .catch(e=>console.log("error "+(e.code||e.message))).finally(()=>db.end())' 2>/dev/null </dev/null)
case "$consulta" in
  ok*) read -r _ n ms <<< "$consulta"; ok "Base de datos conectada ($n usuarios, consulta en $ms ms)" ;;
  *) error "Base de datos no disponible: ${consulta:-sin respuesta}" ;;
esac

bucket=$(compose exec -T api node -e '
  const {S3Client,HeadBucketCommand}=require("@aws-sdk/client-s3"); const e=process.env;
  new S3Client({endpoint:e.S3_ENDPOINT,region:e.S3_REGION,credentials:{accessKeyId:e.S3_ACCESS_KEY_ID,secretAccessKey:e.S3_SECRET_ACCESS_KEY}})
    .send(new HeadBucketCommand({Bucket:e.S3_BUCKET_NAME})).then(()=>console.log("ok")).catch(x=>console.log(x.name))' 2>/dev/null </dev/null)
[[ "$bucket" == "ok" ]] && ok "Almacenamiento de archivos accesible" || error "Almacenamiento no disponible: ${bucket:-sin respuesta}"

URL="$(leer PUBLIC_URL)"
if curl -fsS -m 15 "$URL/" 2>/dev/null | grep -q 'id="root"'; then ok "Sitio web disponible en $URL"
else error "Sitio web no disponible en $URL"; fi
codigo=$(curl -s -o /dev/null -w '%{http_code}' -m 15 "$URL/api/vacantes" 2>/dev/null)
[[ "$codigo" == "401" ]] && ok "API disponible (401 sin sesión es lo esperado)" || error "Respuesta inesperada de la API: HTTP $codigo"

disco=$(df -P / | awk 'NR==2 {gsub("%","",$5); print $5}')
if [[ "$disco" -ge 90 ]]; then error "Disco al $disco%"; elif [[ "$disco" -ge 80 ]]; then aviso "Disco al $disco%"; else ok "Disco al $disco%"; fi
mem=$(awk '/MemAvailable/ {print int($2/1024)}' /proc/meminfo)
[[ "$mem" -ge 300 ]] && ok "Memoria disponible: $mem MB" || aviso "Memoria disponible baja: $mem MB"

echo
if [[ $ERRORES -eq 0 ]]; then echo "RESULTADO: OK ($AVISOS advertencias)"; exit 0; fi
echo "RESULTADO: $ERRORES error(es), $AVISOS advertencias"; exit 1
