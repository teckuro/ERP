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
