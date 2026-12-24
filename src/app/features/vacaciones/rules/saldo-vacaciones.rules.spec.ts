import { describe, expect, it } from 'vitest';
import {
  antiguedad,
  calcularSaldo,
  EntradaSaldo,
  redondearDias,
  situacionSaldo,
  sumarMeses,
} from './saldo-vacaciones.rules';
import { sumarDias } from '../../../shared/dominio/feriados';

const entrada = (cambios: Partial<EntradaSaldo> = {}): EntradaSaldo => ({
  inicioContrato: '2020-03-01',
  diasAnuales: 15,
  mesesOtrosEmpleadores: 0,
  mesesMismaEmpresa: 0,
  acreditadoEl: null,
  saldoInicial: null,
  terminoContrato: null,
  usos: [],
  ...cambios,
});

describe('antigüedad', () => {
  it('art. 73, ejemplo DT: del 15-03-2021 al 17-11-2021 son 8 meses y 2 días = 10,08', () => {
    expect(antiguedad('2021-03-15', '2021-11-17')).toEqual({ meses: 8, dias: 2 });
    const saldo = calcularSaldo(entrada({ inicioContrato: '2021-03-15' }), '2021-11-17');
    expect(redondearDias(saldo.proporcional)).toBe(10.08);
    expect(redondearDias(saldo.saldo)).toBe(10.08);
    expect(saldo.disponible).toBe(0);
  });

  it('usa el último día del mes cuando el aniversario no existe', () => {
    expect(sumarMeses('2026-01-31', 1)).toBe('2026-02-28');
    expect(sumarMeses('2026-01-31', 2)).toBe('2026-03-31');
    expect(antiguedad('2026-01-29', '2026-03-01')).toEqual({ meses: 1, dias: 1 });
    expect(antiguedad('2025-11-30', '2026-02-28')).toEqual({ meses: 3, dias: 0 });
    expect(antiguedad('2024-02-29', '2025-02-28')).toEqual({ meses: 12, dias: 0 });
    expect(antiguedad('2024-02-29', '2025-02-27')).toEqual({ meses: 11, dias: 29 });
  });

  it('es cero el día de inicio y antes', () => {
    expect(antiguedad('2026-03-01', '2026-03-01')).toEqual({ meses: 0, dias: 0 });
    expect(antiguedad('2026-03-01', '2025-01-01')).toEqual({ meses: 0, dias: 0 });
  });
});

describe('calcularSaldo', () => {
  it('art. 67: completa 15 días, o 20 en zona austral, al aniversario', () => {
    const normal = calcularSaldo(entrada(), '2021-03-01');
    expect(normal.anualidades).toEqual([
      {
        numero: 1,
        completadaEl: '2021-03-01',
        ganados: 15,
        progresivos: 0,
        usados: 0,
        pendientes: 15,
      },
    ]);
    expect(normal.proporcional).toBe(0);
    expect(normal.proximoAniversario).toBe('2022-03-01');
    expect(calcularSaldo(entrada({ diasAnuales: 20 }), '2020-09-01').proporcional).toBe(10);
  });

  it('consume lo más antiguo primero y separa lo comprometido', () => {
    const usos = [
      { desde: '2022-06-01', dias: 5 },
      { desde: '2021-06-01', dias: 12 },
    ];
    const saldo = calcularSaldo(entrada({ usos }), '2022-03-01');
    expect(saldo.anualidades.map((a) => a.pendientes)).toEqual([0, 13]);
    expect(saldo).toMatchObject({ tomados: 12, comprometidos: 5, saldo: 13, disponible: 13 });
  });

  it('permite el anticipo y deja el saldo negativo', () => {
    const usos = [{ desde: '2020-09-01', dias: 10 }];
    const saldo = calcularSaldo(entrada({ usos }), '2020-09-01');
    expect(saldo).toMatchObject({ saldo: -2.5, anticipados: 2.5, disponible: 0 });
    expect(calcularSaldo(entrada({ usos }), '2021-03-01').disponible).toBe(5);
  });

  it('no deja residuos de coma flotante al agotar el saldo', () => {
    const usos = [1, 2, 3].map((mes) => ({ desde: `2021-0${mes + 3}-01`, dias: 5 }));
    const saldo = calcularSaldo(entrada({ usos }), '2021-03-01');
    expect(saldo.anualidades[0].pendientes).toBe(0);
    expect(saldo.periodosPendientes).toBe(0);
  });
});

