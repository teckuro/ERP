import { describe, expect, it } from 'vitest';

import { SIN_CAJA, type DatosEmpresaMes } from '../models/parametros-vista.model';
import { clienteConfig, crearVista, parametroOficial } from '../testing/parametros.fixtures';
import {
  armarConfirmacion,
  cambiosEnEmpresa,
  datosEmpresaIniciales,
  leerTasa,
  datosHeredables,
  validarDatosEmpresa,
} from './datos-empresa.rules';
import { OBSERVACION_SIN_CAJA } from './parametros-completitud.rules';

const DATOS: DatosEmpresaMes = {
  caja: 1,
  idMutual: 1,
  tasaAdicional: 1.02,
  ausencias: 'BASE_30',
  gratificacion: true,
};

describe('datos-empresa.rules', () => {
  it('lee la tasa con coma o punto y rechaza lo que no es un porcentaje', () => {
    expect(leerTasa(' 1,02 ')).toBe(1.02);
    expect(leerTasa('1.02 %')).toBe(1.02);
    expect(leerTasa('0')).toBe(0);
    for (const texto of ['', '-1', '1,234', 'uno', '1,']) expect(leerTasa(texto)).toBeNull();
  });

  it('la tasa adicional es 0 o va de 0,34 a 6,80 (D.S. 67)', () => {
    const error = (tasa: string) => validarDatosEmpresa({ caja: 1, idMutual: 1, tasa }).tasa;
    for (const tasa of ['0', '0,34', '6,8']) expect(error(tasa)).toBeUndefined();
    // Menos de 0,3 el cálculo lo leería como fracción: 0,1 se volvería 10 %.
    for (const tasa of ['0,1', '0,33', '6,81', 'x']) expect(error(tasa)).toBeTruthy();
  });

  it('pide elegir caja y mutual, y acepta no tener caja', () => {
    expect(validarDatosEmpresa({ caja: null, idMutual: null, tasa: '0' })).toEqual({
      caja: expect.any(String),
      mutual: expect.any(String),
    });
    expect(validarDatosEmpresa({ caja: SIN_CAJA, idMutual: 1, tasa: '0' })).toEqual({});
  });

  it('parte con lo último que confirmó la empresa y con la tasa que usa el cálculo', () => {
    expect(datosEmpresaIniciales(crearVista())).toEqual(DATOS);
  });

  it('lo confirmado en el mes manda sobre lo anterior', () => {
    const vista = crearVista();
    vista.actual.config = clienteConfig({
      idCcafEntidad: null,
      observacionReconciliacion: OBSERVACION_SIN_CAJA,
      gratificacion: false,
    });
    expect(datosEmpresaIniciales(vista)).toMatchObject({ caja: SIN_CAJA, gratificacion: false });
  });

  it('sin historia ni empresa no inventa la caja ni la mutual', () => {
    expect(datosEmpresaIniciales(crearVista({ ultimaConfig: null, empresa: null }))).toEqual({
      caja: null,
      idMutual: null,
      tasaAdicional: 0,
      ausencias: 'BASE_30',
      gratificacion: true,
    });
  });

  it('solo guarda en la empresa si algo cambió', () => {
    const { empresa } = crearVista();
    expect(cambiosEnEmpresa(empresa, DATOS)).toBeNull();
    expect(cambiosEnEmpresa(null, DATOS)).toBeNull();
    expect(cambiosEnEmpresa(empresa, { ...DATOS, tasaAdicional: 0 })).toEqual({
      idMutual: 1,
      tasaAdicional: 0,
      ausencias: 'BASE_30',
    });
    expect(cambiosEnEmpresa({ ...empresa!, aplicaMutual: false }, DATOS)).not.toBeNull();
  });

  it('confirma con los valores oficiales y lo elegido', () => {
    const ahora = new Date('2026-05-04T12:00:00Z');
    const guardado = armarConfirmacion(
      parametroOficial({ uf: 38123 }),
      { ...DATOS, caja: SIN_CAJA, ausencias: 'DIAS_MES', gratificacion: false },
      ahora,
    );
    expect(guardado).toMatchObject({
      periodo: '2026-05',
      uf: 38123,
      idCcafEntidad: null,
      observacionReconciliacion: OBSERVACION_SIN_CAJA,
      descuentosBasePorDia: true,
      gratificacion: false,
      estadoReconciliacionOficial: 'actualizado_con_oficiales',
      fechaReconciliacionOficial: ahora.toISOString(),
    });
    expect(armarConfirmacion(parametroOficial(), DATOS, ahora)).toMatchObject({
      idCcafEntidad: 1,
      observacionReconciliacion: null,
    });
  });
});

describe('datosHeredables', () => {
  it('toma lo último que confirmó la empresa', () => {
    expect(datosHeredables(crearVista(), true)).toEqual({
      periodo: '2026-04',
      datos: {
        caja: 1,
        idMutual: 1,
        tasaAdicional: 1.02,
        ausencias: 'BASE_30',
        gratificacion: true,
      },
    });
  });

  it('no aplica si el mes está confirmado, sin datos oficiales o sin un mes previo', () => {
    const confirmado = crearVista();
    confirmado.actual.config = clienteConfig();
    const sinOficial = crearVista();
    sinOficial.actual.oficial = null;
    for (const vista of [confirmado, sinOficial, crearVista({ ultimaConfig: null })]) {
      expect(datosHeredables(vista, true)).toBeNull();
    }
  });

  it('no aplica si al mes previo le faltaba la caja', () => {
    const ultimaConfig = clienteConfig({ periodo: '2026-04', idCcafEntidad: null });
    expect(datosHeredables(crearVista({ ultimaConfig }), true)).toBeNull();
  });

  it('sin permiso de Empresas no hereda una mutual que la empresa todavía no tiene', () => {
    const base = crearVista();
    const vista = crearVista({ empresa: { ...base.empresa!, idOrganismoMutual: null } });
    expect(datosHeredables(vista, false)).toBeNull();
    expect(datosHeredables(vista, true)).not.toBeNull();
  });
});
