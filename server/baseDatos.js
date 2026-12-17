import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { hashPassword } from './autenticacion.js';

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads', 'pdfs');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const DB_PATH = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(DATA_DIR, 'archivo.db');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 10000;');
db.exec('PRAGMA journal_mode = WAL;');

export const GRADES_RF07 = [
  '1A', '1B', '1C',
  '2A', '2B', '2C',
  '3A', '3B', '3C',
  '4A', '4B', '4C',
  '5A', '5B', '5C',
  '6A', '6B', '6C',
  '7A', '7B', '7C',
  '8A', '8B', '8C',
  '9A', '9B', '9C',
  '10A', '10B', '10C',
  '11A', '11B'
];

export const ACCOUNTING_SUBGROUPS_RF07 = ['Samanes', 'Inversiones', 'Jardines'];

export const CLASSIFICATION_GROUPS = ['Contabilidad', 'Históricos', 'Grados', 'General'];

export const DOCUMENTAL_CATEGORIES = [
  'Académico',
  'Contabilidad',
  'Administrativo',
  'Talento humano',
  'Matrículas',
  'Históricos',
  'General'
];

// Proyecciones reutilizables (columnas físicas en español -> contrato JSON esperado por el frontend)
export const COLS = {
  solicitudAcceso: (p = '') =>
    `${p}id, ${p}id_funcionario AS staff_id, ${p}nombre_completo AS full_name, ${p}identificacion AS identification, ${p}correo_electronico AS email, ${p}telefono AS phone, ${p}nombre_usuario AS username, ${p}cargo_solicitado AS requested_position, ${p}validacion_institucional AS institutional_validation, ${p}estado AS status, ${p}motivo_rechazo AS rejection_reason, ${p}id_usuario_creado AS created_user_id, ${p}revisado_por AS reviewed_by, ${p}fecha_solicitud AS requested_at, ${p}fecha_revision AS reviewed_at`,
  funcionario: (p = '') =>
    `${p}id, ${p}nombre_completo AS full_name, ${p}identificacion AS identification, ${p}correo_institucional AS institutional_email, ${p}telefono AS phone, ${p}cargo AS position, ${p}id_dependencia AS dependency_id, ${p}activo AS active, ${p}fecha_creacion AS created_at, ${p}fecha_actualizacion AS updated_at`,
  dependencia: (p = '') =>
    `${p}id, ${p}codigo AS code, ${p}nombre AS name, ${p}descripcion AS description, ${p}activo AS active, ${p}fecha_creacion AS created_at`,
  tipoDocumental: (p = '') =>
    `${p}id, ${p}codigo AS code, ${p}nombre AS name, ${p}tipo_categoria AS category_type, ${p}descripcion AS description, ${p}activo AS active, ${p}fecha_creacion AS created_at`,
  unidadContable: (p = '') =>
    `${p}id, ${p}nombre AS name, ${p}descripcion AS description, ${p}activo AS active, ${p}fecha_creacion AS created_at`,
  estante: (p = '') =>
    `${p}id, ${p}codigo AS code, ${p}nombre AS name, ${p}categoria_documental AS category, ${p}area_ubicacion AS location_area, ${p}niveles AS levels, ${p}observaciones AS notes, ${p}fecha_creacion AS created_at`,
  caja: (p = '') =>
    `${p}id, ${p}codigo AS code, ${p}id_estante AS shelf_id, ${p}etiqueta_nivel AS level_label, ${p}maximo_carpetas AS max_folders, ${p}descripcion AS description, ${p}fecha_creacion AS created_at`,
  carpeta: (p = '') =>
    `${p}id, ${p}codigo AS code, ${p}nombre AS name, ${p}id_caja AS box_id, ${p}id_dependencia AS dependency_id, ${p}id_tipo_documento AS document_type_id, ${p}grupo_clasificacion AS classification_group, ${p}subclasificacion AS classification_sub, ${p}categoria_contable AS accounting_category, ${p}id_categoria_contable AS accounting_category_id, ${p}anio AS year, ${p}cantidad_folios AS folios_count, ${p}estado AS status, ${p}observaciones AS notes, ${p}creado_por AS created_by, ${p}fecha_creacion AS created_at, ${p}fecha_actualizacion AS updated_at`,
  expediente: (p = '') =>
    `${p}id, ${p}codigo AS code, ${p}nombre AS name, ${p}id_carpeta AS folder_id, ${p}nombre_titular AS subject_name, ${p}identificacion_titular AS subject_id_number, ${p}id_dependencia AS dependency_id, ${p}id_tipo_documento AS document_type_id, ${p}fecha_documento AS document_date, ${p}cantidad_folios AS folios_count, ${p}estado AS status, ${p}observaciones AS notes, ${p}creado_por AS created_by, ${p}fecha_creacion AS created_at, ${p}fecha_actualizacion AS updated_at`,
  documentoRecibido: (p = '') =>
    `${p}id, ${p}consecutivo AS consecutive, ${p}fecha_recepcion AS received_date, ${p}fecha_entrega AS delivery_date, ${p}id_dependencia AS dependency_id, ${p}id_tipo_documento AS document_type_id, ${p}grupo_clasificacion AS classification_group, ${p}subclasificacion AS classification_sub, ${p}categoria_contable AS accounting_category, ${p}id_categoria_contable AS accounting_category_id, ${p}titulo AS title, ${p}nombre_persona AS person_name, ${p}identificacion_persona AS person_identification, ${p}entregado_por AS delivered_by, ${p}recibido_por AS received_by, ${p}cantidad AS quantity, ${p}id_carpeta AS folder_id, ${p}estado AS status, ${p}observaciones AS observations, ${p}creado_por AS created_by, ${p}fecha_creacion AS created_at, ${p}fecha_actualizacion AS updated_at`,
  registroHistorico: (p = '') =>
    `${p}id, ${p}codigo AS code, ${p}titulo AS title, ${p}periodo_anio AS period_year, ${p}fecha_registro AS record_date, ${p}id_dependencia AS dependency_id, ${p}id_tipo_documento AS document_type_id, ${p}nombre_persona AS person_name, ${p}identificacion_persona AS person_identification, ${p}id_carpeta AS folder_id, ${p}id_caja AS box_id, ${p}id_estante AS shelf_id, ${p}estado_conservacion AS conservation_status, ${p}descripcion AS description, ${p}observaciones AS observations, ${p}creado_por AS created_by, ${p}fecha_creacion AS created_at, ${p}fecha_actualizacion AS updated_at`,
  responsable: (p = '') =>
    `${p}id, ${p}nombre_completo AS full_name, ${p}identificacion AS identification, ${p}cargo AS role_position, ${p}id_dependencia AS dependency_id, ${p}telefono AS phone, ${p}correo_electronico AS email, ${p}activo AS active, ${p}observaciones AS notes, ${p}fecha_creacion AS created_at, ${p}fecha_actualizacion AS updated_at`,
  prestamo: (p = '') =>
    `${p}id, ${p}consecutivo AS consecutive, ${p}id_responsable AS borrower_id, ${p}fecha_solicitud AS request_date, ${p}fecha_entrega AS delivery_date, ${p}fecha_vencimiento AS due_date, ${p}fecha_devolucion AS return_date, ${p}estado AS status, ${p}motivo AS purpose, ${p}observaciones AS observations, ${p}observaciones_devolucion AS return_observations, ${p}creado_por AS created_by, ${p}fecha_creacion AS created_at, ${p}fecha_actualizacion AS updated_at`,
  elementoPrestamo: (p = '') =>
    `${p}id, ${p}id_prestamo AS loan_id, CASE WHEN ${p}tipo_elemento = 'carpeta' THEN 'folder' ELSE ${p}tipo_elemento END AS item_type, ${p}id_carpeta AS folder_id, ${p}id_expediente AS expediente_id, ${p}etiqueta_elemento AS item_label`,
  estudiante: (p = '') =>
    `${p}id, ${p}nombre_completo AS full_name, ${p}tipo_identificacion AS id_type, ${p}identificacion AS identification, ${p}fecha_nacimiento AS birth_date, ${p}grado AS grade, ${p}anio_lectivo AS school_year, ${p}nombre_acudiente AS guardian_name, ${p}telefono_acudiente AS guardian_phone, ${p}direccion AS address, ${p}estado AS status, ${p}id_carpeta AS folder_id, ${p}observaciones AS observations, ${p}creado_por AS created_by, ${p}fecha_creacion AS created_at, ${p}fecha_actualizacion AS updated_at`,
  pdfEstudiante: (p = '') =>
    `${p}id, ${p}id_estudiante AS student_id, ${p}id_carpeta AS folder_id, ${p}tipo_documento AS document_type, ${p}titulo AS title, ${p}fecha_documento AS document_date, ${p}nombre_archivo_original AS original_filename, ${p}nombre_archivo_guardado AS stored_filename, ${p}tamano_archivo AS file_size, ${p}observaciones AS notes, ${p}cargado_por AS uploaded_by, ${p}fecha_carga AS uploaded_at`,
  movimiento: (p = '') =>
    `${p}id, ${p}fecha_movimiento AS movement_date, ${p}tipo_movimiento AS movement_type, ${p}tipo_nota AS note_type, ${p}tipo_entidad AS entity_type, ${p}id_entidad AS entity_id, ${p}codigo_entidad AS entity_code, ${p}titulo_entidad AS entity_title, ${p}id_dependencia AS dependency_id, ${p}id_usuario AS user_id, ${p}nombre_responsable AS responsible_name, ${p}detalles AS details, ${p}nombre_usuario AS user_name, ${p}fecha_creacion AS created_at`
};

