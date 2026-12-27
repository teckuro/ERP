import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';

import { AuthService } from './auth.service';

/**
 * Pregunta antes de dejar una pantalla con cambios. Con la sesión cerrada, o abierta por otra
 * persona, no pregunta: ya no se puede guardar y los datos no deben quedar a la vista.
 */
export function salirConCambiosGuard<T>(
  puedeSalir: (pantalla: T) => boolean | Promise<boolean>,
): CanDeactivateFn<T> {
  return (pantalla) => {
    const auth = inject(AuthService);
    return !auth.currentUser() || auth.cierreEnOtraPestana() || puedeSalir(pantalla);
  };
}
