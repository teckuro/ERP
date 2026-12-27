import { describe, expect, it } from 'vitest';
import { baseIndemnizacion, ClaseConceptoBase, MesBase } from './base-indemnizacion.rules';

const mes = (
  periodo: string,
  montos: Partial<Record<ClaseConceptoBase, number>>,
  completo = true,
): MesBase => ({
  periodo,
  completo,
  conceptos: Object.entries(montos).map(([clase, monto]) => ({
    clase: clase as ClaseConceptoBase,
    monto,
  })),
});

const termino = '2026-12-18';

describe('baseIndemnizacion', () => {
  it('suma lo que entra y deja fuera horas extra, asignación familiar y esporádicos', () => {
    const todo = mes('2026-11', {
      sueldo: 800_000,
      gratificacion: 200_000,
      colacion: 50_000,
      movilizacion: 40_000,
      variable: 10_000,
      otro_fijo: 5_000,
      horas_extra: 99_000,
      asignacion_familiar: 15_000,
      esporadico: 300_000,
    });
    expect(baseIndemnizacion({ meses: [todo], variable: false, termino }).base).toBe(1_105_000);
  });

  it('fija: usa el último mes completo anterior al término, en cualquier orden', () => {
    const meses = [
      mes('2026-09', { sueldo: 700_000 }),
      mes('2026-12', { sueldo: 999_000 }),
      mes('2026-11', { sueldo: 100_000 }, false),
      mes('2026-10', { sueldo: 800_000 }),
    ];
    expect(baseIndemnizacion({ meses, variable: false, termino })).toEqual({
      base: 800_000,
      periodos: ['2026-10'],
      horasExtraHabituales: false,
    });
  });

  it('variable: promedia los tres meses completos más recientes, saltando los incompletos', () => {
    const meses = [
      mes('2026-07', { variable: 5_000_000 }),
      mes('2026-08', { variable: 300_000 }),
      mes('2026-09', { variable: 500_000 }),
      mes('2026-10', { variable: 1 }, false),
      mes('2026-11', { variable: 700_001 }),
    ];
    expect(baseIndemnizacion({ meses, variable: true, termino })).toMatchObject({
      base: 500_000,
      periodos: ['2026-11', '2026-09', '2026-08'],
    });
  });

  it('toma el mes del término si está completo y termina el último día', () => {
    const meses = [mes('2026-11', { sueldo: 800_000 }), mes('2026-12', { sueldo: 1_000_000 })];
    const al = (fecha: string) =>
      baseIndemnizacion({ meses, variable: false, termino: fecha }).base;
    expect(al('2026-12-31')).toBe(1_000_000);
    expect(al('2026-12-30')).toBe(800_000);
    expect(
      baseIndemnizacion({ meses: meses.slice(0, 1), variable: false, termino: '2026-11-30' }).base,
    ).toBe(800_000);
  });

  it('variable: lo fijo es del último mes y solo lo variable se promedia', () => {
    const meses = [
      mes('2026-09', { sueldo: 800_000, variable: 300_000 }),
      mes('2026-10', { sueldo: 800_000, variable: 300_000 }),
      mes('2026-11', { sueldo: 1_000_000, variable: 300_000 }),
    ];
    expect(baseIndemnizacion({ meses, variable: true, termino }).base).toBe(1_300_000);
  });

  it('variable: con menos de tres meses promedia los que haya', () => {
    const meses = [mes('2026-10', { variable: 400_000 }), mes('2026-11', { variable: 600_000 })];
    expect(baseIndemnizacion({ meses, variable: true, termino }).base).toBe(500_000);
  });

  it('sin meses completos la base es null', () => {
    const meses = [mes('2026-11', { sueldo: 800_000 }, false)];
    expect(baseIndemnizacion({ meses, variable: false, termino })).toEqual({
      base: null,
      periodos: [],
      horasExtraHabituales: false,
    });
  });

  it('avisa horas extra habituales solo si las hubo en los tres meses', () => {
    const con = (periodo: string, horas: number) =>
      mes(periodo, { sueldo: 800_000, horas_extra: horas });
    const tres = [con('2026-09', 1), con('2026-10', 1), con('2026-11', 1)];
    const falta = [con('2026-09', 1), con('2026-10', 0), con('2026-11', 1)];
    const habituales = (meses: MesBase[]) =>
      baseIndemnizacion({ meses, variable: false, termino }).horasExtraHabituales;
    expect(habituales(tres)).toBe(true);
    expect(habituales(falta)).toBe(false);
    expect(habituales(tres.slice(1))).toBe(false);
  });
});
