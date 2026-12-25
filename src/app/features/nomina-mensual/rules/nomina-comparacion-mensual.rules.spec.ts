import { describe, expect, it } from 'vitest';

import type {
  LiquidacionCalculada,
  LineaLiquidacionCalculada,
} from '../models/proceso-mensual.model';
import {
  causasPrincipales,
  compararLiquidaciones,
  nombreConceptoCalculo,
  variacionRelativa,
} from './nomina-comparacion-mensual.rules';

const linea = (codigo: string, monto: number, origen = 'contrato'): LineaLiquidacionCalculada => ({
  codigo,
  descripcion: codigo,
  monto,
  origen,
});

function liquidacion(parcial: Partial<LiquidacionCalculada> = {}): LiquidacionCalculada {
  const base: LiquidacionCalculada = {
    periodo: '2026-11',
    idPersona: 1,
    rut: '11111111-1',
    nombreCompleto: 'Persona de Prueba',
    haberesImponibles: [linea('SUELDO_BASE', 1_000_000)],
    haberesNoImponibles: [],
    descuentosLegales: [linea('AFP', 114_400), linea('SALUD', 70_000)],
    descuentosVoluntarios: [],
    baseImponiblePrevisional: 1_000_000,
    baseTributable: 815_600,
    gratificacionLegal: 0,
    asignacionFamiliar: 0,
    cotizacionAfp: 114_400,
    cotizacionSalud: 70_000,
    cotizacionAfc: 0,
    cotizacionAfcEmpleador: 0,
    cotizacionSis: 0,
    cotizacionSanna: 0,
    cotizacionLey16744: 0,
    impuestoUnico: 0,
    totalHaberes: 1_000_000,
    totalDescuentos: 184_400,
    liquidoAPago: 815_600,
    issues: [],
    trazabilidad: [],
    estado: 'calculado_preliminar',
  };
  return { ...base, ...parcial };
}

const motivo = (antes: LiquidacionCalculada, ahora: LiquidacionCalculada, codigo: string) =>
  compararLiquidaciones(antes, ahora).conceptos.find((c) => c.codigo === codigo)!.motivo;

