// Requiere la API corriendo sobre una base de PRUEBA con sql/schema.sql + sql/inserts.sql.
// Crea y modifica datos. Uso: API_URL=http://localhost:3001/api npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const API = process.env.API_URL;
const seed = fs.readFileSync(path.join(__dirname, "../../sql/inserts.sql"), "utf8");
const clave = crypto.randomBytes(12).toString("hex");
const marca = Date.now();

async function call(method, url, user, body) {
  const res = await fetch(API + url, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(user && { Authorization: `Bearer ${user.token}` }),
    },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

async function login(identifier, contrasena) {
  const r = await call("POST", "/auth/login", null, { identifier, contrasena });
  assert.equal(r.status, 200, `login ${identifier}`);
  return { token: r.body.token, id: r.body.usuario.id };
}

function loginSeed(correo) {
  const m = seed.match(new RegExp(`\\('${correo}',\\s*'([^']+)'`));
  return login(correo, m[1]);
}

async function crearEmpresa(n) {
  const correo = `empresa-${n}-${marca}@test.local`;
  const r = await call("POST", "/auth/register", null, {
    correo, contrasena: clave, rol: "empresa", nombre_empresa: `Empresa ${n}`,
  });
  assert.equal(r.status, 201);
  return login(correo, clave);
}

async function crearAlumno(n, colegio) {
  const carreras = (await call("GET", `/auth/colegios/${colegio.id}/carreras`)).body;
  const rut = `${marca}${n}`.slice(-9);
  const r = await call("POST", "/auth/register", null, {
    rut, contrasena: clave, rol: "estudiante", nombre: `Alumno${n}`,
    apellido_paterno: "Prueba", carrera: carreras[0].nombre, colegio_id: colegio.id,
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return { ...(await login(rut, clave)), carrera: carreras[0].nombre };
}

const f = {};

test.before(async () => {
  assert.ok(API, "define API_URL apuntando a una API de prueba");
  f.colegioA = await loginSeed("colegio@empleame.cl");
  f.colegioB = await loginSeed("colegio2@empleame.cl");
  f.slep = await loginSeed("slep@empleame.cl");
  f.empresaA = await crearEmpresa("a");
  f.empresaB = await crearEmpresa("b");
  f.alumnoA = await crearAlumno(1, f.colegioA);
  f.alumnoB = await crearAlumno(2, f.colegioB);

  f.conv = (await call("POST", "/conversaciones", f.empresaA, { estudiante_id: f.alumnoA.id })).body.id;
  await call("POST", `/conversaciones/${f.conv}/mensajes`, f.empresaA, { contenido: "Hola" });

  const hab = (await call("GET", "/habilidades", f.alumnoA)).body;
  f.habilidad = hab[0].id;
  f.habilidad2 = hab[1].id;
  f.taller = (await call("POST", "/talleres", f.colegioA, { titulo: `Taller ${marca}` })).body.id;
  f.inscripcion = (await call("POST", `/talleres/${f.taller}/inscribir`, f.alumnoA)).body.id;
  f.vacante = (await call("POST", "/vacantes", f.empresaA, { titulo: "Práctica", descripcion: "Prueba" })).body.id;
  f.publicacion = (await call("POST", "/publicaciones", f.alumnoA, { titulo: "Post", contenido: "Hola" })).body.id;
});

const estado = async (...args) => (await call(...args)).status;

test("perfil de empresa: solo la propia empresa", async () => {
  const url = `/perfiles/empresa/${f.empresaA.id}`;
  const datos = { nombre_empresa: "Empresa a", telefono_contacto: "1", descripcion: "x" };
  for (const u of [f.empresaB, f.alumnoA, f.colegioA, f.slep])
    assert.equal(await estado("PUT", url, u, datos), 403);
  assert.equal(await estado("PUT", url, f.empresaA, datos), 200);
});

test("perfil de colegio: solo el propio colegio", async () => {
  const url = `/perfiles/colegio/${f.colegioA.id}`;
  const actual = (await call("GET", url, f.colegioA)).body;
  for (const u of [f.colegioB, f.empresaA, f.alumnoA, f.slep])
    assert.equal(await estado("PUT", url, u, { nombre_institucion: "Intruso" }), 403);
  assert.equal(await estado("PUT", url, f.colegioA, actual), 200);
});

test("perfil de estudiante: el alumno o su colegio", async () => {
  const url = `/perfiles/estudiante/${f.alumnoA.id}`;
  const datos = { nombre: "Alumno1", apellido_paterno: "Prueba", carrera: f.alumnoA.carrera };
  for (const u of [f.empresaA, f.slep, f.alumnoB, f.colegioB])
    assert.equal(await estado("PUT", url, u, datos), 403);
  assert.equal(await estado("PUT", url, f.alumnoA, datos), 200);
  assert.equal(await estado("PUT", url, f.colegioA, datos), 200);
});

test("perfil de estudiante: la edición no cambia ni borra el colegio", async () => {
  const url = `/perfiles/estudiante/${f.alumnoA.id}`;
  const datos = { nombre: "Alumno1", apellido_paterno: "Prueba", carrera: f.alumnoA.carrera };
  for (const colegio_id of [f.colegioB.id, null]) {
    await call("PUT", url, f.alumnoA, { ...datos, colegio_id });
    assert.equal((await call("GET", url, f.alumnoA)).body.colegio_id, f.colegioA.id);
  }
});

test("habilidades de estudiante: el alumno o su colegio", async () => {
  const datos = { estudiante_id: f.alumnoA.id, habilidad_id: f.habilidad, nivel_dominio: "Basico" };
  for (const u of [f.alumnoB, f.empresaA, f.colegioB, f.slep])
    assert.equal(await estado("POST", "/habilidades/estudiante", u, datos), 403);
  const propia = await call("POST", "/habilidades/estudiante", f.alumnoA, datos);
  assert.equal(propia.status, 201);

  const url = `/habilidades/estudiante/${propia.body.id}`;
  assert.equal(await estado("PUT", `${url}/validar`, f.colegioB), 403);
  assert.equal(await estado("PUT", `${url}/validar`, f.colegioA), 200);
  for (const u of [f.alumnoB, f.empresaA, f.colegioB, f.slep])
    assert.equal(await estado("DELETE", url, u), 403);
  assert.equal(await estado("DELETE", url, f.colegioA), 200);
});

test("conversación: lectura para participantes y colegio del alumno", async () => {
  const url = `/conversaciones/${f.conv}/mensajes`;
  for (const u of [f.colegioB, f.empresaB, f.alumnoB, f.slep])
    assert.equal(await estado("GET", url, u), 403);
  for (const u of [f.colegioA, f.empresaA, f.alumnoA])
    assert.equal(await estado("GET", url, u), 200);
});

test("conversación: solo escriben los participantes", async () => {
  const url = `/conversaciones/${f.conv}/mensajes`;
  for (const u of [f.colegioA, f.colegioB, f.empresaB, f.slep])
    assert.equal(await estado("POST", url, u, { contenido: "Hola" }), 403);
  assert.equal(await estado("POST", url, f.alumnoA, { contenido: "Hola" }), 201);
});

test("conversación: la supervisión no marca mensajes como leídos", async () => {
  const url = `/conversaciones/${f.conv}/mensajes`;
  assert.equal(await estado("POST", url, f.empresaA, { contenido: "Mensaje nuevo" }), 201);
  await call("GET", url, f.colegioA);
  const lista = (await call("GET", "/conversaciones", f.alumnoA)).body;
  assert.ok(Number(lista.find((c) => c.id === f.conv).no_leidos) > 0);
});

test("notas de supervisión: solo el colegio del alumno", async () => {
  const url = `/notas-admin/${f.conv}`;
  assert.equal(await estado("GET", url, f.colegioB), 403);
  assert.equal(await estado("POST", url, f.colegioB, { contenido: "x" }), 403);
  assert.equal(await estado("POST", url, f.colegioA, { contenido: "x" }), 201);
  assert.equal(await estado("GET", url, f.colegioA), 200);
});

test("talleres: solo los gestiona el colegio dueño", async () => {
  const url = `/talleres/${f.taller}`;
  const insc = `/talleres/inscripciones/${f.inscripcion}/estado`;
  assert.equal(await estado("PUT", url, f.colegioB, { titulo: "Intruso" }), 403);
  assert.equal(await estado("PUT", `${url}/toggle`, f.colegioB), 403);
  assert.equal(await estado("GET", `${url}/inscritos`, f.colegioB), 403);
  assert.equal(await estado("PUT", insc, f.colegioB, { estado: "aceptado" }), 403);
  assert.equal(await estado("DELETE", url, f.colegioB), 403);

  const pendientes = async (u) =>
    (await call("GET", "/talleres/inscritos/pendientes", u)).body.map((i) => i.id);
  assert.ok(!(await pendientes(f.colegioB)).includes(f.inscripcion));
  assert.ok((await pendientes(f.colegioA)).includes(f.inscripcion));

  assert.equal(await estado("GET", `${url}/inscritos`, f.colegioA), 200);
  assert.equal(await estado("PUT", insc, f.colegioA, { estado: "aceptado" }), 200);
  assert.equal(await estado("PUT", url, f.colegioA, { titulo: "Editado" }), 200);
});

test("postulantes de una vacante: solo la empresa dueña", async () => {
  const url = `/postulaciones/vacante/${f.vacante}`;
  assert.equal(await estado("GET", url, f.empresaB), 403);
  assert.equal(await estado("GET", url, f.empresaA), 200);
});

test("comentarios: un colegio ajeno no puede borrarlos", async () => {
  const base = `/publicaciones/${f.publicacion}/comentarios`;
  await call("POST", base, f.alumnoA, { contenido: "Comentario" });
  const [com] = (await call("GET", base, f.alumnoA)).body;
  for (const u of [f.colegioB, f.alumnoB, f.empresaA])
    assert.equal(await estado("DELETE", `${base}/${com.id}`, u), 403);
  assert.equal(await estado("DELETE", `${base}/${com.id}`, f.colegioA), 200);
});

test("listado de usuarios: cada colegio ve solo sus alumnos", async () => {
  const ids = (await call("GET", "/usuarios", f.colegioA)).body.map((u) => u.id);
  assert.ok(ids.includes(f.alumnoA.id));
  assert.ok(!ids.includes(f.alumnoB.id));
});
