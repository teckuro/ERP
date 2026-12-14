import { permisosPorDefectoDesdeRol, type PermisosPorModulo } from './erp-permisos-modulos.rules';
import type {
  PermisosNominaMensual,
  RolRemuneracionesLogico,
} from './erp-rol-remuneraciones.models';

export function normalizarRolClaim(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/-/g, '_');
}

const ROLES_ADMIN_SISTEMA = new Set(['admin', 'admin_sistema', 'administrador', 'administrator']);

const ROLES_ADMIN = new Set([...ROLES_ADMIN_SISTEMA, 'admin_remuneraciones']);

const ROLES_CONSULTA = new Set([
  'consulta',
  'consulta_remuneraciones',
  'solo_lectura',
  'readonly',
  'viewer',
]);

const ROLES_OPERADOR = new Set([
  'operador',
  'operador_remuneraciones',
  'rrhh',
  'user',
]);

export function esRolAdministradorRemuneraciones(role: string): boolean {
  return ROLES_ADMIN.has(normalizarRolClaim(role));
}

export function esRolConsultaRemuneraciones(role: string): boolean {
  return ROLES_CONSULTA.has(normalizarRolClaim(role));
}

export function esRolOperadorRemuneraciones(role: string): boolean {
  return ROLES_OPERADOR.has(normalizarRolClaim(role));
}

/**
 * Resuelve el rol desde `app_metadata`, que solo escribe el servidor (SEC-07). Un rol
 * vacío o desconocido queda sin acceso, igual que en la base (`sec_rol_canonico()`).
 */
export function resolverRolRemuneracionesDesdeClaims(input: {
  appMetadataRole?: unknown;
  autenticado?: boolean;
}): RolRemuneracionesLogico {
  if (input.autenticado === false) return 'sin_sesion';

  const rol = normalizarRolClaim(input.appMetadataRole);
  if (ROLES_ADMIN_SISTEMA.has(rol)) return 'admin_sistema';
  if (esRolAdministradorRemuneraciones(rol)) return 'admin_remuneraciones';
  if (esRolOperadorRemuneraciones(rol)) return 'operador_remuneraciones';
  if (esRolConsultaRemuneraciones(rol)) return 'consulta_remuneraciones';
  return 'sin_acceso';
}

/**
 * Acciones de nómina según el rol y los permisos por módulo ya combinados con el
 * perfil. Misma matriz que `erp_nomina_permiso_efectivo()` en la base.
 */
export function resolverPermisosNominaMensual(
  rol: RolRemuneracionesLogico,
  modulos: PermisosPorModulo = permisosPorDefectoDesdeRol(rol),
): PermisosNominaMensual {
  const editar = modulos.nominas.editar;
  const administrar = editar && (rol === 'admin_sistema' || rol === 'admin_remuneraciones');

  return {
    puedeVerNomina: modulos.nominas.ver,
    puedeCrearNomina: editar,
    puedeEditarNomina: editar,
    puedeEliminarNomina: administrar,
    puedeReabrirNomina: administrar,
    puedeCerrarNomina: administrar,
    puedeRecargarParametrosBase: administrar && modulos.parametros.editar,
    puedeValidarNomina: editar,
    puedeAprobarNomina: editar,
    puedeConsolidarNomina: editar,
    puedeGenerarLiquidaciones: editar && modulos.liquidaciones.editar,
    puedeRectificarNomina: editar,
  };
}

/** Etiqueta RRHH para sidebar / perfil (sin nombres técnicos de enum). */
export function etiquetaRolRemuneraciones(rol: RolRemuneracionesLogico): string {
  switch (rol) {
    case 'admin_sistema':
      return 'Admin sistema';
    case 'admin_remuneraciones':
      return 'Admin remuneraciones';
    case 'operador_remuneraciones':
      return 'Operador';
    case 'consulta_remuneraciones':
      return 'Consulta';
    default:
      return 'RRHH';
  }
}
