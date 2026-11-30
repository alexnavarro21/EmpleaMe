// Prueba de carga de EmpleaMe para k6 (https://k6.io).
// Correr desde un equipo distinto del servidor:
//   Ver el Manual de Administración, capítulo de capacidad.
// Opcionales: VU_MAX (100) y DURACION_MESETA (3m). Solo lee; no crea datos.
import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = (__ENV.BASE_URL || 'http://127.0.0.1').replace(/\/$/, '');
const VU_MAX = parseInt(__ENV.VU_MAX || '100', 10);
const MESETA = __ENV.DURACION_MESETA || '3m';

export const options = {
  stages: [
    { duration: '1m', target: Math.round(VU_MAX * 0.25) },
    { duration: '1m', target: Math.round(VU_MAX * 0.5) },
    { duration: '1m', target: VU_MAX },
    { duration: MESETA, target: VU_MAX },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<800'],
  },
};

// Se inicia sesión una vez: bcrypt es lento a propósito y no es parte de la navegación.
export function setup() {
  const res = http.post(`${BASE_URL}/api/auth/login`,
    JSON.stringify({ identifier: __ENV.USUARIO, contrasena: __ENV.CLAVE }),
    { headers: { 'Content-Type': 'application/json' } });
  check(res, { 'login 200': (r) => r.status === 200 });
  return { token: res.json('token') };
}

// Igual que NotificacionesBell.jsx: el contador se consulta cada 5 s mientras hay sesión.
function sondeoNotificaciones(params, veces) {
  for (let i = 0; i < veces; i++) {
    sleep(5);
    const r = http.get(`${BASE_URL}/api/notificaciones/no-leidas`, Object.assign({ tags: { nombre: 'no-leidas' } }, params));
    check(r, { 'no-leidas 200': (x) => x.status === 200 });
  }
}

export default function (data) {
  const params = { headers: { Authorization: `Bearer ${data.token}` } };

  const muro = http.get(`${BASE_URL}/api/publicaciones`, Object.assign({ tags: { nombre: 'muro' } }, params));
  check(muro, { 'muro 200': (r) => r.status === 200 });
  sondeoNotificaciones(params, 2);

  const vacantes = http.get(`${BASE_URL}/api/vacantes`, Object.assign({ tags: { nombre: 'vacantes' } }, params));
  check(vacantes, { 'vacantes 200': (r) => r.status === 200 });
  sondeoNotificaciones(params, 2);

  const notif = http.get(`${BASE_URL}/api/notificaciones`, Object.assign({ tags: { nombre: 'notificaciones' } }, params));
  check(notif, { 'notificaciones 200': (r) => r.status === 200 });
  sondeoNotificaciones(params, 2);
}