const ESQUEMA_ESPANOL_SQL = `
  CREATE TABLE IF NOT EXISTS dependencias (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT NOT NULL UNIQUE,
    nombre TEXT NOT NULL UNIQUE,
    descripcion TEXT NOT NULL DEFAULT '',
    activo INTEGER NOT NULL DEFAULT 1 CHECK(activo IN (0, 1)),
    fecha_creacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS funcionarios_institucionales (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre_completo TEXT NOT NULL,
    identificacion TEXT NOT NULL UNIQUE,
    correo_institucional TEXT NOT NULL UNIQUE,
    telefono TEXT NOT NULL DEFAULT '',
    cargo TEXT NOT NULL CHECK(cargo IN ('Archivista', 'Docente', 'Coordinador', 'Psicólogo', 'Rector', 'Administrativo')),
    id_dependencia INTEGER,
    activo INTEGER NOT NULL DEFAULT 1 CHECK(activo IN (0, 1)),
    fecha_creacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    fecha_actualizacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (id_dependencia) REFERENCES dependencias(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    id_funcionario INTEGER UNIQUE,
    nombre_usuario TEXT NOT NULL UNIQUE,
    nombre_completo TEXT NOT NULL,
    identificacion TEXT NOT NULL DEFAULT '',
    correo_electronico TEXT NOT NULL DEFAULT '',
    telefono TEXT NOT NULL DEFAULT '',
    rol TEXT NOT NULL CHECK(rol IN ('Archivista', 'Docente', 'Coordinador', 'Psicólogo', 'Rector', 'Administrativo', 'Pendiente')),
    cargo TEXT NOT NULL DEFAULT '',
    hash_contrasena TEXT NOT NULL,
    activo INTEGER NOT NULL DEFAULT 1 CHECK(activo IN (0, 1)),
    estado_cuenta TEXT NOT NULL DEFAULT 'Activo' CHECK(estado_cuenta IN ('Activo', 'Pendiente', 'Rechazado', 'Inactivo')),
    version_token INTEGER NOT NULL DEFAULT 1,
    preferencias TEXT NOT NULL DEFAULT '{"theme":"light","density":"comfortable"}',
    fecha_aprobacion TEXT NOT NULL DEFAULT '',
    fecha_creacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    fecha_actualizacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (id_funcionario) REFERENCES funcionarios_institucionales(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS tokens_recuperacion (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    id_usuario INTEGER NOT NULL,
    hash_token TEXT NOT NULL UNIQUE,
    fecha_expiracion TEXT NOT NULL,
    usado INTEGER NOT NULL DEFAULT 0 CHECK(usado IN (0, 1)),
    fecha_uso TEXT NOT NULL DEFAULT '',
    ip_solicitud TEXT NOT NULL DEFAULT '',
    fecha_creacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (id_usuario) REFERENCES usuarios(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS roles_permisos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rol TEXT NOT NULL CHECK(rol IN ('Archivista', 'Docente', 'Coordinador', 'Psicólogo', 'Rector', 'Administrativo')),
    permiso TEXT NOT NULL,
    descripcion TEXT NOT NULL DEFAULT '',
    fecha_creacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    UNIQUE(rol, permiso)
  );

  CREATE TABLE IF NOT EXISTS solicitudes_acceso (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    id_funcionario INTEGER,
    nombre_completo TEXT NOT NULL,
    identificacion TEXT NOT NULL,
    correo_electronico TEXT NOT NULL,
    telefono TEXT NOT NULL DEFAULT '',
    nombre_usuario TEXT NOT NULL,
    hash_contrasena TEXT NOT NULL,
    cargo_solicitado TEXT NOT NULL CHECK(cargo_solicitado IN ('Docente', 'Coordinador', 'Psicólogo', 'Rector', 'Administrativo')),
    validacion_institucional TEXT NOT NULL DEFAULT 'Pendiente verificación' CHECK(validacion_institucional IN ('Verificada en directorio', 'Pendiente verificación')),
    estado TEXT NOT NULL DEFAULT 'Pendiente' CHECK(estado IN ('Pendiente', 'Aprobada', 'Rechazada')),
    motivo_rechazo TEXT NOT NULL DEFAULT '',
    id_usuario_creado INTEGER,
    revisado_por TEXT NOT NULL DEFAULT '',
    fecha_solicitud TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    fecha_revision TEXT NOT NULL DEFAULT '',
    FOREIGN KEY (id_funcionario) REFERENCES funcionarios_institucionales(id) ON DELETE SET NULL,
    FOREIGN KEY (id_usuario_creado) REFERENCES usuarios(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS historial_administracion_usuarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    id_usuario_afectado INTEGER NOT NULL,
    accion TEXT NOT NULL CHECK(accion IN ('Aprobación', 'Activación', 'Inactivación', 'Actualización')),
    estado_anterior TEXT NOT NULL DEFAULT '',
    estado_nuevo TEXT NOT NULL,
    motivo TEXT NOT NULL DEFAULT '',
    id_usuario_archivista INTEGER,
    nombre_archivista TEXT NOT NULL,
    fecha_hora TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (id_usuario_afectado) REFERENCES usuarios(id) ON DELETE CASCADE,
    FOREIGN KEY (id_usuario_archivista) REFERENCES usuarios(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS tipos_documentales (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT NOT NULL UNIQUE,
    nombre TEXT NOT NULL,
    tipo_categoria TEXT NOT NULL DEFAULT 'general' CHECK(tipo_categoria IN ('general', 'contable')),
    descripcion TEXT NOT NULL DEFAULT '',
    activo INTEGER NOT NULL DEFAULT 1 CHECK(activo IN (0, 1)),
    fecha_creacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    UNIQUE(tipo_categoria, nombre)
  );

  CREATE TABLE IF NOT EXISTS unidades_contables (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL UNIQUE,
    descripcion TEXT NOT NULL DEFAULT '',
    activo INTEGER NOT NULL DEFAULT 1 CHECK(activo IN (0, 1)),
    fecha_creacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS estantes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT NOT NULL UNIQUE,
    nombre TEXT NOT NULL,
    categoria_documental TEXT NOT NULL DEFAULT 'General',
    area_ubicacion TEXT NOT NULL DEFAULT 'Archivo Central',
    niveles INTEGER NOT NULL DEFAULT 5 CHECK(niveles >= 1),
    observaciones TEXT NOT NULL DEFAULT '',
    fecha_creacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS cajas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT NOT NULL UNIQUE,
    id_estante INTEGER NOT NULL,
    etiqueta_nivel TEXT NOT NULL DEFAULT 'Nivel 1',
    maximo_carpetas INTEGER NOT NULL DEFAULT 10 CHECK(maximo_carpetas >= 1),
    descripcion TEXT NOT NULL DEFAULT '',
    fecha_creacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (id_estante) REFERENCES estantes(id) ON DELETE RESTRICT
  );

  CREATE TABLE IF NOT EXISTS carpetas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT NOT NULL UNIQUE,
    nombre TEXT NOT NULL,
    id_caja INTEGER NOT NULL,
    id_dependencia INTEGER NOT NULL,
    id_tipo_documento INTEGER NOT NULL,
    grupo_clasificacion TEXT NOT NULL DEFAULT 'General' CHECK(grupo_clasificacion IN ('Contabilidad', 'Históricos', 'Grados', 'General')),
    subclasificacion TEXT NOT NULL DEFAULT '',
    categoria_contable TEXT NOT NULL DEFAULT '',
    id_categoria_contable INTEGER,
    anio INTEGER NOT NULL DEFAULT 2027,
    cantidad_folios INTEGER NOT NULL DEFAULT 0 CHECK(cantidad_folios >= 0),
    estado TEXT NOT NULL DEFAULT 'Disponible' CHECK(estado IN ('Disponible', 'En préstamo', 'En revisión', 'Archivada')),
    observaciones TEXT NOT NULL DEFAULT '',
    creado_por TEXT NOT NULL DEFAULT '',
    fecha_creacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    fecha_actualizacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (id_caja) REFERENCES cajas(id) ON DELETE RESTRICT,
    FOREIGN KEY (id_dependencia) REFERENCES dependencias(id) ON DELETE RESTRICT,
    FOREIGN KEY (id_tipo_documento) REFERENCES tipos_documentales(id) ON DELETE RESTRICT,
    FOREIGN KEY (id_categoria_contable) REFERENCES tipos_documentales(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS expedientes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT NOT NULL UNIQUE,
    nombre TEXT NOT NULL,
    id_carpeta INTEGER NOT NULL,
    nombre_titular TEXT NOT NULL DEFAULT '',
    identificacion_titular TEXT NOT NULL DEFAULT '',
    id_dependencia INTEGER NOT NULL,
    id_tipo_documento INTEGER NOT NULL,
    fecha_documento TEXT NOT NULL DEFAULT '',
    cantidad_folios INTEGER NOT NULL DEFAULT 0 CHECK(cantidad_folios >= 0),
    estado TEXT NOT NULL DEFAULT 'Disponible' CHECK(estado IN ('Disponible', 'En préstamo', 'Archivado')),
    observaciones TEXT NOT NULL DEFAULT '',
    creado_por TEXT NOT NULL DEFAULT '',
    fecha_creacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    fecha_actualizacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (id_carpeta) REFERENCES carpetas(id) ON DELETE RESTRICT,
    FOREIGN KEY (id_dependencia) REFERENCES dependencias(id) ON DELETE RESTRICT,
    FOREIGN KEY (id_tipo_documento) REFERENCES tipos_documentales(id) ON DELETE RESTRICT
  );

  CREATE TABLE IF NOT EXISTS documentos_recibidos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    consecutivo TEXT NOT NULL UNIQUE,
    fecha_recepcion TEXT NOT NULL,
    fecha_entrega TEXT NOT NULL DEFAULT '',
    id_dependencia INTEGER NOT NULL,
    id_tipo_documento INTEGER NOT NULL,
    grupo_clasificacion TEXT NOT NULL DEFAULT 'General' CHECK(grupo_clasificacion IN ('Contabilidad', 'Históricos', 'Grados', 'General')),
    subclasificacion TEXT NOT NULL DEFAULT '',
    categoria_contable TEXT NOT NULL DEFAULT '',
    id_categoria_contable INTEGER,
    titulo TEXT NOT NULL,
    nombre_persona TEXT NOT NULL DEFAULT '',
    identificacion_persona TEXT NOT NULL DEFAULT '',
    entregado_por TEXT NOT NULL,
    recibido_por TEXT NOT NULL,
    cantidad INTEGER NOT NULL DEFAULT 1 CHECK(cantidad >= 1),
    id_carpeta INTEGER,
    estado TEXT NOT NULL DEFAULT 'Recibido' CHECK(estado IN ('Recibido', 'Clasificado', 'Archivado', 'Con novedad')),
    observaciones TEXT NOT NULL DEFAULT '',
    creado_por TEXT NOT NULL DEFAULT '',
    fecha_creacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    fecha_actualizacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (id_dependencia) REFERENCES dependencias(id) ON DELETE RESTRICT,
    FOREIGN KEY (id_tipo_documento) REFERENCES tipos_documentales(id) ON DELETE RESTRICT,
    FOREIGN KEY (id_categoria_contable) REFERENCES tipos_documentales(id) ON DELETE SET NULL,
    FOREIGN KEY (id_carpeta) REFERENCES carpetas(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS registros_historicos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT NOT NULL UNIQUE,
    titulo TEXT NOT NULL,
    periodo_anio TEXT NOT NULL DEFAULT '',
    fecha_registro TEXT NOT NULL DEFAULT '',
    id_dependencia INTEGER NOT NULL,
    id_tipo_documento INTEGER NOT NULL,
    nombre_persona TEXT NOT NULL DEFAULT '',
    identificacion_persona TEXT NOT NULL DEFAULT '',
    id_carpeta INTEGER,
    id_caja INTEGER,
    id_estante INTEGER,
    estado_conservacion TEXT NOT NULL DEFAULT 'Bueno' CHECK(estado_conservacion IN ('Bueno', 'Regular', 'Delicado', 'Restauración')),
    descripcion TEXT NOT NULL DEFAULT '',
    observaciones TEXT NOT NULL DEFAULT '',
    creado_por TEXT NOT NULL DEFAULT '',
    fecha_creacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    fecha_actualizacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (id_dependencia) REFERENCES dependencias(id) ON DELETE RESTRICT,
    FOREIGN KEY (id_tipo_documento) REFERENCES tipos_documentales(id) ON DELETE RESTRICT,
    FOREIGN KEY (id_carpeta) REFERENCES carpetas(id) ON DELETE SET NULL,
    FOREIGN KEY (id_caja) REFERENCES cajas(id) ON DELETE SET NULL,
    FOREIGN KEY (id_estante) REFERENCES estantes(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS responsables_prestamo (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre_completo TEXT NOT NULL,
    identificacion TEXT NOT NULL UNIQUE,
    cargo TEXT NOT NULL DEFAULT '',
    id_dependencia INTEGER,
    telefono TEXT NOT NULL DEFAULT '',
    correo_electronico TEXT NOT NULL DEFAULT '',
    activo INTEGER NOT NULL DEFAULT 1 CHECK(activo IN (0, 1)),
    observaciones TEXT NOT NULL DEFAULT '',
    fecha_creacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    fecha_actualizacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (id_dependencia) REFERENCES dependencias(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS prestamos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    consecutivo TEXT NOT NULL UNIQUE,
    id_responsable INTEGER NOT NULL,
    fecha_solicitud TEXT NOT NULL,
    fecha_entrega TEXT NOT NULL DEFAULT '',
    fecha_vencimiento TEXT NOT NULL,
    fecha_devolucion TEXT NOT NULL DEFAULT '',
    estado TEXT NOT NULL DEFAULT 'Solicitado' CHECK(estado IN ('Solicitado', 'En préstamo', 'Devuelto', 'Cancelado')),
    motivo TEXT NOT NULL DEFAULT '',
    observaciones TEXT NOT NULL DEFAULT '',
    observaciones_devolucion TEXT NOT NULL DEFAULT '',
    creado_por TEXT NOT NULL DEFAULT '',
    fecha_creacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    fecha_actualizacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (id_responsable) REFERENCES responsables_prestamo(id) ON DELETE RESTRICT
  );

  CREATE TABLE IF NOT EXISTS elementos_prestamo (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    id_prestamo INTEGER NOT NULL,
    tipo_elemento TEXT NOT NULL CHECK(tipo_elemento IN ('carpeta', 'expediente')),
    id_carpeta INTEGER,
    id_expediente INTEGER,
    etiqueta_elemento TEXT NOT NULL DEFAULT '',
    CHECK(NOT (id_carpeta IS NOT NULL AND id_expediente IS NOT NULL)),
    FOREIGN KEY (id_prestamo) REFERENCES prestamos(id) ON DELETE CASCADE,
    FOREIGN KEY (id_carpeta) REFERENCES carpetas(id) ON DELETE SET NULL,
    FOREIGN KEY (id_expediente) REFERENCES expedientes(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS estudiantes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre_completo TEXT NOT NULL,
    tipo_identificacion TEXT NOT NULL DEFAULT 'TI' CHECK(tipo_identificacion IN ('TI', 'RC', 'CC', 'CE', 'NUIP', 'Otro')),
    identificacion TEXT NOT NULL UNIQUE,
    fecha_nacimiento TEXT NOT NULL DEFAULT '',
    grado TEXT NOT NULL DEFAULT '1A',
    anio_lectivo INTEGER NOT NULL DEFAULT 2027,
    nombre_acudiente TEXT NOT NULL DEFAULT '',
    telefono_acudiente TEXT NOT NULL DEFAULT '',
    direccion TEXT NOT NULL DEFAULT '',
    estado TEXT NOT NULL DEFAULT 'Activo' CHECK(estado IN ('Activo', 'Egresado', 'Retirado')),
    id_carpeta INTEGER,
    observaciones TEXT NOT NULL DEFAULT '',
    creado_por TEXT NOT NULL DEFAULT '',
    fecha_creacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    fecha_actualizacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (id_carpeta) REFERENCES carpetas(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS pdfs_estudiantes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    id_estudiante INTEGER NOT NULL,
    id_carpeta INTEGER,
    tipo_documento TEXT NOT NULL DEFAULT 'Vida Estudiantil',
    titulo TEXT NOT NULL,
    fecha_documento TEXT NOT NULL DEFAULT '',
    nombre_archivo_original TEXT NOT NULL,
    nombre_archivo_guardado TEXT NOT NULL,
    tamano_archivo INTEGER NOT NULL DEFAULT 0 CHECK(tamano_archivo >= 0),
    observaciones TEXT NOT NULL DEFAULT '',
    cargado_por TEXT NOT NULL DEFAULT '',
    fecha_carga TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (id_estudiante) REFERENCES estudiantes(id) ON DELETE CASCADE,
    FOREIGN KEY (id_carpeta) REFERENCES carpetas(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS movimientos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    fecha_movimiento TEXT NOT NULL DEFAULT (date('now', 'localtime')),
    tipo_movimiento TEXT NOT NULL,
    tipo_nota TEXT NOT NULL DEFAULT '' CHECK(tipo_nota IN ('', 'Observación', 'Novedad', 'Incidente', 'Actualización')),
    tipo_entidad TEXT NOT NULL,
    id_entidad INTEGER,
    codigo_entidad TEXT NOT NULL DEFAULT '',
    titulo_entidad TEXT NOT NULL DEFAULT '',
    id_dependencia INTEGER,
    id_usuario INTEGER,
    nombre_responsable TEXT NOT NULL DEFAULT '',
    detalles TEXT NOT NULL DEFAULT '',
    nombre_usuario TEXT NOT NULL DEFAULT '',
    fecha_creacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (id_dependencia) REFERENCES dependencias(id) ON DELETE SET NULL,
    FOREIGN KEY (id_usuario) REFERENCES usuarios(id) ON DELETE SET NULL
  );

  CREATE INDEX IF NOT EXISTS idx_funcionarios_identificacion ON funcionarios_institucionales(identificacion);
  CREATE INDEX IF NOT EXISTS idx_funcionarios_correo ON funcionarios_institucionales(correo_institucional);
  CREATE INDEX IF NOT EXISTS idx_funcionarios_cargo ON funcionarios_institucionales(cargo);
  CREATE INDEX IF NOT EXISTS idx_usuarios_correo ON usuarios(correo_electronico);
  CREATE INDEX IF NOT EXISTS idx_usuarios_estado_cuenta ON usuarios(estado_cuenta);
  CREATE INDEX IF NOT EXISTS idx_usuarios_rol ON usuarios(rol);
  CREATE INDEX IF NOT EXISTS idx_tokens_recuperacion_usuario ON tokens_recuperacion(id_usuario);
  CREATE INDEX IF NOT EXISTS idx_tokens_recuperacion_hash ON tokens_recuperacion(hash_token);
  CREATE INDEX IF NOT EXISTS idx_roles_permisos_rol ON roles_permisos(rol);
  CREATE INDEX IF NOT EXISTS idx_solicitudes_acceso_estado ON solicitudes_acceso(estado);
  CREATE INDEX IF NOT EXISTS idx_solicitudes_acceso_identificacion ON solicitudes_acceso(identificacion);
  CREATE INDEX IF NOT EXISTS idx_solicitudes_acceso_correo ON solicitudes_acceso(correo_electronico);
  CREATE INDEX IF NOT EXISTS idx_solicitudes_acceso_usuario ON solicitudes_acceso(nombre_usuario);
  CREATE INDEX IF NOT EXISTS idx_hist_admin_usuarios_afectado ON historial_administracion_usuarios(id_usuario_afectado);
  CREATE INDEX IF NOT EXISTS idx_hist_admin_usuarios_fecha ON historial_administracion_usuarios(fecha_hora);
  CREATE INDEX IF NOT EXISTS idx_tipos_documentales_categoria ON tipos_documentales(tipo_categoria);
  CREATE INDEX IF NOT EXISTS idx_cajas_estante ON cajas(id_estante);
  CREATE INDEX IF NOT EXISTS idx_carpetas_caja ON carpetas(id_caja);
  CREATE INDEX IF NOT EXISTS idx_carpetas_dependencia ON carpetas(id_dependencia);
  CREATE INDEX IF NOT EXISTS idx_carpetas_tipo_doc ON carpetas(id_tipo_documento);
  CREATE INDEX IF NOT EXISTS idx_carpetas_estado ON carpetas(estado);
  CREATE INDEX IF NOT EXISTS idx_carpetas_cat_contable ON carpetas(categoria_contable);
  CREATE INDEX IF NOT EXISTS idx_expedientes_carpeta ON expedientes(id_carpeta);
  CREATE INDEX IF NOT EXISTS idx_expedientes_dependencia ON expedientes(id_dependencia);
  CREATE INDEX IF NOT EXISTS idx_expedientes_estado ON expedientes(estado);
  CREATE INDEX IF NOT EXISTS idx_documentos_dependencia ON documentos_recibidos(id_dependencia);
  CREATE INDEX IF NOT EXISTS idx_documentos_fecha_recepcion ON documentos_recibidos(fecha_recepcion);
  CREATE INDEX IF NOT EXISTS idx_documentos_carpeta ON documentos_recibidos(id_carpeta);
  CREATE INDEX IF NOT EXISTS idx_documentos_estado ON documentos_recibidos(estado);
  CREATE INDEX IF NOT EXISTS idx_documentos_cat_contable ON documentos_recibidos(categoria_contable);
  CREATE INDEX IF NOT EXISTS idx_historicos_dependencia ON registros_historicos(id_dependencia);
  CREATE INDEX IF NOT EXISTS idx_historicos_carpeta ON registros_historicos(id_carpeta);
  CREATE INDEX IF NOT EXISTS idx_responsables_dependencia ON responsables_prestamo(id_dependencia);
  CREATE INDEX IF NOT EXISTS idx_prestamos_estado ON prestamos(estado);
  CREATE INDEX IF NOT EXISTS idx_prestamos_responsable ON prestamos(id_responsable);
  CREATE INDEX IF NOT EXISTS idx_prestamos_vencimiento ON prestamos(fecha_vencimiento);
  CREATE INDEX IF NOT EXISTS idx_elementos_prestamo_prestamo ON elementos_prestamo(id_prestamo);
  CREATE INDEX IF NOT EXISTS idx_elementos_prestamo_carpeta ON elementos_prestamo(id_carpeta);
  CREATE INDEX IF NOT EXISTS idx_elementos_prestamo_expediente ON elementos_prestamo(id_expediente);
  CREATE INDEX IF NOT EXISTS idx_estudiantes_grado ON estudiantes(grado);
  CREATE INDEX IF NOT EXISTS idx_estudiantes_carpeta ON estudiantes(id_carpeta);
  CREATE INDEX IF NOT EXISTS idx_pdfs_estudiantes_estudiante ON pdfs_estudiantes(id_estudiante);
  CREATE INDEX IF NOT EXISTS idx_movimientos_fecha ON movimientos(fecha_movimiento);
  CREATE INDEX IF NOT EXISTS idx_movimientos_entidad ON movimientos(tipo_entidad, id_entidad);
  CREATE INDEX IF NOT EXISTS idx_movimientos_dependencia ON movimientos(id_dependencia);
  CREATE INDEX IF NOT EXISTS idx_movimientos_tipo ON movimientos(tipo_movimiento);
`;

