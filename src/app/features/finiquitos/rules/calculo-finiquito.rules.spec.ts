import { describe, expect, it } from 'vitest';
import {
  calcularFiniquito,
  ClaveLinea,
  diasCorridos,
  EntradaFiniquito,
  Finiquito,
} from './calculo-finiquito.rules';

const UF = 39_842.16;

const entrada = (cambios: Partial<EntradaFiniquito> = {}): EntradaFiniquito => ({
  inicio: '2020-03-10',
  termino: '2026-12-18',
  causal: 18,
  casaParticular: false,
  avisoConAnticipacion: false,
  horasSemanales: 42,
  conLicencia: false,
  base: 1_323_354,
  uf: UF,
  saldoVacaciones: 0,
  remuneracionVacaciones: 1_000_000,
  aporteSeguroCesantia: 0,
  liquidoUltimoMes: 0,
  otroPago: null,
  prestamosAnticipos: 0,
  ...cambios,
});

const calcular = (cambios: Partial<EntradaFiniquito> = {}) => calcularFiniquito(entrada(cambios));
const linea = (f: Finiquito, clave: ClaveLinea) =>
  [...f.haberes, ...f.descuentos].find((l) => l.clave === clave);
const avisos = (f: Finiquito, bloquea: boolean) =>
  f.avisos.filter((a) => a.bloquea === bloquea).map((a) => a.clave);

describe('diasCorridos (art. 73, consulta DT 60200)', () => {
  it('suma los inhábiles hasta el día hábil que completa la fracción', () => {
    expect(diasCorridos(10.08, '2021-11-17')).toBe(14.08);
    expect(diasCorridos(10.5, '2026-12-18')).toBe(18.5);
    expect(diasCorridos(10.08, '2026-11-13')).toBe(16.08);
  });

  it('considera los feriados propios y no paga saldo cero o negativo', () => {
    expect(diasCorridos(1, '2026-11-13')).toBe(3);
    expect(diasCorridos(1, '2026-11-13', ['2026-11-16'])).toBe(4);
    expect(diasCorridos(0, '2026-11-13')).toBe(0);
    expect(diasCorridos(-3, '2026-11-13')).toBe(0);
  });
});

