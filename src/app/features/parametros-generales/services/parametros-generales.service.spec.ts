import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AuthService } from '../../../core/auth/auth.service';
import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { ParametrosGeneralesRepository } from '../data-access/parametros-generales.repository';
import {
  MENSAJE_EMPRESA_SIN_CONFIRMAR,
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
      guardarClienteConfig: vi.fn().mockResolvedValue({ periodo: '2026-07' }),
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

  describe('obtenerParaCalculo', () => {
    const conDatos = (oficial: unknown, delMes: unknown, anterior: unknown) => {
      repo['obtenerUltimoHastaPeriodo'].mockResolvedValue(oficial);
      repo['obtenerClienteConfig'].mockResolvedValue(delMes);
      repo['obtenerUltimaClienteConfigHastaPeriodo'] = vi.fn().mockResolvedValue(anterior);
    };
    const oficial = { periodo: '2026-07', uf: 39000, gratificacion: true };

    it.each([
      ['la del mes manda', { gratificacion: false }, { gratificacion: true }, false],
      ['sin confirmar el mes, la última confirmada', null, { gratificacion: false }, false],
      [
        'con el mes sin responder, la última',
        { gratificacion: null },
        { gratificacion: false },
        false,
      ],
      ['sin ninguna, el valor oficial', null, null, true],
    ])('gratificación: %s', async (_caso, delMes, anterior, esperado) => {
      conDatos(oficial, delMes, anterior);
      expect(await service.obtenerParaCalculo('2026-07')).toEqual({
        ...oficial,
        gratificacion: esperado,
      });
    });

    it('para calcular exige que la empresa haya confirmado este mes o uno anterior', async () => {
      conDatos(oficial, null, null);
      await expect(service.obtenerParaCalculo('2026-07', { exigirEmpresa: true })).rejects.toThrow(
        MENSAJE_EMPRESA_SIN_CONFIRMAR,
      );
      conDatos(oficial, null, { gratificacion: false });
      const parametros = await service.obtenerParaCalculo('2026-07', { exigirEmpresa: true });
      expect(parametros?.gratificacion).toBe(false);
    });

    it('sin valores oficiales no inventa una fila', async () => {
      conDatos(null, { gratificacion: true }, null);
      expect(await service.obtenerParaCalculo('2026-07')).toBeNull();
    });

    it('si no se puede leer la configuración de la empresa, falla', async () => {
      conDatos(oficial, null, null);
      repo['obtenerClienteConfig'].mockRejectedValue(new Error('sin red'));
      await expect(service.obtenerParaCalculo('2026-07')).rejects.toThrow('sin red');
    });

    it('guardar la configuración se nota en el cálculo siguiente', async () => {
      conDatos(oficial, { gratificacion: true }, null);
      await service.obtenerParaCalculo('2026-07');
      await service.guardarClienteConfig({} as never);
      repo['obtenerClienteConfig'].mockResolvedValue({ gratificacion: false });
      expect((await service.obtenerParaCalculo('2026-07'))?.gratificacion).toBe(false);
    });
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

  it('descarta la caché tras guardar, aunque la escritura falle', async () => {
    await service.obtenerClienteConfig('2026-07');
    await service.guardarClienteConfig({ periodo: '2026-07' } as never);
    await service.obtenerClienteConfig('2026-07');
    repo['guardarClienteConfig'].mockRejectedValueOnce(new Error('42501'));
    await expect(service.guardarClienteConfig({ periodo: '2026-07' } as never)).rejects.toThrow();
    await service.obtenerClienteConfig('2026-07');
    expect(repo['obtenerClienteConfig']).toHaveBeenCalledTimes(3);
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
