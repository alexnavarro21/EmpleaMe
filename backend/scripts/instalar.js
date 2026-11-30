// Instalación inicial sin datos demo: carga los catálogos y crea la primera cuenta SLEP.
// Requiere el esquema (sql/schema.sql) ya aplicado. Se puede ejecutar más de una vez.
const readline = require("node:readline");
const bcrypt = require("bcrypt");
const db = require("../src/db");
const { carreras, tiposPublicacion, habilidades } = require("./catalogos");

const MIN_CONTRASENA = 10;

function preguntar(texto, { oculta = false } = {}) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  return new Promise((resolve) => {
    rl.question(texto, (respuesta) => {
      rl.close();
      if (oculta) process.stdout.write("\n");
      resolve(respuesta.trim());
    });
    if (oculta) rl._writeToOutput = () => {};
  });
}

async function cargarCatalogos(conn) {
  for (const nombre of carreras)
    await conn.query("INSERT IGNORE INTO carreras (nombre) VALUES (?)", [nombre]);

  for (const [nombre, descripcion] of tiposPublicacion)
    await conn.query("INSERT IGNORE INTO tipos_publicacion (nombre, descripcion) VALUES (?, ?)", [nombre, descripcion]);

  for (const [categoria, nombres] of Object.entries(habilidades)) {
    await conn.query("INSERT IGNORE INTO categorias_habilidades (nombre) VALUES (?)", [categoria]);
    const [[{ id }]] = await conn.query("SELECT id FROM categorias_habilidades WHERE nombre = ?", [categoria]);
    for (const nombre of nombres) {
      await conn.query(
        `INSERT INTO habilidades (nombre, categoria_id)
         SELECT ?, ? FROM DUAL
         WHERE NOT EXISTS (SELECT 1 FROM habilidades WHERE nombre = ? AND categoria_id = ?)`,
        [nombre, id, nombre, id]
      );
    }
  }
}

async function pedirDatos() {
  const env = process.env;
  if (env.ADMIN_CORREO && env.ADMIN_CONTRASENA) {
    return {
      organismo: env.ADMIN_ORGANISMO || "SLEP",
      correo: env.ADMIN_CORREO,
      contrasena: env.ADMIN_CONTRASENA,
    };
  }
  if (!process.stdin.isTTY)
    throw new Error("Sin terminal interactiva: define ADMIN_CORREO y ADMIN_CONTRASENA");

  console.log("\nCrear la cuenta administradora SLEP");
  const organismo = (await preguntar("Nombre del organismo [SLEP]: ")) || "SLEP";
  const correo = await preguntar("Correo: ");
  const contrasena = await preguntar(`Contraseña (mínimo ${MIN_CONTRASENA} caracteres): `, { oculta: true });
  const repetida = await preguntar("Repite la contraseña: ", { oculta: true });
  if (contrasena !== repetida) throw new Error("Las contraseñas no coinciden");
  return { organismo, correo, contrasena };
}

async function crearSlep(conn) {
  const [[existente]] = await conn.query("SELECT correo FROM usuarios WHERE rol = 'slep' LIMIT 1");
  if (existente) {
    console.log("Ya existe una cuenta SLEP; no se crea otra.");
    return;
  }

  const datos = await pedirDatos();
  const correo = datos.correo.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) throw new Error("Correo no válido");
  if (datos.contrasena.length < MIN_CONTRASENA)
    throw new Error(`La contraseña debe tener al menos ${MIN_CONTRASENA} caracteres`);

  const hash = await bcrypt.hash(datos.contrasena, 10);
  await conn.beginTransaction();
  try {
    const [r] = await conn.query(
      "INSERT INTO usuarios (correo, contrasena_hash, rol) VALUES (?, ?, 'slep')",
      [correo, hash]
    );
    await conn.query(
      "INSERT INTO perfiles_slep (usuario_id, nombre_organismo) VALUES (?, ?)",
      [r.insertId, datos.organismo]
    );
    await conn.commit();
    console.log(`Cuenta SLEP creada: ${correo}`);
  } catch (err) {
    await conn.rollback();
    throw err;
  }
}

async function main() {
  const conn = await db.getConnection();
  try {
    await cargarCatalogos(conn);
    console.log("Catálogos cargados.");
    await crearSlep(conn);
  } finally {
    conn.release();
  }
}

main()
  .catch((err) => {
    console.error(`Error: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(() => db.end());
