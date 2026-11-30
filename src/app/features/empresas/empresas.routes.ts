import { Routes } from '@angular/router';

export const empresasRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./containers/listado-empresas-container/listado-empresas-container').then(
        (m) => m.ListadoEmpresasContainer,
      ),
  },
  // Las empresas se crean con un script (guias/crear-empresa.md), no desde la app.
  { path: 'nueva', pathMatch: 'full', redirectTo: '' },
  {
    path: ':id',
    loadComponent: () =>
      import('./containers/ficha-empresa-container/ficha-empresa-container').then((m) => m.FichaEmpresaContainer),
  },
];
