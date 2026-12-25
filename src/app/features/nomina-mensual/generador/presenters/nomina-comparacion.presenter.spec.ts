import { describe, expect, it } from 'vitest';

import type { LiquidacionCalculada } from '../../models/proceso-mensual.model';
import {
  montoConSigno,
  porcentajeConSigno,
  presentarComparacion,
  presentarComparacionTotal,
} from './nomina-comparacion.presenter';
import type { FilaCalculoTrabajador } from './paso-calculo-fila.presenter';

function liquidacion(haberes: Record<string, number>, descuentos = 0): LiquidacionCalculada {
  const total = Object.values(haberes).reduce((suma, monto) => suma + monto, 0);
  return {
    idPersona: 1,
    haberesImponibles: [],
    haberesNoImponibles: Object.entries(haberes).map(([descripcion, monto]) => ({
      codigo: descripcion.toUpperCase(),
      descripcion,
      monto,
      origen: 'haber_recurrente',
      imponible: false,
      tributable: false,
    })),
    descuentosLegales: [],
    descuentosVoluntarios: descuentos
      ? [{ codigo: 'PRESTAMO', descripcion: 'Préstamo', monto: descuentos, origen: 'x' }]
      : [],
    baseImponiblePrevisional: 0,
    baseTributable: 0,
    totalHaberes: total,
    totalDescuentos: descuentos,
    liquidoAPago: total - descuentos,
    issues: [],
    trazabilidad: [],
  } as unknown as LiquidacionCalculada;
}

const fila = (idPersona: number, totalHaberes: number, totalDescuentos: number) =>
  ({
    idPersona,
    totalHaberes,
    totalDescuentos,
    liquidoAPago: totalHaberes - totalDescuentos,
  }) as FilaCalculoTrabajador;

describe('signos', () => {
  it('escribe siempre el signo, salvo en cero', () => {
    expect([montoConSigno(1500), montoConSigno(-1500), montoConSigno(0)]).toEqual([
      '+$1.500',
      '−$1.500',
      '$0',
    ]);
    expect([
      porcentajeConSigno(0.105),
      porcentajeConSigno(-0.02),
      porcentajeConSigno(0.0001),
      porcentajeConSigno(null),
    ]).toEqual(['+10,5 %', '−2,0 %', '0,0 %', '']);
  });
});

describe('presentarComparacion', () => {
  it('explica cuánto cambió, por qué concepto y qué quedó igual', () => {
    const vista = presentarComparacion(
      liquidacion({ Colación: 50000, Movilización: 40000 }),
      liquidacion({ Colación: 50000, 'Bono nocturno': 90000 }, 10000),
      '2026-11',
      '2026-12',
    );

    expect(vista.diferencia).toBe('+$40.000');
    expect(vista.frase).toMatch(/^Recibe \$40\.000 más que en noviembre/);
    const [haberes, descuentos] = vista.grupos;
    expect(haberes.filas.map((f) => [f.nombre, f.marca, f.efecto])).toEqual([
      ['Bono nocturno', 'Nuevo', '+$90.000'],
      ['Movilización', 'Ya no está', '−$40.000'],
    ]);
    // Un descuento nuevo baja el líquido.
    expect(descuentos.filas[0]).toMatchObject({ efecto: '−$10.000', tono: 'descuenta' });
    expect(vista.sinCambios.map((f) => f.nombre)).toEqual(['Colación']);
  });

  it('sin diferencias lo dice', () => {
    const igual = liquidacion({ Colación: 50000 });
    const vista = presentarComparacion(igual, igual, '2026-12', '2027-01');
    expect(vista.frase).toBe('Recibe lo mismo que en diciembre.');
    expect(vista.grupos).toEqual([]);
  });
});

describe('presentarComparacionTotal', () => {
  it('separa quién entra, quién sale y cuánto cambió el resto, y todo suma la diferencia', () => {
    const vista = presentarComparacionTotal(
      [fila(1, 1000, 100), fila(2, 500, 0)],
      [fila(1, 900, 150), fila(3, 300, 0)],
      '2026-11',
      '2026-12',
    );

    const efectos = Object.fromEntries(
      vista.grupos.flatMap((g) => g.filas).map((f) => [f.id, f.efecto]),
    );
    expect(efectos).toEqual({
      haberes: '+$100',
      ingresos: '+$500',
      salidas: '−$300',
      descuentos: '+$50',
    });
    expect(vista.diferencia).toBe('+$350');
    expect(vista.frase).toBe('La nómina sube $350 respecto de noviembre.');
  });

  it('sin cambios no muestra grupos vacíos', () => {
    const vista = presentarComparacionTotal(
      [fila(1, 900, 0)],
      [fila(1, 900, 0)],
      '2026-11',
      '2026-12',
    );
    expect(vista.grupos).toEqual([]);
    expect(vista.frase).toBe('El total es el mismo que en noviembre.');
  });
});
