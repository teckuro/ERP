import { describe, expect, it } from 'vitest';

import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import {
  ALTO_GRAFICO,
  comparacionesCosto,
  construirDetalleCostoMes,
  construirGraficoCosto,
  curvaMonotona,
  rangoHabitual,
  textoHabitual,
} from './resumen-costo-mes.rules';

function nomina(
  periodo: string,
  totalHaberes: number,
  extra: Partial<NominaPeriodoResumen> = {},
): NominaPeriodoResumen {
  return {
    periodo,
    estado: 'cerrada',
    naturaleza: 'liquidacion_legal',
    totalHaberes,
    totalDescuentos: totalHaberes * 0.2,
    totalLiquido: totalHaberes * 0.8,
    ...extra,
  } as NominaPeriodoResumen;
}

describe('construirDetalleCostoMes', () => {
  it('distingue mes cerrado, abierto y sin nómina; las anuladas no cuentan', () => {
    const nominas = [
      nomina('2026-10', 1, { estado: 'anulada' }),
      nomina('2026-11', 1),
      nomina('2026-12', 1),
      nomina('2026-12', 1, { estado: 'calculada' }),
    ];
    const estado = (ym: string) => construirDetalleCostoMes(nominas, ym).estado;
    expect(estado('2026-10')).toBe('sin-nomina');
    expect(estado('2026-11')).toBe('cerrado');
    expect(estado('2026-12')).toBe('abierto');
  });

  it('el anticipo no se suma: la nómina mensual ya trae el sueldo completo', () => {
    const nominas = [
      nomina('2026-12', 1_000_000),
      nomina('2026-12', 400_000, { naturaleza: 'anticipo' }),
    ];
    expect(construirDetalleCostoMes(nominas, '2026-12').total).toBe(1_000_000);
  });
});

/** Un mes por monto, hasta diciembre de 2026. */
const serie = (...montos: number[]): NominaPeriodoResumen[] =>
  montos.map((monto, i) =>
    nomina(`2026-${String(13 - montos.length + i).padStart(2, '0')}`, monto),
  );

describe('rangoHabitual', () => {
  it('es el valor central de los seis meses anteriores, con 5 % de margen', () => {
    // Un mes disparado (septiembre) no mueve el valor central.
    const nominas = serie(1000, 1000, 9000, 1200, 1200, 1000, 5000);
    expect(rangoHabitual(nominas, '2026-12')).toEqual({ desde: 1045, hasta: 1155 });
  });

  it('con menos de tres meses de historia no afirma qué es habitual', () => {
    expect(rangoHabitual(serie(1000, 1000, 1000), '2026-12')).toBeNull();
    expect(rangoHabitual(serie(1000, 1000, 1000, 1000), '2026-12')).not.toBeNull();
    expect(rangoHabitual([], '2026-12')).toBeNull();
  });
});

describe('textoHabitual', () => {
  const rango = { desde: 950, hasta: 1050 };
  it('dice cuánto se aparta, solo si se sale del rango', () => {
    expect(textoHabitual(1050, rango)).toBe('Está dentro de lo habitual');
    expect(textoHabitual(950, rango)).toBe('Está dentro de lo habitual');
    expect(textoHabitual(1150, rango)).toBe('Está $100 sobre lo habitual');
    expect(textoHabitual(900, rango)).toBe('Está $50 bajo lo habitual');
    expect(textoHabitual(0, rango)).toBe('');
    expect(textoHabitual(900, null)).toBe('');
  });
});

describe('comparacionesCosto', () => {
  it('compara con el mes anterior y con el mismo mes del año pasado', () => {
    const nominas = [
      nomina('2025-12', 1_000_000),
      nomina('2026-11', 2_000_000),
      nomina('2026-12', 1_082_000),
    ];
    expect(comparacionesCosto(nominas, '2026-12')).toEqual([
      { etiqueta: 'Contra noviembre', diferencia: '−$918.000', porcentaje: '−45,9 %' },
      { etiqueta: 'Contra diciembre de 2025', diferencia: '+$82.000', porcentaje: '+8,2 %' },
    ]);
  });

  it('sin con qué comparar, o sin costo del mes, no inventa una diferencia', () => {
    expect(comparacionesCosto(serie(1000), '2026-12')).toEqual([]);
    expect(comparacionesCosto(serie(1000, 0), '2026-12')).toEqual([]);
    expect(comparacionesCosto(serie(1000, 1000), '2026-12')[0]).toMatchObject({
      diferencia: '$0',
      porcentaje: '0,0 %',
    });
  });
});

describe('construirGraficoCosto', () => {
  it('sin ningún costo no hay gráfico', () => {
    expect(construirGraficoCosto([], '2026-12')).toBeNull();
    expect(construirGraficoCosto(serie(0), '2026-12')).toBeNull();
  });

  it('muestra doce meses dentro del lienzo, con el más caro más arriba', () => {
    const grafico = construirGraficoCosto(serie(400e6, 410e6, 405e6, 450e6, 400e6), '2026-12')!;
    expect(grafico.puntos).toHaveLength(12);
    const [, , , , , , , ago, , , nov, dic] = grafico.puntos;
    expect(ago.etiqueta).toBe('Ago');
    expect(nov.y).toBeLessThan(dic.y);
    for (const { y } of [...grafico.puntos, ...grafico.ejes]) {
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(ALTO_GRAFICO);
    }
    expect(grafico.ejes[0].etiqueta).toMatch(/^\d+ mill\.$/);
    expect(grafico.ejes.length).toBeGreaterThanOrEqual(2);
    expect(grafico.franja).not.toBe('');
  });

  it('distingue sin cerrar y sin costo, y no cruza con línea un mes sin dato', () => {
    const nominas = [
      nomina('2026-09', 1000),
      nomina('2026-11', 1000),
      nomina('2026-12', 1000, { estado: 'calculada' }),
    ];
    const { puntos, linea } = construirGraficoCosto(nominas, '2026-12')!;
    expect(linea.match(/M/g)).toHaveLength(2);
    expect(puntos[9].descripcion).toBe('Octubre 2026: sin costo registrado');
    expect(puntos[11].descripcion).toBe('Diciembre 2026: $1.000, sin cerrar');
    expect(linea).not.toContain('NaN');
  });
});

describe('curvaMonotona', () => {
  it('pasa por los puntos y no sube de más entre dos iguales', () => {
    expect(curvaMonotona([])).toBe('');
    expect(curvaMonotona([[5, 7]])).toBe('M5 7');
    expect(
      curvaMonotona([
        [0, 10],
        [30, 10],
        [60, 40],
      ]),
    ).toBe('M0 10C10 10 20 10 30 10C40 10 50 30 60 40');
  });
});