describe('compararLiquidaciones', () => {
  const conBono = liquidacion({
    haberesImponibles: [
      linea('SUELDO_BASE', 1_000_000),
      linea('BONO', 100_000, 'movimiento_nomina'),
    ],
    descuentosLegales: [linea('AFP', 125_840), linea('SALUD', 77_000)],
    baseImponiblePrevisional: 1_100_000,
    baseTributable: 897_160,
    liquidoAPago: 897_160,
  });

  it('la suma de los efectos es la diferencia de líquido', () => {
    const r = compararLiquidaciones(liquidacion(), conBono);
    expect(r.diferencia).toBe(81_560);
    expect(r.conceptos.reduce((s, c) => s + c.efecto, 0)).toBe(81_560);
  });

  it('distingue lo nuevo, lo que ya no está y lo que sigue igual', () => {
    const r = compararLiquidaciones(conBono, liquidacion()).conceptos;
    expect(r.find((c) => c.codigo === 'BONO')).toMatchObject({
      anterior: 100_000,
      actual: null,
      efecto: -100_000,
      motivo: { tipo: 'movimiento-ausente' },
    });
    expect(r.find((c) => c.codigo === 'SUELDO_BASE')).toMatchObject({
      efecto: 0,
      motivo: { tipo: 'sin-cambio' },
    });
    expect(motivo(liquidacion(), conBono, 'BONO')).toEqual({ tipo: 'movimiento-nuevo' });
  });

  it('una cotización con la misma tasa cambia por lo imponible', () => {
    const m = motivo(liquidacion(), conBono, 'AFP');
    expect(m).toMatchObject({ tipo: 'porcentaje', variacionBase: 100_000 });
  });

  it('con la misma base, una cotización cambia por la tasa', () => {
    const ahora = liquidacion({
      descuentosLegales: [linea('AFP', 110_000), linea('SALUD', 70_000)],
    });
    expect(motivo(liquidacion(), ahora, 'AFP')).toEqual({
      tipo: 'tasa',
      anterior: 0.1144,
      actual: 0.11,
    });
  });

  it('un plan de isapre no se explica como porcentaje de lo imponible', () => {
    const ahora = liquidacion({ descuentosLegales: [linea('SALUD', 95_000)] });
    expect(motivo(liquidacion(), ahora, 'SALUD')).toEqual({ tipo: 'sin-registro' });
  });

  it('el impuesto se explica por la base tributable solo si se mueven en el mismo sentido', () => {
    const con = (impuesto: number, baseTributable: number) =>
      liquidacion({ descuentosLegales: [linea('IMPUESTO_UNICO', impuesto)], baseTributable });
    expect(motivo(con(1_000, 900_000), con(2_000, 950_000), 'IMPUESTO_UNICO')).toEqual({
      tipo: 'impuesto',
      variacionBase: 50_000,
    });
    // Tabla nueva del SII: baja el impuesto con la misma renta.
    expect(motivo(con(2_000, 900_000), con(1_500, 900_000), 'IMPUESTO_UNICO')).toEqual({
      tipo: 'sin-registro',
    });
  });

  it('reconoce los recurrentes que empiezan y terminan', () => {
    const recurrente = liquidacion({
      descuentosVoluntarios: [linea('PRESTAMO', 50_000, 'descuento_recurrente')],
    });
    expect(motivo(liquidacion(), recurrente, 'PRESTAMO')).toEqual({ tipo: 'recurrente-nuevo' });
    expect(motivo(recurrente, liquidacion(), 'PRESTAMO')).toEqual({ tipo: 'recurrente-ausente' });
  });

  it('no inventa el motivo de un cambio de sueldo', () => {
    const ahora = liquidacion({ haberesImponibles: [linea('SUELDO_BASE', 1_050_000)] });
    expect(motivo(liquidacion(), ahora, 'SUELDO_BASE')).toEqual({ tipo: 'sin-registro' });
  });

  it('suma las líneas repetidas de un mismo concepto', () => {
    const ahora = liquidacion({
      haberesImponibles: [linea('SUELDO_BASE', 1_000_000), linea('HE', 10_000), linea('HE', 5_000)],
    });
    const he = compararLiquidaciones(liquidacion(), ahora).conceptos.filter(
      (c) => c.codigo === 'HE',
    );
    expect(he).toHaveLength(1);
    expect(he[0].actual).toBe(15_000);
  });
});

describe('causasPrincipales', () => {
  it('nombra la causa y no sus consecuencias (AFP, salud, impuesto)', () => {
    const ahora = liquidacion({
      haberesImponibles: [linea('SUELDO_BASE', 1_000_000), linea('BONO', 100_000)],
      liquidoAPago: 897_160,
    });
    expect(
      causasPrincipales(compararLiquidaciones(liquidacion(), ahora)).map((c) => c.codigo),
    ).toEqual(['BONO']);
  });

  it('incluye una segunda causa solo si pesa lo suficiente', () => {
    const con = (otro: number) =>
      liquidacion({
        haberesImponibles: [
          linea('SUELDO_BASE', 1_000_000),
          linea('BONO', 100_000),
          linea('COMISION', otro),
        ],
        liquidoAPago: 915_600 + otro,
      });
    const codigos = (otro: number) =>
      causasPrincipales(compararLiquidaciones(liquidacion(), con(otro))).map((c) => c.codigo);
    expect(codigos(60_000)).toEqual(['BONO', 'COMISION']);
    expect(codigos(20_000)).toEqual(['BONO']);
  });

  it('sin diferencia no hay causas', () => {
    expect(causasPrincipales(compararLiquidaciones(liquidacion(), liquidacion()))).toEqual([]);
  });
});

describe('variacionRelativa y nombres', () => {
  it('sin líquido anterior no hay porcentaje', () => {
    expect(variacionRelativa(0, 500)).toBeNull();
    expect(variacionRelativa(1_000, 1_100)).toBeCloseTo(0.1);
  });

  it('escribe con tildes los conceptos que el motor guarda sin ellas', () => {
    expect(nombreConceptoCalculo('AFC', 'Seguro de cesantia trabajador')).toBe(
      'Seguro de cesantía',
    );
    expect(nombreConceptoCalculo('X1', 'Bono turno')).toBe('Bono turno');
  });
});
