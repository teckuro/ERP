import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { crearNominaResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import { NominaPeriodoService } from '../../nomina-mensual/services/nomina-periodo.service';
import { Dj1887Repository } from '../data-access/dj1887.repository';
import { datosAnioDj } from '../rules/dj1887-anio.rules';
import { crearLiquidacion } from '../testing/dj1887.fixtures';
import { Dj1887Service } from './dj1887.service';

const EVIDENCIA = { versionCalculo: 1, calculoVigente: true, idCalculoPeriodo: 1 };

describe('Dj1887Service', () => {
  it('toma la última versión de cada nómina del año y le pone su mes', async () => {
    const nomina = (id: string, cambios: object) =>
      crearNominaResumen({ id, estado: 'cerrada', evidenciaCalculo: EVIDENCIA, ...cambios });
    const version = (idLiquidacionPeriodo: number, v: number) => ({
      idLiquidacionPeriodo,
      version: v,
      activo: true,
      estado: 'generada',
    });
    const repository = {
      listarLiquidaciones: vi
        .fn()
        .mockResolvedValue([{ ...crearLiquidacion(), idVersion: 11, periodo: undefined }]),
      listarFiniquitos: vi.fn().mockResolvedValue([]),
      listarJornadas: vi
        .fn()
        .mockResolvedValue([{ id_persona: 1, tipo_jornada_nombre: 'COMPLETA' }]),
    };
    const nominas = {
      listarResumenes: vi
        .fn()
        .mockResolvedValue([
          nomina('mayo', { periodo: '2026-05' }),
          nomina('anticipo', { periodo: '2026-05', naturaleza: 'anticipo' }),
          nomina('anterior', { periodo: '2025-05' }),
        ]),
      listarLiquidacionesNomina: vi.fn().mockResolvedValue([version(10, 1), version(11, 2)]),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: Dj1887Repository, useValue: repository },
        { provide: NominaPeriodoService, useValue: nominas },
      ],
    });

    const r = await TestBed.inject(Dj1887Service).preparar(datosAnioDj(2026)!, '2026-05-31');

    expect(nominas.listarLiquidacionesNomina.mock.calls).toEqual([['mayo']]);
    expect(repository.listarLiquidaciones).toHaveBeenCalledWith([11]);
    expect(repository.listarFiniquitos).toHaveBeenCalledWith(2026);
    expect(r.trabajadores[0].meses[4]).toMatchObject({ codigo: 'C', renta: 1_250_000 });
    expect(r.pendientes.sinNomina).toEqual(['2026-01', '2026-02', '2026-03', '2026-04']);
  });
});
