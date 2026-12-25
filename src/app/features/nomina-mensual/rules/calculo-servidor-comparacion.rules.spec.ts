import { describe, expect, it } from 'vitest';

import type {
  LiquidacionCalculada,
  MotorCalculoPeriodoResultado,
} from '../models/proceso-mensual.model';
import {
  MAX_DIFERENCIAS_REPORTADAS,
  compararCalculoServidor,
} from './calculo-servidor-comparacion.rules';

function liquidacion(idPersona: number, cambios: Partial<LiquidacionCalculada> = {}): LiquidacionCalculada {
  return {
    periodo: '2026-11',
    idPersona,
    rut: '1-9',
    nombreCompleto: 'Trabajador',
    haberesImponibles: [],
    haberesNoImponibles: [],
    descuentosLegales: [],
    descuentosVoluntarios: [],
    baseImponiblePrevisional: 900000,
    baseTributable: 780000,
    gratificacionLegal: 0,
    asignacionFamiliar: 0,
    cotizacionAfp: 100000,
    cotizacionSalud: 63000,
    cotizacionAfc: 5400,
    cotizacionAfcEmpleador: 0,
    cotizacionSis: 0,
    cotizacionSanna: 0,
    cotizacionLey16744: 0,
    impuestoUnico: 0,
    totalHaberes: 900000,
    totalDescuentos: 168400,
    liquidoAPago: 731600,
    issues: [],
    trazabilidad: [],
    estado: 'calculado_preliminar',
    ...cambios,
  };
}

function resultado(liquidaciones: LiquidacionCalculada[]): MotorCalculoPeriodoResultado {
  return {
    periodo: '2026-11',
    estado: 'calculado_preliminar',
    generadoEn: '2026-12-05T00:00:00Z',
    resumen: {
      totalTrabajadoresCalculados: liquidaciones.length,
      totalBloqueados: 0,
      totalConAdvertencias: 0,
      totalHaberes: liquidaciones.reduce((t, l) => t + l.totalHaberes, 0),
      totalDescuentos: liquidaciones.reduce((t, l) => t + l.totalDescuentos, 0),
      totalLiquidoPreliminar: liquidaciones.reduce((t, l) => t + l.liquidoAPago, 0),
    },
    liquidaciones,
    issues: [],
  };
}

describe('compararCalculoServidor', () => {
  it('coincide con los mismos montos aunque cambie la hora de generación y el orden', () => {
    const guardado = resultado([liquidacion(1), liquidacion(2)]);
    const servidor = { ...resultado([liquidacion(2), liquidacion(1)]), generadoEn: '2026-12-06T10:00:00Z' };

    const comparacion = compararCalculoServidor(guardado, servidor);

    expect(comparacion.coincide).toBe(true);
    expect(comparacion.trabajadoresComparados).toBe(2);
    expect(comparacion.diferencias).toEqual([]);
  });

  it('compara los aportes de la empresa y toma como 0 los que no venían', () => {
    const comparacion = compararCalculoServidor(
      resultado([liquidacion(1)]),
      resultado([
        liquidacion(1, {
          cotizacionSis: 16_000,
          cotizacionExpectativaVida: 0,
          cotizacionRentabilidadProtegida: 8_100,
        }),
      ]),
    );
    expect(comparacion.diferencias.map((d) => [d.campo, d.guardado, d.servidor])).toEqual([
      ['cotizacionSis', 0, 16_000],
      ['cotizacionRentabilidadProtegida', 0, 8_100],
    ]);
  });

  it('tolera un peso de redondeo', () => {
    const comparacion = compararCalculoServidor(
      resultado([liquidacion(1)]),
      resultado([liquidacion(1, { liquidoAPago: 731601 })]),
    );
    expect(comparacion.coincide).toBe(true);
  });

  it('detecta un líquido alterado y un estado distinto', () => {
    const comparacion = compararCalculoServidor(
      resultado([liquidacion(1, { liquidoAPago: 2000000 }), liquidacion(2)]),
      resultado([liquidacion(1), liquidacion(2, { estado: 'con_advertencias' })]),
    );

    expect(comparacion.coincide).toBe(false);
    expect(comparacion.trabajadoresConDiferencia).toBe(2);
    expect(comparacion.diferencias).toEqual([
      { idPersona: 1, campo: 'liquidoAPago', guardado: 2000000, servidor: 731600 },
      { idPersona: 2, campo: 'estado', guardado: 'calculado_preliminar', servidor: 'con_advertencias' },
    ]);
    expect(comparacion.totales.guardado.liquido).toBe(2731600);
    expect(comparacion.totales.servidor.liquido).toBe(1463200);
  });

  it('marca trabajadores que están en un solo lado', () => {
    const comparacion = compararCalculoServidor(
      resultado([liquidacion(1), liquidacion(3)]),
      resultado([liquidacion(1), liquidacion(4)]),
    );
    expect(comparacion.diferencias).toEqual([
      { idPersona: 3, campo: 'presencia', guardado: 'presente', servidor: null },
      { idPersona: 4, campo: 'presencia', guardado: null, servidor: 'presente' },
    ]);
  });

  it('acota la cantidad de diferencias reportadas', () => {
    const muchos = Array.from({ length: 80 }, (_, i) => i + 1);
    const comparacion = compararCalculoServidor(
      resultado(muchos.map((id) => liquidacion(id, { impuestoUnico: 1000 }))),
      resultado(muchos.map((id) => liquidacion(id))),
    );
    expect(comparacion.coincide).toBe(false);
    expect(comparacion.diferencias).toHaveLength(MAX_DIFERENCIAS_REPORTADAS);
    expect(comparacion.trabajadoresConDiferencia).toBe(80);
  });
});
