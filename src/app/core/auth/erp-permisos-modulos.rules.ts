/**
 * ADMIN-01: permisos finos por módulo.
 *
 * El perfil de acceso (`perfil_acceso`) define un rol base (que alimenta
 * guards y RLS existentes) y ajustes finos por módulo en jsonb. Estas reglas
 * derivan los permisos por defecto del rol base y aplican los ajustes finos
 * por encima. Sin perfil asignado, el comportamiento es idéntico al actual.
 */

import { planIncluye, type PlanEmpresa } from '../plan-empresa/plan-empresa.rules';
import type { RolRemuneracionesLogico } from './erp-rol-remuneraciones.models';

/**
 * En el orden y con los nombres del menú (`shell-navigation.config.ts`).
 * La base valida la misma lista en `perfil_permisos_validos()`: un módulo nuevo va en los dos lados.
 */
export const MODULOS_PERMISO = [
  'parametros',
  'movimientos',
  'nominas',
  'liquidaciones',
  'empleados',
  'licencias',
  'conceptos',
  'empresas',
  'reportes',
  'asistente',
  'administracion',
] as const;

export type ModuloPermiso = (typeof MODULOS_PERMISO)[number];

/** No dependen del perfil: Administrador lo da el nivel de acceso y Empresas, ser dueño del ERP. */
export type ModuloFijo = 'empresas' | 'administracion';

export function esModuloFijo(modulo: ModuloPermiso): modulo is ModuloFijo {
  return modulo === 'empresas' || modulo === 'administracion';
}

export interface PermisoModulo {
  ver: boolean;
  editar: boolean;
}

export type PermisosPorModulo = Record<ModuloPermiso, PermisoModulo>;

/** Ajustes finos guardados en `perfil_acceso.permisos` (claves opcionales). */
export type PermisosFinosPerfil = Partial<
  Record<ModuloPermiso, Partial<PermisoModulo>>
>;

/**
 * ¿«Editar» cambia algo en el módulo? Reportes y Asistente solo se consultan, y Administración
 * depende del nivel de acceso.
 */
export function moduloAdmiteEdicion(modulo: ModuloPermiso): boolean {
  return modulo !== 'reportes' && modulo !== 'asistente' && modulo !== 'administracion';
}

export const ETIQUETAS_MODULO_PERMISO: Record<ModuloPermiso, string> = {
  empleados: 'Empleados, vacaciones y finiquitos',
  nominas: 'Nóminas',
  liquidaciones: 'Liquidaciones, pagos y declaraciones',
  parametros: 'Parámetros',
  conceptos: 'Conceptos',
  movimientos: 'Movimientos',
  licencias: 'Licencias médicas',
  empresas: 'Empresas',
  reportes: 'Reportes',
  asistente: 'Asistente',
  administracion: 'Administrador',
};

function permiso(ver: boolean, editar: boolean): PermisoModulo {
  return { ver, editar: editar && ver };
}

/**
 * Permisos por defecto del rol base, alineados a `matriz-roles-permisos.md`.
 * `sec_permiso_modulo()` repite esta matriz en la base: se cambian juntas.
 */
export function permisosPorDefectoDesdeRol(rol: RolRemuneracionesLogico): PermisosPorModulo {
  const esAdminSistema = rol === 'admin_sistema';
  const esAdmin = esAdminSistema || rol === 'admin_remuneraciones';
  const esOperador = rol === 'operador_remuneraciones';
  const conSesion = rol !== 'sin_sesion' && rol !== 'sin_acceso';

  return {
    empleados: permiso(conSesion, esAdmin || esOperador),
    nominas: permiso(conSesion, esAdmin || esOperador),
    liquidaciones: permiso(conSesion, esAdmin || esOperador),
    parametros: permiso(conSesion, esAdmin),
    conceptos: permiso(conSesion, esAdmin),
    movimientos: permiso(conSesion, esAdmin || esOperador),
    licencias: permiso(conSesion, esAdmin || esOperador),
    // EMP-02: solo del dueño del ERP. Ver `permisosDueno`.
    empresas: permiso(false, false),
    reportes: permiso(conSesion, esAdmin),
    // Solo consulta: no hay nada que editar. La Edge Function valida «ver» en la base (ASIS-01).
    asistente: permiso(conSesion, false),
    administracion: permiso(esAdminSistema, esAdminSistema),
  };
}

/**
 * Combina los permisos por defecto del rol base con los ajustes finos del
 * perfil. Solo se aplican claves definidas; `editar: true` implica `ver: true` y
 * quitar «ver» quita también el «editar» que venía del rol base.
 * La administración de seguridad y Empresas nunca se habilitan vía ajuste fino.
 */
export function combinarPermisosPerfil(
  base: PermisosPorModulo,
  finos: PermisosFinosPerfil | null | undefined,
): PermisosPorModulo {
  if (!finos) return base;

  const resultado: PermisosPorModulo = { ...base };
  for (const modulo of MODULOS_PERMISO) {
    const ajuste = finos[modulo];
    if (!ajuste) continue;
    if (esModuloFijo(modulo)) continue;

    const ver = ajuste.ver ?? resultado[modulo].ver;
    const editar = ajuste.editar ?? (ver && resultado[modulo].editar);
    resultado[modulo] = {
      ver: ver || editar,
      editar,
    };
  }
  return resultado;
}

/**
 * EMP-02: Empresas es solo del dueño del ERP, marcado con `dueno_erp` en `app_metadata`.
 * Ningún nivel ni perfil la otorga. `sec_permiso_modulo()` aplica lo mismo en la base.
 */
export function permisosDueno(permisos: PermisosPorModulo, esDueno: boolean): PermisosPorModulo {
  return { ...permisos, empresas: permiso(esDueno, esDueno) };
}

/** PLAN-01: el plan limita lo que da el perfil. `sec_permiso_modulo()` aplica lo mismo. */
export function permisosSegunPlan(
  permisos: PermisosPorModulo,
  plan: PlanEmpresa | null,
): PermisosPorModulo {
  const sinAcceso = permiso(false, false);
  return {
    ...permisos,
    reportes: planIncluye(plan, 'reportes') ? permisos.reportes : sinAcceso,
    asistente: planIncluye(plan, 'asistente') ? permisos.asistente : sinAcceso,
  };
}

/** Normaliza el jsonb crudo de BD a `PermisosFinosPerfil` (ignora claves extrañas). */
export function normalizarPermisosFinos(raw: unknown): PermisosFinosPerfil {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};

  const finos: PermisosFinosPerfil = {};
  for (const modulo of MODULOS_PERMISO) {
    const valor = (raw as Record<string, unknown>)[modulo];
    if (!valor || typeof valor !== 'object' || Array.isArray(valor)) continue;
    const entrada = valor as Record<string, unknown>;
    const ajuste: Partial<PermisoModulo> = {};
    if (typeof entrada['ver'] === 'boolean') ajuste.ver = entrada['ver'];
    if (typeof entrada['editar'] === 'boolean') ajuste.editar = entrada['editar'];
    if (Object.keys(ajuste).length > 0) {
      finos[modulo] = ajuste;
    }
  }
  return finos;
}