describe('feriado progresivo (art. 68)', () => {
  const conAnios = entrada({ mesesOtrosEmpleadores: 120, acreditadoEl: '2020-04-01' });

  it('da el primer día al cumplir 13 años en total', () => {
    const saldo = calcularSaldo(conAnios, '2023-03-01');
    expect(saldo.anualidades.map((a) => a.progresivos)).toEqual([0, 0, 1]);
    expect(saldo).toMatchObject({ ganados: 46, progresivos: 1 });
  });

  it('la anualidad en curso no incluye progresivo', () => {
    expect(calcularSaldo(conAnios, '2022-09-01').proporcional).toBe(7.5);
  });

  it('cuenta como máximo 10 años de otros empleadores', () => {
    const saldo = calcularSaldo({ ...conAnios, mesesOtrosEmpleadores: 300 }, '2023-03-01');
    expect(saldo.progresivos).toBe(1);
  });

  it('sin acreditación solo valen los años con este empleador', () => {
    const saldo = calcularSaldo({ ...conAnios, acreditadoEl: null }, '2023-03-01');
    expect(saldo.progresivos).toBe(0);
    const antiguo = calcularSaldo(entrada({ inicioContrato: '2010-03-01' }), '2023-03-01');
    expect(antiguo.anualidades.at(-1)?.progresivos).toBe(1);
  });

  it('ORD. 2237 de 2019: acreditar después de usar la anualidad la pierde solo para esa', () => {
    const usos = [
      { desde: '2021-06-01', dias: 30 },
      { desde: '2022-04-01', dias: 5 },
    ];
    const tarde = { ...conAnios, acreditadoEl: '2022-06-01', usos };
    expect(calcularSaldo(tarde, '2024-03-01').anualidades.map((a) => a.progresivos)).toEqual([
      0, 0, 0, 1,
    ]);
    const aTiempo = { ...tarde, acreditadoEl: '2022-03-31' };
    expect(calcularSaldo(aTiempo, '2023-03-01').progresivos).toBe(1);
  });
});

describe('feriado progresivo: otros empleadores y misma empresa', () => {
  const progresivosDe = (cambios: Partial<EntradaSaldo>, anualidad: number) =>
    calcularSaldo(entrada(cambios), sumarMeses('2020-03-01', 12 * anualidad)).anualidades.at(-1)
      ?.progresivos;
  const acreditados = { mesesOtrosEmpleadores: 120, acreditadoEl: '2020-04-01' };

  it('ORD. 931 de 2016: 10 años con otros y 6 en la actual dan 2 días', () => {
    expect(progresivosDe(acreditados, 6)).toBe(2);
  });

  it('ORD. 842 de 2024: 10 años con otros y 7 en la actual dan 2 días', () => {
    expect(progresivosDe(acreditados, 7)).toBe(2);
  });

  it('4 años en la actual y 40 con otros dan 1 día', () => {
    expect(progresivosDe({ ...acreditados, mesesOtrosEmpleadores: 480 }, 4)).toBe(1);
  });

  it('ORD. 2786 de 2016: los contratos anteriores con la empresa cuentan sin tope ni acreditación', () => {
    expect(progresivosDe({ mesesMismaEmpresa: 252 }, 1)).toBe(4);
  });

  it('la acreditación solo condiciona los meses con otros empleadores', () => {
    const mezcla = { mesesOtrosEmpleadores: 60, mesesMismaEmpresa: 120 };
    expect(progresivosDe(mezcla, 3)).toBe(1);
    expect(progresivosDe({ ...mezcla, acreditadoEl: '2020-04-01' }, 3)).toBe(2);
  });

  it('ORD. 2786 de 2016: cuentan también en los períodos anteriores al saldo inicial', () => {
    const datos = entrada({
      mesesMismaEmpresa: 252,
      saldoInicial: { fecha: '2021-03-01', dias: 34 },
    });
    // 19 días del primer período y 15 del anterior: sin progresivos serían tres.
    expect(calcularSaldo(datos, '2021-03-01').periodosPendientes).toBe(2);
  });
});

