import { db } from './baseDatos.js';

// Sistema centralizado de cargos institucionales, roles y permisos (RBAC)
// Importante: el "cargo" del funcionario determina qué "rol" le corresponde,
// y el "rol" determina los permisos almacenados en la tabla `roles_permisos`.

export const CARGOS_INSTITUCIONALES = [
  'Archivista',
  'Docente',
  'Coordinador',
  'Psicólogo',
  'Rector',
  'Administrativo'
];

// Cargos disponibles en el formulario público de autorregistro (excluye Archivista)
export const CARGOS_AUTOREGISTRO = [
  'Docente',
  'Coordinador',
  'Psicólogo',
  'Rector',
  'Administrativo'
];

export const ROLES_SISTEMA = [
  'Archivista',
  'Docente',
  'Coordinador',
  'Psicólogo',
  'Rector',
  'Administrativo',
  'Pendiente'
];

// Mapeo explícito: Cargo institucional -> Rol de acceso en el sistema
export const MAPA_CARGO_A_ROL = Object.freeze({
  Archivista: 'Archivista',
  Docente: 'Docente',
  Coordinador: 'Coordinador',
  Psicólogo: 'Psicólogo',
  Rector: 'Rector',
  Administrativo: 'Administrativo'
});

export const PERMISOS = Object.freeze({
  SISTEMA_ADMIN: 'sistema:admin',
  PANEL_VER: 'panel:ver',
  DOCUMENTAL_GESTIONAR: 'documental:gestionar',
  CONTABILIDAD_GESTIONAR: 'contabilidad:gestionar',
  HISTORICOS_GESTIONAR: 'historicos:gestionar',
  REPORTES_GESTIONAR: 'reportes:gestionar',
  ESTUDIANTES_CONSULTAR: 'estudiantes:consultar',
  ESTUDIANTES_GESTIONAR: 'estudiantes:gestionar',
  PRESTAMOS_SOLICITAR: 'prestamos:solicitar',
  PRESTAMOS_GESTIONAR: 'prestamos:gestionar',
  CUENTA_PROPIA: 'cuenta:propia'
});

const PERMISOS_FUNCIONARIO_BASE = Object.freeze([
  PERMISOS.ESTUDIANTES_CONSULTAR,
  PERMISOS.PRESTAMOS_SOLICITAR,
  PERMISOS.CUENTA_PROPIA
]);

// Distribución de referencia por rol (sincronizada con la tabla `roles_permisos`)
export const PERMISOS_POR_ROL = Object.freeze({
  Archivista: Object.freeze(Object.values(PERMISOS)),
  Docente: PERMISOS_FUNCIONARIO_BASE,
  Coordinador: PERMISOS_FUNCIONARIO_BASE,
  Psicólogo: PERMISOS_FUNCIONARIO_BASE,
  Rector: PERMISOS_FUNCIONARIO_BASE,
  Administrativo: PERMISOS_FUNCIONARIO_BASE,
  Pendiente: Object.freeze([])
});

export function normalizeCargo(raw) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.trim();
  const match = CARGOS_INSTITUCIONALES.find((c) => c.toLowerCase() === cleaned.toLowerCase());
  return match || '';
}

export function normalizeRole(raw) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.trim();
  const match = ROLES_SISTEMA.find((r) => r.toLowerCase() === cleaned.toLowerCase());
  return match || '';
}

export function resolveRoleFromCargo(cargo) {
  const normalized = normalizeCargo(cargo);
  return normalized ? (MAPA_CARGO_A_ROL[normalized] || null) : null;
}

// Consulta real de permisos desde la base de datos (`roles_permisos`) con respaldo seguro
export function getPermissionsForRole(role) {
  const normalized = normalizeRole(role);
  if (!normalized || normalized === 'Pendiente') return [];

  try {
    const rows = db.prepare('SELECT permiso FROM roles_permisos WHERE rol = ? ORDER BY id ASC').all(normalized);
    if (rows.length > 0) {
      const dbPerms = rows.map((r) => r.permiso);
      // Garantía institucional: Archivista siempre dispone de todos los permisos del sistema
      if (normalized === 'Archivista') {
        return Array.from(new Set([...dbPerms, ...PERMISOS_POR_ROL.Archivista]));
      }
      return dbPerms;
    }
  } catch {
    // fallback seguro si la tabla aún está inicializando
  }

  return [...(PERMISOS_POR_ROL[normalized] || [])];
}

export function getAllRolePermissionsMatrix() {
  const matrix = {};
  for (const rol of CARGOS_INSTITUCIONALES) {
    matrix[rol] = getPermissionsForRole(rol);
  }
  matrix.Pendiente = [];
  return matrix;
}

export function userHasPermission(user, permission) {
  if (!user) return false;
  const perms = Array.isArray(user.permissions)
    ? user.permissions
    : getPermissionsForRole(user.role);
  return perms.includes(permission);
}

export function userHasAnyPermission(user, permissions) {
  return permissions.some((p) => userHasPermission(user, p));
}
