import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';

import { salirConCambiosGuard } from '../../core/auth/salir-con-cambios.guard';
import type { ListadoEmpresasContainer } from './containers/listado-empresas-container/listado-empresas-container';

export const empresasRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () =>
      import('./containers/listado-empresas-container/listado-empresas-container').then(
        (m) => m.ListadoEmpresasContainer,
      ),
    // Salir de Empresas con cambios sin guardar pide confirmación (F-13).
    canDeactivate: [
      salirConCambiosGuard((componente: ListadoEmpresasContainer) => componente.puedeSalir()),
    ],
  },
  // Las empresas se crean con un script (guias/crear-empresa.md), no desde la app.
  { path: 'nueva', pathMatch: 'full', redirectTo: '' },
  // La ficha se abre en el panel lateral del listado: /empresas/7 → /empresas?empresa=7.
  {
    path: ':id',
    redirectTo: ({ params }) => {
      const id = Number(params['id']);
      return inject(Router).createUrlTree(
        ['/empresas'],
        Number.isInteger(id) && id > 0 ? { queryParams: { empresa: id } } : {},
      );
    },
  },
];
