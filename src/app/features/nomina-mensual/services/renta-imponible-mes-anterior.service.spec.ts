import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { LiquidacionesOficialesRepository } from '../../liquidaciones-oficiales/data-access/liquidaciones-oficiales.repository';
import { NominaPeriodoRepository } from '../data-access/nomina-periodo.repository';
import { NovedadesMensualesRepository } from '../novedades/data-access/novedades-mensuales.repository';
import { RentaImponibleMesAnteriorService } from './renta-imponible-mes-anterior.service';

const nomina = (periodo: string, idCalculoPeriodo: number, naturaleza = 'liquidacion_legal') => ({
  periodo,
  naturaleza,
  estado: 'cerrada',
  empresaNombre: 'Empresa de prueba',
  evidenciaCalculo: { idCalculoPeriodo },
});

const licencia = (idPersona: number) => ({
  idNovedad: idPersona,
  idPersona,
  categoria: 'licencia_permiso',
  codigoMotivoAusencia: 'LICENCIA_MEDICA',
  estado: 'aprobada',
  cantidad: 10,
});

describe('RentaImponibleMesAnteriorService', () => {
  const liquidaciones = {
    obtenerLiquidacionPeriodo: vi.fn(),
    obtenerLiquidacionesTrabajadores: vi.fn(),
    obtenerConceptosTrabajadores: vi.fn(),
  };
  const nominas = { listarResumenes: vi.fn() };
  const novedades = { listarPorPeriodo: vi.fn() };
  let servicio: RentaImponibleMesAnteriorService;

  beforeEach(() => {
    vi.resetAllMocks();
    nominas.listarResumenes.mockResolvedValue([
      nomina('2026-08', 8),
      nomina('2026-08', 80, 'anticipo'),
      nomina('2026-07', 7),
    ]);
    novedades.listarPorPeriodo.mockResolvedValue([]);
    liquidaciones.obtenerConceptosTrabajadores.mockResolvedValue(new Map());
    // El id de la liquidación es el del cálculo; la renta depende de él.
    liquidaciones.obtenerLiquidacionPeriodo.mockImplementation((_p: string, id: number) =>
      Promise.resolve({ idLiquidacionPeriodo: id }),
    );
    liquidaciones.obtenerLiquidacionesTrabajadores.mockImplementation((id: number) =>
      Promise.resolve([
        { idPersona: 1, baseImponible: id * 100_000 },
        { idPersona: 2, baseImponible: id * 200_000 },
      ]),
    );
    TestBed.configureTestingModule({
      providers: [
        { provide: LiquidacionesOficialesRepository, useValue: liquidaciones },
        { provide: NominaPeriodoRepository, useValue: nominas },
        { provide: NovedadesMensualesRepository, useValue: novedades },
        {
          provide: EmpresaActivaService,
          useValue: { asegurarCargada: () => Promise.resolve({ idEmpresa: 1 }) },
        },
      ],
    });
    servicio = TestBed.inject(RentaImponibleMesAnteriorService);
  });

  it('sin personas con licencia no consulta', async () => {
    expect(await servicio.obtener('2026-09', [])).toEqual(new Map());
    expect(nominas.listarResumenes).not.toHaveBeenCalled();
  });

  it('toma la renta del mes anterior, sin contar anticipos', async () => {
    expect(await servicio.obtener('2026-09', [1])).toEqual(new Map([[1, 800_000]]));
  });

  it('para la cesantía suma los haberes imponibles, sin el tope AFP', async () => {
    liquidaciones.obtenerLiquidacionesTrabajadores.mockResolvedValue([
      { idLiquidacionTrabajador: 11, idPersona: 1, baseImponible: 3_600_000, diasTrabajados: 30 },
      { idLiquidacionTrabajador: 12, idPersona: 2, baseImponible: 500_000, diasTrabajados: 30 },
    ]);
    liquidaciones.obtenerConceptosTrabajadores.mockResolvedValue(
      new Map([
        [
          11,
          [
            { tipo: 'haber', monto: 5_000_000, clasificacion: null, metadata: { imponible: true } },
            { tipo: 'haber', monto: 90_000, clasificacion: 'haber_no_imponible', metadata: {} },
          ],
        ],
      ]),
    );
    expect(await servicio.obtenerConCesantia('2026-09', [1])).toEqual({
      imponibles: new Map([[1, 3_600_000]]),
      cesantia: new Map([[1, 5_000_000]]),
    });
    // Solo el detalle de quien tiene licencia.
    expect(liquidaciones.obtenerConceptosTrabajadores).toHaveBeenCalledWith([11]);
  });

  it('si el mes anterior tuvo licencia, retrocede al último mes sin licencia', async () => {
    novedades.listarPorPeriodo.mockImplementation((p: string) =>
      Promise.resolve(p === '2026-08' ? [licencia(1)] : []),
    );
    expect(await servicio.obtener('2026-09', [1, 2])).toEqual(
      new Map([
        [1, 700_000],
        [2, 1_600_000],
      ]),
    );
  });

  it('suma las nóminas legales del mes y las dos filas de una persona', async () => {
    nominas.listarResumenes.mockResolvedValue([nomina('2026-08', 8), nomina('2026-08', 9)]);
    liquidaciones.obtenerLiquidacionesTrabajadores.mockImplementation((id: number) =>
      Promise.resolve(
        id === 8
          ? [
              { idPersona: 1, baseImponible: 300_000 },
              { idPersona: 1, baseImponible: 200_000 },
            ]
          : [{ idPersona: 1, baseImponible: 100_000 }],
      ),
    );
    expect(await servicio.obtener('2026-09', [1])).toEqual(new Map([[1, 600_000]]));
  });

  it('de las rectificaciones suma solo la diferencia más reciente', async () => {
    const rectificacion = (id: number, createdAt: string) => ({
      ...nomina('2026-08', id, 'rectificacion'),
      nominaOrigenId: 'original',
      createdAt,
    });
    nominas.listarResumenes.mockResolvedValue([
      { ...nomina('2026-08', 8), id: 'original' },
      rectificacion(2, '2026-09-01T00:00:00Z'),
      rectificacion(3, '2026-09-02T00:00:00Z'),
    ]);
    liquidaciones.obtenerLiquidacionesTrabajadores.mockImplementation((id: number) =>
      Promise.resolve([{ idPersona: 1, baseImponible: id === 8 ? 800_000 : id * 10_000 }]),
    );
    expect(await servicio.obtener('2026-09', [1])).toEqual(new Map([[1, 830_000]]));
  });

  it.each([
    ['ingreso con 10 días trabajados', 10, 1_200_000],
    ['sin días guardados', null, 400_000],
    ['0 días', 0, 400_000],
    ['mes completo', 30, 400_000],
  ])('lleva la renta a mes completo: %s', async (_, diasTrabajados, esperado) => {
    liquidaciones.obtenerLiquidacionesTrabajadores.mockResolvedValue([
      { idPersona: 1, baseImponible: 400_000, diasTrabajados },
    ]);
    expect(await servicio.obtener('2026-09', [1])).toEqual(new Map([[1, esperado]]));
  });

  it.each([
    ['se quita una ausencia mal cargada', [600_000, 20], [300_000, 30], 900_000],
    ['se agrega una ausencia', [900_000, 30], [-300_000, 20], 900_000],
    ['la rectificación no guardó los días', [600_000, 20], [40_000, null], 960_000],
  ])('con rectificación usa los días ya corregidos: %s', async (_, original, cambio, esperado) => {
    nominas.listarResumenes.mockResolvedValue([
      { ...nomina('2026-08', 8), id: 'original' },
      {
        ...nomina('2026-08', 2, 'rectificacion'),
        nominaOrigenId: 'original',
        createdAt: '2026-09',
      },
    ]);
    liquidaciones.obtenerLiquidacionesTrabajadores.mockImplementation((id: number) => {
      const [baseImponible, diasTrabajados] = id === 8 ? original : cambio;
      return Promise.resolve([{ idPersona: 1, baseImponible, diasTrabajados }]);
    });
    expect(await servicio.obtener('2026-09', [1])).toEqual(new Map([[1, esperado]]));
  });

  it('deja de buscar a los 6 meses', async () => {
    novedades.listarPorPeriodo.mockResolvedValue([licencia(1)]);
    expect(await servicio.obtener('2026-09', [1])).toEqual(new Map());
    expect(novedades.listarPorPeriodo).toHaveBeenCalledTimes(6);
  });

  it('sin nómina en el mes sin licencia no usa una renta más antigua', async () => {
    nominas.listarResumenes.mockResolvedValue([nomina('2026-07', 7)]);
    expect(await servicio.obtener('2026-09', [1])).toEqual(new Map());
  });
});
