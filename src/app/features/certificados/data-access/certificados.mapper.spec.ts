import { describe, expect, it } from 'vitest';

import { mapContenido, mapTrabajadorCertificable } from './certificados.mapper';

const fila = (datos: object = {}) => ({
  id_contrato: 1,
  id_persona: 2,
  fecha_inicio: '2022-03-01',
  fecha_termino: null,
  estado: null,
  persona: {
    rut: '11111111',
    dv: '1',
    nombres: 'Ana',
    apellido_paterno: 'Prueba',
    apellido_materno: null,
  },
  ...datos,
});

describe('certificados.mapper', () => {
  it('lee la copia fija y deja en nulo lo que no viene', () => {
    const contenido = mapContenido({
      empresa: { razonSocial: 'Empresa de Prueba SpA', rut: '76000000', dv: '0', ciudad: null },
      trabajador: { nombre: 'Ana Prueba', rut: '11111111', dv: '1' },
      contrato: { inicio: '2022-03-01', cargo: null },
    });
    expect(contenido.empresa).toEqual({
      razonSocial: 'Empresa de Prueba SpA',
      rut: '76.000.000-0',
      ciudad: null,
      representante: null,
    });
    expect(contenido.contrato.cargo).toBeNull();
    expect(contenido.renta).toEqual([]);
    expect(contenido.vacaciones).toBeNull();
  });

  it('rechaza un contenido incompleto', () => {
    expect(() => mapContenido(null)).toThrow('incompleto');
    expect(() => mapContenido({ empresa: {} })).toThrow('incompleto');
  });

  it('marca terminado por estado o por fecha pasada', () => {
    const hoy = '2026-12-22';
    expect(mapTrabajadorCertificable(fila(), hoy)).toMatchObject({
      nombre: 'Ana Prueba',
      terminado: false,
    });
    expect(mapTrabajadorCertificable(fila({ fecha_termino: hoy }), hoy).terminado).toBe(false);
    expect(mapTrabajadorCertificable(fila({ fecha_termino: '2026-12-21' }), hoy).terminado).toBe(
      true,
    );
    expect(mapTrabajadorCertificable(fila({ estado: 'TERMINADO' }), hoy).terminado).toBe(true);
  });
});
