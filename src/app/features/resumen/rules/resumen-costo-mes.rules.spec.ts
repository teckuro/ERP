import { describe, expect, it } from 'vitest';

import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import {
  construirBarrasCosto,
  construirDetalleCostoMes,
  montoCorto,
} from './resumen-costo-mes.rules';
import { construirEvolucionCosto } from './resumen-operativo.rules';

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
  it('compara el mes con el anterior y dice si subió o bajó', () => {
    const nominas = [
      nomina('2026-10', 1_100_000),
      nomina('2026-11', 1_000_000),
      nomina('2026-12', 1_250_000),
    ];
    expect(construirDetalleCostoMes(nominas, '2026-12').titular).toBe(
      'En diciembre las remuneraciones cuestan $250.000 más que en noviembre',
    );
    expect(construirDetalleCostoMes(nominas, '2026-11').titular).toBe(
      'En noviembre las remuneraciones cuestan $100.000 menos que en octubre',
    );
  });

  it('nombra el año cuando el mes anterior es de otro año', () => {
    const nominas = [nomina('2025-12', 1_000_000), nomina('2026-01', 1_000_000)];
    expect(construirDetalleCostoMes(nominas, '2026-01').titular).toBe(
      'En enero las remuneraciones cuestan lo mismo que en diciembre de 2025',
    );
  });

  it('sin mes anterior no inventa una comparación', () => {
    const detalle = construirDetalleCostoMes([nomina('2026-12', 1_000_000)], '2026-12');
    expect(detalle.titular).toBe('En diciembre las remuneraciones cuestan $1.000.000');
    expect(detalle.notaAnual).toBeNull();
  });

  it('sin costo calculado lo dice, en vez de mostrar una baja', () => {
    const nominas = [nomina('2026-11', 1_000_000), nomina('2026-12', 0, { estado: 'borrador' })];
    const detalle = construirDetalleCostoMes(nominas, '2026-12');
    expect(detalle.titular).toBe('Las remuneraciones de diciembre aún no tienen costo calculado');
    expect(detalle.estadoTexto).toBe('Aún sin cerrar');
  });

  it('compara con el mismo mes del año anterior si existe', () => {
    const nominas = [nomina('2025-12', 1_000_000), nomina('2026-12', 1_082_000)];
    expect(construirDetalleCostoMes(nominas, '2026-12').notaAnual).toBe(
      '8,2 % más que en diciembre de 2025',
    );
  });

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

describe('construirBarrasCosto', () => {
  it('escala al mes más caro y marca los meses abiertos', () => {
    const nominas = [
      nomina('2026-11', 1_000_000),
      nomina('2026-12', 2_000_000, { estado: 'calculada' }),
    ];
    const barras = construirBarrasCosto(construirEvolucionCosto('2026-12', nominas), nominas);
    expect(barras).toHaveLength(12);
    expect(barras[9]).toMatchObject({
      altoPct: 0,
      monto: '',
      descripcion: 'Octubre 2026: sin costo registrado',
    });
    expect(barras[10]).toMatchObject({ altoPct: 50, abierto: false, monto: '$1,0 M' });
    expect(barras[11]).toMatchObject({
      altoPct: 100,
      abierto: true,
      etiqueta: 'Dic',
      inicial: 'D',
    });
  });
});

describe('montoCorto', () => {
  it('abrevia sin perder la escala', () => {
    expect(montoCorto(58_022_525)).toBe('$58,0 M');
    expect(montoCorto(999_600)).toBe('$1,0 M');
    expect(montoCorto(850_000)).toBe('$850 mil');
    expect(montoCorto(500)).toBe('$500');
  });
});