describe('saldo inicial', () => {
  const conSaldo = entrada({
    inicioContrato: '2020-01-15',
    saldoInicial: { fecha: '2024-07-15', dias: 20 },
  });
  const conDias = (dias: number): EntradaSaldo => ({
    ...conSaldo,
    saldoInicial: { fecha: '2024-07-15', dias },
  });

  it('suma solo lo ganado desde su fecha', () => {
    const saldo = calcularSaldo(conSaldo, '2024-10-15');
    // De los 20, 7,5 son lo proporcional de la anualidad en curso: aún no se pueden exigir.
    expect(saldo).toMatchObject({
      inicial: 20,
      ganados: 0,
      proporcional: 3.75,
      saldo: 23.75,
      disponible: 12.5,
    });
    expect(saldo.anualidades).toEqual([]);
  });

  it('completa entera la anualidad en curso', () => {
    const saldo = calcularSaldo(conSaldo, '2025-01-15');
    expect(saldo.anualidades).toMatchObject([{ numero: 5, ganados: 15, pendientes: 15 }]);
    expect(saldo).toMatchObject({ ganados: 7.5, saldo: 27.5, periodosPendientes: 2 });
    expect(situacionSaldo(saldo)).toBe('programar');
  });

  it('no cuenta como período lo proporcional incluido en el saldo inicial', () => {
    const uno = calcularSaldo(conDias(7.5), '2025-01-15');
    expect(uno).toMatchObject({ saldo: 15, periodosPendientes: 1 });
    expect(situacionSaldo(uno)).toBe('al-dia');
    const dos = calcularSaldo(conDias(7.5), '2026-01-15');
    expect(dos).toMatchObject({ saldo: 30, periodosPendientes: 2 });
    expect(situacionSaldo(dos)).toBe('programar');
  });

  it('cuenta los períodos anteriores con su progresivo', () => {
    const antiguo = entrada({
      inicioContrato: '2010-03-01',
      saldoInicial: { fecha: '2027-03-01', dias: 34 },
    });
    expect(calcularSaldo(antiguo, '2027-03-01').periodosPendientes).toBe(2);
  });

  it('suma entero el progresivo de las anualidades que se completan después', () => {
    const saldo = calcularSaldo(
      { ...conSaldo, mesesOtrosEmpleadores: 120, acreditadoEl: '2020-02-01' },
      '2025-01-15',
    );
    expect(saldo.anualidades[0]).toMatchObject({ ganados: 16, progresivos: 1 });
  });

  it('ORD. 2237 de 2019: usar la anualidad en curso antes de acreditar pierde su progresivo', () => {
    const usos = [{ desde: '2024-08-01', dias: 5 }];
    const tarde = { ...conDias(7.5), mesesOtrosEmpleadores: 120, acreditadoEl: '2024-09-01', usos };
    expect(calcularSaldo(tarde, '2025-01-15').anualidades[0].progresivos).toBe(0);
  });

  it('ignora usos anteriores y consume primero los períodos anteriores', () => {
    const usos = [
      { desde: '2024-01-10', dias: 8 },
      { desde: '2024-08-01', dias: 22 },
    ];
    const saldo = calcularSaldo({ ...conSaldo, usos }, '2025-01-15');
    expect(saldo).toMatchObject({ tomados: 22, saldo: 5.5, periodosPendientes: 1 });
    expect(saldo.anualidades[0].usados).toBe(9.5);
  });

  it('cuenta un uso del mismo día del saldo inicial', () => {
    const usos = [{ desde: '2024-07-15', dias: 5 }];
    expect(calcularSaldo({ ...conSaldo, usos }, '2024-07-15')).toMatchObject({
      tomados: 5,
      saldo: 15,
    });
  });

  it('descuenta un saldo inicial negativo de lo que se gane después', () => {
    expect(calcularSaldo(conDias(-3), '2025-01-15')).toMatchObject({ saldo: 4.5, disponible: 4.5 });
  });

  it('antes de su fecha informa el saldo inicial', () => {
    expect(calcularSaldo(conSaldo, '2024-01-15').saldo).toBe(20);
  });

  it('saldo = inicial + ganados + proporcional − tomados − comprometidos', () => {
    const usos = [
      { desde: '2024-08-01', dias: 9 },
      { desde: '2026-02-02', dias: 4 },
    ];
    for (const dias of [-3, 0, 7.5, 20, 40]) {
      for (const al of ['2024-07-15', '2025-01-14', '2025-01-15', '2027-05-20']) {
        const s = calcularSaldo({ ...conDias(dias), usos }, al);
        expect(s.saldo).toBeCloseTo(
          s.inicial + s.ganados + s.proporcional - s.tomados - s.comprometidos,
          9,
        );
      }
    }
    expect(calcularSaldo(entrada(), '2022-03-01').inicial).toBe(0);
  });
});

