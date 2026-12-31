import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import type { FuncionPlan } from '../plan-empresa/plan-empresa.rules';
import { PlanEmpresaStore } from '../plan-empresa/plan-empresa.store';
import type { ModuloPermiso } from './erp-permisos-modulos.rules';
import type { PermisosNominaMensual } from './erp-rol-remuneraciones.models';
import { ErpPermisosRemuneracionesService } from './erp-permisos-remuneraciones.service';

export function crearRemuneracionesPermisosGuard(
  selector: (permisos: PermisosNominaMensual) => boolean,
  redirectPath = '/remuneraciones/nominas',
): CanActivateFn {
  return async () => {
    const permisos = inject(ErpPermisosRemuneracionesService);
    const router = inject(Router);
    await permisos.asegurarPermisosPerfil();
    if (selector(permisos.permisosNomina())) return true;

    return router.createUrlTree([redirectPath], {
      queryParams: { acceso: 'denegado' },
    });
  };
}

/** Bloquea perfiles de solo consulta en rutas que requieren escritura operativa. */
export const remuneracionesEscrituraGuard = crearRemuneracionesPermisosGuard(
  (permisos) => permisos.puedeEditarNomina,
);

/** Reservado a administradores de remuneraciones (eliminar, reabrir, cierre). */
export const remuneracionesAdminNominaGuard = crearRemuneracionesPermisosGuard(
  (permisos) => permisos.puedeEliminarNomina,
);

/** Guard por módulo (ADMIN-01 / SEC-04): respeta `permisosModulos` del perfil. */
export function crearModuloPermisoGuard(
  modulo: ModuloPermiso,
  modo: 'ver' | 'editar' = 'ver',
  redirectPath = '/',
  /** PLAN-01: además del permiso, la pantalla exige que el plan la incluya. */
  funcion?: FuncionPlan,
): CanActivateFn {
  return async () => {
    const permisosSvc = inject(ErpPermisosRemuneracionesService);
    const router = inject(Router);
    const plan = inject(PlanEmpresaStore);
    await permisosSvc.asegurarPermisosPerfil();

    const permiso = permisosSvc.permisosModulos()[modulo];
    const permitido = modo === 'editar' ? permiso.editar : permiso.ver;
    if (permitido && (!funcion || plan.incluye(funcion))) return true;

    return router.createUrlTree([redirectPath], {
      queryParams: { acceso: 'denegado' },
    });
  };
}
