import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import type { NominaPeriodo } from '../models/nomina-periodo.models';
import { NominaComparacionMensualService } from './nomina-comparacion-mensual.service';
import { NominaPeriodoCalculoAdapterService } from './nomina-periodo-calculo-adapter.service';
import { NominaPeriodoService } from './nomina-periodo.service';

const nomina = (cambios: Partial<NominaPeriodo> = {}) =>
  ({
    id: 'actual',
    periodo: '2027-01',
    tipo: 'mensual',
    naturaleza: 'liquidacion_legal',
    estado: 'calculada',
    evidenciaCalculo: { versionCalculo: 1, calculoVigente: true },
    ...cambios,
  }) as NominaPeriodo;

const anterior = (cambios: Partial<NominaPeriodo> = {}) =>
  nomina({ id: 'anterior', periodo: '2026-12', estado: 'cerrada', ...cambios });

function crear(resumenes: NominaPeriodo[], filas: unknown[] = [{ idPersona: 8 }]) {
  const nominas = { listarResumenes: vi.fn().mockResolvedValue(resumenes) };
  const calculo = {
    listarFilasCalculo: vi.fn().mockResolvedValue(filas),
    obtenerDetalleTrabajadorCalculo: vi.fn().mockResolvedValue(null),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: NominaPeriodoService, useValue: nominas },
      { provide: NominaPeriodoCalculoAdapterService, useValue: calculo },
    ],
  });
  return { servicio: TestBed.inject(NominaComparacionMensualService), nominas, calculo };
}

describe('NominaComparacionMensualService', () => {
  it('compara con la nómina equivalente del mes anterior, también al cambiar de año', async () => {
    const { servicio, calculo } = crear([nomina(), anterior()]);

    const mes = await servicio.cargarMesAnterior(nomina());

    expect(calculo.listarFilasCalculo).toHaveBeenCalledWith('anterior');
    expect(mes?.periodo).toBe('2026-12');
    expect(mes?.filas.get(8)).toEqual({ idPersona: 8 });
  });

  it.each([
    ['otro mes', { periodo: '2026-11' }],
    ['otra naturaleza', { naturaleza: 'anticipo' }],
    ['una nómina anulada', { estado: 'anulada' }],
    [
      'un cálculo desactualizado',
      { evidenciaCalculo: { versionCalculo: 1, calculoVigente: false } },
    ],
  ] as [string, Partial<NominaPeriodo>][])('no compara con %s', async (_caso, cambios) => {
    const { servicio, calculo } = crear([anterior(cambios)]);
    expect(await servicio.cargarMesAnterior(nomina())).toBeNull();
    expect(calculo.listarFilasCalculo).not.toHaveBeenCalled();
  });

  it('una rectificación no se compara', async () => {
    const { servicio, nominas } = crear([anterior()]);
    expect(await servicio.cargarMesAnterior(nomina({ naturaleza: 'rectificacion' }))).toBeNull();
    expect(nominas.listarResumenes).not.toHaveBeenCalled();
  });

  it('sin trabajadores calculados en el mes anterior no hay comparación', async () => {
    const { servicio } = crear([anterior()], []);
    expect(await servicio.cargarMesAnterior(nomina())).toBeNull();
  });
});
