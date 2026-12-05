import { describe, expect, it } from 'vitest';

import { routes } from './app.routes';

function findRedirect(path: string, parent: typeof routes = routes): { redirectTo: string } | null {
  for (const route of parent) {
    if (route.path === path && route.redirectTo) {
      return { redirectTo: String(route.redirectTo) };
    }
    if (route.children) {
      const nested = findRedirect(path, route.children);
      if (nested) return nested;
    }
  }
  return null;
}

describe('app.routes legacy redirects', () => {
  it('redirige proceso-mensual al administrador de nóminas', () => {
    const redirect = findRedirect('proceso-mensual');
    expect(redirect?.redirectTo).toBe('nominas');
  });

  it('redirige nomina-mensual-v2 al administrador de nóminas', () => {
    const redirect = findRedirect('nomina-mensual-v2');
    expect(redirect?.redirectTo).toBe('nominas');
  });

  it('redirige la ruta legacy del generador a /nominas/:id', () => {
    const redirect = findRedirect('nominas/:nominaPeriodoId/generador');
    expect(redirect?.redirectTo).toBe('/remuneraciones/nominas/:nominaPeriodoId');
  });
});

describe('app.routes 404', () => {
  it('la última ruta del shell es el comodín de página no encontrada', () => {
    const shell = routes.find((route) => route.path === '' && route.children);
    const ultima = shell?.children?.at(-1);
    expect(ultima?.path).toBe('**');
    expect(ultima?.loadComponent).toBeTypeOf('function');
  });
});
