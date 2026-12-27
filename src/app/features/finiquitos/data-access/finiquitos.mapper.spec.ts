import { describe, expect, it } from 'vitest';

import {
  mapDatosToRpc,
  mapFiniquito,
  mapTrabajador,
  type ContratoRow,
  type FiniquitoRow,
} from './finiquitos.mapper';

const contrato: ContratoRow = {
  id_contrato: 10,
  id_persona: 7,
  id_sucursal: null,
  fecha_inicio: '2020-03-10',
  fecha_termino: null,
  causal_termino_lre: null,
  codigo_tipo_contrato: 'INDEFINIDO',
  casa_particular_modalidad: null,
  casa_particular_labores: '  ',
  casa_particular_domicilio_especifico: null,
  casa_particular_asistencia_cuidado: false,
  persona: {
    rut: '11111111',
    dv: '1',
    nombres: 'Ana',
    apellido_paterno: 'Prueba',
    apellido_materno: null,
  },
};

describe('mapper de finiquitos', () => {
  it('arma el trabajador y reconoce casa particular como la base', () => {
    const persona = mapTrabajador(contrato, 'Bodega');
    expect(persona.nombre).toBe('Ana Prueba');
    expect(persona.casaParticular).toBe(false);
    expect(
      mapTrabajador({ ...contrato, casa_particular_labores: 'Cocina' }, '').casaParticular,
    ).toBe(true);
  });

  it('lee las líneas guardadas y tolera un JSON mal formado', () => {
    const fila = {
      uf: null,
      remuneracion_vacaciones: null,
      base_indemnizacion: null,
      total: 100,
      lineas: {
        haberes: [{ clave: 'vacaciones', titulo: 'Vacaciones', monto: '100', detalle: 'x' }, 3],
      },
    } as unknown as FiniquitoRow;
    const finiquito = mapFiniquito(fila, mapTrabajador(contrato, ''));
    expect(finiquito.haberes).toEqual([
      { clave: 'vacaciones', titulo: 'Vacaciones', monto: 100, detalle: 'x' },
    ]);
    expect(finiquito.descuentos).toEqual([]);
    expect(finiquito.uf).toBeNull();
    expect(mapFiniquito({ ...fila, lineas: null }, finiquito.trabajador).haberes).toEqual([]);
  });

  it('envía los datos con los nombres de la base', () => {
    expect(
      mapDatosToRpc({
        causal: 18,
        termino: '2026-12-18',
        avisoAnticipado: true,
        fechaPagoPrevista: '2026-12-31',
        saldoVacaciones: -1,
        remuneracionVacaciones: null,
        remuneracionVacacionesManual: false,
        baseIndemnizacion: 900,
        baseManual: true,
        aporteCesantia: 0,
        prestamos: 0,
        otroPago: 0,
        otroPagoGlosa: '',
        idLiquidacion: null,
      }),
    ).toMatchObject({
      aviso_anticipado: true,
      fecha_pago_prevista: '2026-12-31',
      base_manual: true,
      otro_pago_glosa: null,
      id_liquidacion_trabajador: null,
    });
  });
});
