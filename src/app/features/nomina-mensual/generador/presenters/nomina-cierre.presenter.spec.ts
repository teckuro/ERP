import { describe, expect, it } from 'vitest';

import {
  crearNomina,
  type IncidenciaNomina,
  type NominaPeriodo,
  type ResumenValidacionNomina,
} from '../../models/nomina-periodo.models';
import {
  accionCierre,
  confirmacionCierre,
  presentarDiferenciasCierre,
  requisitosCierre,
  textoCierreInterrumpido,
  textoDiferenciasCierre,
  type DatosCierre,
} from './nomina-cierre.presenter';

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

  it('reabierta y aprobada otra vez, las liquidaciones anteriores no cuentan', () => {
    const d = datos({ estado: 'aprobada' }, { conLiquidacion: 2 });
    expect(requisito(d, 'liquidaciones')).toMatchObject({
      cumplido: false,
      alCerrar: true,
      detalle: 'Las que hay son del cálculo anterior: se generan de nuevo',
    });
    expect(accionCierre(d)).toBe('cerrar');
    expect(requisito(datos({}, { conLiquidacion: 2 }), 'liquidaciones')?.cumplido).toBe(false);
  });

  it('en borrador dice qué falta en cada uno', () => {
    const d = datos({ estado: 'borrador', trabajadorIds: [], evidenciaCalculo: undefined });
    expect(requisito(d, 'parametros')).toMatchObject({
      cumplido: false,
      detalle: 'Falta confirmarlos para diciembre',
    });
    expect(requisito(d, 'dotacion')?.detalle).toBe('La nómina no tiene trabajadores');
    expect(requisito(d, 'calculo')?.detalle).toBe('Falta calcular la nómina');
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

  it('M6: un líquido negativo impide cerrar y dice de quién es', () => {
    const d = datos({}, { liquidosNegativos: ['Ana Rojas'] });
    expect(requisito(d, 'liquidos')).toMatchObject({
      cumplido: false,
      detalle: 'Los descuentos superan los haberes de Ana Rojas. Redúzcalos y recalcule',
    });
    expect(requisito(d, 'liquidos')?.soloAviso).toBeUndefined();
    const varios = datos({}, { liquidosNegativos: ['A', 'B', 'C', 'D', 'E'] });
    expect(requisito(varios, 'liquidos')?.detalle).toContain('A, B, C y 2 más');
    expect(requisito(datos({}, { liquidosNegativos: [] }), 'liquidos')).toBeUndefined();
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
    ['calculada', { resumen: { advertenciasPendientes: 1 } }, 'resolver'],
    ['aprobada', { resumen: { conIncidenciasCriticas: 1 } }, 'resolver'],
    ['calculada', {}, 'cerrar'],
    ['validada', {}, 'cerrar'],
    ['aprobada', {}, 'cerrar'],
    ['liquidada', { conLiquidacion: 2 }, 'cerrar'],
    ['reabierta', {}, null],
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

describe('incidencia crítica de la nómina completa', () => {
  const critica = {
    id: 'i1',
    nominaPeriodoId: 'np-1',
    severidad: 'critica',
    tipo: 'dotacion',
    mensaje: 'Falta un dato',
    bloqueante: true,
  } as IncidenciaNomina;

  it.each(['calculada', 'validada', 'liquidada'] as const)(
    'en %s impide cerrar aunque no sea de una persona',
    (estado) => {
      const d = datos({ estado }, { resumen: { incidenciasCriticas: [critica] } });
      expect(accionCierre(d)).toBe('resolver');
      expect(requisito(d, 'incidencias')?.cumplido).toBe(false);
    },
  );
});

describe('confirmacionCierre', () => {
  it('desde calculada avisa todo lo que hará y cuánto se paga', () => {
    const c = confirmacionCierre(datos({ totalLiquido: 1500000 }), 'cerrada');
    expect(c.titulo).toBe('Cerrar nómina');
    expect(c.mensaje).toBe('Diciembre 2026: líquido por $1.500.000 a 2 personas.');
    expect(c.pasos).toHaveLength(3);
  });

  it('solo nombra lo que falta', () => {
    expect(confirmacionCierre(datos({ estado: 'liquidada' }), 'cerrada').pasos).toEqual([
      'La nómina queda bloqueada.',
    ]);
  });

  it('sin permiso para cerrar ofrece llegar hasta las liquidaciones', () => {
    const titulo = (estado: NominaPeriodo['estado']) =>
      confirmacionCierre(datos({ estado }), 'liquidada').titulo;
    expect(titulo('calculada')).toBe('Aprobar y generar liquidaciones');
    expect(titulo('aprobada')).toBe('Generar liquidaciones');
  });

  it('parte por los montos que el servidor calculó distinto', () => {
    const c = confirmacionCierre(datos({}, { diferencias: { personas: 1, filas: [] } }), 'cerrada');
    expect(c.mensaje).toMatch(/^El servidor obtuvo otros montos en 1 persona/);
  });
});

describe('textoCierreInterrumpido', () => {
  it('dice cómo quedó y cómo seguir; sin avance no agrega nada', () => {
    expect(textoCierreInterrumpido('calculada', 'aprobada', 'Cerrar nómina')).toContain(
      'quedó aprobada, sin liquidaciones nuevas. Al presionar «Cerrar nómina» sigue desde ahí.',
    );
    expect(textoCierreInterrumpido('calculada', 'calculada', 'Cerrar nómina')).toBe('');
  });
});

describe('diferencias con el servidor', () => {
  const verificacion = {
    nominaPeriodoId: 'np-1',
    idCalculoPeriodo: 10,
    coincide: false,
    trabajadoresComparados: 80,
    trabajadoresConDiferencia: 60,
    verificadoAt: '2026-12-02T00:00:00Z',
  };

  it('resume el líquido por persona y admite otros cambios', () => {
    const vista = presentarDiferenciasCierre(
      {
        ...verificacion,
        diferencias: [
          { idPersona: 1, campo: 'totalHaberes', guardado: 900, servidor: 700 },
          { idPersona: 1, campo: 'liquidoAPago', guardado: 800, servidor: 600 },
          { idPersona: 2, campo: 'cotizacionSis', guardado: 10, servidor: 12 },
        ],
      },
      [{ idPersona: 1, rut: '1-9', nombre: 'Ana Prueba' }],
    );
    expect(vista.personas).toBe(60);
    expect(vista.filas).toEqual([
      {
        idPersona: 1,
        nombre: 'Ana Prueba',
        detalle: 'Líquido $800, el servidor obtiene $600',
        diferencia: '-$200',
      },
      {
        idPersona: 2,
        nombre: 'Trabajador 2',
        detalle: 'Cambian otros datos del cálculo',
        diferencia: '',
      },
    ]);
  });

  it('explica cómo corregir según el estado', () => {
    expect(textoDiferenciasCierre('calculada')).toContain('recalcule antes de cerrar');
    expect(textoDiferenciasCierre('aprobada')).toContain('confirmar la Dotación');
    expect(textoDiferenciasCierre('liquidada')).toContain('cierre la nómina, reábrala');
    expect(textoDiferenciasCierre('cerrada')).toContain('reabra la nómina');
  });
});