describe('saldo inicial escrito con dos decimales', () => {
  const datos = (fecha: string, dias: number, cambios: Partial<EntradaSaldo> = {}) =>
    entrada({ inicioContrato: '2020-01-15', saldoInicial: { fecha, dias }, ...cambios });

  it('redondeado hacia arriba no agrega un período', () => {
    // Exacto: 8,9583.
    const inicial = datos('2024-08-20', 8.96);
    expect(calcularSaldo(inicial, '2025-01-15').periodosPendientes).toBe(1);
    expect(calcularSaldo(inicial, '2026-01-15').periodosPendientes).toBe(2);
  });

  it('redondeado hacia abajo no cuenta como un uso ni quita el progresivo', () => {
    // Exacto: 8,3333.
    const saldo = calcularSaldo(
      datos('2024-08-04', 8.33, { mesesOtrosEmpleadores: 120, acreditadoEl: '2024-10-01' }),
      '2025-01-15',
    );
    expect(saldo.progresivos).toBe(1);
    expect(redondearDias(saldo.saldo)).toBe(16);
  });

  it('un resto de milésimas tras usar los días no es un período pendiente', () => {
    // Le faltaban 3,9983 días de lo proporcional y usa 11: quedan 0,0017.
    const saldo = calcularSaldo(
      datos('2024-08-20', 4.96, { usos: [{ desde: '2025-02-03', dias: 11 }] }),
      '2025-02-20',
    );
    expect(saldo.periodosPendientes).toBe(0);
  });
});

describe('término del contrato', () => {
  it('no sigue ganando días después del término', () => {
    const terminado = entrada({ terminoContrato: '2021-09-01' });
    expect(calcularSaldo(terminado, '2025-01-01')).toMatchObject({
      saldo: 22.5,
      meses: 18,
      dias: 0,
    });
  });

  it('tampoco con un saldo inicial posterior al término', () => {
    const terminado = entrada({
      terminoContrato: '2021-09-01',
      saldoInicial: { fecha: '2022-06-01', dias: 12 },
    });
    for (const al of ['2021-10-01', '2022-06-01', '2025-01-01']) {
      expect(calcularSaldo(terminado, al)).toMatchObject({
        saldo: 12,
        ganados: 0,
        proporcional: 0,
      });
    }
  });
});

