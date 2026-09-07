import { useState, useEffect, useRef } from "react";
import { Icon } from "@iconify/react";
import { generarCV } from "../../utils/generarCV";
import { useDark } from "../../context/DarkModeContext";
import { Card, Badge, PrimaryButton, SecondaryButton, FormField, PageHeader, TextAreaField, SoftSkillBar, Paginacion } from "../../components/ui";
import PublicacionesUsuario from "../../components/PublicacionesUsuario";
import { getEstudianteById, actualizarPerfilEstudiante, getPostulacionesEstudiante, subirFotoPerfil, getMediaUrl, guardarCvExperiencias, listarColegios } from "../../services/api";
import { REGIONES_COMUNAS, REGIONES } from "../../data/regionesComunas";
import { validarRut, formatearRut } from "../../utils/validarRut";
import { calcularCompletitud } from "../../utils/perfilCompletitud";

const tabs = ["Personal", "Habilidades", "Historial", "Postulaciones"];

const careerDisplay = {
  "Administracion": "Administración",
  "Mecanica Automotriz": "Mecánica Automotriz",
};

export default function EstudiantePerfil() {
  const { isDark } = useDark();
  const [activeTab, setActiveTab] = useState("Personal");
  const [editMode, setEditMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");

  // Form state
  const [nombre, setNombre] = useState("");
  const [apellidoPaterno, setApellidoPaterno] = useState("");
  const [apellidoMaterno, setApellidoMaterno] = useState("");
  const [carrera, setCarrera] = useState("");
  const [telefono, setTelefono] = useState("");
  const [biografia, setBiografia] = useState("");
  const [nivel, setNivel] = useState("");
  const [promedio, setPromedio] = useState("");
  const [estadoCivil, setEstadoCivil] = useState("");
  const [genero, setGenero] = useState("no_especifica");
  const [rut, setRut] = useState("");
  const [region, setRegion] = useState("");
  const [comuna, setComuna] = useState("");
  const [habilidades, setHabilidades] = useState([]);
  const [idiomas, setIdiomas] = useState([]);
  const [historialAcademico, setHistorialAcademico] = useState([]);
  const [historialLaboral, setHistorialLaboral] = useState([]);
  const [postulaciones, setPostulaciones] = useState([]);
  const [colegioId, setColegioId] = useState("");
  const [colegioNombre, setColegioNombre] = useState("");
  const [colegios, setColegios] = useState([]);
  const [fotoPerfil, setFotoPerfil] = useState(null);
  const [subiendoFoto, setSubiendoFoto] = useState(false);
  const [paginaAcademico, setPaginaAcademico]           = useState(1);
  const [porPaginaAcademico, setPorPaginaAcademico]     = useState(2);
  const [paginaLaboral, setPaginaLaboral]               = useState(1);
  const [porPaginaLaboral, setPorPaginaLaboral]         = useState(2);
  const [paginaPostulaciones, setPaginaPostulaciones]   = useState(1);
  const [porPaginaPostulaciones, setPorPaginaPostulaciones] = useState(5);

  const [favoritosLaboral, setFavoritosLaboral] = useState(() => {
    try {
      const u = JSON.parse(localStorage.getItem("usuario") || "{}");
      const raw = localStorage.getItem(`favoritos_laborales_${u.id}`);
      return raw ? JSON.parse(raw) : [];
    } catch { return []; }
  });

  const T = isDark ? "text-[#D3D1C7]" : "text-[#2C2C2A]";
  const M = isDark ? "text-[#888780]" : "text-[#5F5E5A]";
  const B = isDark ? "border-[#3a3a38]" : "border-[#D3D1C7]";
  const S = isDark ? "bg-[#313130]" : "bg-[#F7F6F3]";

  const usuario = JSON.parse(localStorage.getItem("usuario") || "{}");
  const originalRef = useRef(null);

  const aplicarDatosPersonales = (data) => {
    setNombre(data.nombre || "");
    setApellidoPaterno(data.apellido_paterno || "");
    setApellidoMaterno(data.apellido_materno || "");
    setCarrera(data.carrera || "");
    setTelefono(data.telefono || "");
    setBiografia(data.biografia || "");
    setNivel(data.nivel || "");
    setPromedio(data.promedio ? String(data.promedio) : "");
    setEstadoCivil(data.estado_civil || "");
    setGenero(data.genero || "no_especifica");
    setRut(data.rut || "");
    setRegion(data.region || "");
    setComuna(data.comuna || "");
    setColegioId(data.colegio_id ? String(data.colegio_id) : "");
    setColegioNombre(data.colegio_nombre || "");
  };

  const handleCancelar = () => {
    if (originalRef.current) aplicarDatosPersonales(originalRef.current);
    setEditMode(false);
    setSaveMsg("");
  };

  useEffect(() => {
    listarColegios().then(setColegios).catch(() => {});

    Promise.allSettled([
      getEstudianteById(usuario.id),
      getPostulacionesEstudiante(),
    ]).then(([perfil, posts]) => {
      if (perfil.status === "fulfilled") {
        const data = perfil.value;
        originalRef.current = data;
        aplicarDatosPersonales(data);
        setFotoPerfil(data.foto_perfil || null);
        localStorage.setItem(`foto_perfil_${usuario.id}`, data.foto_perfil || "");
        setHabilidades(data.habilidades || []);
        setIdiomas(data.idiomas || []);
        setHistorialAcademico(data.historial_academico || []);
        setHistorialLaboral(data.historial_laboral || []);
        // Sincronizar favoritos desde DB si localStorage está vacío
        if (Array.isArray(data.cv_experiencias) && data.cv_experiencias.length > 0) {
          const lsRaw = localStorage.getItem(`favoritos_laborales_${usuario.id}`);
          if (!lsRaw) {
            setFavoritosLaboral(data.cv_experiencias);
            localStorage.setItem(`favoritos_laborales_${usuario.id}`, JSON.stringify(data.cv_experiencias));
          }
        }
      }
      if (posts.status === "fulfilled") setPostulaciones(posts.value);
    }).finally(() => setLoading(false));
  }, [usuario.id]);

  const handleGuardar = async () => {
    if (rut && !rutValido) {
      setSaveMsg("Error: El RUT ingresado no es válido");
      return;
    }
    setSaving(true);
    setSaveMsg("");
    try {
      const payload = {
        nombre,
        apellido_paterno: apellidoPaterno,
        apellido_materno: apellidoMaterno || null,
        carrera,
        telefono,
        biografia,
        nivel: nivel || null,
        promedio: promedio ? parseFloat(promedio) : null,
        estado_civil: estadoCivil || null,
        genero: genero || 'no_especifica',
        rut: rut || null,
        region: region || null,
        comuna: comuna || null,
        colegio_id: colegioId ? parseInt(colegioId) : null,
      };
      await actualizarPerfilEstudiante(usuario.id, payload);
      const seleccionado = colegios.find((c) => String(c.id) === colegioId);
      setColegioNombre(seleccionado?.nombre_institucion || "");
      originalRef.current = { ...originalRef.current, ...payload, colegio_nombre: seleccionado?.nombre_institucion || "" };
      setSaveMsg("Cambios guardados");
      setEditMode(false);
      setTimeout(() => setSaveMsg(""), 3000);
    } catch (err) {
      setSaveMsg("Error: " + err.message);
    } finally {
      setSaving(false);
    }
  };
  const [generandoCV, setGenerandoCV] = useState(false);

  const descargarCV = async () => {
    if (generandoCV) return;
    setGenerandoCV(true);
    try {
      await generarCV({
        nombre: [nombre, apellidoPaterno, apellidoMaterno].filter(Boolean).join(' '),
        carrera,
        telefono,
        correo:  usuario.correo || "",
        region,
        comuna,
        rut,
        biografia,
        promedio,
        fotoUrl: fotoPerfil ? getMediaUrl(fotoPerfil) : null,
        colegio_nombre: colegioNombre,
        idiomas,
        habilidadesBlandas:  habilidades.filter(h => h.categoria === "blanda"),
        habilidadesTecnicas: habilidades.filter(h => h.categoria === "tecnica"),
        experiencia: laboralesFavoritos,
        formacion:   historialAcademico,
      });
    } finally {
      setGenerandoCV(false);
    }
  };

  const toggleFavorito = (id) => {
    setFavoritosLaboral((prev) => {
      let next;
      if (prev.includes(id)) {
        next = prev.filter((x) => x !== id);
      } else {
        if (prev.length >= 3) return prev; // máximo 3
        next = [...prev, id];
      }
      localStorage.setItem(`favoritos_laborales_${usuario.id}`, JSON.stringify(next));
      guardarCvExperiencias(usuario.id, next).catch(() => {});
      return next;
    });
  };

  const nombreCarrera = careerDisplay[carrera] || carrera;
  const sortHabs = (habs) => [...habs].sort((a, b) => (b.porcentaje ?? 0) - (a.porcentaje ?? 0)).slice(0, 3);
  const habilidadesTecnicas = sortHabs(habilidades.filter((h) => h.categoria === "tecnica"));
  const habilidadesBlandas  = sortHabs(habilidades.filter((h) => h.categoria === "blanda"));
  const laboralesFavoritos = historialLaboral.filter((l) => favoritosLaboral.includes(l.id));

  const rutValido = validarRut(rut);
  const nombreCompleto = [nombre, apellidoPaterno, apellidoMaterno].filter(Boolean).join(' ');
  const pctCompleto = calcularCompletitud({ nombre_completo: nombreCompleto, carrera, telefono, biografia, estado_civil: estadoCivil, rut, region, comuna });

  if (loading) {
    return (
      <div className={`flex items-center justify-center py-24 ${M}`}>
        <Icon icon="mdi:loading" width={28} className="animate-spin mr-2" />
        Cargando perfil...
      </div>
    );
  }

  return (
    <div>
      <div className="hidden md:block">
        <PageHeader
          title="Mi Perfil"
          subtitle="Gestiona tu información y descarga tu CV"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: profile card */}
        <div className="flex flex-col gap-4">
          <Card className="text-center">
            <div className="relative w-20 h-20 mx-auto mb-3">
              {fotoPerfil ? (
                <img src={getMediaUrl(fotoPerfil)} alt="Foto de perfil" className="w-20 h-20 rounded-full object-cover" />
              ) : (
                <div className={`w-20 h-20 rounded-full flex items-center justify-center ${S}`}>
                  <Icon icon="mynaui:user-solid" width={40} className="text-[#378ADD]" />
                </div>
              )}
              {editMode && (
                <label className="absolute inset-0 rounded-full flex items-center justify-center bg-black/50 cursor-pointer">
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setSubiendoFoto(true);
                      try {
                        const { foto_perfil } = await subirFotoPerfil(file);
                        setFotoPerfil(foto_perfil);
                        localStorage.setItem(`foto_perfil_${usuario.id}`, foto_perfil || "");
                        window.dispatchEvent(new CustomEvent("foto_perfil_updated", { detail: { key: `foto_perfil_${usuario.id}`, value: foto_perfil || "" } }));
                      } catch (err) {
                        setSaveMsg("Error al subir foto: " + err.message);
                      } finally {
                        setSubiendoFoto(false);
                      }
                    }}
                  />
                  {subiendoFoto
                    ? <Icon icon="mdi:loading" width={22} className="text-white animate-spin" />
                    : <Icon icon="mdi:camera" width={22} className="text-white" />
                  }
                </label>
              )}
            </div>
            <p className={`text-base font-semibold ${T}`}>{nombreCompleto || "Sin nombre"}</p>
            <p className={`text-xs ${M}`}>{nombreCarrera || "Sin carrera"}</p>
            {(comuna || region) && (
              <p className={`text-xs ${M} mb-1 flex items-center justify-center gap-1`}>
                <Icon icon="mdi:map-marker-outline" width={12} />
                {[comuna, region].filter(Boolean).join(", ")}
              </p>
            )}
            {rut && <p className={`text-xs ${M} mb-2`}>RUT: {rut}</p>}
            <Badge color="blue">Estudiante Activo</Badge>

            {/* Promedio: solo mobile, bajo la badge */}
            {promedio && (
              <p className={`md:hidden mt-2 text-lg font-semibold ${T}`}>
                {parseFloat(promedio).toFixed(1)} <span className={`text-xs font-normal ${M}`}>/ 7.0</span>
              </p>
            )}

            <div className={`mt-4 pt-4 border-t ${B} text-left`}>
              <div className="flex justify-between text-xs mb-1">
                <span className={M}>Perfil completado</span>
                <span className="text-[#378ADD]">{pctCompleto}%</span>
              </div>
              <div className={`w-full h-1.5 rounded-full ${S}`}>
                <div className="h-1.5 bg-[#378ADD] rounded-full" style={{ width: `${pctCompleto}%` }} />
              </div>
            </div>

            {/* Acciones: centradas, debajo de la barra de completitud */}
            <div className={`mt-4 pt-4 border-t ${B} flex flex-col items-center gap-2`}>
              {saveMsg && <span className="text-xs text-green-600">{saveMsg}</span>}
              <div className="flex flex-wrap gap-2 justify-center">
                <SecondaryButton onClick={() => { if (editMode) { handleCancelar(); } else { setEditMode(true); setSaveMsg(""); } }}>
                  {editMode ? "Cancelar" : "Editar perfil"}
                </SecondaryButton>
                <PrimaryButton className="flex items-center gap-2" onClick={descargarCV} disabled={generandoCV}>
                  <Icon icon={generandoCV ? "mdi:loading" : "material-symbols:download"} width={16} className={generandoCV ? "animate-spin" : ""} />
                  {generandoCV ? "Generando PDF…" : "Descargar CV PDF"}
                </PrimaryButton>
              </div>
            </div>
          </Card>

          {/* Promedio académico: card independiente, oculta en mobile (se muestra arriba junto a la badge) */}
          {promedio && (
            <Card className="hidden md:block">
              <p className={`text-xs font-medium ${T} mb-1`}>Promedio académico</p>
              <p className={`text-2xl font-semibold ${T}`}>{parseFloat(promedio).toFixed(1)}</p>
              <p className={`text-xs ${M}`}>Escala 1.0 — 7.0</p>
            </Card>
          )}
        </div>

        {/* Right: tabs */}
        <div className="lg:col-span-2">
          <Card className="p-0 overflow-hidden">
            <div className={`flex border-b overflow-x-auto ${B}`}>
              {tabs.map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`px-5 py-3 text-sm whitespace-nowrap flex-shrink-0 transition-colors border-b-2 -mb-px ${
                    activeTab === tab
                      ? "border-[#0F4D8A] text-[#0F4D8A] font-medium"
                      : `border-transparent ${M}`
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <div className="p-5">
              {activeTab === "Personal" && (() => {
                const generoDisplay = { masculino: "Masculino", femenino: "Femenino", otro: "Otro", no_especifica: "Prefiero no especificar" };
                const estadoCivilDisplay = { soltero: "Soltero/a", casado: "Casado/a", divorciado: "Divorciado/a", viudo: "Viudo/a", "conviviente civil": "Conviviente civil" };
                const VF = ({ label, value, className = "" }) => (
                  <div className={`mb-4 ${className}`}>
                    <p className={`text-xs mb-0.5 ${M}`}>{label}</p>
                    <p className={`text-sm font-medium ${value ? T : M}`}>{value || "—"}</p>
                  </div>
                );
                if (!editMode) return (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6">
                    <VF label="Nombre" value={nombre} />
                    <VF label="Apellido paterno" value={apellidoPaterno} />
                    <VF label="Apellido materno" value={apellidoMaterno} className="sm:col-span-2" />
                    <VF label="RUT" value={rut} />
                    <VF label="Teléfono" value={telefono} />
                    <VF label="Correo electrónico" value={usuario.correo} />
                    <VF label="Género" value={generoDisplay[genero]} />
                    <VF label="Estado civil" value={estadoCivilDisplay[estadoCivil]} />
                    <VF label="Carrera técnica" value={careerDisplay[carrera] || carrera} />
                    <VF label="Nivel / Curso" value={nivel} />
                    <VF label="Región" value={region} />
                    <VF label="Comuna" value={comuna} />
                    <div className="sm:col-span-2 mb-4">
                      <p className={`text-xs mb-1 ${M}`}>Centro educacional</p>
                      <div className="flex items-center gap-2">
                        <Icon icon="mdi:school-outline" width={16} className="text-[#378ADD]" />
                        <p className={`text-sm font-medium ${colegioNombre ? T : M}`}>{colegioNombre || "Sin centro asignado"}</p>
                      </div>
                    </div>
                    {biografia && (
                      <div className="sm:col-span-2 mb-4">
                        <p className={`text-xs mb-1 ${M}`}>Sobre mí / Presentación</p>
                        <p className={`text-sm ${T} leading-relaxed`}>{biografia}</p>
                      </div>
                    )}
                  </div>
                );
                return (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6">
                    <FormField label="Nombre" placeholder="Tu nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} />
                    <FormField label="Apellido paterno" placeholder="Apellido paterno" value={apellidoPaterno} onChange={(e) => setApellidoPaterno(e.target.value)} />
                    <FormField label="Apellido materno" placeholder="Apellido materno (opcional)" value={apellidoMaterno} onChange={(e) => setApellidoMaterno(e.target.value)} className="sm:col-span-2" />
                    <div className="mb-4">
                      <label className={`block text-xs mb-1.5 ${M}`}>RUT</label>
                      <input
                        type="text" placeholder="12.345.678-9" value={rut}
                        onChange={(e) => setRut(formatearRut(e.target.value))} maxLength={12} disabled
                        className={`w-full px-3 py-2.5 rounded-lg text-sm outline-none border transition-all focus:border-[#378ADD] disabled:opacity-60 ${
                          rut && !rutValido ? "border-red-400" : rut && rutValido ? "border-green-500" : isDark ? "bg-[#313130] border-[#3a3a38] text-[#D3D1C7]" : "bg-[#F7F6F3] border-[#D3D1C7] text-[#2C2C2A]"
                        }`}
                      />
                      {rut && !rutValido && <p className="text-xs text-red-400 mt-1">RUT inválido</p>}
                      {rut && rutValido  && <p className="text-xs text-green-500 mt-1">RUT válido</p>}
                    </div>
                    <FormField label="Teléfono" type="tel" placeholder="+56 9 1234 5678" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
                    <FormField label="Correo electrónico" type="email" placeholder={usuario.correo || ""} value={usuario.correo || ""} disabled />
                    {[
                      { label: "Género",         value: genero,      setter: setGenero,      opts: [["no_especifica","Prefiero no especificar"],["masculino","Masculino"],["femenino","Femenino"],["otro","Otro"]] },
                      { label: "Estado civil",   value: estadoCivil, setter: setEstadoCivil, opts: [["","Sin especificar"],["soltero","Soltero/a"],["casado","Casado/a"],["divorciado","Divorciado/a"],["viudo","Viudo/a"],["conviviente civil","Conviviente civil"]] },
                      { label: "Carrera técnica",value: carrera,     setter: setCarrera,     opts: [["","Selecciona tu carrera"],["Administracion","Administración"],["Mecanica Automotriz","Mecánica Automotriz"]] },
                      { label: "Nivel / Curso",  value: nivel,       setter: setNivel,       opts: [["","Sin especificar"],["1° Medio","1° Medio"],["2° Medio","2° Medio"],["3° Medio","3° Medio"],["4° Medio","4° Medio"]] },
                    ].map(({ label, value, setter, opts }) => (
                      <div key={label} className="mb-4">
                        <label className={`block text-xs mb-1.5 ${M}`}>{label}</label>
                        <select value={value} onChange={(e) => setter(e.target.value)}
                          className={`w-full px-3 py-2.5 rounded-lg text-sm outline-none border transition-all focus:border-[#378ADD] ${isDark ? "bg-[#313130] border-[#3a3a38] text-[#D3D1C7]" : "bg-[#F7F6F3] border-[#D3D1C7] text-[#2C2C2A]"}`}>
                          {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                      </div>
                    ))}
                    <div className="mb-4">
                      <label className={`block text-xs mb-1.5 ${M}`}>Región</label>
                      <select value={region} onChange={(e) => { setRegion(e.target.value); setComuna(""); }}
                        className={`w-full px-3 py-2.5 rounded-lg text-sm outline-none border transition-all focus:border-[#378ADD] ${isDark ? "bg-[#313130] border-[#3a3a38] text-[#D3D1C7]" : "bg-[#F7F6F3] border-[#D3D1C7] text-[#2C2C2A]"}`}>
                        <option value="">Selecciona tu región</option>
                        {REGIONES.map((r) => <option key={r} value={r}>{r}</option>)}
                      </select>
                    </div>
                    <div className="mb-4">
                      <label className={`block text-xs mb-1.5 ${M}`}>Comuna</label>
                      <select value={comuna} onChange={(e) => setComuna(e.target.value)} disabled={!region}
                        className={`w-full px-3 py-2.5 rounded-lg text-sm outline-none border transition-all focus:border-[#378ADD] ${isDark ? "bg-[#313130] border-[#3a3a38] text-[#D3D1C7]" : "bg-[#F7F6F3] border-[#D3D1C7] text-[#2C2C2A]"} disabled:opacity-60`}>
                        <option value="">{region ? "Selecciona tu comuna" : "Primero selecciona región"}</option>
                        {(REGIONES_COMUNAS[region] || []).map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                    <div className="sm:col-span-2 mb-4">
                      <label className={`block text-xs mb-1.5 ${M}`}>Centro educacional</label>
                      <div className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border ${B} ${S}`}>
                        <Icon icon="mdi:school-outline" width={16} className="text-[#378ADD] flex-shrink-0" />
                        <span className={`text-sm ${colegioNombre ? T : M}`}>{colegioNombre || "Sin centro asignado"}</span>
                      </div>
                    </div>
                    <div className="sm:col-span-2 mb-4">
                      <div className="flex items-center justify-between mb-1.5">
                        <label className={`block text-xs ${M}`}>Sobre mí / Presentación</label>
                        <span className={`text-xs ${biografia.length > 450 ? "text-red-400" : M}`}>{biografia.length}/500</span>
                      </div>
                      <textarea placeholder="Cuéntale a las empresas quién eres..." rows={7} maxLength={500}
                        value={biografia} onChange={(e) => setBiografia(e.target.value)}
                        className={`w-full px-3 py-2.5 rounded-lg text-sm outline-none border transition-all focus:border-[#378ADD] resize-none ${isDark ? "bg-[#313130] border-[#3a3a38] text-[#D3D1C7] placeholder-[#5F5E5A]" : "bg-[#F7F6F3] border-[#D3D1C7] text-[#2C2C2A] placeholder-[#888780]"}`}
                      />
                    </div>
                    <div className="sm:col-span-2 mt-2">
                      <PrimaryButton className="w-full" onClick={handleGuardar} disabled={saving}>
                        {saving ? "Guardando..." : "Guardar cambios"}
                      </PrimaryButton>
                    </div>
                  </div>
                );
              })()}

              {activeTab === "Habilidades" && (
                <div>
                  <p className={`text-xs font-medium ${T} mb-3`}>Habilidades técnicas</p>
                  {habilidadesTecnicas.length > 0 ? (
                    <div className="flex flex-wrap gap-2 mb-6">
                      {habilidadesTecnicas.map((h) => (
                        <span
                          key={h.id || h.nombre}
                          className={`text-sm px-3 py-1.5 rounded-full border max-w-full ${B} ${T}`}
                        >
                          {h.nombre}
                          {h.nivel_dominio && <span className={`ml-1 text-xs ${M}`}>· {h.nivel_dominio}</span>}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className={`text-xs ${M} mb-6`}>No tienes habilidades registradas aún. El docente las asignará desde el panel de administración.</p>
                  )}

                  {habilidadesBlandas.length > 0 && (
                    <div className={`pt-5 border-t ${B}`}>
                      <div className="flex items-center gap-2 mb-4">
                        <Icon icon="hugeicons:brain-02" width={18} className="text-[#378ADD]" />
                        <p className={`text-xs font-medium ${T}`}>Competencias socioemocionales</p>
                        <span className={`text-xs ${M}`}>— evaluadas por docente</span>
                      </div>
                      {habilidadesBlandas.map((h) => (
                        <SoftSkillBar
                          key={h.id || h.nombre}
                          label={h.nombre}
                          percentage={h.porcentaje ?? (h.nivel_dominio === "Avanzado" ? 90 : h.nivel_dominio === "Intermedio" ? 65 : 40)}
                        />
                      ))}
                    </div>
                  )}

                  <div className={`pt-5 border-t ${B}`}>
                    <div className="flex items-center gap-2 mb-3">
                      <Icon icon="mdi:translate" width={16} className="text-[#378ADD]" />
                      <p className={`text-xs font-semibold ${T}`}>Idiomas</p>
                    </div>
                    {idiomas.length === 0 ? (
                      <p className={`text-xs ${M}`}>Sin idiomas registrados. El docente puede agregarlos desde el panel de gestión.</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {idiomas.map((i) => (
                          <span key={i.id} className={`text-sm px-3 py-1.5 rounded-full border max-w-full ${B} ${T}`}>
                            {i.idioma}
                            <span className={`ml-1 text-xs ${M}`}>· {i.nivel}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === "Historial" && (
                <div className="flex flex-col gap-6">
                  {/* Historial académico */}
                  <div className={`pt-5 border-t ${B}`}>
                    <div className="flex items-center gap-2 mb-3">
                      <Icon icon="mdi:school" width={16} className="text-[#378ADD]" />
                      <p className={`text-xs font-semibold ${T}`}>Historial académico</p>
                    </div>
                    {historialAcademico.length === 0 ? (
                      <p className={`text-xs ${M}`}>Sin registros académicos. El docente puede agregarlos desde el panel de gestión.</p>
                    ) : (() => {
                      const totalPagsAcad = Math.ceil(historialAcademico.length / porPaginaAcademico);
                      const paginaAcad    = Math.min(paginaAcademico, totalPagsAcad);
                      const inicioAcad    = (paginaAcad - 1) * porPaginaAcademico;
                      const itemsAcad     = historialAcademico.slice(inicioAcad, inicioAcad + porPaginaAcademico);
                      return (
                        <>
                          <div className="flex flex-col gap-3">
                            {itemsAcad.map((a) => (
                              <div key={a.id} className={`p-3 rounded-lg border ${B}`}>
                                <p className={`text-sm font-semibold ${T}`}>{a.titulo}</p>
                                <p className={`text-xs ${M}`}>{a.institucion}{a.area ? ` · ${a.area}` : ""}</p>
                                {(a.fecha_inicio || a.fecha_fin) && (
                                  <p className={`text-xs ${M} mt-0.5`}>{a.fecha_inicio || "?"} – {a.fecha_fin || "En curso"}</p>
                                )}
                              </div>
                            ))}
                          </div>
                          <Paginacion
                            paginaActual={paginaAcad}
                            totalPaginas={totalPagsAcad}
                            onCambiar={(p) => setPaginaAcademico(p)}
                            porPagina={porPaginaAcademico}
                            opciones={[2, 5, 10]}
                            onCambiarPorPagina={(n) => { setPorPaginaAcademico(n); setPaginaAcademico(1); }}
                          />
                        </>
                      );
                    })()}
                  </div>

                  {/* Historial laboral */}
                  <div className={`pt-5 border-t ${B}`}>
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <Icon icon="mdi:briefcase" width={16} className="text-[#378ADD]" />
                        <p className={`text-xs font-semibold ${T}`}>Experiencia laboral</p>
                      </div>
                      <span className={`text-xs ${M}`}>
                        Marca hasta 3 ★ para incluir en tu CV
                        {favoritosLaboral.length > 0 && <span className="ml-1 text-amber-500 font-medium">({favoritosLaboral.length}/3 seleccionadas)</span>}
                      </span>
                    </div>
                    {historialLaboral.length === 0 ? (
                      <p className={`text-xs ${M}`}>Sin experiencia laboral registrada.</p>
                    ) : (() => {
                      const totalPags = Math.ceil(historialLaboral.length / porPaginaLaboral);
                      const pagina    = Math.min(paginaLaboral, totalPags);
                      const inicio    = (pagina - 1) * porPaginaLaboral;
                      const pagina_items = historialLaboral.slice(inicio, inicio + porPaginaLaboral);
                      return (
                        <>
                          <div className="flex flex-col gap-3">
                            {pagina_items.map((l) => {
                              const esFavorita  = favoritosLaboral.includes(l.id);
                              const puedeAgregar = favoritosLaboral.length < 3 || esFavorita;
                              return (
                                <div key={l.id} className={`p-3 rounded-lg border transition-colors ${esFavorita ? (isDark ? "border-amber-500/60 bg-amber-500/5" : "border-amber-400 bg-amber-50") : B}`}>
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex-1 min-w-0">
                                      <p className={`text-sm font-semibold ${T}`}>{l.cargo}</p>
                                      <p className={`text-xs ${M}`}>{l.empresa_nombre}</p>
                                      {(l.fecha_inicio || l.fecha_fin) && (
                                        <p className={`text-xs ${M} mt-0.5`}>
                                          {l.fecha_inicio ? new Date(l.fecha_inicio).toLocaleDateString("es-CL", { month: "short", year: "numeric" }) : "?"}
                                          {" – "}
                                          {l.fecha_fin ? new Date(l.fecha_fin).toLocaleDateString("es-CL", { month: "short", year: "numeric" }) : "Presente"}
                                        </p>
                                      )}
                                      {l.descripcion && <p className={`text-xs ${M} mt-1`}>{l.descripcion}</p>}
                                    </div>
                                    <div className="flex items-center gap-2 flex-shrink-0">
                                      <button
                                        onClick={() => toggleFavorito(l.id)}
                                        disabled={!puedeAgregar}
                                        title={esFavorita ? "Quitar de CV" : puedeAgregar ? "Incluir en CV" : "Máximo 3 seleccionadas"}
                                        className={`p-1 rounded-lg transition-colors ${!puedeAgregar && !esFavorita ? "opacity-30 cursor-not-allowed" : "cursor-pointer"}`}
                                      >
                                        <Icon
                                          icon={esFavorita ? "mdi:star" : "mdi:star-outline"}
                                          width={18}
                                          className={esFavorita ? "text-amber-400" : M}
                                        />
                                      </button>
                                      <Badge color={l.tipo === "practica_completada" ? "green" : "blue"}>
                                        {l.tipo === "practica_completada" ? "Práctica" : "Verificado"}
                                      </Badge>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                          <Paginacion
                            paginaActual={pagina}
                            totalPaginas={totalPags}
                            onCambiar={(p) => setPaginaLaboral(p)}
                            porPagina={porPaginaLaboral}
                            opciones={[2, 5, 10]}
                            onCambiarPorPagina={(n) => { setPorPaginaLaboral(n); setPaginaLaboral(1); }}
                          />
                        </>
                      );
                    })()}
                  </div>
                </div>
              )}

              {activeTab === "Postulaciones" && (
                <div className="flex flex-col gap-3">
                  {postulaciones.length === 0 ? (
                    <div className={`text-center py-12 ${M}`}>
                      <Icon icon="mdi:send-clock-outline" width={40} className="mx-auto mb-3" />
                      <p className={`text-sm font-medium ${T}`}>Aún no has postulado a ninguna práctica</p>
                      <p className="text-xs mt-1">Busca empresas y postula desde sus perfiles</p>
                    </div>
                  ) : (() => {
                    const totalPagsPost = Math.ceil(postulaciones.length / porPaginaPostulaciones);
                    const paginaPost    = Math.min(paginaPostulaciones, totalPagsPost);
                    const inicioPost    = (paginaPost - 1) * porPaginaPostulaciones;
                    const itemsPost     = postulaciones.slice(inicioPost, inicioPost + porPaginaPostulaciones);
                    return (
                      <>
                        {itemsPost.map((p) => {
                          const estadoConfig = {
                            pendiente:  { color: "blue",  icon: "mdi:clock-outline",        label: "Pendiente"   },
                            aceptado:   { color: "green", icon: "mdi:check-circle-outline", label: "Aceptado"    },
                            rechazado:  { color: "red",   icon: "mdi:close-circle-outline", label: "Rechazado"   },
                            completado: { color: "green", icon: "mdi:briefcase-check",      label: "Completado"  },
                          }[p.estado] || { color: "gray", icon: "mdi:help-circle-outline", label: p.estado };

                          return (
                            <div key={p.id} className={`flex items-start gap-4 p-4 rounded-lg border ${B}`}>
                              <Icon icon={estadoConfig.icon} width={22} className={
                                estadoConfig.color === "green" ? "text-green-500 flex-shrink-0 mt-0.5" :
                                estadoConfig.color === "red"   ? "text-red-500 flex-shrink-0 mt-0.5"   :
                                estadoConfig.color === "blue"  ? "text-[#378ADD] flex-shrink-0 mt-0.5" :
                                `${M} flex-shrink-0 mt-0.5`
                              } />
                              <div className="flex-1 min-w-0">
                                <p className={`text-sm font-semibold ${T}`}>{p.titulo}</p>
                                <p className={`text-xs ${M}`}>{p.nombre_empresa}{p.area ? ` · ${p.area}` : ""}{p.modalidad ? ` · ${p.modalidad}` : ""}</p>
                                <p className={`text-xs ${M} mt-1`}>{new Date(p.fecha_creacion).toLocaleDateString("es-CL", { day: "numeric", month: "long", year: "numeric" })}</p>
                              </div>
                              <Badge color={estadoConfig.color}>{estadoConfig.label}</Badge>
                            </div>
                          );
                        })}
                        <Paginacion
                          paginaActual={paginaPost}
                          totalPaginas={totalPagsPost}
                          onCambiar={(p) => setPaginaPostulaciones(p)}
                          porPagina={porPaginaPostulaciones}
                          opciones={[5, 10, 20]}
                          onCambiarPorPagina={(n) => { setPorPaginaPostulaciones(n); setPaginaPostulaciones(1); }}
                        />
                      </>
                    );
                  })()}
                </div>
              )}

            </div>
          </Card>
        </div>
      </div>

      <PublicacionesUsuario usuarioId={usuario.id} />
    </div>
  );
}
