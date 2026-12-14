import { mapGuardarPerfilToRpc, mapParametrosEjemplo } from './administracion.mapper';

const RESPUESTA = {
  periodos: [
    {
      periodo: '2026-11',
      uf: 41439.89,
      utm: 72440,
      uta: 869280,
      sueldo_minimo: 553553,
      tope_afp_uf: 90,
      tope_cesantia_uf: 135.2,
      salud_obligatoria: 7,
      afc_trabajador_indefinido: 0.6,
    },
  ],
  afp: { nombre: 'Uno', tasa_obligatoria: 10, comision: 0.46 },
};

describe('mapParametrosEjemplo', () => {
  it('toma el último período y suma la comisión a la tasa de la AFP', () => {
    expect(mapParametrosEjemplo(RESPUESTA)).toEqual({
      periodo: '2026-11',
      uf: 41439.89,
      utm: 72440,
      sueldoMinimo: 553553,
      topeAfpUf: 90,
      topeCesantiaUf: 135.2,
      saludPorcentaje: 7,
      afcTrabajadorPorcentaje: 0.6,
      afpNombre: 'Uno',
      afpPorcentaje: 10.46,
    });
  });

  it.each([
    ['respuesta nula', null],
    ['sin períodos', { ...RESPUESTA, periodos: [] }],
    ['sin AFP', { ...RESPUESTA, afp: null }],
    ['UTM nula', { ...RESPUESTA, periodos: [{ ...RESPUESTA.periodos[0], utm: null }] }],
    [
      'período mal formado',
      { ...RESPUESTA, periodos: [{ ...RESPUESTA.periodos[0], periodo: '11-2026' }] },
    ],
  ])('devuelve null con %s', (_caso, respuesta) => {
    expect(mapParametrosEjemplo(respuesta)).toBeNull();
  });
});

describe('mapGuardarPerfilToRpc', () => {
  it('distingue borrar la descripción de no enviarla', () => {
    expect(mapGuardarPerfilToRpc({ idPerfil: 1, descripcion: null })['p_descripcion']).toBe('');
    expect(mapGuardarPerfilToRpc({ idPerfil: 1 })['p_descripcion']).toBeNull();
  });
});
