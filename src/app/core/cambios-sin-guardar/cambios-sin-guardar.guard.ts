import { inject } from '@angular/core';
import { withRouterConfig, type Routes } from '@angular/router';

import { salirConCambiosGuard } from '../auth/salir-con-cambios.guard';
import { CambiosSinGuardarService } from './cambios-sin-guardar.service';

/** Pregunta antes de dejar una pantalla con cambios sin guardar (F-13). */
export const cambiosSinGuardarGuard = salirConCambiosGuard<unknown>(() =>
  inject(CambiosSinGuardarService).puedeSalir(),
);

/**
 * Pone el guard en cada pantalla, para que una nueva no pueda quedar sin él. Las rutas con
 * `loadChildren` lo ponen en su propio archivo.
 */
export function conAvisoDeCambios(rutas: Routes): Routes {
  return rutas.map((ruta) => {
    if (ruta.children) return { ...ruta, children: conAvisoDeCambios(ruta.children) };
    if (!ruta.component && !ruta.loadComponent) return ruta;
    return { ...ruta, canDeactivate: [...(ruta.canDeactivate ?? []), cambiosSinGuardarGuard] };
  });
}

/**
 * Con «Atrás» y «Seguir editando», el navegador vuelve a su lugar en el historial. Sin esto, el
 * siguiente «Atrás» se salta una pantalla.
 */
export const historialAlCancelar = withRouterConfig({ canceledNavigationResolution: 'computed' });
