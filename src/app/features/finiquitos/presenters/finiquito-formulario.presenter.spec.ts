import { describe, expect, it } from 'vitest';

import {
  contextoFicticio,
  finiquitoFicticio,
  trabajadorFicticio,
} from '../testing/finiquitos.fixtures';
import {
  calcular,
  erroresFormulario,
  fechaPagoSugerida,
  formDe,
  formInicial,
  notaBase,
  type FormFiniquito,
} from './finiquito-formulario.presenter';

const form = (datos: Partial<FormFiniquito> = {}): FormFiniquito => ({
  ...formInicial(10),
  causal: 18,
  termino: '2026-12-18',
  fechaPago: '2026-12-31',
  avisado: false,
  aporte: 800_000,
  ...datos,
});

describe('calcular', () => {
  it('arma el total esperado y los datos que se envían', () => {
    const calculo = calcular(trabajadorFicticio(), form(), contextoFicticio())!;
    expect(calculo.resultado.total).toBe(10_403_499);
    expect(calculo.bloqueado).toBe(false);
    expect(calculo.datos).toMatchObject({
      baseIndemnizacion: 1_323_354,
      baseManual: false,
      aporteCesantia: 800_000,
      avisoAnticipado: false,
      idLiquidacion: null,
    });
  });

  it('la base escrita manda y el líquido solo va si se marca', () => {
    const contexto = contextoFicticio({
      liquidacionMes: { id: 5, liquido: 100, periodo: '2026-12' },
    });
    const sin = calcular(trabajadorFicticio(), form({ base: 900_000 }), contexto)!;
    expect(sin.datos).toMatchObject({ baseIndemnizacion: 900_000, baseManual: true });
    expect(sin.datos.idLiquidacion).toBeNull();
    const con = calcular(trabajadorFicticio(), form({ incluirLiquido: true }), contexto)!;
    expect(con.datos.idLiquidacion).toBe(5);
    expect(con.resultado.haberes.map((l) => l.clave)).toContain('liquido-mes');
  });

  it('la remuneración de vacaciones escrita manda y se marca como manual', () => {
    const calculo = calcular(
      trabajadorFicticio(),
      form({ remuneracion: 900_000 }),
      contextoFicticio(),
    )!;
    expect(calculo.datos).toMatchObject({
      remuneracionVacaciones: 900_000,
      remuneracionVacacionesManual: true,
    });
  });

  it('con renuncia no manda aporte ni aviso', () => {
    const calculo = calcular(trabajadorFicticio(), form({ causal: 4 }), contextoFicticio())!;
    expect(calculo.datos).toMatchObject({ aporteCesantia: 0, avisoAnticipado: false });
  });

  it('no calcula con el contexto de otra fecha', () => {
    expect(
      calcular(trabajadorFicticio(), form({ termino: '2026-12-19' }), contextoFicticio()),
    ).toBeNull();
    expect(calcular(null, form(), contextoFicticio())).toBeNull();
  });

  it('con licencia vigente queda bloqueado', () => {
    const contexto = contextoFicticio({ conLicencia: true });
    expect(calcular(trabajadorFicticio(), form(), contexto)!.bloqueado).toBe(true);
  });
});

describe('erroresFormulario', () => {
  const hoy = '2026-12-25';

  it('pide lo que falta', () => {
    expect(Object.keys(erroresFormulario(formInicial(), null, hoy))).toEqual([
      'idContrato',
      'causal',
      'termino',
      'fechaPago',
    ]);
    expect(
      erroresFormulario(form({ avisado: null }), trabajadorFicticio(), hoy).avisado,
    ).toBeDefined();
  });

  it('revisa fechas, montos y la descripción del otro pago', () => {
    const errores = (datos: Partial<FormFiniquito>) =>
      erroresFormulario(form(datos), trabajadorFicticio(), hoy);
    expect(errores({})).toEqual({});
    expect(errores({ termino: '2019-01-01' }).termino).toContain('ingreso');
    expect(errores({ termino: '2028-01-01' }).termino).toContain('un año');
    expect(errores({ fechaPago: '2026-12-01' }).fechaPago).toBeDefined();
    expect(errores({ prestamos: -1 }).montos).toBeDefined();
    expect(errores({ otro: 100 }).glosa).toBeDefined();
  });
});

describe('ayudas del formulario', () => {
  it('propone pagar en el plazo legal, o hoy si ya pasó', () => {
    expect(fechaPagoSugerida('2026-12-18', '2026-12-20')).toBe('2026-12-31');
    expect(fechaPagoSugerida('2026-11-02', '2026-12-20')).toBe('2026-12-20');
    expect(fechaPagoSugerida('', '2026-12-20')).toBe('');
  });

  it('al editar solo repite la base si la escribió la persona', () => {
    expect(formDe(finiquitoFicticio()).base).toBeNull();
    expect(formDe(finiquitoFicticio({ baseManual: true })).base).toBe(1_000_000);
  });

  it('dice de dónde sale la base', () => {
    expect(notaBase(contextoFicticio())).toContain('noviembre 2026');
    expect(notaBase(contextoFicticio({ base: null }))).toContain('escríbala');
    expect(notaBase(contextoFicticio({ horasExtraHabituales: true }))).toContain('horas extra');
  });
});
