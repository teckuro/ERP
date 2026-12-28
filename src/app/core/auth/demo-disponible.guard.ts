import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { getEtiquetaAmbiente } from '../../config/runtime-config';

/** La demo para clientes existe solo con la base de pruebas. El servidor también lo exige. */
export const demoDisponibleGuard: CanActivateFn = () =>
  getEtiquetaAmbiente() === 'dev' || inject(Router).createUrlTree(['/login']);
