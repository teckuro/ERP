import { empresaFicticia } from '../testing/empresas.fixtures';
import {
  digitoVerificadorRut,
  faltantesEmpresa,
  mapDetalleToFormPayload,
  validarEmpresaForm,
} from './empresa-form.rules';
import { comunaOficial, regionDeComuna } from './empresa-ubicacion.rules';

const base = () =>
  mapDetalleToFormPayload(empresaFicticia({ aplicaMutual: false, idOrganismoMutual: null }));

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

  it('lista lo que falta en la ficha', () => {
    expect(faltantesEmpresa(empresaFicticia())).toEqual([]);
    expect(
      faltantesEmpresa(
        empresaFicticia({
          comuna: 'Gotham',
          tasaAdicionalDiferenciada: null,
          direccionLinea1: ' ',
          giro: null,
          representanteLegalNombre: ' ',
          representanteLegalRut: null,
        }),
      ),
    ).toEqual(['comuna', 'tasa', 'direccion', 'giro', 'representante', 'rutRepresentante']);
  });

  // Ley 16.744: el seguro es obligatorio; sin mutual, lo administra el ISL.
  it('una empresa sin mutual está incompleta, y la tasa 0 es válida', () => {
    expect(faltantesEmpresa(empresaFicticia({ aplicaMutual: false }))).toEqual(['mutual', 'tasa']);
    expect(faltantesEmpresa(empresaFicticia({ tasaAdicionalDiferenciada: 0 }))).toEqual([]);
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
