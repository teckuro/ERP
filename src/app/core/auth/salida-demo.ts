import { Router } from '@angular/router';

import { getSitioHref } from '../../config/runtime-config';

/**
 * Salida tras cerrar sesión. En la publicación de la demo lleva al sitio real, donde la cuenta de la
 * persona sigue abierta: el ingreso de la demo usa otra base y ahí esa cuenta no existe.
 */
export async function irAlIngreso(
  router: Router,
  abrir: (url: string) => void = (url) => location.assign(url),
): Promise<void> {
  const sitio = getSitioHref();
  // Primero dentro de la app: así ninguna pantalla con cambios retiene la salida.
  await router.navigateByUrl(sitio ? '/usar-demo' : '/login');
  if (sitio) abrir(sitio);
}
