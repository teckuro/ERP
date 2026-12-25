import { Routes } from '@angular/router';

import { crearModuloPermisoGuard } from '../../core/auth/remuneraciones-permisos.guard';

export const empleadosRoutes: Routes = [
  {
    path: 'nuevo',
    canActivate: [crearModuloPermisoGuard('empleados', 'editar')],
    loadComponent: () =>
      import('./containers/crear-empleado-container/crear-empleado-container').then(
        (m) => m.CrearEmpleadoContainer,
      ),
  },
  {
    path: '',
    loadComponent: () =>
      import('./containers/listado-empleados-container/listado-empleados-container').then(
        (m) => m.ListadoEmpleadosContainer,
      ),
    // La ficha es un panel sobre el listado: al cerrarla se vuelve al mismo lugar.
    children: [
      {
        path: ':id',
        loadComponent: () =>
          import('./containers/ficha-empleado-container/ficha-empleado-container').then(
            (m) => m.FichaEmpleadoContainer,
          ),
      },
    ],
  },
];
