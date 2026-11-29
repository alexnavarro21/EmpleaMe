const db = require("../db");

async function existe(sql, params) {
  const [rows] = await db.query(sql, params);
  return rows.length > 0;
}

const esAlumnoDelColegio = (usuario, estudianteId) =>
  usuario.rol === "colegio" &&
  existe("SELECT 1 FROM perfiles_estudiantes WHERE usuario_id = ? AND colegio_id = ?", [estudianteId, usuario.id]);

const esElPropio = (usuario, rol, id) => usuario.rol === rol && usuario.id === Number(id);

const puedeEditarEstudiante = async (usuario, estudianteId) =>
  esElPropio(usuario, "estudiante", estudianteId) || (await esAlumnoDelColegio(usuario, estudianteId));

const supervisaConversacion = (usuario, conversacionId) =>
  usuario.rol === "colegio" &&
  existe(
    `SELECT 1 FROM conversaciones c
     JOIN perfiles_estudiantes pe ON pe.usuario_id = c.estudiante_id
     WHERE c.id = ? AND pe.colegio_id = ?`,
    [conversacionId, usuario.id]
  );

const participaEnConversacion = (usuario, conv) =>
  conv.empresa_id === usuario.id || conv.estudiante_id === usuario.id;

const esDuenoDelTaller = (usuario, tallerId) =>
  existe("SELECT 1 FROM talleres WHERE id = ? AND colegio_id = ?", [tallerId, usuario.id]);

const esDuenoDeInscripcion = (usuario, inscripcionId) =>
  existe(
    `SELECT 1 FROM inscripciones_talleres i
     JOIN talleres t ON t.id = i.taller_id
     WHERE i.id = ? AND t.colegio_id = ?`,
    [inscripcionId, usuario.id]
  );

const esDuenoDeVacante = (usuario, vacanteId) =>
  existe("SELECT 1 FROM vacantes WHERE id = ? AND empresa_id = ?", [vacanteId, usuario.id]);

// Deniega por defecto: solo continúa si la regla devuelve true.
const autorizar = (regla) => async (req, res, next) => {
  try {
    if (await regla(req.usuario, req)) return next();
    res.status(403).json({ error: "Sin permisos para esta acción" });
  } catch {
    res.status(500).json({ error: "Error del servidor" });
  }
};

module.exports = {
  autorizar,
  esAlumnoDelColegio,
  esElPropio,
  puedeEditarEstudiante,
  supervisaConversacion,
  participaEnConversacion,
  esDuenoDelTaller,
  esDuenoDeInscripcion,
  esDuenoDeVacante,
};
