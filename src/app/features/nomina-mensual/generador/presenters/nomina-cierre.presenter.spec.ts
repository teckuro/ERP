import { describe, expect, it } from 'vitest';

import {
  crearNomina,
  type NominaPeriodo,
  type ResumenValidacionNomina,
} from '../../models/nomina-periodo.models';
import { accionCierre, requisitosCierre, type DatosCierre } from './nomina-cierre.presenter';

function datos(
  nomina: Partial<NominaPeriodo> = {},
  cambios: Partial<Omit<DatosCierre, 'nomina' | 'resumen'>> & {
    resumen?: Partial<ResumenValidacionNomina>;
  } = {},
): DatosCierre {
  const { resumen, ...resto } = cambios;
  return {
    nomina: crearNomina({
      id: 'np-1',
      periodo: '2026-12',
      empresaId: '7',
      empresaNombre: 'Demo',
      tipo: 'mensual',
      estado: 'calculada',
      segmentos: [],
      movimientos: [],
      incidencias: [],
      trabajadorIds: ['1', '2'],
      totalHaberes: 0,
      totalDescuentos: 0,
      totalLiquido: 0,
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
      evidenciaCalculo: { versionCalculo: 2, calculoVigente: true, idCalculoPeriodo: 10 },
      ...nomina,
    }),
    resumen: {
      totalTrabajadores: 2,
      listosParaCalculo: 2,
      conIncidenciasCriticas: 0,
      conAdvertencias: 0,
      conMovimientosEspeciales: 0,
      puedeCalcular: true,
      puedeValidar: true,
      puedeCerrar: false,
      incidenciasCriticas: [],
      advertencias: [],
      ...resumen,
    },
    porConciliar: 0,
    conLiquidacion: null,
    ...resto,
  };
}

const requisito = (d: DatosCierre, id: string) => requisitosCierre(d).find((r) => r.id === id);

describe('requisitosCierre', () => {
  it('con liquidaciones generadas están todos cumplidos', () => {
    const requisitos = requisitosCierre(datos({ estado: 'liquidada' }, { conLiquidacion: 2 }));
    expect(requisitos).toHaveLength(8);
    expect(requisitos.every((r) => r.cumplido)).toBe(true);
    expect(requisitos.at(-1)?.detalle).toBe('2 liquidaciones');
  });

  it('en borrador dice qué falta en cada uno', () => {
    const d = datos({ estado: 'borrador', trabajadorIds: [], evidenciaCalculo: undefined });
    expect(requisito(d, 'parametros')).toMatchObject({
      cumplido: false,
      detalle: 'Falta confirmarlos para diciembre',
    });
    expect(requisito(d, 'dotacion')?.detalle).toBe('La nómina no tiene trabajadores');
    expect(requisito(d, 'calculo')?.detalle).toBe('Falta calcular la nómina');
    expect(requisito(d, 'aprobacion')?.detalle).toBe('Se habilita al validar');
  });

  it('un cálculo desactualizado no cumple y pide recalcular', () => {
    const d = datos({ evidenciaCalculo: { versionCalculo: 2, calculoVigente: false } });
    expect(requisito(d, 'calculo')).toMatchObject({
      cumplido: false,
      detalle: 'Recalcule para aplicar los cambios',
    });
  });

  it('cuenta por separado críticas y advertencias', () => {
    const d = datos({}, { resumen: { conIncidenciasCriticas: 1, advertenciasPendientes: 2 } });
    expect(requisito(d, 'incidencias')).toMatchObject({
      cumplido: false,
      detalle: '1 crítica y 2 advertencias por resolver',
    });
  });

  it('la conciliación solo aparece en la nómina que concilia', () => {
    expect(requisito(datos({}, { porConciliar: null }), 'conciliacion')).toBeUndefined();
    expect(requisito(datos({}, { porConciliar: 1 }), 'conciliacion')).toMatchObject({
      cumplido: false,
      detalle: '1 pago del mes por descontar',
    });
  });
});

describe('accionCierre', () => {
  it.each([
    ['calculada', { resumen: { conIncidenciasCriticas: 1 } }, 'resolver'],
    ['calculada', { porConciliar: 2 }, 'conciliar'],
    ['calculada', {}, 'validar'],
    ['validada', {}, 'aprobar'],
    ['aprobada', {}, 'liquidaciones'],
    ['liquidada', { conLiquidacion: 2 }, null],
    ['cerrada', {}, null],
    ['anulada', {}, null],
  ] as const)('en estado %s con %o corresponde %s', (estado, cambios, esperada) => {
    expect(accionCierre(datos({ estado }, cambios))).toBe(esperada);
  });

  it('sin cálculo vigente no propone nada: depende del paso Cálculo', () => {
    const d = datos({ evidenciaCalculo: { versionCalculo: 2, calculoVigente: false } });
    expect(accionCierre(d)).toBeNull();
  });
});
