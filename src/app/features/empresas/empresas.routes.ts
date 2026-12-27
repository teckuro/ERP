import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';

import { cambiosSinGuardarGuard } from '../../core/cambios-sin-guardar/cambios-sin-guardar.guard';

export const empresasRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () =>
      import('./containers/listado-empresas-container/listado-empresas-container').then(
        (m) => m.ListadoEmpresasContainer,
      ),
    canDeactivate: [cambiosSinGuardarGuard],
    // La ficha va en `?empresa=`: así también pregunta el «Atrás» del navegador.
    runGuardsAndResolvers: 'paramsOrQueryParamsChange',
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