describe('calcularFiniquito', () => {
  it('caso 1: renuncia, solo vacaciones', () => {
    const f = calcular({
      inicio: '2021-03-15',
      termino: '2021-11-17',
      causal: 4,
      saldoVacaciones: 10.08,
      remuneracionVacaciones: 600_000,
    });
    expect(f.haberes.map((l) => [l.clave, l.monto])).toEqual([['vacaciones', 281_600]]);
    expect(f.total).toBe(281_600);
    expect(f.avisos).toEqual([]);
  });

  it('caso 2: necesidades de la empresa sin aviso', () => {
    const f = calcular({ saldoVacaciones: 10.5, aporteSeguroCesantia: 800_000 });
    expect(f.haberes.map((l) => [l.titulo, l.monto, l.detalle])).toEqual([
      ['Vacaciones pendientes', 616_667, '10,5 días hábiles, 18,5 corridos'],
      ['Indemnización por años de servicio', 9_263_478, '7 años, base de $1.323.354'],
      ['Indemnización por aviso previo', 1_323_354, 'Un mes, base de $1.323.354'],
    ]);
    expect(linea(f, 'aporte-cesantia')?.monto).toBe(800_000);
    expect([f.totalHaberes, f.totalDescuentos, f.total]).toEqual([11_203_499, 800_000, 10_403_499]);
    expect(avisos(f, false)).toEqual(['descuento-cesantia']);
    expect(avisos(f, true)).toEqual([]);
  });

  it('caso 3: art. 172, base topada en 90 UF', () => {
    const f = calcular({ inicio: '2023-12-18', termino: '2026-12-17', base: 5_000_000 });
    expect(linea(f, 'anios-servicio')).toMatchObject({
      monto: 10_757_382,
      detalle: '3 años. Base con tope de 90 UF',
    });
    expect(linea(f, 'aviso-previo')?.monto).toBe(3_585_794);
  });

  it('redondea el tope igual que la base de datos cuando cae justo en medio peso', () => {
    const f = calcular({ base: 5_000_000, uf: 38_000.45 });
    expect(linea(f, 'aviso-previo')?.monto).toBe(3_420_041);
  });

  it('caso 4: art. 163, tope de 11 años', () => {
    const f = calcular({ inicio: '2012-12-19', base: 1_000_000 });
    expect(linea(f, 'anios-servicio')).toMatchObject({
      monto: 11_000_000,
      detalle: '11 años, tope legal',
    });
  });

  it('caso 5: seis meses exactos no suman un año; un día más, sí', () => {
    const anios = (termino: string) =>
      linea(calcular({ inicio: '2024-01-01', termino, base: 1_000_000 }), 'anios-servicio')?.monto;
    expect(anios('2026-06-30')).toBe(2_000_000);
    expect(anios('2026-07-01')).toBe(3_000_000);
  });

  it('caso 6: con menos de un año solo hay aviso previo', () => {
    const f = calcular({ inicio: '2026-03-01' });
    expect(f.haberes.map((l) => l.clave)).toEqual(['aviso-previo']);
  });

  it('art. 162: con aviso de 30 días no se paga el aviso previo', () => {
    expect(linea(calcular({ avisoConAnticipacion: true }), 'aviso-previo')).toBeUndefined();
    expect(linea(calcular({ causal: 19 }), 'aviso-previo')).toBeDefined();
  });

  it.each([
    ['2026-01-01', '2026-09-16', 675_000],
    ['2026-01-01', '2026-09-15', 600_000],
    ['2026-01-01', '2026-01-30', undefined],
    ['2026-01-01', '2026-01-31', 75_000],
    ['2020-07-01', '2021-03-31', 405_000],
    ['2019-01-01', '2019-09-30', 270_000],
    ['2021-07-01', '2022-03-31', 585_000],
    ['2018-01-01', '2018-09-30', undefined],
  ])('caso 7: obra o faena del %s al %s', (inicio, termino, monto) => {
    const f = calcular({ causal: 7, inicio, termino, base: 900_000 });
    expect(linea(f, 'obra-faena')?.monto).toBe(monto);
  });

  it('caso 8: el aporte de cesantía no supera la indemnización ni toca otros conceptos', () => {
    const f = calcular({ aporteSeguroCesantia: 20_000_000, saldoVacaciones: 5 });
    expect(linea(f, 'aporte-cesantia')?.monto).toBe(9_263_478);
    const obra = calcular({
      causal: 7,
      inicio: '2026-01-01',
      termino: '2026-09-16',
      base: 900_000,
      aporteSeguroCesantia: 700_000,
    });
    expect(linea(obra, 'aporte-cesantia')?.monto).toBe(675_000);
    const renuncia = calcular({ causal: 4, aporteSeguroCesantia: 800_000 });
    expect(renuncia.descuentos).toEqual([]);
    expect(avisos(renuncia, false)).toEqual(['aporte-sin-indemnizacion']);
  });

  it('suma líquido pendiente y otro pago, y resta préstamos', () => {
    const f = calcular({
      causal: 4,
      liquidoUltimoMes: 500_000.4,
      otroPago: { monto: 100_000, glosa: 'Bono de salida' },
      prestamosAnticipos: 50_000,
    });
    expect(f.total).toBe(550_000);
    expect(linea(f, 'otro-pago')?.detalle).toBe('Bono de salida');
    expect(avisos(f, false)).toEqual(['otro-pago']);
  });

  it('bloquea el art. 161 con licencia médica, no otras causales', () => {
    expect(avisos(calcular({ conLicencia: true }), true)).toEqual(['licencia-medica']);
    expect(avisos(calcular({ conLicencia: true, causal: 19 }), true)).toEqual(['licencia-medica']);
    expect(avisos(calcular({ conLicencia: true, causal: 4 }), true)).toEqual([]);
  });

  it('bloquea cuando los descuentos superan a los haberes', () => {
    const f = calcular({ causal: 4, prestamosAnticipos: 10_000 });
    expect(f.total).toBe(-10_000);
    expect(avisos(f, true)).toEqual(['descuentos-mayores']);
  });

  it.each<[string, Partial<EntradaFiniquito>]>([
    ['fechas', { termino: '2020-03-09' }],
    ['fechas', { inicio: '2026-02-30' }],
    ['fechas', { termino: '' }],
    ['montos', { prestamosAnticipos: -1 }],
    ['montos', { base: Number.NaN }],
    ['montos', { uf: Number.POSITIVE_INFINITY }],
    ['montos', { saldoVacaciones: Number.NaN }],
    ['montos', { otroPago: { monto: -5, glosa: 'x' } }],
  ])('dato imposible (%s): bloquea y no calcula', (clave, cambios) => {
    const f = calcular(cambios);
    expect(avisos(f, true)).toEqual([clave]);
    expect(f.haberes).toEqual([]);
    expect(f.total).toBe(0);
  });

  it('bloquea si falta la UF, la base o la remuneración de vacaciones que se necesita', () => {
    expect(avisos(calcular({ uf: null }), true)).toEqual(['falta-uf']);
    expect(avisos(calcular({ base: null }), true)).toEqual(['falta-base']);
    expect(avisos(calcular({ saldoVacaciones: 2, remuneracionVacaciones: null }), true)).toEqual([
      'falta-remuneracion-vacaciones',
    ]);
    const renuncia = calcular({ causal: 4, base: null, uf: null, remuneracionVacaciones: null });
    expect(renuncia.avisos).toEqual([]);
  });

  it.each<[string, Partial<EntradaFiniquito>]>([
    ['saldo-negativo', { causal: 4, saldoVacaciones: -2 }],
    ['jornada-parcial', { horasSemanales: 30 }],
    ['casa-particular', { casaParticular: true }],
    ['liquidacion-concursal', { causal: 20 }],
    ['muerte', { causal: 5 }],
  ])('avisa sin bloquear: %s', (clave, cambios) => {
    const f = calcular(cambios);
    expect(avisos(f, false)).toEqual([clave]);
    expect(avisos(f, true)).toEqual([]);
  });

  it('obra: suma los días mes a mes según el tramo trabajado', () => {
    const f = calcular({
      causal: 7,
      inicio: '2020-01-01',
      termino: '2022-12-31',
      base: 900_000,
    });
    expect(linea(f, 'obra-faena')).toMatchObject({
      monto: 1_980_000,
      detalle: '36 meses, 66 días de remuneración',
    });
  });

  it('obra: divide al final', () => {
    const f = calcular({ causal: 7, inicio: '2026-01-01', termino: '2026-03-31', base: 500_026 });
    expect(linea(f, 'obra-faena')?.monto).toBe(125_007);
  });

  it.each([
    ['2020-06-01', '2020-07-31', '2 meses, 2,5 días de remuneración'],
    ['2021-06-01', '2021-07-31', '2 meses, 3,5 días de remuneración'],
    ['2021-12-01', '2022-01-31', '2 meses, 4,5 días de remuneración'],
    ['2020-06-15', '2020-07-14', '1 mes, 1 día de remuneración'],
    ['2020-05-15', '2020-07-05', '2 meses, 2 días de remuneración'],
    ['2020-05-15', '2020-07-31', '3 meses, 3,5 días de remuneración'],
  ])('obra: borde de tramo del %s al %s', (inicio, termino, detalle) => {
    const f = calcular({ causal: 7, inicio, termino, base: 900_000 });
    expect(linea(f, 'obra-faena')?.detalle).toBe(detalle);
  });

  it('obra: un contrato anterior a 2019 no tiene indemnización y lo explica', () => {
    const f = calcular({ causal: 7, inicio: '2018-12-31', termino: '2022-12-31' });
    expect(f.haberes).toEqual([]);
    expect(avisos(f, false)).toEqual(['obra-anterior-2019']);
    expect(avisos(f, true)).toEqual([]);
  });

  it('art. 7 transitorio: un contrato anterior al 14-08-1981 se bloquea y no se topa', () => {
    const f = calcular({ inicio: '1981-08-13', aporteSeguroCesantia: 1 });
    expect(avisos(f, true)).toEqual(['anterior-1981']);
    expect(avisos(f, false)).toEqual([]);
    expect(linea(f, 'anios-servicio')).toBeUndefined();
    expect(avisos(calcular({ inicio: '1981-08-14' }), true)).toEqual([]);
    expect(avisos(calcular({ inicio: '1981-08-13', causal: 4 }), true)).toEqual([]);
  });

  it('art. 40 bis D: avisa hasta 30 horas, con art. 161 u obra', () => {
    const obra = { causal: 7, inicio: '2026-01-01' };
    expect(avisos(calcular({ horasSemanales: 30 }), false)).toEqual(['jornada-parcial']);
    expect(avisos(calcular({ horasSemanales: 31 }), false)).toEqual([]);
    expect(avisos(calcular({ ...obra, horasSemanales: 30 }), false)).toEqual(['jornada-parcial']);
    expect(avisos(calcular({ ...obra, horasSemanales: 31 }), false)).toEqual([]);
    expect(avisos(calcular({ causal: 4, horasSemanales: 30 }), false)).toEqual([]);
  });

  it('obra sin UF o sin base: bloquea y no calcula la indemnización', () => {
    const obra = { causal: 7, inicio: '2026-01-01', aporteSeguroCesantia: 1_000 };
    for (const [clave, cambios] of [
      ['falta-uf', { uf: null }],
      ['falta-base', { base: null }],
    ] as const) {
      const f = calcular({ ...obra, ...cambios, prestamosAnticipos: 10_000 });
      expect(avisos(f, true)).toEqual([clave]);
      expect(avisos(f, false)).toEqual([]);
      expect(linea(f, 'obra-faena')).toBeUndefined();
    }
  });

  it('explica qué UF falta y quién tiene la licencia', () => {
    expect(calcular({ uf: null }).avisos[0].texto).toContain(
      'UF del último día del mes anterior al pago',
    );
    expect(calcular({ conLicencia: true }).avisos[0].texto).toMatch(/^La persona tiene licencia/);
  });

  it('casa particular no recibe indemnización por años, sí aviso previo', () => {
    const f = calcular({ casaParticular: true });
    expect(f.haberes.map((l) => l.clave)).toEqual(['aviso-previo']);
  });
});
