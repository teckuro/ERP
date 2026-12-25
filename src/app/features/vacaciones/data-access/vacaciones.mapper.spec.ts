import { describe, expect, it } from 'vitest';

import {
  mapDatos,
  mapDatosToRpc,
  mapPersona,
  mapRegistroToRpc,
  mapSolicitud,
  sumarDiasEfectivos,
  type SolicitudRow,
} from './vacaciones.mapper';

const SOLICITUD: SolicitudRow = {
  id_solicitud: 1,
  id_contrato: 10,
  desde: '2026-03-02',
  hasta: '2026-03-06',
  dias_habiles: 5,
  dias_anticipo: 0,
  acuerdo_anticipo: false,
  estado: 'aprobada',
  comentario: null,
  motivo: null,
  solicitada_el: '2026-02-01',
  comprobante_firmado_el: null,
};

describe('vacaciones.mapper', () => {
  it('sin datos anotados usa los valores legales por defecto', () => {
    expect(mapDatos(undefined)).toEqual({
      cuentaDesde: null,
      diasAnuales: 15,
      saldoInicialFecha: null,
      saldoInicialDias: null,
      mesesOtrosEmpleadores: 0,
      mesesMismaEmpresa: 0,
      acreditadoEl: null,
    });
  });

  it('arma la persona con RUT formateado y aviso cuando falta el área', () => {
    const persona = mapPersona(
      {
        id_contrato: 10,
        id_sucursal: null,
        fecha_inicio: '2024-01-02',
        fecha_termino: null,
        persona: {
          rut: '11111111',
          dv: '1',
          nombres: 'Ana',
          apellido_paterno: 'Prueba',
          apellido_materno: null,
        },
      },
      undefined,
      undefined,
    );
    expect(persona).toMatchObject({
      nombre: 'Ana Prueba',
      rut: '11.111.111-1',
      area: 'Sin centro de costo',
    });
  });

  it('usa los días efectivos, incluido cero, y si no hay dato los fijados', () => {
    expect(mapSolicitud(SOLICITUD, 0).diasEfectivos).toBe(0);
    expect(mapSolicitud(SOLICITUD).diasEfectivos).toBe(5);
    expect(mapSolicitud(SOLICITUD).comentario).toBe('');
  });

  it('suma los días de una solicitud que cruza dos meses', () => {
    const fila = { id_contrato: 10, id_solicitud: 1, suspendidos: 0 };
    expect(
      sumarDiasEfectivos([
        { ...fila, mes: '2026-03', dias: 3 },
        { ...fila, mes: '2026-04', dias: 2 },
      ]).get(1),
    ).toBe(5);
  });

  it('no envía el comentario vacío y manda nulos en los datos que se dejan vacíos', () => {
    expect(
      mapRegistroToRpc({
        idsContrato: [10],
        desde: '2026-03-02',
        hasta: '2026-03-06',
        comentario: '  ',
        aprobar: false,
        cierreColectivo: false,
        anticipos: {},
        acuerdoAnticipo: false,
      }).p_comentario,
    ).toBeUndefined();
    expect(mapDatosToRpc({ idContrato: 10, ...mapDatos(undefined) })).toMatchObject({
      p_id_contrato: 10,
      p_cuenta_desde: null,
      p_saldo_inicial_dias: null,
    });
  });
});
