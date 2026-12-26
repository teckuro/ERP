import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { AuthService } from '../../../core/auth/auth.service';
import { NominaCalculoSnapshotRepository } from '../../nomina-mensual/data-access/nomina-calculo-snapshot.repository';
import { LiquidacionesOficialesRepository } from '../data-access/liquidaciones-oficiales.repository';
import { crearLiquidacion } from '../testing/liquidaciones.fixtures';
import { LiquidacionesOficialesService } from './liquidaciones-oficiales.service';

describe('LiquidacionesOficialesService', () => {
  const snapshot = {
    idCalculoPeriodo: 15,
    periodo: '2026-04',
    idEmpresa: null,
    estado: 'preliminar',
    fechaGeneracion: '2026-05-10T10:00:00.000Z',
    usuarioGenerador: null,
    totalTrabajadores: 1,
    totalHaberes: 100,
    totalDescuentos: 20,
    totalLiquido: 80,
    totalBloqueados: 0,
    totalAdvertencias: 0,
    versionMotor: 'v1',
    hashSnapshot: 'abc',
    origen: 'preliminar',
    activo: true,
    reemplazadoPor: null,
    aprobacionOperativa: { estado: 'aprobado_operativamente', fecha: '', usuarioId: null, usuarioLabel: null, advertencias: [], metadata: {} },
    cierreOperativo: null,
    trabajadores: [],
    issues: [],
    trazabilidad: [],
  };

  let liquidaciones: {
    obtenerLiquidacionPeriodo: ReturnType<typeof vi.fn>;
    obtenerLiquidacionesTrabajadores: ReturnType<typeof vi.fn>;
    generarLiquidacionesOficiales: ReturnType<typeof vi.fn>;
    obtenerDetalleTrabajador: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    liquidaciones = {
      obtenerLiquidacionPeriodo: vi.fn().mockResolvedValue(null),
      obtenerLiquidacionesTrabajadores: vi.fn().mockResolvedValue([]),
      generarLiquidacionesOficiales: vi.fn().mockResolvedValue({
      idLiquidacionPeriodo: 1,
      idCalculoPeriodo: 15,
      periodo: '2026-04',
      estado: 'generada',
      fechaGeneracion: '',
      usuarioGeneracionLabel: null,
      totalTrabajadores: 1,
      totalHaberes: 100,
      totalDescuentos: 20,
      totalLiquido: 80,
      metadata: {},
      }),
      obtenerDetalleTrabajador: vi.fn().mockResolvedValue([]),
    };
    const snapshots = {
      obtenerSnapshotActivo: vi.fn().mockResolvedValue(snapshot),
    };

    TestBed.configureTestingModule({
      providers: [
        LiquidacionesOficialesService,
        { provide: LiquidacionesOficialesRepository, useValue: liquidaciones },
        { provide: NominaCalculoSnapshotRepository, useValue: snapshots },
        {
          provide: AuthService,
          useValue: {
            currentUser: () => null,
            getSession: vi.fn().mockResolvedValue(null),
          },
        },
      ],
    });
  });

  it('prevalida estado listo para generar sin recalcular', async () => {
    const service = TestBed.inject(LiquidacionesOficialesService);
    const estado = await service.consultarEstadoPeriodo('2026-04');
    expect(estado.estado).toBe('lista_para_generar');
    expect(estado.snapshot?.idCalculoPeriodo).toBe(15);
  });

  it('genera por RPC y recarga estado', async () => {
    const service = TestBed.inject(LiquidacionesOficialesService);
    await service.generarLiquidaciones('2026-04');
    expect(liquidaciones.generarLiquidacionesOficiales).toHaveBeenCalledWith(expect.objectContaining({
      idCalculoPeriodo: 15,
      periodo: '2026-04',
    }));
  });

  it('parte las selecciones grandes en lotes de 500 y suma los resultados', async () => {
    const lote = vi.fn((ids: number[]) =>
      Promise.resolve({ aceptadas: ids.slice(1), rechazadas: [{ id: ids[0], motivo: 'No' }] }),
    );
    Object.assign(liquidaciones, { actualizarEstadoRevisionLote: lote });
    const service = TestBed.inject(LiquidacionesOficialesService);

    const resultado = await service.aplicarAccionLote(
      Array.from({ length: 501 }, (_, i) => i + 1),
      'autorizar',
    );

    expect(lote.mock.calls.map(([ids]) => ids.length)).toEqual([500, 1]);
    expect(resultado.aceptadas).toHaveLength(499);
    expect(resultado.rechazadas.map((fila) => fila.id)).toEqual([1, 501]);
  });

  describe('pagos hechos con versiones anteriores', () => {
    const versiones = [
      { idLiquidacionPeriodo: 21, version: 1 },
      { idLiquidacionPeriodo: 22, version: 2 },
      { idLiquidacionPeriodo: 23, version: 3 },
    ];

    it('busca solo en las versiones anteriores a la que se ve', async () => {
      liquidaciones.obtenerLiquidacionesTrabajadores.mockImplementation((id: number) =>
        Promise.resolve(id === 21 ? [crearLiquidacion({ fechaPago: '2026-05-04' })] : []),
      );
      const service = TestBed.inject(LiquidacionesOficialesService);
      const pagos = await service.listarPagosAnteriores([crearLiquidacion()], 2, versiones);
      expect(liquidaciones.obtenerLiquidacionesTrabajadores.mock.calls).toEqual([[21]]);
      expect(pagos.get(10)).toMatchObject({ version: 1, monto: 800 });
    });

    it('no consulta nada en la primera versión ni si todo está pagado', async () => {
      const service = TestBed.inject(LiquidacionesOficialesService);
      await service.listarPagosAnteriores([crearLiquidacion()], 1, versiones);
      await service.listarPagosAnteriores(
        [crearLiquidacion({ fechaPago: '2026-05-04' })],
        3,
        versiones,
      );
      expect(liquidaciones.obtenerLiquidacionesTrabajadores).not.toHaveBeenCalled();
    });
  });
});
