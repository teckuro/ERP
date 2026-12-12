import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AuthService } from '../../../core/auth/auth.service';
import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { ParametrosGeneralesRepository } from '../data-access/parametros-generales.repository';
import {
  PARAMETROS_CACHE_TTL_MS,
  ParametrosGeneralesService,
} from './parametros-generales.service';

describe('ParametrosGeneralesService (caché de lectura, G3)', () => {
  const usuario = signal<{ id: string } | null>({ id: 'u-1' });
  const empresaId = signal<number | null>(1);
  let repo: Record<string, ReturnType<typeof vi.fn>>;
  let service: ParametrosGeneralesService;
  let reloj = 0;

  beforeEach(() => {
    usuario.set({ id: 'u-1' });
    empresaId.set(1);
    reloj = 1_000;
    repo = {
      listar: vi.fn().mockResolvedValue([{ periodo: '2026-07', uf: 39000 }]),
      listarCatalogos: vi.fn().mockResolvedValue({ afp: [{ codigo: 'X' }] }),
      obtenerPeriodoRemuneracion: vi.fn().mockResolvedValue(null),
      obtenerUltimoHastaPeriodo: vi.fn().mockResolvedValue({ periodo: '2026-07' }),
      obtenerClienteConfig: vi.fn().mockResolvedValue({ periodo: '2026-07' }),
      guardar: vi.fn().mockResolvedValue({ periodo: '2026-07' }),
      guardarClienteConfig: vi.fn().mockResolvedValue({ periodo: '2026-07' }),
      registrarReconciliacionOficialCliente: vi.fn().mockResolvedValue({ periodo: '2026-07' }),
    };
    TestBed.configureTestingModule({
      providers: [
        ParametrosGeneralesService,
        { provide: ParametrosGeneralesRepository, useValue: repo },
        { provide: EmpresaActivaService, useValue: { empresaActivaId: empresaId } },
        { provide: AuthService, useValue: { currentUser: usuario } },
      ],
    });
    service = TestBed.inject(ParametrosGeneralesService);
    service.ahora = () => reloj;
  });

  it('comparte la misma lectura del período entre llamadas concurrentes y seguidas', async () => {
    await Promise.all([service.listarCatalogos('2026-07'), service.listarCatalogos('2026-07')]);
    await service.listarCatalogos('2026-07');
    expect(repo['listarCatalogos']).toHaveBeenCalledTimes(1);
  });

  it('no mezcla períodos ni empresas', async () => {
    await service.obtenerClienteConfig('2026-07');
    await service.obtenerClienteConfig('2026-08');
    empresaId.set(2);
    await service.obtenerClienteConfig('2026-07');
    expect(repo['obtenerClienteConfig']).toHaveBeenCalledTimes(3);
  });

  it('distingue la lectura enriquecida de la simple', async () => {
    await service.obtenerUltimoHastaPeriodo('2026-07');
    await service.obtenerUltimoHastaPeriodo('2026-07', { enriquecer: true });
    await service.obtenerUltimoHastaPeriodo('2026-07', { enriquecer: false });
    expect(repo['obtenerUltimoHastaPeriodo']).toHaveBeenCalledTimes(2);
  });

  it('vuelve a la base cuando vence el plazo', async () => {
    await service.obtenerPeriodoRemuneracion('2026-07');
    reloj += PARAMETROS_CACHE_TTL_MS + 1;
    await service.obtenerPeriodoRemuneracion('2026-07');
    expect(repo['obtenerPeriodoRemuneracion']).toHaveBeenCalledTimes(2);
  });

  it('entrega copias: modificar un resultado no altera la caché', async () => {
    const primero = await service.listar({ periodo: '2026-07' });
    primero[0].uf = 1;
    const segundo = await service.listar({ periodo: '2026-07' });
    expect(segundo[0].uf).toBe(39000);
  });

  it('el listado sin período no usa caché', async () => {
    await service.listar();
    await service.listar();
    expect(repo['listar']).toHaveBeenCalledTimes(2);
  });

  it('no guarda una lectura fallida', async () => {
    repo['listarCatalogos'].mockRejectedValueOnce(new Error('red caída'));
    await expect(service.listarCatalogos('2026-07')).rejects.toThrow('red caída');
    await service.listarCatalogos('2026-07');
    expect(repo['listarCatalogos']).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['guardar', () => service.guardar({ periodo: '2026-07' } as never)],
    ['guardarClienteConfig', () => service.guardarClienteConfig({ periodo: '2026-07' } as never)],
    [
      'registrarReconciliacionOficialCliente',
      () =>
        service.registrarReconciliacionOficialCliente({
          periodo: '2026-07',
          estado: 'CONCILIADO' as never,
          origen: 'MANUAL' as never,
        }),
    ],
  ])('descarta la caché tras %s', async (_nombre, escribir) => {
    await service.obtenerClienteConfig('2026-07');
    await escribir();
    await service.obtenerClienteConfig('2026-07');
    expect(repo['obtenerClienteConfig']).toHaveBeenCalledTimes(2);
  });

  it('descarta la caché aunque la escritura falle', async () => {
    repo['guardar'].mockRejectedValueOnce(new Error('42501'));
    await service.listarCatalogos('2026-07');
    await expect(service.guardar({ periodo: '2026-07' } as never)).rejects.toThrow();
    await service.listarCatalogos('2026-07');
    expect(repo['listarCatalogos']).toHaveBeenCalledTimes(2);
  });

  it('descarta la caché al cambiar de usuario', async () => {
    TestBed.tick();
    await service.listarCatalogos('2026-07');
    usuario.set({ id: 'u-2' });
    TestBed.tick();
    await service.listarCatalogos('2026-07');
    expect(repo['listarCatalogos']).toHaveBeenCalledTimes(2);
  });
});
