import { describe, expect, it } from 'vitest';

import type { LiquidacionCalculada, NominaSnapshotCompletoView } from '../models/proceso-mensual.model';
import { generarCalculoRectificacionPeriodo } from './proceso-mensual-motor-rectificacion.rules';

function linea(codigo: string, monto: number) {
  return {
    codigo,
    descripcion: codigo,
    monto,
    origen: 'test',
    imponible: true,
    tributable: true,
  };
}

function liquidacion(partial: Partial<LiquidacionCalculada> & Pick<LiquidacionCalculada, 'idPersona'>): LiquidacionCalculada {
  return {
    periodo: '2026-06',
    rut: '1-9',
    nombreCompleto: 'Test',
    haberesImponibles: [],
    haberesNoImponibles: [],
    descuentosLegales: [],
    descuentosVoluntarios: [],
    baseImponiblePrevisional: 0,
    baseTributable: 0,
    gratificacionLegal: 0,
    asignacionFamiliar: 0,
    cotizacionAfp: 0,
    cotizacionSalud: 0,
    cotizacionAfc: 0,
    cotizacionAfcEmpleador: 0,
    cotizacionSis: 0,
    cotizacionSanna: 0,
    cotizacionLey16744: 0,
    impuestoUnico: 0,
    totalHaberes: 0,
    totalDescuentos: 0,
    liquidoAPago: 0,
    issues: [],
    trazabilidad: [],
    estado: 'calculado_preliminar',
    ...partial,
  };
}

function snapshotOrigen(trabajadores: LiquidacionCalculada[]): NominaSnapshotCompletoView {
  return {
    cabecera: {} as NominaSnapshotCompletoView['cabecera'],
    trabajadores: trabajadores.map((t) => ({
      idPersona: t.idPersona,
      rut: t.rut,
      nombreCompletoSnapshot: t.nombreCompleto,
      sueldoBase: 0,
      baseImponiblePrevisional: t.baseImponiblePrevisional,
      baseTributable: t.baseTributable,
      totalHaberesImponibles: t.totalHaberes,
      totalHaberesNoImponibles: 0,
      totalDescuentosLegales: t.totalDescuentos,
      totalDescuentosVoluntarios: 0,
      liquidoPreliminar: t.liquidoAPago,
      cotizacionAfp: 0,
      cotizacionSalud: 0,
      cotizacionAfc: 0,
      cotizacionSis: t.cotizacionSis,
      cotizacionSanna: t.cotizacionSanna,
      cotizacionLey16744Empleador: t.cotizacionLey16744,
      impuestoUnico: 0,
      conceptos: t.haberesImponibles.map((l) => ({
        tipo: 'haber' as const,
        codigoConceptoSnapshot: l.codigo,
        nombreConceptoSnapshot: l.descripcion,
        codigoLreSnapshot: l.codigoLre ?? null,
        monto: l.monto,
        origen: l.origen,
        imponible: true,
        tributable: true,
      })),
      issues: [],
      trazabilidad: [],
      estado: 'calculado_preliminar',
    })),
    conceptos: [],
    observaciones: [],
    trazabilidad: [],
    aprobacionOperativa: null,
    cierreOperativo: null,
    resumen: {} as NominaSnapshotCompletoView['resumen'],
  } as unknown as NominaSnapshotCompletoView;
}