function getTableNames() {
  return new Set(
    db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map((r) => r.name)
  );
}

function getColumnNames(tableName) {
  return new Set(db.prepare(`PRAGMA table_info("${tableName}")`).all().map((r) => r.name));
}

function needsSpanishMigration(tables) {
  if (tables.size === 0) return false;
  const legacyEnglishTables = [
    'users', 'dependencies', 'document_types', 'accounting_units', 'accounting_categories',
    'shelves', 'boxes', 'folders', 'files_expedientes', 'received_documents',
    'historical_records', 'borrowers', 'loans', 'loan_items',
    'students', 'student_pdfs', 'movements', 'document_notes'
  ];
  if (legacyEnglishTables.some((t) => tables.has(t))) return true;
  if (tables.has('expedientes') && getColumnNames('expedientes').has('folder_id')) return true;
  return false;
}

function migrateLegacyEnglishToSpanish(existingTables) {
  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN IMMEDIATE;');
  try {
    // Eliminar índices previos para recrearlos con nombres en español
    const customIndexes = db.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL"
    ).all();
    for (const idx of customIndexes) {
      db.exec(`DROP INDEX IF EXISTS "${idx.name}";`);
    }

    // Renombrar todas las tablas existentes temporalmente a __anterior_*
    const legacyTables = new Set();
    for (const tbl of existingTables) {
      db.exec(`ALTER TABLE "${tbl}" RENAME TO "__anterior_${tbl}";`);
      legacyTables.add(tbl);
    }

    // Crear el esquema estandarizado en español
    db.exec(ESQUEMA_ESPANOL_SQL);

    // 1. usuarios
    if (legacyTables.has('users')) {
      const c = getColumnNames('__anterior_users');
      const emailExpr = c.has('email') ? 'email' : "''";
      const tvExpr = c.has('token_version') ? 'token_version' : '1';
      const prefExpr = c.has('preferences') ? 'preferences' : `'{"theme":"light","density":"comfortable"}'`;
      db.exec(`
        INSERT INTO usuarios (
          id, nombre_usuario, nombre_completo, correo_electronico, rol, cargo,
          hash_contrasena, activo, version_token, preferencias, fecha_creacion
        )
        SELECT id, username, full_name, ${emailExpr}, role, position,
          password_hash, active, ${tvExpr}, ${prefExpr}, created_at
        FROM __anterior_users;
      `);
    }

    // 2. dependencias
    if (legacyTables.has('dependencies')) {
      db.exec(`
        INSERT INTO dependencias (id, codigo, nombre, descripcion, activo, fecha_creacion)
        SELECT id, code, name, description, active, created_at
        FROM __anterior_dependencies;
      `);
    }

    // 3. tipos_documentales (+ accounting_categories si existiera de versiones muy antiguas)
    const acIdMap = new Map();
    if (legacyTables.has('document_types')) {
      const c = getColumnNames('__anterior_document_types');
      const catExpr = c.has('category_type')
        ? "CASE WHEN category_type = 'accounting' THEN 'contable' ELSE 'general' END"
        : "'general'";
      db.exec(`
        INSERT INTO tipos_documentales (id, codigo, nombre, tipo_categoria, descripcion, activo, fecha_creacion)
        SELECT id, code, name, ${catExpr}, description, active, created_at
        FROM __anterior_document_types;
      `);
    }
    if (legacyTables.has('accounting_categories')) {
      const oldAcRows = db.prepare('SELECT * FROM __anterior_accounting_categories ORDER BY id ASC').all();
      const insAc = db.prepare(`
        INSERT INTO tipos_documentales (codigo, nombre, tipo_categoria, descripcion, activo, fecha_creacion)
        VALUES (?, ?, 'contable', ?, ?, ?)
      `);
      for (const ac of oldAcRows) {
        const res = insAc.run(ac.code, ac.name, ac.description || '', ac.active ?? 1, ac.created_at);
        acIdMap.set(ac.id, Number(res.lastInsertRowid));
      }
    }

    // 4. unidades_contables
    if (legacyTables.has('accounting_units')) {
      db.exec(`
        INSERT INTO unidades_contables (id, nombre, descripcion, activo, fecha_creacion)
        SELECT id, name, description, active, created_at
        FROM __anterior_accounting_units;
      `);
    }

    // 5. estantes
    if (legacyTables.has('shelves')) {
      db.exec(`
        INSERT INTO estantes (id, codigo, nombre, area_ubicacion, niveles, observaciones, fecha_creacion)
        SELECT id, code, name, location_area, CASE WHEN levels < 1 THEN 1 ELSE levels END, notes, created_at
        FROM __anterior_shelves;
      `);
    }

    // 6. cajas
    if (legacyTables.has('boxes')) {
      const c = getColumnNames('__anterior_boxes');
      const descExpr = c.has('notes')
        ? `CASE
             WHEN TRIM(COALESCE(notes, '')) != '' AND TRIM(COALESCE(description, '')) != '' THEN description || ' — ' || notes
             WHEN TRIM(COALESCE(notes, '')) != '' THEN notes
             ELSE COALESCE(description, '')
           END`
        : "COALESCE(description, '')";
      db.exec(`
        INSERT INTO cajas (id, codigo, id_estante, etiqueta_nivel, maximo_carpetas, descripcion, fecha_creacion)
        SELECT id, code, shelf_id, level_label,
          CASE WHEN max_folders < 1 THEN 1 ELSE max_folders END,
          ${descExpr}, created_at
        FROM __anterior_boxes;
      `);
    }

    // 7. carpetas
    if (legacyTables.has('folders')) {
      const fCols = getColumnNames('__anterior_folders');
      const acCodeById = new Map(
        db.prepare("SELECT id, codigo FROM tipos_documentales WHERE tipo_categoria = 'contable'").all().map((r) => [r.id, r.codigo])
      );
      const oldFolders = db.prepare('SELECT * FROM __anterior_folders ORDER BY id ASC').all();
      const insFolder = db.prepare(`
        INSERT INTO carpetas (
          id, codigo, nombre, id_caja, id_dependencia, id_tipo_documento,
          grupo_clasificacion, subclasificacion, categoria_contable, id_categoria_contable,
          anio, cantidad_folios, estado, observaciones, creado_por, fecha_creacion, fecha_actualizacion
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const f of oldFolders) {
        const mappedAc = f.accounting_category_id != null
          ? (acIdMap.has(f.accounting_category_id) ? acIdMap.get(f.accounting_category_id) : f.accounting_category_id)
          : null;
        const acText = fCols.has('accounting_category') && f.accounting_category
          ? f.accounting_category
          : (mappedAc != null ? (acCodeById.get(mappedAc) || '') : '');
        const group = CLASSIFICATION_GROUPS.includes(f.classification_group) ? f.classification_group : 'General';
        insFolder.run(
          f.id, f.code, f.name, f.box_id, f.dependency_id, f.document_type_id,
          group, f.classification_sub || '', acText, mappedAc,
          f.year ?? 2027, Math.max(0, f.folios_count ?? 0), f.status || 'Disponible',
          f.notes || '', f.created_by || '', f.created_at, f.updated_at
        );
      }
    }

    // 8. expedientes
    const expLegacy = legacyTables.has('expedientes')
      ? '__anterior_expedientes'
      : legacyTables.has('files_expedientes')
        ? '__anterior_files_expedientes'
        : null;
    if (expLegacy) {
      db.exec(`
        INSERT INTO expedientes (
          id, codigo, nombre, id_carpeta, nombre_titular, identificacion_titular,
          id_dependencia, id_tipo_documento, fecha_documento, cantidad_folios,
          estado, observaciones, creado_por, fecha_creacion, fecha_actualizacion
        )
        SELECT id, code, name, folder_id, subject_name, subject_id_number,
          dependency_id, document_type_id, document_date,
          CASE WHEN folios_count < 0 THEN 0 ELSE folios_count END,
          status, notes, created_by, created_at, updated_at
        FROM ${expLegacy};
      `);
    }

    // 9. documentos_recibidos
    if (legacyTables.has('received_documents')) {
      const rdCols = getColumnNames('__anterior_received_documents');
      const acCodeById = new Map(
        db.prepare("SELECT id, codigo FROM tipos_documentales WHERE tipo_categoria = 'contable'").all().map((r) => [r.id, r.codigo])
      );
      const oldDocs = db.prepare('SELECT * FROM __anterior_received_documents ORDER BY id ASC').all();
      const insDoc = db.prepare(`
        INSERT INTO documentos_recibidos (
          id, consecutivo, fecha_recepcion, fecha_entrega, id_dependencia, id_tipo_documento,
          grupo_clasificacion, subclasificacion, categoria_contable, id_categoria_contable,
          titulo, nombre_persona, identificacion_persona, entregado_por, recibido_por,
          cantidad, id_carpeta, estado, observaciones, creado_por, fecha_creacion, fecha_actualizacion
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const d of oldDocs) {
        const mappedAc = d.accounting_category_id != null
          ? (acIdMap.has(d.accounting_category_id) ? acIdMap.get(d.accounting_category_id) : d.accounting_category_id)
          : null;
        const acText = rdCols.has('accounting_category') && d.accounting_category
          ? d.accounting_category
          : (mappedAc != null ? (acCodeById.get(mappedAc) || '') : '');
        const group = CLASSIFICATION_GROUPS.includes(d.classification_group) ? d.classification_group : 'General';
        insDoc.run(
          d.id, d.consecutive, d.received_date, d.delivery_date || '', d.dependency_id, d.document_type_id,
          group, d.classification_sub || '', acText, mappedAc,
          d.title, d.person_name || '', d.person_identification || '', d.delivered_by, d.received_by,
          Math.max(1, d.quantity ?? 1), d.folder_id ?? null, d.status || 'Recibido',
          d.observations || '', d.created_by || '', d.created_at, d.updated_at
        );
      }
    }

    // 10. registros_historicos
    if (legacyTables.has('historical_records')) {
      db.exec(`
        INSERT INTO registros_historicos (
          id, codigo, titulo, periodo_anio, fecha_registro, id_dependencia, id_tipo_documento,
          nombre_persona, identificacion_persona, id_carpeta, id_caja, id_estante,
          estado_conservacion, descripcion, observaciones, creado_por, fecha_creacion, fecha_actualizacion
        )
        SELECT id, code, title, period_year, record_date, dependency_id, document_type_id,
          person_name, person_identification,
          folder_id,
          CASE WHEN folder_id IS NOT NULL THEN NULL ELSE box_id END,
          CASE WHEN folder_id IS NOT NULL OR box_id IS NOT NULL THEN NULL ELSE shelf_id END,
          conservation_status, description, observations, created_by, created_at, updated_at
        FROM __anterior_historical_records;
      `);
    }

    // 11. responsables_prestamo
    if (legacyTables.has('borrowers')) {
      db.exec(`
        INSERT INTO responsables_prestamo (
          id, nombre_completo, identificacion, cargo, id_dependencia,
          telefono, correo_electronico, activo, observaciones, fecha_creacion, fecha_actualizacion
        )
        SELECT id, full_name, identification, role_position, dependency_id,
          phone, email, active, notes, created_at, updated_at
        FROM __anterior_borrowers;
      `);
    }

    // 12. prestamos
    if (legacyTables.has('loans')) {
      db.exec(`
        INSERT INTO prestamos (
          id, consecutivo, id_responsable, fecha_solicitud, fecha_entrega, fecha_vencimiento, fecha_devolucion,
          estado, motivo, observaciones, observaciones_devolucion, creado_por, fecha_creacion, fecha_actualizacion
        )
        SELECT id, consecutive, borrower_id, request_date, delivery_date, due_date, return_date,
          status, purpose, observations, return_observations, created_by, created_at, updated_at
        FROM __anterior_loans;
      `);
    }

    // 13. elementos_prestamo
    if (legacyTables.has('loan_items')) {
      db.exec(`
        INSERT INTO elementos_prestamo (id, id_prestamo, tipo_elemento, id_carpeta, id_expediente, etiqueta_elemento)
        SELECT id, loan_id,
          CASE WHEN item_type = 'folder' THEN 'carpeta' ELSE item_type END,
          folder_id, expediente_id, item_label
        FROM __anterior_loan_items;
      `);
    }

    // 14. estudiantes
    if (legacyTables.has('students')) {
      db.exec(`
        INSERT INTO estudiantes (
          id, nombre_completo, tipo_identificacion, identificacion, grado, anio_lectivo,
          nombre_acudiente, telefono_acudiente, estado, id_carpeta, observaciones,
          creado_por, fecha_creacion, fecha_actualizacion
        )
        SELECT id, full_name, id_type, identification, grade, school_year,
          guardian_name, guardian_phone, status, folder_id, observations,
          created_by, created_at, updated_at
        FROM __anterior_students;
      `);
    }

    // 15. pdfs_estudiantes
    if (legacyTables.has('student_pdfs')) {
      db.exec(`
        INSERT INTO pdfs_estudiantes (
          id, id_estudiante, titulo, nombre_archivo_original, nombre_archivo_guardado,
          tamano_archivo, observaciones, cargado_por, fecha_carga
        )
        SELECT id, student_id, title, original_filename, stored_filename,
          CASE WHEN file_size < 0 THEN 0 ELSE file_size END,
          notes, uploaded_by, uploaded_at
        FROM __anterior_student_pdfs;
      `);
    }

    // 16. movimientos (+ document_notes si existiera de versiones muy antiguas)
    const userIdByName = new Map(
      db.prepare('SELECT id, nombre_completo FROM usuarios').all().map((u) => [u.nombre_completo, u.id])
    );
    const VALID_NOTE_TYPES = new Set(['Observación', 'Novedad', 'Incidente', 'Actualización']);

    if (legacyTables.has('movements')) {
      const movCols = getColumnNames('__anterior_movements');
      const oldMovs = db.prepare('SELECT * FROM __anterior_movements ORDER BY id ASC').all();
      const insMov = db.prepare(`
        INSERT INTO movimientos (
          id, fecha_movimiento, tipo_movimiento, tipo_nota, tipo_entidad, id_entidad,
          codigo_entidad, titulo_entidad, id_dependencia, id_usuario, nombre_responsable,
          detalles, nombre_usuario, fecha_creacion
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const m of oldMovs) {
        let noteType = movCols.has('note_type') ? (m.note_type || '') : '';
        let details = m.details || '';
        if (!noteType && m.movement_type === 'Novedad') {
          const match = details.match(/^\[(Observación|Novedad|Incidente|Actualización)\]\s*(.*)$/s);
          if (match) {
            noteType = match[1];
            details = match[2];
          } else {
            noteType = 'Novedad';
          }
        }
        if (noteType && !VALID_NOTE_TYPES.has(noteType)) noteType = 'Observación';
        const uid = movCols.has('user_id') && m.user_id != null
          ? m.user_id
          : (userIdByName.get(m.user_name) ?? null);
        insMov.run(
          m.id, m.movement_date, m.movement_type, noteType, m.entity_type, m.entity_id ?? null,
          m.entity_code || '', m.entity_title || '', m.dependency_id ?? null, uid,
          m.responsible_name || '', details, m.user_name || '', m.created_at
        );
      }
    }

    if (legacyTables.has('document_notes')) {
      const oldNotes = db.prepare('SELECT * FROM __anterior_document_notes ORDER BY id ASC').all();
      const checkExists = db.prepare(
        "SELECT 1 FROM movimientos WHERE tipo_entidad = ? AND id_entidad = ? AND tipo_nota != '' AND detalles = ? LIMIT 1"
      );
      const insNoteMov = db.prepare(`
        INSERT INTO movimientos (
          fecha_movimiento, tipo_movimiento, tipo_nota, tipo_entidad, id_entidad,
          id_usuario, detalles, nombre_usuario, fecha_creacion
        ) VALUES (?, 'Novedad', ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const n of oldNotes) {
        const exists = checkExists.get(n.entity_type, n.entity_id, n.description);
        if (!exists) {
          const datePart = (n.created_at || new Date().toISOString()).slice(0, 10);
          const nType = VALID_NOTE_TYPES.has(n.note_type) ? n.note_type : 'Observación';
          insNoteMov.run(
            datePart, nType, n.entity_type, n.entity_id,
            userIdByName.get(n.created_by) ?? null,
            n.description, n.created_by || '', n.created_at
          );
        }
      }
    }

    // Eliminar tablas temporales __anterior_*
    for (const tbl of legacyTables) {
      db.exec(`DROP TABLE IF EXISTS "__anterior_${tbl}";`);
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  } finally {
    db.exec('PRAGMA legacy_alter_table = OFF;');
    db.exec('PRAGMA foreign_keys = ON;');
  }

  const fkErrors = db.prepare('PRAGMA foreign_key_check;').all();
  if (fkErrors.length > 0) {
    throw new Error(`Error de integridad referencial tras la migración a español: ${JSON.stringify(fkErrors)}`);
  }
}

export function resolveAccountingCategory(rawCategory, rawCategoryId = null) {
  const text = typeof rawCategory === 'string' ? rawCategory.trim() : '';
  if (text) {
    const matched = db.prepare(
      "SELECT id, codigo FROM tipos_documentales WHERE tipo_categoria = 'contable' AND LOWER(codigo) = LOWER(?)"
    ).get(text);
    return {
      categoria_contable: matched ? matched.codigo : text,
      id_categoria_contable: matched ? matched.id : null
    };
  }
  if (rawCategoryId) {
    const row = db.prepare(
      "SELECT id, codigo FROM tipos_documentales WHERE id = ? AND tipo_categoria = 'contable'"
    ).get(Number(rawCategoryId));
    if (row) {
      return { categoria_contable: row.codigo, id_categoria_contable: row.id };
    }
  }
  return { categoria_contable: '', id_categoria_contable: null };
}

function needsAuthRbacMigration(tables) {
  if (!tables.has('usuarios')) return false;
  const cols = getColumnNames('usuarios');
  if (!cols.has('id_funcionario') || !cols.has('estado_cuenta') || !cols.has('identificacion') || !cols.has('telefono')) {
    return true;
  }
  const sqlRow = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'usuarios'").get();
  if (sqlRow && sqlRow.sql && sqlRow.sql.includes("'Administrador'")) {
    return true;
  }
  if (!tables.has('funcionarios_institucionales') || !tables.has('tokens_recuperacion')) {
    return true;
  }
  return false;
}

function migrateAuthRbacSchema() {
  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('PRAGMA legacy_alter_table = ON;');
  db.exec('BEGIN IMMEDIATE;');
  try {
    // Crear tablas nuevas si no existen
    db.exec(`
      CREATE TABLE IF NOT EXISTS funcionarios_institucionales (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre_completo TEXT NOT NULL,
        identificacion TEXT NOT NULL UNIQUE,
        correo_institucional TEXT NOT NULL UNIQUE,
        telefono TEXT NOT NULL DEFAULT '',
        cargo TEXT NOT NULL CHECK(cargo IN ('Archivista', 'Docente', 'Coordinador', 'Psicólogo', 'Rector', 'Administrativo')),
        id_dependencia INTEGER,
        activo INTEGER NOT NULL DEFAULT 1 CHECK(activo IN (0, 1)),
        fecha_creacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        fecha_actualizacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        FOREIGN KEY (id_dependencia) REFERENCES dependencias(id) ON DELETE SET NULL
      );

      CREATE TABLE IF NOT EXISTS tokens_recuperacion (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        id_usuario INTEGER NOT NULL,
        hash_token TEXT NOT NULL UNIQUE,
        fecha_expiracion TEXT NOT NULL,
        usado INTEGER NOT NULL DEFAULT 0 CHECK(usado IN (0, 1)),
        fecha_uso TEXT NOT NULL DEFAULT '',
        ip_solicitud TEXT NOT NULL DEFAULT '',
        fecha_creacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        FOREIGN KEY (id_usuario) REFERENCES usuarios(id) ON DELETE CASCADE
      );
    `);

    const cols = getColumnNames('usuarios');
    const sqlRow = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'usuarios'").get();
    const needsRebuildUsuarios =
      !cols.has('id_funcionario') ||
      !cols.has('estado_cuenta') ||
      !cols.has('identificacion') ||
      !cols.has('telefono') ||
      Boolean(sqlRow?.sql?.includes("'Administrador'"));

    if (needsRebuildUsuarios) {
      db.exec('ALTER TABLE usuarios RENAME TO __usuarios_anterior;');
      db.exec(`
        CREATE TABLE usuarios (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          id_funcionario INTEGER UNIQUE,
          nombre_usuario TEXT NOT NULL UNIQUE,
          nombre_completo TEXT NOT NULL,
          identificacion TEXT NOT NULL DEFAULT '',
          correo_electronico TEXT NOT NULL DEFAULT '',
          telefono TEXT NOT NULL DEFAULT '',
          rol TEXT NOT NULL CHECK(rol IN ('Archivista', 'Docente', 'Coordinador', 'Psicólogo', 'Rector', 'Administrativo', 'Pendiente')),
          cargo TEXT NOT NULL DEFAULT '',
          hash_contrasena TEXT NOT NULL,
          activo INTEGER NOT NULL DEFAULT 1 CHECK(activo IN (0, 1)),
          estado_cuenta TEXT NOT NULL DEFAULT 'Activo' CHECK(estado_cuenta IN ('Activo', 'Pendiente', 'Rechazado', 'Inactivo')),
          version_token INTEGER NOT NULL DEFAULT 1,
          preferencias TEXT NOT NULL DEFAULT '{"theme":"light","density":"comfortable"}',
          fecha_creacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
          fecha_actualizacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
          FOREIGN KEY (id_funcionario) REFERENCES funcionarios_institucionales(id) ON DELETE SET NULL
        );
      `);

      const oldCols = getColumnNames('__usuarios_anterior');
      const oldUsers = db.prepare('SELECT * FROM __usuarios_anterior ORDER BY id ASC').all();
      const insUser = db.prepare(`
        INSERT INTO usuarios (
          id, id_funcionario, nombre_usuario, nombre_completo, identificacion, correo_electronico,
          telefono, rol, cargo, hash_contrasena, activo, estado_cuenta, version_token, preferencias,
          fecha_creacion, fecha_actualizacion
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const removedUserIds = [];
      for (const u of oldUsers) {
        // Eliminar el usuario independiente "admin" / rol "Administrador" (unificado en Archivista - Kerly)
        if (u.nombre_usuario === 'admin' || u.rol === 'Administrador') {
          removedUserIds.push(u.id);
          continue;
        }
        const validRoles = new Set(['Archivista', 'Docente', 'Coordinador', 'Psicólogo', 'Rector', 'Administrativo', 'Pendiente']);
        const rol = validRoles.has(u.rol) ? u.rol : 'Pendiente';
        const cargo = rol === 'Archivista' ? 'Archivista' : (u.cargo || rol);
        const activo = u.activo ?? 1;
        const estadoCuenta = oldCols.has('estado_cuenta') && u.estado_cuenta
          ? u.estado_cuenta
          : (activo ? 'Activo' : 'Inactivo');
        insUser.run(
          u.id,
          oldCols.has('id_funcionario') ? (u.id_funcionario ?? null) : null,
          u.nombre_usuario,
          u.nombre_completo,
          oldCols.has('identificacion') ? (u.identificacion || '') : '',
          u.correo_electronico || '',
          oldCols.has('telefono') ? (u.telefono || '') : '',
          rol,
          cargo,
          u.hash_contrasena,
          activo,
          estadoCuenta,
          u.version_token ?? 1,
          u.preferencias || '{"theme":"light","density":"comfortable"}',
          u.fecha_creacion,
          oldCols.has('fecha_actualizacion') && u.fecha_actualizacion ? u.fecha_actualizacion : u.fecha_creacion
        );
      }

      // Desvincular movimientos del usuario admin eliminado preservando el historial de auditoría
      for (const rid of removedUserIds) {
        db.prepare('UPDATE movimientos SET id_usuario = NULL WHERE id_usuario = ?').run(rid);
      }

      db.exec('DROP TABLE IF EXISTS __usuarios_anterior;');
    }

    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_funcionarios_identificacion ON funcionarios_institucionales(identificacion);
      CREATE INDEX IF NOT EXISTS idx_funcionarios_correo ON funcionarios_institucionales(correo_institucional);
      CREATE INDEX IF NOT EXISTS idx_funcionarios_cargo ON funcionarios_institucionales(cargo);
      CREATE INDEX IF NOT EXISTS idx_usuarios_correo ON usuarios(correo_electronico);
      CREATE INDEX IF NOT EXISTS idx_usuarios_estado_cuenta ON usuarios(estado_cuenta);
      CREATE INDEX IF NOT EXISTS idx_usuarios_rol ON usuarios(rol);
      CREATE INDEX IF NOT EXISTS idx_tokens_recuperacion_usuario ON tokens_recuperacion(id_usuario);
      CREATE INDEX IF NOT EXISTS idx_tokens_recuperacion_hash ON tokens_recuperacion(hash_token);
    `);

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  } finally {
    db.exec('PRAGMA legacy_alter_table = OFF;');
    db.exec('PRAGMA foreign_keys = ON;');
  }

  const fkErrors = db.prepare('PRAGMA foreign_key_check;').all();
  if (fkErrors.length > 0) {
    throw new Error(`Error de integridad referencial tras migración RBAC: ${JSON.stringify(fkErrors)}`);
  }
}

function ensureUserApprovalColumn() {
  const cols = getColumnNames('usuarios');
  if (!cols.has('fecha_aprobacion')) {
    db.exec("ALTER TABLE usuarios ADD COLUMN fecha_aprobacion TEXT NOT NULL DEFAULT '';");
    db.exec(`
      UPDATE usuarios
      SET fecha_aprobacion = COALESCE(
        (SELECT NULLIF(sa.fecha_revision, '') FROM solicitudes_acceso sa WHERE sa.id_usuario_creado = usuarios.id ORDER BY sa.id DESC LIMIT 1),
        CASE WHEN estado_cuenta = 'Activo' THEN fecha_creacion ELSE '' END
      )
      WHERE fecha_aprobacion = '';
    `);
  }
}

export function logUserAdminHistory({
  affected_user_id,
  action,
  previous_status = '',
  new_status,
  reason = '',
  archivista_id = null,
  archivista_name = ''
}) {
  const r = db.prepare(`
    INSERT INTO historial_administracion_usuarios (
      id_usuario_afectado, accion, estado_anterior, estado_nuevo, motivo, id_usuario_archivista, nombre_archivista
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    Number(affected_user_id),
    action,
    previous_status || '',
    new_status,
    String(reason || '').trim(),
    archivista_id ? Number(archivista_id) : null,
    archivista_name || 'Archivista'
  );
  return Number(r.lastInsertRowid);
}

function inferShelfDocumentalCategory(shelfId, shelfName, shelfNotes) {
  const boxTexts = db.prepare('SELECT descripcion FROM cajas WHERE id_estante = ?').all(shelfId)
    .map((r) => r.descripcion || '');
  const folderRows = db.prepare(`
    SELECT c.nombre, c.grupo_clasificacion, d.nombre AS dep_nombre
    FROM carpetas c
    JOIN cajas cj ON cj.id = c.id_caja
    LEFT JOIN dependencias d ON d.id = c.id_dependencia
    WHERE cj.id_estante = ?
  `).all(shelfId);

  const combined = [
    shelfName || '',
    shelfNotes || '',
    ...boxTexts,
    ...folderRows.map((f) => `${f.nombre || ''} ${f.grupo_clasificacion || ''} ${f.dep_nombre || ''}`)
  ].join(' ');

  if (/contab|factur|recibo|rc1|rc2|fc1|comprobante|tesorer|financ/i.test(combined) ||
      folderRows.some((f) => f.grupo_clasificacion === 'Contabilidad')) {
    return 'Contabilidad';
  }
  if (/matr[ií]cul|inscripci|admisi/i.test(combined)) {
    return 'Matrículas';
  }
  if (/talento\s*humano|n[oó]mina|personal|contrat|hoja\s*de\s*vida|rrhh/i.test(combined)) {
    return 'Talento humano';
  }
  if (/hist[oó]ric/i.test(combined) ||
      folderRows.some((f) => f.grupo_clasificacion === 'Históricos')) {
    return 'Históricos';
  }
  if (/acad[eé]mic|grado|estudiant|escolar|bolet[ií]n|notas/i.test(combined) ||
      folderRows.some((f) => f.grupo_clasificacion === 'Grados')) {
    return 'Académico';
  }
  if (/administrat|rector[ií]a|oficio/i.test(combined)) {
    return 'Administrativo';
  }
  return 'General';
}

function ensureShelfCategoryColumn() {
  const cols = getColumnNames('estantes');
  if (!cols.has('categoria_documental')) {
    db.exec("ALTER TABLE estantes ADD COLUMN categoria_documental TEXT NOT NULL DEFAULT 'General';");
    const existingShelves = db.prepare('SELECT id, nombre, observaciones FROM estantes').all();
    const upd = db.prepare('UPDATE estantes SET categoria_documental = ? WHERE id = ?');
    for (const sh of existingShelves) {
      const inferred = inferShelfDocumentalCategory(sh.id, sh.nombre, sh.observaciones);
      upd.run(inferred, sh.id);
    }
  } else {
    db.exec("UPDATE estantes SET categoria_documental = 'General' WHERE TRIM(COALESCE(categoria_documental, '')) = '';");
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_estantes_categoria ON estantes(categoria_documental);');
}

function ensureStudentDigitalExpedienteColumns() {
  const estCols = getColumnNames('estudiantes');
  if (!estCols.has('fecha_nacimiento')) {
    db.exec("ALTER TABLE estudiantes ADD COLUMN fecha_nacimiento TEXT NOT NULL DEFAULT '';");
  }
  if (!estCols.has('direccion')) {
    db.exec("ALTER TABLE estudiantes ADD COLUMN direccion TEXT NOT NULL DEFAULT '';");
  }

  const pdfCols = getColumnNames('pdfs_estudiantes');
  if (!pdfCols.has('id_carpeta')) {
    db.exec('ALTER TABLE pdfs_estudiantes ADD COLUMN id_carpeta INTEGER REFERENCES carpetas(id) ON DELETE SET NULL;');
    db.exec(`
      UPDATE pdfs_estudiantes
      SET id_carpeta = (SELECT es.id_carpeta FROM estudiantes es WHERE es.id = pdfs_estudiantes.id_estudiante)
      WHERE id_carpeta IS NULL;
    `);
  }
  if (!pdfCols.has('tipo_documento')) {
    db.exec("ALTER TABLE pdfs_estudiantes ADD COLUMN tipo_documento TEXT NOT NULL DEFAULT 'Vida Estudiantil';");
  }
  if (!pdfCols.has('fecha_documento')) {
    db.exec("ALTER TABLE pdfs_estudiantes ADD COLUMN fecha_documento TEXT NOT NULL DEFAULT '';");
  }

  db.exec('CREATE INDEX IF NOT EXISTS idx_estudiantes_carpeta ON estudiantes(id_carpeta);');
  db.exec('CREATE INDEX IF NOT EXISTS idx_pdfs_estudiantes_carpeta ON pdfs_estudiantes(id_carpeta);');
}

export function initDatabase() {
  const existingTables = getTableNames();
  if (needsSpanishMigration(existingTables)) {
    migrateLegacyEnglishToSpanish(existingTables);
  }
  const currentTables = getTableNames();
  if (needsAuthRbacMigration(currentTables)) {
    migrateAuthRbacSchema();
  }
  db.exec(ESQUEMA_ESPANOL_SQL);
  ensureUserApprovalColumn();
  ensureShelfCategoryColumn();
  ensureStudentDigitalExpedienteColumns();
  seedInstitutionalDefaults();
}

function seedInstitutionalDefaults() {
  // 1. Dependencias institucionales (primero para enlazar funcionarios)
  const depCount = db.prepare('SELECT COUNT(*) AS c FROM dependencias').get().c;
  if (depCount === 0) {
    const insertDep = db.prepare(
      'INSERT INTO dependencias (codigo, nombre, descripcion) VALUES (?, ?, ?)'
    );
    const deps = [
      ['DEP-ARC', 'Área de Archivo', 'Gestión documental, custodia física, préstamos e inventario del Colegio Los Samanes.'],
      ['DEP-ADM', 'Administración', 'Jefatura administrativa y gestión operativa institucional.'],
      ['DEP-CON', 'Contabilidad', 'Documentación contable de Samanes, Inversiones y Jardines (categorías RC1, RC2, FC1, etc.).'],
      ['DEP-ACA', 'Secretaría Académica y Grados', 'Documentación estudiantil organizada por grados (1A a 11B) y vida estudiantil.'],
      ['DEP-HIS', 'Archivo Histórico', 'Registros y documentos históricos institucionales de conservación permanente.']
    ];
    for (const d of deps) insertDep.run(...d);
  }

  // 2. Registro institucional y cuenta única de Archivista (Kerly del Mar Rodríguez)
  const archivoDep = db.prepare("SELECT id FROM dependencias WHERE codigo = 'DEP-ARC'").get();
  let kerlyStaff = db.prepare("SELECT * FROM funcionarios_institucionales WHERE cargo = 'Archivista' LIMIT 1").get();
  const kerlyUser = db.prepare("SELECT * FROM usuarios WHERE nombre_usuario = 'archivista'").get();

  if (!kerlyStaff) {
    const defaultEmail = (kerlyUser?.correo_electronico || '').trim().toLowerCase() || 'archivo@colegiolossamanes.edu.co';
    const r = db.prepare(`
      INSERT INTO funcionarios_institucionales (
        nombre_completo, identificacion, correo_institucional, telefono, cargo, id_dependencia, activo
      ) VALUES (?, ?, ?, ?, 'Archivista', ?, 1)
    `).run(
      'Kerly del Mar Rodríguez',
      'INST-ARCH-001',
      defaultEmail,
      '',
      archivoDep?.id ?? null
    );
    kerlyStaff = db.prepare('SELECT * FROM funcionarios_institucionales WHERE id = ?').get(r.lastInsertRowid);
  }

  if (!kerlyUser) {
    db.prepare(`
      INSERT INTO usuarios (
        id_funcionario, nombre_usuario, nombre_completo, identificacion, correo_electronico,
        telefono, rol, cargo, hash_contrasena, activo, estado_cuenta
      ) VALUES (?, ?, ?, ?, ?, ?, 'Archivista', 'Archivista', ?, 1, 'Activo')
    `).run(
      kerlyStaff.id,
      'archivista',
      'Kerly del Mar Rodríguez',
      kerlyStaff.identificacion,
      kerlyStaff.correo_institucional,
      kerlyStaff.telefono || '',
      hashPassword('Archivo2027*')
    );
  } else {
    // Asegurar enlace institucional y rol Archivista unificado solo si requiere actualización
    const nextEmail = (kerlyUser.correo_electronico || '').trim() || kerlyStaff.correo_institucional;
    const nextIdDoc = (kerlyUser.identificacion || '').trim() || kerlyStaff.identificacion;
    const needsKerlyUpdate =
      kerlyUser.id_funcionario !== kerlyStaff.id ||
      kerlyUser.identificacion !== nextIdDoc ||
      kerlyUser.correo_electronico !== nextEmail ||
      kerlyUser.rol !== 'Archivista' ||
      kerlyUser.cargo !== 'Archivista' ||
      kerlyUser.activo !== 1 ||
      kerlyUser.estado_cuenta !== 'Activo';
    if (needsKerlyUpdate) {
      db.prepare(`
        UPDATE usuarios
        SET id_funcionario = COALESCE(id_funcionario, ?),
            identificacion = ?,
            correo_electronico = ?,
            rol = 'Archivista',
            cargo = 'Archivista',
            activo = 1,
            estado_cuenta = 'Activo'
        WHERE id = ?
      `).run(kerlyStaff.id, nextIdDoc, nextEmail, kerlyUser.id);
    }
  }

  // 3. Tipos documentales base (RF10)
  const dtCount = db.prepare("SELECT COUNT(*) AS c FROM tipos_documentales WHERE tipo_categoria = 'general'").get().c;
  if (dtCount === 0) {
    const insertDt = db.prepare(
      "INSERT INTO tipos_documentales (codigo, nombre, tipo_categoria, descripcion) VALUES (?, ?, 'general', ?)"
    );
    const dts = [
      ['TD-RC', 'Recibo de Caja', 'Comprobantes contables de ingresos y recaudos.'],
      ['TD-FC', 'Factura', 'Facturación y soportes de compras o servicios.'],
      ['TD-VE', 'Vida Estudiantil', 'Expediente académico y documentos de trayectoria del estudiante.'],
      ['TD-ACT', 'Acta', 'Actas institucionales, académicas o administrativas.'],
      ['TD-CER', 'Certificado / Constancia', 'Certificaciones emitidas o recibidas por la institución.'],
      ['TD-HIS', 'Registro Histórico', 'Documentación histórica institucional para consulta y preservación.'],
      ['TD-COR', 'Correspondencia / Oficio', 'Comunicaciones oficiales recibidas o remitidas por dependencias.']
    ];
    for (const dt of dts) insertDt.run(...dt);
  }

  // 4. Categorías contables de referencia (RF29: RC1, RC2, FC1)
  const acCount = db.prepare("SELECT COUNT(*) AS c FROM tipos_documentales WHERE tipo_categoria = 'contable'").get().c;
  if (acCount === 0) {
    const insertAc = db.prepare(
      "INSERT INTO tipos_documentales (codigo, nombre, tipo_categoria, descripcion) VALUES (?, ?, 'contable', ?)"
    );
    const cats = [
      ['RC1', 'Recibo de Caja 1 (RC1)', 'Categoría contable RC1 para separación de documentos de contabilidad.'],
      ['RC2', 'Recibo de Caja 2 (RC2)', 'Categoría contable RC2 para separación de documentos de contabilidad.'],
      ['FC1', 'Factura de Compra / Venta 1 (FC1)', 'Categoría contable FC1 para separación de documentos de contabilidad.']
    ];
    for (const c of cats) insertAc.run(...c);
  }

  // 5. Unidades contables base (RF07: Samanes, Inversiones, Jardines — extensible por usuarios)
  const auCount = db.prepare('SELECT COUNT(*) AS c FROM unidades_contables').get().c;
  if (auCount === 0) {
    const insertAu = db.prepare(
      'INSERT INTO unidades_contables (nombre, descripcion) VALUES (?, ?)'
    );
    const units = [
      ['Samanes', 'Unidad contable principal del Colegio Los Samanes.'],
      ['Inversiones', 'Unidad contable de Inversiones.'],
      ['Jardines', 'Unidad contable de Jardines.']
    ];
    for (const u of units) insertAu.run(...u);
  }

  // 6. Matriz de roles y permisos en base de datos (idempotente, sin duplicados)
  seedRolePermissions();
}

function seedRolePermissions() {
  const existingPermsCount = db.prepare('SELECT COUNT(*) AS c FROM roles_permisos').get().c;
  const archPermsCount = db.prepare("SELECT COUNT(*) AS c FROM roles_permisos WHERE rol = 'Archivista'").get().c;
  if (existingPermsCount >= 26 && archPermsCount >= 11) {
    return;
  }
  const descripciones = {
    'sistema:admin': 'Administración del sistema, usuarios, permisos y directorio institucional.',
    'panel:ver': 'Acceso al Panel General y resumen del Proyecto Institucional.',
    'documental:gestionar': 'Gestión documental completa: recepción, entregas, inventario, ubicaciones y búsqueda global.',
    'contabilidad:gestionar': 'Gestión completa del módulo de contabilidad y unidades contables.',
    'historicos:gestionar': 'Gestión del archivo histórico y consulta de la bitácora completa de movimientos.',
    'reportes:gestionar': 'Generación de reportes, exportaciones CSV, importación y copias de seguridad.',
    'estudiantes:consultar': 'Consulta de niños y visualización de expedientes de vida estudiantil en PDF.',
    'estudiantes:gestionar': 'Registro, edición, eliminación de niños y carga/gestión de archivos PDF.',
    'prestamos:solicitar': 'Consulta de disponibilidad de carpetas, solicitud de préstamos y seguimiento propio.',
    'prestamos:gestionar': 'Administración integral de préstamos, entregas, devoluciones y responsables.',
    'cuenta:propia': 'Gestión personal de cuenta, cambio de contraseña y preferencias.'
  };

  const permisosArchivista = Object.keys(descripciones);
  const permisosFuncionario = ['estudiantes:consultar', 'prestamos:solicitar', 'cuenta:propia'];
  const rolesFuncionario = ['Docente', 'Coordinador', 'Psicólogo', 'Rector', 'Administrativo'];

  const ins = db.prepare(
    'INSERT OR IGNORE INTO roles_permisos (rol, permiso, descripcion) VALUES (?, ?, ?)'
  );

  // Garantizar todos los permisos para Archivista
  for (const p of permisosArchivista) {
    ins.run('Archivista', p, descripciones[p]);
  }

  // Garantizar únicamente permisos limitados para los funcionarios
  for (const rol of rolesFuncionario) {
    for (const p of permisosFuncionario) {
      ins.run(rol, p, descripciones[p]);
    }
  }
}

export function withTransaction(fn) {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

const CONSECUTIVE_TABLES = new Set(['documentos_recibidos', 'prestamos']);

export function generateConsecutive(table, prefix) {
  if (!CONSECUTIVE_TABLES.has(table)) {
    throw new Error(`Tabla no permitida para consecutivo: ${table}`);
  }
  const year = new Date().getFullYear();
  const pattern = `${prefix}-${year}-%`;
  const row = db.prepare(
    `SELECT consecutivo FROM ${table} WHERE consecutivo LIKE ? ORDER BY id DESC LIMIT 1`
  ).get(pattern);

  let nextNum = 1;
  if (row && row.consecutivo) {
    const parts = row.consecutivo.split('-');
    const parsed = parseInt(parts[parts.length - 1], 10);
    if (!Number.isNaN(parsed)) nextNum = parsed + 1;
  }
  return `${prefix}-${year}-${String(nextNum).padStart(4, '0')}`;
}

export function logMovement({
  movement_date = null,
  movement_type,
  note_type = '',
  entity_type,
  entity_id = null,
  entity_code = '',
  entity_title = '',
  dependency_id = null,
  user_id = null,
  responsible_name = '',
  details = '',
  user_name = ''
}) {
  const dateVal = movement_date || new Date().toISOString().slice(0, 10);
  const result = db.prepare(`
    INSERT INTO movimientos (
      fecha_movimiento, tipo_movimiento, tipo_nota, tipo_entidad, id_entidad, codigo_entidad,
      titulo_entidad, id_dependencia, id_usuario, nombre_responsable, detalles, nombre_usuario
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    dateVal,
    movement_type,
    note_type || '',
    entity_type,
    entity_id,
    entity_code || '',
    entity_title || '',
    dependency_id || null,
    user_id || null,
    responsible_name || '',
    details || '',
    user_name || ''
  );
  return Number(result.lastInsertRowid);
}

export function formatDbError(err) {
  const msg = String(err?.message || err);
  if (msg.includes('database is locked') || msg.includes('SQLITE_BUSY')) {
    return 'La base de datos está bloqueada temporalmente por otro programa (por ejemplo, DB Browser for SQLite con cambios sin guardar). Guarde o cierre la base de datos en ese programa e intente nuevamente.';
  }
  if (msg.includes('UNIQUE constraint failed')) {
    if (msg.includes('codigo')) return 'Ya existe un registro con ese código.';
    if (msg.includes('consecutivo')) return 'Ya existe un registro con ese consecutivo.';
    if (msg.includes('identificacion')) return 'Ya existe un registro con ese número de identificación.';
    if (msg.includes('correo_institucional') || msg.includes('correo_electronico')) return 'Ese correo electrónico ya se encuentra registrado.';
    if (msg.includes('nombre_usuario')) return 'Ese nombre de usuario ya está registrado.';
    if (msg.includes('nombre')) return 'Ya existe un registro con ese nombre.';
    return 'Ya existe un registro con un valor único duplicado.';
  }
  if (msg.includes('FOREIGN KEY constraint failed')) {
    return 'No se puede completar la operación porque existen registros relacionados o una referencia no es válida.';
  }
  if (msg.includes('CHECK constraint failed')) {
    return 'Alguno de los valores ingresados no cumple con las reglas de validación de la base de datos.';
  }
  return msg;
}
