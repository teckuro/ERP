import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { ErpPermisosRemuneracionesService } from './erp-permisos-remuneraciones.service';

/** Reservado al administrador del sistema (módulo Administrador: usuarios, perfiles, documento). */
export const adminSistemaGuard: CanActivateFn = async () => {
  const permisos = inject(ErpPermisosRemuneracionesService);
  const router = inject(Router);
  await permisos.asegurarPermisosPerfil();
  if (permisos.rol() === 'admin_sistema') return true;

  return router.createUrlTree(['/'], {
    queryParams: { acceso: 'denegado' },
  });
};
