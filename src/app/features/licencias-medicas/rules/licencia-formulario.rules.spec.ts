import { describe, expect, it } from 'vitest';

import type { FormularioLicencia } from '../models/licencia-vista.model';
import { licenciaFicticia } from '../testing/licencias.fixtures';
import {
  datosDesdeFormulario,
  formularioDesdeLicencia,
  licenciaQueSeCruza,
  validarLicencia,
  validarParaGuardar,
} from './licencia-formulario.rules';

const completo = (cambios: Partial<FormularioLicencia> = {}): FormularioLicencia => ({
  ...formularioDesdeLicencia(licenciaFicticia()),
  ...cambios,
});

describe('formulario de licencia', () => {
  it('ida y vuelta: conserva los datos y calcula los días desde las fechas', () => {
    const licencia = licenciaFicticia({ montoSubsidio: 0, dias: 99, observacion: 'Original' });
    const formulario = formularioDesdeLicencia(licencia);
    expect(formulario).toMatchObject({ subsidio: '0', nota: 'Original', desde: '2026-12-04' });
    expect(datosDesdeFormulario(formulario, licencia, 10)).toMatchObject({
      idLicencia: 1,
      idContrato: 10,
      dias: 12,
      montoSubsidio: 0,
    });
  });

  it('una nueva parte vacía, sin tipo elegido', () => {
    const vacio = formularioDesdeLicencia(null);
    expect(vacio).toMatchObject({ idPersona: null, tipo: '', folio: '', subsidio: '' });
    expect(datosDesdeFormulario(vacio, null, null)).toMatchObject({
      idLicencia: null,
      tipo: null,
      dias: null,
      montoSubsidio: null,
    });
  });

  it('para vincular pide todo lo que usa la nómina', () => {
    expect(validarLicencia(completo(), [], 1)).toEqual({});
    expect(Object.keys(validarLicencia(formularioDesdeLicencia(null), [], null)).sort()).toEqual([
      'desde',
      'folio',
      'hasta',
      'idPersona',
      'tipo',
    ]);
  });

  it('para guardar a medias basta la persona o el folio', () => {
    const vacio = formularioDesdeLicencia(null);
    expect(validarParaGuardar(vacio, [], null)).toHaveProperty('idPersona');
    expect(validarParaGuardar({ ...vacio, folio: '3-1' }, [], null)).toEqual({});
    expect(validarParaGuardar({ ...vacio, idPersona: 1 }, [], null)).toEqual({});
  });

  it('no acepta fechas al revés ni un reposo de más de un año', () => {
    expect(validarParaGuardar(completo({ hasta: '2026-12-03' }), [], 1).hasta).toContain('igual');
    expect(validarParaGuardar(completo({ hasta: '2026-12-04' }), [], 1)).toEqual({});
    expect(validarParaGuardar(completo({ hasta: '2028-12-04' }), [], 1).hasta).toContain(
      '12 meses',
    );
  });

  it('el folio no se repite, salvo que la otra esté rechazada', () => {
    const otra = licenciaFicticia({ idLicencia: 2, folio: ' 3-1000001 ' });
    expect(validarParaGuardar(completo(), [otra], 1).folio).toContain('Ya hay');
    expect(validarParaGuardar(completo(), [{ ...otra, estado: 'rechazada' }], 1)).toEqual({});
    expect(validarParaGuardar(completo(), [otra], 2)).toEqual({});
    expect(validarParaGuardar(completo({ folio: '1'.repeat(41) }), [], 1).folio).toContain('40');
  });

  it('detecta el cruce con otra de la misma persona que ya está en la nómina', () => {
    const otra = licenciaFicticia({ idLicencia: 2, estado: 'vinculada_nomina' });
    const desdeElUltimoDia = completo({ desde: '2026-12-15', hasta: '2026-12-20' });
    expect(licenciaQueSeCruza(desdeElUltimoDia, [otra], 1)).toBe(otra);
    expect(licenciaQueSeCruza({ ...desdeElUltimoDia, desde: '2026-12-16' }, [otra], 1)).toBeNull();
    expect(licenciaQueSeCruza(desdeElUltimoDia, [{ ...otra, idPersona: 9 }], 1)).toBeNull();
    expect(
      licenciaQueSeCruza(desdeElUltimoDia, [{ ...otra, estado: 'pendiente_revision' }], 1),
    ).toBeNull();
    expect(licenciaQueSeCruza({ ...desdeElUltimoDia, hasta: '' }, [otra], 1)).toBeNull();
  });
});
