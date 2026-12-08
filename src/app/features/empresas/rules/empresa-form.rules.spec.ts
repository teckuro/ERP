import {
  crearEmpresaFormVacio,
  digitoVerificadorRut,
  pendientesEmpresa,
  validarEmpresaForm,
} from './empresa-form.rules';
import { comunaOficial, regionDeComuna } from './empresa-ubicacion.rules';

const base = () => ({ ...crearEmpresaFormVacio(), razonSocial: 'Empresa Prueba', rut: '12345678', dv: '5' });

describe('empresa-form.rules', () => {
  it('exige razón social y RUT con formato válido', () => {
    const result = validarEmpresaForm({ ...base(), razonSocial: '' }, '12345678-5');
    expect(result.valido).toBe(false);
    expect(result.errores).toContain('Indique la razón social.');
    expect(validarEmpresaForm(base(), 'abc').erroresCampo.rutCompleto).toBeTruthy();
  });

  it('exige organismo mutual cuando aplica mutual', () => {
    const result = validarEmpresaForm({ ...base(), aplicaMutual: true, idOrganismoMutual: null }, '12.345.678-5');
    expect(result.valido).toBe(false);
    expect(result.errores).toContain('Seleccione el organismo mutual.');
  });

  it('acepta empresa sin mutual', () => {
    expect(validarEmpresaForm(base(), '12.345.678-5').valido).toBe(true);
  });

  it('revisa el dígito verificador del RUT del representante', () => {
    expect(digitoVerificadorRut('12345678')).toBe('5');
    expect(validarEmpresaForm(base(), '12.345.678-5', '12.345.678-9').erroresCampo.rutRepresentante).toBeTruthy();
    expect(validarEmpresaForm(base(), '12.345.678-5', '12345678-5').valido).toBe(true);
  });

  it('revisa los correos', () => {
    const result = validarEmpresaForm({ ...base(), emailContacto: 'rrhh@empresa' }, '12.345.678-5');
    expect(result.erroresCampo.emailContacto).toBeTruthy();
  });

  it('rechaza una comuna que el Libro de Remuneraciones no reconoce', () => {
    expect(validarEmpresaForm({ ...base(), comuna: 'Gotham' }, '12.345.678-5').erroresCampo.comuna).toBeTruthy();
    expect(validarEmpresaForm({ ...base(), comuna: 'valparaiso' }, '12.345.678-5').valido).toBe(true);
  });

  it('lista lo que falta para declarar', () => {
    expect(pendientesEmpresa({ comuna: null, aplicaMutual: true, idOrganismoMutual: null })).toHaveLength(2);
    expect(pendientesEmpresa({ comuna: 'Ñuñoa', aplicaMutual: false, idOrganismoMutual: null })).toEqual([]);
  });
});

describe('empresa-ubicacion.rules', () => {
  it('deduce la región y el nombre oficial desde la comuna', () => {
    expect(regionDeComuna('Valparaíso')).toBe('Valparaíso');
    expect(regionDeComuna('chillan')).toBe('Ñuble');
    expect(regionDeComuna('Santiago')).toBe('Metropolitana de Santiago');
    expect(comunaOficial('nunoa')).toBe('Ñuñoa');
    expect(regionDeComuna('Gotham')).toBeNull();
  });
});
