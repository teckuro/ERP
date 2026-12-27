import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { EmpleadosService } from '../../empleados/services/empleados.service';
import { LicenciasMedicasService } from '../../licencias-medicas/services/licencias-medicas.service';
import { NominaPeriodoService } from '../../nomina-mensual/services/nomina-periodo.service';
import { VacacionesService } from '../../vacaciones/services/vacaciones.service';
import { ReportesRepository } from '../data-access/reportes.repository';
import { liquidacionFicticia, nominaFicticia } from '../testing/reportes.fixtures';
import { ReportesService } from './reportes.service';

describe('ReportesService', () => {
  const nominas = { listarResumenes: vi.fn(), listarLiquidacionesNomina: vi.fn() };
  const repository = { listarLiquidaciones: vi.fn() };
  const licencias = { listar: vi.fn() };
  let servicio: ReportesService;

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: NominaPeriodoService, useValue: nominas },
        { provide: ReportesRepository, useValue: repository },
        { provide: EmpleadosService, useValue: {} },
        { provide: VacacionesService, useValue: {} },
        { provide: LicenciasMedicasService, useValue: licencias },
      ],
    });
    servicio = TestBed.inject(ReportesService);
  });

  it('pide la versión vigente de cada nómina del mes, sin anticipos', async () => {
    nominas.listarResumenes.mockResolvedValue([
      nominaFicticia({ id: 'mensual' }),
      nominaFicticia({ id: 'rect', naturaleza: 'rectificacion', nominaOrigenId: 'mensual' }),
      nominaFicticia({ id: 'extra', naturaleza: 'pago_extraordinario' }),
      nominaFicticia({ id: 'anticipo', naturaleza: 'anticipo' }),
      nominaFicticia({ id: 'octubre', periodo: '2026-10' }),
    ]);
    nominas.listarLiquidacionesNomina.mockImplementation((id: string) =>
      Promise.resolve(
        [1, 2].map((v) => ({
          idLiquidacionPeriodo: id === 'mensual' ? v : v + 10,
          version: v,
          activo: true,
          estado: 'generada',
        })),
      ),
    );

    repository.listarLiquidaciones.mockResolvedValue([
      liquidacionFicticia({ idLiquidacionPeriodo: 2, conAportes: false }),
      liquidacionFicticia({ idLiquidacionPeriodo: 12, haberes: 5 }),
    ]);

    const mes = await servicio.liquidacionesDelMes(await servicio.listarNominas(), '2026-11', true);

    expect(mes.filas.map((f) => f.haberes)).toEqual([1_000_000, 5]);
    expect(mes.sinAportes).toBe(true);

    expect(nominas.listarLiquidacionesNomina).toHaveBeenCalledTimes(2);
    const ids: number[] = repository.listarLiquidaciones.mock.calls[0][0];
    expect([...ids].sort((a, b) => a - b)).toEqual([2, 12]);
  });

  it('pide las licencias que terminan desde hace 12 meses', async () => {
    await servicio.licencias('2026-12-25');
    expect(licencias.listar).toHaveBeenCalledWith({ terminaDesde: '2025-12-25' });
  });
});