describe('proceso-mensual-motor-rectificacion.rules', () => {
  it('no avisa un anticipo que la original ya había descontado', () => {
    const anticipoNomina = { ...linea('ANTICIPO_NOMINA', 450_000), origen: 'nomina_anticipo' };
    const aviso = {
      codigo: 'ANTICIPO_DESCONTADO',
      severidad: 'INFO' as const,
      mensaje: 'Anticipo descontado.',
      origen: 'nomina_anticipo',
    };
    const base = {
      idPersona: 1,
      descuentosVoluntarios: [anticipoNomina],
      totalDescuentos: 450_000,
    };
    const origen = snapshotOrigen([
      liquidacion({ ...base, haberesImponibles: [linea('SUELDO', 1_000_000)], liquidoAPago: 550_000 }),
    ]);
    const [trabajador] = origen.trabajadores;
    trabajador.totalDescuentosLegales = 0;
    trabajador.conceptos.push({
      ...trabajador.conceptos[0],
      tipo: 'descuento',
      trazabilidadJson: { codigo: 'ANTICIPO_NOMINA' },
      monto: 450_000,
      origen: 'nomina_anticipo',
    });
    const r = generarCalculoRectificacionPeriodo({
      periodo: '2026-06',
      snapshotOrigen: origen,
      resultadoRectificado: {
        periodo: '2026-06',
        estado: 'calculado_preliminar',
        generadoEn: '2026-06-30',
        resumen: {} as never,
        liquidaciones: [
          liquidacion({
            ...base,
            haberesImponibles: [linea('SUELDO', 1_030_000)],
            liquidoAPago: 580_000,
            issues: [aviso],
          }),
        ],
        issues: [aviso],
      },
      nominaOrigenId: 'n-1',
      versionCalculoOrigen: 1,
      generadoEn: '2026-06-30',
    });
    expect(r.liquidaciones[0].liquidoAPago).toBe(30_000);
    expect(r.liquidaciones[0].descuentosVoluntarios).toEqual([]);
    expect(r.liquidaciones[0].issues).toEqual([]);
    expect(r.issues).toEqual([]);
  });

  it('emite diferencia positiva por concepto', () => {
    const orig = liquidacion({
      idPersona: 1,
      haberesImponibles: [linea('SUELDO', 1_000_000)],
      totalHaberes: 1_000_000,
      liquidoAPago: 800_000,
    });
    const rect = liquidacion({
      idPersona: 1,
      haberesImponibles: [linea('SUELDO', 1_050_000)],
      totalHaberes: 1_050_000,
      liquidoAPago: 840_000,
    });

    const resultado = generarCalculoRectificacionPeriodo({
      periodo: '2026-06',
      snapshotOrigen: snapshotOrigen([orig]),
      resultadoRectificado: {
        periodo: '2026-06',
        estado: 'calculado_preliminar',
        generadoEn: '2026-06-01',
        resumen: {
          totalTrabajadoresCalculados: 1,
          totalBloqueados: 0,
          totalConAdvertencias: 0,
          totalHaberes: 1_050_000,
          totalDescuentos: 0,
          totalLiquidoPreliminar: 840_000,
        },
        liquidaciones: [rect],
        issues: [],
      },
      nominaOrigenId: 'origen-1',
      versionCalculoOrigen: 2,
      generadoEn: '2026-06-02',
    });

    expect(resultado.liquidaciones).toHaveLength(1);
    expect(resultado.liquidaciones[0]?.haberesImponibles[0]?.monto).toBe(50_000);
    expect(resultado.liquidaciones[0]?.liquidoAPago).toBe(40_000);
  });

  it('incluye al trabajador si solo cambian aportes del empleador (SANNA y AFC empleador)', () => {
    const comun = {
      idPersona: 3,
      haberesImponibles: [linea('SUELDO', 1_109_157)],
      totalHaberes: 1_109_157,
      liquidoAPago: 937_974,
    };
    const orig = liquidacion({ ...comun, cotizacionSanna: 33_275, cotizacionAfcEmpleador: 0 });
    const rect = liquidacion({ ...comun, cotizacionSanna: 333, cotizacionAfcEmpleador: 26_620 });

    const resultado = generarCalculoRectificacionPeriodo({
      periodo: '2026-06',
      snapshotOrigen: snapshotOrigen([orig]),
      resultadoRectificado: {
        periodo: '2026-06',
        estado: 'calculado_preliminar',
        generadoEn: '2026-06-01',
        resumen: {
          totalTrabajadoresCalculados: 1,
          totalBloqueados: 0,
          totalConAdvertencias: 0,
          totalHaberes: 1_109_157,
          totalDescuentos: 0,
          totalLiquidoPreliminar: 937_974,
        },
        liquidaciones: [rect],
        issues: [],
      },
      nominaOrigenId: 'origen-1',
      versionCalculoOrigen: 4,
      generadoEn: '2026-06-02',
    });

    expect(resultado.liquidaciones).toHaveLength(1);
    expect(resultado.liquidaciones[0]).toMatchObject({
      liquidoAPago: 0,
      cotizacionSanna: -32_942,
      cotizacionAfcEmpleador: 26_620,
    });
  });

  describe('conceptos repetidos y líneas que desaparecen (M19)', () => {
    const rectificar = (orig: LiquidacionCalculada, rect: LiquidacionCalculada) =>
      generarCalculoRectificacionPeriodo({
        periodo: '2026-06',
        snapshotOrigen: snapshotOrigen([orig]),
        resultadoRectificado: {
          periodo: '2026-06',
          estado: 'calculado_preliminar',
          generadoEn: '2026-06-01',
          resumen: {
            totalTrabajadoresCalculados: 1,
            totalBloqueados: 0,
            totalConAdvertencias: 0,
            totalHaberes: rect.totalHaberes,
            totalDescuentos: rect.totalDescuentos,
            totalLiquidoPreliminar: rect.liquidoAPago,
          },
          liquidaciones: [rect],
          issues: [],
        },
        nominaOrigenId: 'origen-1',
        versionCalculoOrigen: 1,
        generadoEn: '2026-06-02',
      }).liquidaciones;

    const conBonos = (...montos: number[]) => {
      const total = 500_000 + montos.reduce((a, b) => a + b, 0);
      return liquidacion({
        idPersona: 5,
        haberesImponibles: [linea('SUELDO', 500_000), ...montos.map((m) => linea('BONO', m))],
        totalHaberes: total,
        liquidoAPago: total,
      });
    };

    it('suma los conceptos repetidos antes de comparar', () => {
      const [liq] = rectificar(conBonos(30_000, 20_000), conBonos(45_000, 20_000));

      expect(liq.haberesImponibles.map((l) => [l.codigo, l.monto])).toEqual([['BONO', 15_000]]);
      expect(liq.totalHaberes).toBe(15_000);
      expect(liq.liquidoAPago).toBe(15_000);
    });

    it('agregar un segundo movimiento del mismo concepto deja solo lo agregado', () => {
      const [liq] = rectificar(conBonos(30_000), conBonos(30_000, 12_000));

      expect(liq.totalHaberes).toBe(12_000);
      expect(liq.liquidoAPago).toBe(12_000);
    });

    it('si solo cambia el orden de los repetidos, no hay nada que rectificar', () => {
      expect(rectificar(conBonos(30_000, 20_000), conBonos(20_000, 30_000))).toEqual([]);
    });

    it('incluye a quien cambia un concepto por otro del mismo monto', () => {
      const rect = conBonos();
      const [liq] = rectificar(conBonos(30_000), {
        ...rect,
        haberesImponibles: [...rect.haberesImponibles, linea('COMISION', 30_000)],
        totalHaberes: 530_000,
        liquidoAPago: 530_000,
      });

      expect(liq.haberesImponibles.map((l) => [l.codigo, l.monto])).toEqual([
        ['BONO', -30_000],
        ['COMISION', 30_000],
      ]);
      expect(liq.liquidoAPago).toBe(0);
    });

    it('un concepto eliminado sale en negativo y conserva su código del Libro', () => {
      const orig = conBonos(30_000);
      orig.haberesImponibles = orig.haberesImponibles.map((l) =>
        l.codigo === 'BONO' ? { ...l, codigoLre: '2110' } : l,
      );
      const [liq] = rectificar(orig, conBonos());

      expect(liq.haberesImponibles).toMatchObject([
        { codigo: 'BONO', monto: -30_000, codigoLre: '2110' },
      ]);
    });
  });

  it('omite trabajador cuando la diferencia es cero', () => {
    const base = liquidacion({
      idPersona: 2,
      haberesImponibles: [linea('SUELDO', 500_000)],
      totalHaberes: 500_000,
      liquidoAPago: 400_000,
    });

    const resultado = generarCalculoRectificacionPeriodo({
      periodo: '2026-06',
      snapshotOrigen: snapshotOrigen([base]),
      resultadoRectificado: {
        periodo: '2026-06',
        estado: 'calculado_preliminar',
        generadoEn: '2026-06-01',
        resumen: {
          totalTrabajadoresCalculados: 1,
          totalBloqueados: 0,
          totalConAdvertencias: 0,
          totalHaberes: 500_000,
          totalDescuentos: 0,
          totalLiquidoPreliminar: 400_000,
        },
        liquidaciones: [base],
        issues: [],
      },
      nominaOrigenId: 'origen-1',
      versionCalculoOrigen: 1,
      generadoEn: '2026-06-02',
    });

    expect(resultado.liquidaciones).toHaveLength(0);
  });

  it('bloquea trabajador no presente en origen', () => {
    const rect = liquidacion({ idPersona: 99, liquidoAPago: 10_000, totalHaberes: 10_000 });

    const resultado = generarCalculoRectificacionPeriodo({
      periodo: '2026-06',
      snapshotOrigen: snapshotOrigen([]),
      resultadoRectificado: {
        periodo: '2026-06',
        estado: 'calculado_preliminar',
        generadoEn: '2026-06-01',
        resumen: {
          totalTrabajadoresCalculados: 1,
          totalBloqueados: 0,
          totalConAdvertencias: 0,
          totalHaberes: 10_000,
          totalDescuentos: 0,
          totalLiquidoPreliminar: 10_000,
        },
        liquidaciones: [rect],
        issues: [],
      },
      nominaOrigenId: 'origen-1',
      versionCalculoOrigen: 1,
      generadoEn: '2026-06-02',
    });

    expect(resultado.estado).toBe('con_bloqueos');
    expect(resultado.liquidaciones[0]?.issues.some((i) => i.codigo === 'TRABAJADOR_NO_EN_ORIGEN')).toBe(true);
  });

  describe('origen cerrado cuando el cálculo guardaba centavos', () => {
    const rectificar = (orig: LiquidacionCalculada, rect: LiquidacionCalculada) =>
      generarCalculoRectificacionPeriodo({
        periodo: '2026-06',
        snapshotOrigen: snapshotOrigen([orig]),
        resultadoRectificado: {
          periodo: '2026-06',
          estado: 'calculado_preliminar',
          generadoEn: '2026-06-01',
          resumen: {
            totalTrabajadoresCalculados: 1,
            totalBloqueados: 0,
            totalConAdvertencias: 0,
            totalHaberes: rect.totalHaberes,
            totalDescuentos: rect.totalDescuentos,
            totalLiquidoPreliminar: rect.liquidoAPago,
          },
          liquidaciones: [rect],
          issues: [],
        },
        nominaOrigenId: 'origen-1',
        versionCalculoOrigen: 1,
        generadoEn: '2026-06-02',
      }).liquidaciones;

    // Sin cambios reales: solo se mueven los centavos del cálculo antiguo.
    const origen = liquidacion({
      idPersona: 4,
      haberesImponibles: [linea('SUELDO', 426_666.67), linea('GRATIFICACION', 106_666.67)],
      baseImponiblePrevisional: 533_333.34,
      totalHaberes: 533_333.34,
      liquidoAPago: 533_333.34,
      cotizacionSis: 8_000.5,
    });
    const rectificado = liquidacion({
      idPersona: 4,
      haberesImponibles: [linea('SUELDO', 426_667), linea('GRATIFICACION', 106_667)],
      baseImponiblePrevisional: 533_334,
      totalHaberes: 533_334,
      liquidoAPago: 533_334,
      cotizacionSis: 8_000,
    });

    it('no rectifica a quien solo cambia por el redondeo', () => {
      expect(rectificar(origen, rectificado)).toEqual([]);
    });

    it('con un cambio real, deja solo ese cambio y el líquido cuadra con las líneas', () => {
      const [liq] = rectificar(origen, {
        ...rectificado,
        haberesImponibles: [...rectificado.haberesImponibles, linea('BONO', 50_000)],
        baseImponiblePrevisional: 583_334,
        totalHaberes: 583_334,
        liquidoAPago: 583_334,
        cotizacionSis: 8_750,
      });

      expect(liq.haberesImponibles.map((l) => [l.codigo, l.monto])).toEqual([['BONO', 50_000]]);
      expect(liq.totalHaberes).toBe(50_000);
      expect(liq.liquidoAPago).toBe(50_000);
      expect(liq.cotizacionSis).toBe(749);
    });

    it('con el origen en pesos enteros, un peso de diferencia sí se rectifica', () => {
      const [liq] = rectificar(rectificado, {
        ...rectificado,
        haberesImponibles: [linea('SUELDO', 426_668), linea('GRATIFICACION', 106_667)],
        totalHaberes: 533_335,
        liquidoAPago: 533_335,
      });

      expect(liq.haberesImponibles[0].monto).toBe(1);
      expect(liq.liquidoAPago).toBe(1);
    });
  });
});
