import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  provideRouter,
  Router,
  RouterStateSnapshot,
} from '@angular/router';
import { afterAll, describe, expect, it, vi } from 'vitest';

import { loadRuntimeConfig } from '../../config/runtime-config';
import { authGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { irAlIngreso } from './salida-demo';

@Component({ template: '' })
class PaginaVacia {}

const SITIO = 'https://erp.test/';

async function cargarConfig(ambiente: 'dev' | 'prod', sitioUrl?: string): Promise<void> {
  const config = {
    supabaseUrl: 'https://ficticio.supabase.co',
    supabaseAnonKey: 'sb_publishable_ficticia',
    ambiente,
    sitioUrl,
  };
  const espia = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response(JSON.stringify(config)));
  await loadRuntimeConfig();
  espia.mockRestore();
}

async function usarConfig(ambiente: 'dev' | 'prod', sitioUrl?: string): Promise<Router> {
  await cargarConfig(ambiente, sitioUrl);
  TestBed.configureTestingModule({
    providers: [
      { provide: AuthService, useValue: { getSession: vi.fn().mockResolvedValue(null) } },
      provideRouter([{ path: '**', component: PaginaVacia }]),
    ],
  });
  return TestBed.inject(Router);
}

describe('Salida de la demo', () => {
  // La configuración es del módulo: sin esto queda puesta para los specs que siguen.
  afterAll(() => cargarConfig('prod'));

  it('en la demo vuelve al sitio real', async () => {
    const router = await usarConfig('dev', SITIO);
    const abrir = vi.fn();
    await irAlIngreso(router, abrir);
    expect(abrir).toHaveBeenCalledExactlyOnceWith(SITIO);
  });

  it.each([
    ['en otra publicación de prueba', 'dev', undefined],
    ['en producción, aunque llegue la dirección', 'prod', SITIO],
  ] as const)('%s queda en su propio ingreso', async (_caso, ambiente, sitio) => {
    const router = await usarConfig(ambiente, sitio);
    const abrir = vi.fn();
    await irAlIngreso(router, abrir);
    expect(abrir).not.toHaveBeenCalled();
    expect(router.url).toBe('/login');
  });

  it('sin sesión, la demo muestra «Usar demo» y no un ingreso con contraseña', async () => {
    await usarConfig('dev', SITIO);
    const destino = await TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, { url: '/nominas' } as RouterStateSnapshot),
    );
    expect(String(destino)).toBe('/usar-demo');
  });
});
