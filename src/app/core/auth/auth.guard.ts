import { inject } from '@angular/core';
import { CanActivateChildFn, CanActivateFn, Router, UrlTree } from '@angular/router';

import { AuthService, tienePasswordTemporal } from './auth.service';

async function canUsePrivateRoute(url: string): Promise<boolean | UrlTree> {
  const auth = inject(AuthService);
  const router = inject(Router);
  const session = await auth.getSession();

  if (session?.user) {
    // SEC-13: comodidad; quien niega los datos es la base.
    return tienePasswordTemporal(session.user)
      ? router.createUrlTree(['/actualizar-contrasena'])
      : true;
  }

  return router.createUrlTree(['/login'], {
    queryParams: url && url !== '/' ? { returnUrl: url } : undefined,
  });
}

export const authGuard: CanActivateFn = (_route, state) => canUsePrivateRoute(state.url);

export const authChildGuard: CanActivateChildFn = (_route, state) => canUsePrivateRoute(state.url);
