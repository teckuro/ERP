import { describe, expect, it } from 'vitest';

import {
  calcular,
  crearFiniquito,
  crearLiquidacion,
  descuento,
  RUT_LUIS,
} from '../testing/dj1887.fixtures';

const titulos = (r: ReturnType<typeof calcular>) =>
  r.trabajadores.flatMap((t) => t.avisos.map((a) => `${a.nivel}: ${a.titulo}`));

describe('calcularDj1887', () => {
  it('actualiza cada mes con su porcentaje y después suma', () => {
    const r = calcular([crearLiquidacion(), crearLiquidacion({ periodo: '2026-12' })]);
    const [ana] = r.trabajadores;

    expect(ana).toMatchObject({ rut: '11111111', dv: '1', certificado: 1, avisos: [] });
    expect(ana.anual).toEqual({
      renta: 2_500_000,
      impuesto: 40_000,
      mayorRetencion: 0,
      noGravada: 100_000,
      zonaExtrema: 0,
    });
    // Enero con 5,0 % y diciembre sin actualizar.
    expect(ana.actualizado).toEqual({
      renta: 1_312_500 + 1_250_000,
      impuesto: 21_000 + 20_000,
      mayorRetencion: 0,
      noGravada: 52_500 + 50_000,
      zonaExtrema: 0,
    });
    expect(ana.meses.map((m) => m.codigo).join('')).toBe('CC');
    expect(ana.meses[0].codigo).toBe('C');
    expect(ana.meses[5]).toMatchObject({ codigo: '', renta: 0 });
    expect(r.totales).toMatchObject({
      // 250.000 de la persona más 36.000 de la empresa, por dos meses.
      leyesSociales: 572_000,
      imponible: 1_575_000 + 1_500_000,
      casos: 1,
    });
  });

  it('la mayor retención del artículo 88 va aparte del impuesto', () => {
    const base = crearLiquidacion();
    const r = calcular([{ ...base, conceptos: [...base.conceptos, descuento('3163', 30_000)] }]);
    expect(r.trabajadores[0].anual).toMatchObject({ impuesto: 20_000, mayorRetencion: 30_000 });
  });

  it('el APV del régimen A no cuenta como ley social y el del régimen B sí', () => {
    const base = crearLiquidacion();
    const con = (codigo: string) =>
      calcular([{ ...base, conceptos: [...base.conceptos, descuento(codigo, 40_000)] }]).totales
        .leyesSociales;
    expect(con('3155')).toBe(286_000);
    expect(con('3156')).toBe(326_000);
  });

  it('suma la rectificación a la original del mismo mes', () => {
    const r = calcular([
      crearLiquidacion(),
      crearLiquidacion({
        esRectificacion: true,
        baseTributable: 5_000,
        baseImponible: 0,
        totalHaberes: 0,
        conceptos: [descuento('3143', -5_000), descuento('3161', 200)],
      }),
    ]);
    expect(r.trabajadores).toHaveLength(1);
    expect(r.trabajadores[0].anual).toMatchObject({ renta: 1_255_000, impuesto: 20_200 });
    expect(r.trabajadores[0].avisos).toEqual([]);
  });

  it('una persona con dos contratos va en una línea y las personas van por RUT', () => {
    const r = calcular([
      crearLiquidacion({ idPersona: 2, nombre: 'Luis Prueba Soto', rut: RUT_LUIS }),
      crearLiquidacion(),
      crearLiquidacion(),
    ]);
    expect(r.trabajadores.map((t) => [t.nombre, t.certificado, t.meses[0].codigo])).toEqual([
      ['Luis Prueba Soto', 1, 'P'],
      ['Ana Prueba Rojas', 2, 'C'],
    ]);
    expect(r.trabajadores[1].anual.renta).toBe(2_500_000);
  });

  it('ignora otros años', () => {
    const r = calcular(
      [crearLiquidacion({ periodo: '2025-12' })],
      [crearFiniquito({ termino: '2027-01-02' })],
    );
    expect(r.trabajadores).toEqual([]);
    expect(r.totales.casos).toBe(0);
  });

  describe('finiquitos', () => {
    it('lo legal es no gravado, menos el seguro de cesantía, y el mes lleva F', () => {
      const r = calcular([crearLiquidacion({ periodo: '2026-03' })], [crearFiniquito()]);
      const [ana] = r.trabajadores;
      // 50.000 de colación + 300.000 + 1.000.000 − 100.000. El líquido del mes ya está en la nómina.
      expect(ana.meses[2]).toMatchObject({ codigo: 'F', noGravada: 1_250_000, renta: 1_250_000 });
      expect(ana.avisos).toEqual([]);
    });

    it('sin pagar no suma, y quien solo tiene eso no se informa', () => {
      const r = calcular([], [crearFiniquito({ pagado: false })]);
      expect(r.trabajadores[0]).toMatchObject({ informa: false, certificado: 0 });
      expect(r.totales).toMatchObject({ casos: 0, anual: { noGravada: 0 } });
      expect(titulos(r)).toEqual(['revisar: Finiquito sin pago registrado']);
    });

    it('avisa el otro pago acordado, que puede tributar', () => {
      const r = calcular([], [crearFiniquito({ lineas: [{ clave: 'otro-pago', monto: 9 }] })]);
      expect(titulos(r)).toContain('revisar: El finiquito tiene otro pago acordado');
    });
  });

  describe('avisos', () => {
    it('RUT con dígito equivocado y jornada ausente impiden declarar', () => {
      const r = calcular([crearLiquidacion({ rut: '11.111.111-2' })], [], new Map([[1, [null]]]));
      expect(titulos(r)).toEqual(['corregir: RUT no válido', 'corregir: Falta el tipo de jornada']);
    });

    it('dos jornadas distintas se revisan', () => {
      const r = calcular([crearLiquidacion()], [], new Map([[1, ['C', 'P']]]));
      expect(titulos(r)).toEqual(['revisar: Tiene más de una jornada']);
      expect(r.trabajadores[0].meses[0].codigo).toBe('C');
    });

    it('un haber sin dato tributable usa su código; sin código, se corrige', () => {
      const base = crearLiquidacion();
      const con = (codigoLre: string | null) =>
        calcular([
          {
            ...base,
            totalHaberes: base.totalHaberes + 1_000,
            conceptos: [
              ...base.conceptos,
              { tipo: 'haber', codigoLre, tributable: null, monto: 1_000 },
            ],
          },
        ]);
      expect(con('2303').trabajadores[0].anual.noGravada).toBe(51_000);
      expect(con('2303').trabajadores[0].avisos).toEqual([]);
      expect(titulos(con(null))).toEqual(['corregir: Un haber no dice si paga impuesto']);
    });

    it('el detalle que no suma el total, o una base mayor que los haberes, se corrige', () => {
      const aviso = 'corregir: Una liquidación no cuadra con su detalle';
      expect(titulos(calcular([crearLiquidacion({ totalHaberes: 1_600_000 })]))).toEqual([aviso]);
      expect(titulos(calcular([crearLiquidacion({ baseTributable: 1_600_000 })]))).toEqual([aviso]);
    });

    it('un mes negativo se corrige', () => {
      const r = calcular([
        crearLiquidacion({
          esRectificacion: true,
          baseTributable: -1_000,
          totalHaberes: 0,
          conceptos: [],
        }),
      ]);
      expect(titulos(r)).toEqual(['corregir: Un mes queda con monto negativo']);
    });

    it('lo pagado hasta el 30 de abril siguiente se declara; después, no', () => {
      const enero = crearLiquidacion({ fechaPago: '2027-04-30' });
      const febrero = crearLiquidacion({ periodo: '2026-02', fechaPago: '2027-05-01' });

      const r = calcular([enero, febrero]);
      expect(r.trabajadores[0].meses.map((m) => m.renta).slice(0, 2)).toEqual([1_250_000, 0]);
      expect(r.totales).toEqual(calcular([enero]).totales);
      expect(titulos(r)).toEqual(['revisar: Hay sueldos pagados después de abril']);

      const solo = calcular([febrero]);
      expect(solo.trabajadores[0].informa).toBe(false);
      expect(solo.totales.casos).toBe(0);
    });

    it('sueldo sin pago se revisa', () => {
      const r = calcular([crearLiquidacion({ pagada: false, fechaPago: null })]);
      expect(titulos(r)).toEqual(['revisar: Hay sueldos sin pago registrado']);
    });

    it('zona extrema: va en su columna y la rectificación no la suma otra vez', () => {
      const original = crearLiquidacion({ rebajaZona: 400_000 });
      const cero = { baseTributable: 0, baseImponible: 0, totalHaberes: 0, conceptos: [] };
      const r = calcular([original, { ...original, ...cero, esRectificacion: true }]);

      // Enero se actualiza con 5,0 %.
      expect(r.trabajadores[0].anual.zonaExtrema).toBe(400_000);
      expect(r.trabajadores[0].actualizado.zonaExtrema).toBe(420_000);
      expect(titulos(r)).toEqual(['revisar: Rebaja de zona extrema con rectificación']);
    });
  });
});
