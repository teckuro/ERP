import { Route, Routes } from '@angular/router';

import { crearModuloPermisoGuard } from '../../core/auth/remuneraciones-permisos.guard';
import { salirConCambiosGuard } from '../../core/auth/salir-con-cambios.guard';
import { cambiosSinGuardarGuard } from '../../core/cambios-sin-guardar/cambios-sin-guardar.guard';
import type { FichaEmpleadoContainer } from './containers/ficha-empleado-container/ficha-empleado-container';
import type { DatosVentanaFlujo } from './containers/ventana-flujo-container/ventana-flujo-container';

/** Una pantalla que se abre en la ventana grande, sobre el listado. */
function enVentana(
  path: string,
  loadComponent: Route['loadComponent'],
  { canActivate, ...data }: DatosVentanaFlujo & Pick<Route, 'canActivate'> = {},
): Route {
  return {
    path,
    canActivate,
    data,
    loadComponent: () =>
      import('./containers/ventana-flujo-container/ventana-flujo-container').then(
        (m) => m.VentanaFlujoContainer,
      ),
    children: [{ path: '', loadComponent, canDeactivate: [cambiosSinGuardarGuard] }],
  };
}

const cargarAnexo = () =>
  import('./containers/anexo-container/anexo-container').then((m) => m.AnexoContainer);

export const empleadosRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./containers/listado-empleados-container/listado-empleados-container').then(
        (m) => m.ListadoEmpleadosContainer,
      ),
    // Todo se abre sobre el listado: al cerrar se vuelve al mismo lugar.
    children: [
      enVentana(
        'nuevo',
        () =>
          import('./containers/crear-empleado-container/crear-empleado-container').then(
            (m) => m.CrearEmpleadoContainer,
          ),
        { canActivate: [crearModuloPermisoGuard('empleados', 'editar')] },
      ),
      enVentana(':id/contrato/:idContrato', () =>
        import('./containers/contrato-container/contrato-container').then(
          (m) => m.ContratoContainer,
        ),
      ),
      // Con el anexo, el ya emitido; sin él, para crear uno.
      enVentana(':id/contrato/:idContrato/anexo', cargarAnexo),
      enVentana(':id/contrato/:idContrato/anexo/:idAnexo', cargarAnexo),
      // Pantallas de otros módulos: leen a la persona de los mismos parámetros que en su menú.
      enVentana(
        ':id/finiquito',
        () => import('../../pages/finiquitos.page').then((m) => m.FiniquitosPage),
        { titulo: 'Finiquitos' },
      ),
      enVentana(
        ':id/certificado',
        () =>
          import('../certificados/containers/certificados-container/certificados-container').then(
            (m) => m.CertificadosContainer,
          ),
        { titulo: 'Certificados', canActivate: [crearModuloPermisoGuard('reportes')] },
      ),
      enVentana(
        ':id/movimientos-fijos',
        () => import('../../pages/haberes-descuentos.page').then((m) => m.HaberesDescuentosPage),
        { titulo: 'Movimientos fijos', canActivate: [crearModuloPermisoGuard('movimientos')] },
      ),
      enVentana(
        ':id/vacaciones',
        () => import('../../pages/vacaciones.page').then((m) => m.VacacionesPage),
        { titulo: 'Vacaciones', pestana: 'vacaciones' },
      ),
      {
        // La ficha es un panel sobre el listado.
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
