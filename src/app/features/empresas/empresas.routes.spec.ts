import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { empresasRoutes } from './empresas.routes';

@Component({ standalone: true, template: '' })
class Vacio {}

describe('Empresas: rutas', () => {
  function configurar(): Router {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          // El listado real carga Supabase: aquí basta con un componente vacío en la ruta raíz.
          { path: 'empresas', children: [{ ...empresasRoutes[0], loadComponent: undefined, component: Vacio, canDeactivate: [] }, ...empresasRoutes.slice(1)] },
        ]),
      ],
    });
    return TestBed.inject(Router);
  }

  it('/empresas/nueva redirige al listado', async () => {
    const router = configurar();
    await router.navigateByUrl('/empresas/nueva');
    expect(router.url).toBe('/empresas');
  });

  it('/empresas/7 abre la ficha en el panel del listado', async () => {
    const router = configurar();
    await router.navigateByUrl('/empresas/7');
    expect(router.url).toBe('/empresas?empresa=7');
  });

  it.each(['abc', '0', '-1', '1.5'])('/empresas/%s vuelve al listado sin ficha', async (id) => {
    const router = configurar();
    await router.navigateByUrl(`/empresas/${id}`);
    expect(router.url).toBe('/empresas');
  });
});
