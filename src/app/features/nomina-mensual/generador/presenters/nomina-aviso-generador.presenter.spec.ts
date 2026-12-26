import { describe, expect, it } from 'vitest';

import type { IncidenciaNomina, NominaPeriodo } from '../../models/nomina-periodo.models';
import { construirAvisoGenerador } from './nomina-aviso-generador.presenter';

const nomina = (o: Partial<NominaPeriodo> = {}): NominaPeriodo =>
  ({
    periodo: '2026-12',
    estado: 'en_revision',
    incidencias: [],
    trabajadorIds: [],
    evidenciaCalculo: { versionCalculo: 0, calculoVigente: false },
    ...o,
  }) as unknown as NominaPeriodo;
const incidencia = (severidad: IncidenciaNomina['severidad'], decision = 'pendiente') =>
  ({ severidad, estadoDecision: decision }) as IncidenciaNomina;

describe('construirAvisoGenerador', () => {
  it('no avisa nada sin nómina, cerrada o anulada', () => {
    expect(construirAvisoGenerador(null, null)).toBeNull();
    expect(construirAvisoGenerador(nomina({ estado: 'cerrada' }), 2)).toBeNull();
    expect(construirAvisoGenerador(nomina({ estado: 'anulada' }), 2)).toBeNull();
  });

  it('pone primero las observaciones que impiden aprobar', () => {
    const aviso = construirAvisoGenerador(
      nomina({
        estado: 'calculada',
        incidencias: [
          incidencia('critica'),
          incidencia('advertencia'),
          incidencia('critica', 'resuelta'),
        ],
      }),
      5,
    );
    expect(aviso).toMatchObject({
      titulo: '1 observación impide aprobar la nómina',
      cantidad: 2,
    });
  });

  it('avisa que hay que recalcular solo si ya se había calculado', () => {
    const evidenciaCalculo = { versionCalculo: 2, calculoVigente: false };
    expect(
      construirAvisoGenerador(
        nomina({ estado: 'calculada', evidenciaCalculo } as Partial<NominaPeriodo>),
        0,
      )?.titulo,
    ).toBe('Hay que recalcular la nómina');
    expect(construirAvisoGenerador(nomina(), 0)?.titulo).toBe('Falta calcular la nómina');
  });

  it('avisa que hay que recalcular si cambiaron los parámetros del cálculo vigente', () => {
    const evidenciaCalculo = { versionCalculo: 2, calculoVigente: true };
    const calculada = nomina({ estado: 'calculada', evidenciaCalculo } as Partial<NominaPeriodo>);
    expect(construirAvisoGenerador(calculada, 0, 'Cambió un parámetro.')).toMatchObject({
      titulo: 'Hay que recalcular la nómina',
      detalle: 'Cambió un parámetro.',
    });
    expect(construirAvisoGenerador(calculada, 0)?.titulo).toBe('Falta validar la nómina');
  });

  it('cuenta los movimientos por cargar mientras se pueden cargar', () => {
    expect(construirAvisoGenerador(nomina(), 3)).toMatchObject({
      titulo: '3 movimientos por cargar',
      cantidad: 3,
    });
    expect(construirAvisoGenerador(nomina({ estado: 'aprobada' }), 3)?.titulo).toBe(
      'Falta generar las liquidaciones',
    );
  });
});
