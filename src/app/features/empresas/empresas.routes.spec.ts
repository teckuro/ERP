import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';

import { FichaEmpresaContainer } from './containers/ficha-empresa-container/ficha-empresa-container';
import { empresasRoutes } from './empresas.routes';
import { EmpresasService } from './services/empresas.service';

describe('Empresas: no se crean desde la app', () => {
  const service = {
    listarOrganismosMutual: vi.fn().mockResolvedValue([]),
    obtenerPorId: vi.fn().mockResolvedValue(null),
  };

  function configurar(id: string | null = null): Router {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'empresas', children: empresasRoutes }]),
        { provide: EmpresasService, useValue: service },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(id ? { id } : {}) } } },
      ],
    });
    return TestBed.inject(Router);
  }

  it('/empresas/nueva redirige al listado', async () => {
    const router = configurar();
    await router.navigateByUrl('/empresas/nueva');
    expect(router.url).toBe('/empresas');
  });

  it.each(['abc', '0', '-1', '1.5', null])('una ficha con id %s vuelve al listado sin cargar datos', (id) => {
    const navegar = vi.spyOn(configurar(id), 'navigate').mockResolvedValue(true);
    TestBed.runInInjectionContext(() => new FichaEmpresaContainer()).ngOnInit();

    expect(navegar).toHaveBeenCalledWith(['/empresas'], { replaceUrl: true });
    expect(service.obtenerPorId).not.toHaveBeenCalled();
  });

  it('una ficha con id válido carga esa empresa', () => {
    const navegar = vi.spyOn(configurar('7'), 'navigate').mockResolvedValue(true);
    TestBed.runInInjectionContext(() => new FichaEmpresaContainer()).ngOnInit();

    expect(navegar).not.toHaveBeenCalled();
    expect(service.obtenerPorId).toHaveBeenCalledWith(7);
  });
});
