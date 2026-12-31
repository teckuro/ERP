import { Routes } from '@angular/router';

import { crearModuloPermisoGuard } from '../../core/auth/remuneraciones-permisos.guard';
import { salirConCambiosGuard } from '../../core/auth/salir-con-cambios.guard';
import { cambiosSinGuardarGuard } from '../../core/cambios-sin-guardar/cambios-sin-guardar.guard';
import type { FichaEmpleadoContainer } from './containers/ficha-empleado-container/ficha-empleado-container';

export const empleadosRoutes: Routes = [
  {
    path: 'nuevo',
    canActivate: [crearModuloPermisoGuard('empleados', 'editar')],
    loadComponent: () =>
      import('./containers/crear-empleado-container/crear-empleado-container').then(
        (m) => m.CrearEmpleadoContainer,
      ),
    canDeactivate: [cambiosSinGuardarGuard],
  },
  {
    // Antes que la ficha, que es un panel sobre el listado: el contrato usa toda la pantalla.
    path: ':id/contrato/:idContrato',
    loadComponent: () =>
      import('./containers/contrato-container/contrato-container').then((m) => m.ContratoContainer),
    canDeactivate: [cambiosSinGuardarGuard],
  },
  // Con el anexo, el ya emitido; sin él, para crear uno.
  ...[':id/contrato/:idContrato/anexo', ':id/contrato/:idContrato/anexo/:idAnexo'].map((path) => ({
    path,
    loadComponent: () =>
      import('./containers/anexo-container/anexo-container').then((m) => m.AnexoContainer),
    canDeactivate: [cambiosSinGuardarGuard],
  })),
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
        canDeactivate: [
          // Mientras guarda o valida, la ficha no se deja.
          salirConCambiosGuard(
            (ficha: FichaEmpleadoContainer | null) => !ficha?.guardando() && !ficha?.validando(),
          ),
          cambiosSinGuardarGuard,
        ],
      },
    ],
  },
];
