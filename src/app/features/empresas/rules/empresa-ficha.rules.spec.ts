import { describe, expect, it } from 'vitest';

import { empresaFicticia } from '../testing/empresas.fixtures';
import {
  datosDesdeFormulario,
  faltantesDe,
  formularioDesdeEmpresa,
  pestanaConError,
  pestanaPendiente,
  validarFicha,
} from './empresa-ficha.rules';

const RUT = '76.000.000-0';
const ficha = (cambios = {}) => formularioDesdeEmpresa(empresaFicticia(cambios));

describe('empresa-ficha.rules', () => {
  it('lleva la ficha al formulario y de vuelta sin cambiar nada', () => {
    const formulario = ficha();
    expect(formulario).toMatchObject({ rutRepresentante: '11.111.111-1', tasa: '1,02' });
    const { idEmpresa: _id, ...esperado } = empresaFicticia();
    expect(datosDesdeFormulario(formulario)).toEqual(esperado);
  });

  it('elegir la mutual deja a la empresa cotizando el seguro, y la comuna define la región', () => {
    const formulario = { ...ficha({ aplicaMutual: false, idOrganismoMutual: null }) };
    expect(datosDesdeFormulario(formulario).aplicaMutual).toBe(false);
    expect(
      datosDesdeFormulario({ ...formulario, idOrganismoMutual: 2, tasa: '0', comuna: 'Chillán' }),
    ).toMatchObject({ aplicaMutual: true, tasaAdicionalDiferenciada: 0, region: 'Ñuble' });
  });

  it('dice en qué pestaña se completa lo que falta', () => {
    expect(pestanaPendiente(['tasa', 'representante'])).toBe('contacto');
    expect(pestanaPendiente(['direccion', 'representante'])).toBe('datos');
    expect(pestanaPendiente([])).toBeNull();
    expect(faltantesDe(['comuna', 'mutual', 'tasa'], 'mutual')).toEqual(['mutual', 'tasa']);
  });

  it('acepta una ficha completa en las tres pestañas', () => {
    for (const pestana of ['datos', 'contacto', 'mutual'] as const) {
      expect(validarFicha(ficha(), RUT, pestana)).toEqual({});
    }
  });

  it('exige lo obligatorio solo en la pestaña que se guarda', () => {
    const vacia = ficha({
      comuna: null,
      giro: null,
      emailContacto: null,
      representanteLegalRut: null,
      aplicaMutual: false,
      idOrganismoMutual: null,
      tasaAdicionalDiferenciada: null,
    });
    expect(Object.keys(validarFicha(vacia, RUT, 'datos')).sort()).toEqual(['comuna', 'giro']);
    expect(Object.keys(validarFicha(vacia, RUT, 'contacto')).sort()).toEqual([
      'emailContacto',
      'rutRepresentante',
    ]);
    expect(Object.keys(validarFicha(vacia, RUT, 'mutual')).sort()).toEqual([
      'idOrganismoMutual',
      'tasa',
    ]);
  });

  it('lo mal escrito se avisa desde cualquier pestaña', () => {
    const errores = validarFicha(
      { ...ficha(), rutRepresentante: '11.111.111-2', tasa: '9' },
      RUT,
      'datos',
    );
    expect(errores.rutRepresentante).toBeTruthy();
    // D.S. 67: la cotización adicional es 0 o va de 0,34 a 6,80 %.
    expect(errores.tasa).toContain('0,34');
    expect(pestanaConError(errores, 'datos')).toBe('contacto');
    expect(pestanaConError(errores, 'mutual')).toBe('mutual');
    expect(pestanaConError({}, 'datos')).toBeNull();
  });
});