describe('bordes', () => {
  it('lo agendado a futuro no es anticipo', () => {
    const usos = [{ desde: '2021-06-01', dias: 10 }];
    expect(calcularSaldo(entrada({ usos }), '2020-09-01')).toMatchObject({
      saldo: -2.5,
      comprometidos: 10,
      anticipados: 0,
    });
  });

  it('no cuenta una acreditación posterior a la fecha de consulta', () => {
    const futura = entrada({ mesesOtrosEmpleadores: 120, acreditadoEl: '2023-04-01' });
    expect(calcularSaldo(futura, '2023-03-01').progresivos).toBe(0);
    expect(calcularSaldo(futura, '2023-04-01').progresivos).toBe(1);
  });

  it('acreditar el mismo día del primer uso no vale para esa anualidad', () => {
    const usos = [{ desde: '2022-04-01', dias: 35 }];
    const mismo = entrada({ mesesOtrosEmpleadores: 120, acreditadoEl: '2022-04-01', usos });
    expect(calcularSaldo(mismo, '2023-03-01').anualidades[2].progresivos).toBe(0);
  });

  it('decide el progresivo por el orden de los usos y no por el de la lista', () => {
    const usos = [
      { desde: '2022-09-01', dias: 5 },
      { desde: '2022-04-01', dias: 31 },
    ];
    const datos = entrada({ mesesOtrosEmpleadores: 120, acreditadoEl: '2022-06-01', usos });
    // El uso de abril ya tocó la tercera anualidad, antes de acreditar.
    expect(calcularSaldo(datos, '2023-03-01').anualidades[2].progresivos).toBe(0);
  });

  it('con inicio el 01-01, el día 31 no suma de más', () => {
    const enero = entrada({ inicioContrato: '2026-01-01' });
    expect(calcularSaldo(enero, '2026-01-31').saldo).toBe(1.25);
    expect(calcularSaldo(enero, '2026-02-01').saldo).toBe(1.25);
    expect(calcularSaldo(enero, '2026-12-31').saldo).toBe(15);
    expect(calcularSaldo(enero, '2027-01-01').saldo).toBe(15);
  });

  it('no deja residuos con decimales', () => {
    const datos = entrada({
      saldoInicial: { fecha: '2021-03-01', dias: 0.3 },
      usos: [
        { desde: '2021-03-01', dias: 0.1 },
        { desde: '2021-03-01', dias: 0.2 },
      ],
    });
    const saldo = calcularSaldo(datos, '2021-03-01');
    expect(saldo).toMatchObject({
      saldo: 0,
      disponible: 0,
      anticipados: 0,
      periodosPendientes: 0,
    });
  });

  it.each([null, { fecha: '2022-11-15', dias: 20 }])(
    'día a día nunca baja sin usos y en el aniversario solo suma progresivo (%o)',
    (saldoInicial) => {
      const datos = entrada({ inicioContrato: '2012-07-01', saldoInicial });
      let antes = calcularSaldo(datos, '2023-01-01').saldo;
      for (let fecha = '2023-01-02'; fecha <= '2027-12-31'; fecha = sumarDias(fecha, 1)) {
        const actual = calcularSaldo(datos, fecha);
        const alza = actual.saldo - antes;
        expect(alza).toBeGreaterThanOrEqual(-1e-9);
        if (fecha.endsWith('-07-01')) {
          const { progresivos } = actual.anualidades.at(-1)!;
          expect(alza).toBeLessThanOrEqual(progresivos + 15 / 360 + 1e-9);
        }
        antes = actual.saldo;
      }
    },
  );
});

describe('situacionSaldo (art. 70 y ORD. 6287 de 2017)', () => {
  it('clasifica según los períodos pendientes', () => {
    expect(situacionSaldo(calcularSaldo(entrada(), '2020-09-01'))).toBe('primer-anio');
    expect(situacionSaldo(calcularSaldo(entrada(), '2021-03-01'))).toBe('al-dia');
    expect(situacionSaldo(calcularSaldo(entrada(), '2022-03-01'))).toBe('programar');
    expect(situacionSaldo(calcularSaldo(entrada(), '2023-03-01'))).toBe('sobre-maximo');
  });

  it('tener más de dos períodos no hace perder días', () => {
    expect(calcularSaldo(entrada(), '2024-03-01').disponible).toBe(60);
  });
});

describe('redondearDias', () => {
  it('redondea a dos decimales, también negativos', () => {
    expect(redondearDias(1.005)).toBe(1.01);
    expect(redondearDias(-7.3333)).toBe(-7.33);
    expect(redondearDias(-0.001)).toBe(0);
  });
});
