import {
  esModuloFijo,
  combinarPermisosPerfil,
  moduloAdmiteEdicion,
  MODULOS_PERMISO,
  permisosPorDefectoDesdeRol,
  type ModuloPermiso,
  type PermisoModulo,
  type PermisosFinosPerfil,
} from '../../../core/auth/erp-permisos-modulos.rules';
import type { AccesoModulo, FormularioPerfil } from '../models/administracion-vista.model';
import type {
  GuardarPerfilAccesoInput,
  PerfilAcceso,
  RolBasePerfil,
} from '../models/administracion.model';
import { validarFormularioPerfil } from './administracion.rules';

export const NIVELES_ACCESO: readonly RolBasePerfil[] = [
  'admin_sistema',
  'admin_remuneraciones',
  'operador_remuneraciones',
  'consulta_remuneraciones',
];

type Accesos = FormularioPerfil['accesos'];
export type ErroresPerfil = Partial<Record<'nombre' | 'descripcion' | 'accesos', string>>;

function accesoDe(modulo: ModuloPermiso, { ver, editar }: PermisoModulo): AccesoModulo {
  // Reportes y el asistente solo se consultan, aunque el nivel diga «editar».
  if (editar && (modulo === 'administracion' || moduloAdmiteEdicion(modulo))) return 'editar';
  return ver ? 'ver' : 'sin';
}

/** Lo que de verdad puede hacer: los permisos del nivel con los ajustes del perfil encima. */
export function accesosPerfil(rolBase: RolBasePerfil, ajustes: PermisosFinosPerfil = {}): Accesos {
  const permisos = combinarPermisosPerfil(permisosPorDefectoDesdeRol(rolBase), ajustes);
  return Object.fromEntries(
    MODULOS_PERMISO.map((modulo) => [modulo, accesoDe(modulo, permisos[modulo])]),
  ) as Accesos;
}

/** Solo se guarda lo que se aparta del nivel: si el nivel cambia en la app, el perfil lo sigue. */
export function ajustesDesdeAccesos(rolBase: RolBasePerfil, accesos: Accesos): PermisosFinosPerfil {
  const delNivel = accesosPerfil(rolBase);
  const ajustes: PermisosFinosPerfil = {};
  for (const modulo of MODULOS_PERMISO) {
    if (esModuloFijo(modulo) || accesos[modulo] === delNivel[modulo]) continue;
    ajustes[modulo] = { ver: accesos[modulo] !== 'sin', editar: accesos[modulo] === 'editar' };
  }
  return ajustes;
}

/** Administra el sistema y no tiene límites: elegir pantalla por pantalla no aplica. */
export function esAccesoCompleto({ rolBase, accesos }: FormularioPerfil): boolean {
  return (
    rolBase === 'admin_sistema' && Object.keys(ajustesDesdeAccesos(rolBase, accesos)).length === 0
  );
}

export function formularioPerfil(perfil: PerfilAcceso | null): FormularioPerfil {
  const rolBase = perfil?.rolBase ?? 'consulta_remuneraciones';
  return {
    nombre: perfil?.nombre ?? '',
    descripcion: perfil?.descripcion ?? '',
    rolBase,
    accesos: accesosPerfil(rolBase, perfil?.permisos),
  };
}

export function datosDePerfil(
  formulario: FormularioPerfil,
  idPerfil: number | null,
): GuardarPerfilAccesoInput {
  return {
    idPerfil,
    nombre: formulario.nombre.trim(),
    descripcion: formulario.descripcion.trim() || null,
    rolBase: formulario.rolBase,
    permisos: ajustesDesdeAccesos(formulario.rolBase, formulario.accesos),
  };
}

export function validarPerfil(
  formulario: FormularioPerfil,
  existentes: readonly PerfilAcceso[],
  idPerfil: number | null,
): ErroresPerfil {
  const { errores } = validarFormularioPerfil({
    nombre: formulario.nombre,
    descripcion: formulario.descripcion,
    idPerfil,
    perfilesExistentes: existentes,
    modulosVisibles: Object.values(formulario.accesos).filter((acceso) => acceso !== 'sin').length,
  });
  return {
    ...(errores.nombre && { nombre: errores.nombre }),
    ...(errores.descripcion && { descripcion: errores.descripcion }),
    ...(errores.permisos && { accesos: errores.permisos }),
  };
}
