import { describe, expect, it } from 'vitest';

import { codigoFicticio, conceptoFicticio } from '../testing/conceptos.fixtures';
import {
  avisoClasificacion,
  avisoConceptos,
  ejemploConcepto,
  presentarConceptos,
} from './conceptos-vista.presenter';

const HOY = new Date(2026, 11, 24);
const SIN_CODIGO = { idCatalogoLre: null, codigoLre: null, nombreLre: null };
const uno = (cambios: Parameters<typeof conceptoFicticio>[0]) =>
  presentarConceptos([conceptoFicticio(cambios)], HOY)[0];

describe('conceptos-vista.presenter', () => {
  it.each([
    [{}, 'activo', 'Activo', false],
    [SIN_CODIGO, 'falta', 'Falta código', false],
    [{ vigente: false, ...SIN_CODIGO }, 'inactivo', 'Inactivo', true],
    [{ vigenciaFin: '2026-06-30' }, 'inactivo', 'Vencido', true],
    [{ vigenciaInicio: '2027-01-01' }, 'inactivo', 'Aún no empieza', false],
    [
      { vigenciaInicio: '2026-05-01', vigenciaFin: '2026-04-01' },
      'inactivo',
      'Fechas al revés',
      true,
    ],
    [{ ...SIN_CODIGO, estrategiaLre: 'NO_EXPORTABLE' }, 'activo', 'Activo', false],
  ] as const)('estado de %o', (cambios, estado, texto, sePuedeActivar) => {
    expect(uno(cambios)).toMatchObject({ estado, estadoTexto: texto, sePuedeActivar });
  });

  it('dice de dónde viene y cómo se registra', () => {
    expect(uno({})).toMatchObject({ origen: 'Empresa', registro: 'Se registra en Movimientos' });
    expect(uno({ esSistema: true, codigo: 'GRATIFICACION' })).toMatchObject({
      origen: 'Sistema',
      registro: 'Lo calcula el sistema',
    });
    // Las horas extra son del sistema, pero el monto se registra a mano.
    expect(uno({ esSistema: true, codigo: 'HORAS_EXTRAS' })).toMatchObject({
      origen: 'Sistema',
      registro: 'Se registra en Movimientos',
    });
    expect(uno({ tipo: 'APORTE_EMPLEADOR' }).registro).toBe('No se asigna a personas');
  });

  it('resume las marcas en una línea', () => {
    expect(uno({ proporcionalDias: true }).resumen).toBe('Imponible, tributable, según días');
    expect(uno({ imponible: false, tributable: false }).resumen).toBe('No imponible ni tributable');
  });

  it('el ejemplo cambia con las marcas', () => {
    const imponible = ejemploConcepto({ grupo: 'haber', imponible: true, tributable: true });
    expect(imponible.pares.map((par) => par.valor)).toEqual(['$50.000', '−$9.500', '$40.500']);
    expect(imponible.pares[2].nota).toContain('Antes del impuesto');
    const libre = ejemploConcepto({ grupo: 'haber', imponible: false, tributable: false });
    expect(libre.pares.map((par) => par.valor)).toEqual(['$50.000', 'No descuenta', '$50.000']);
    expect(libre.pares[2].nota).toBe('No paga impuesto');
    const descuento = ejemploConcepto({ grupo: 'descuento', imponible: false, tributable: false });
    expect(descuento.pares).toEqual([]);
    expect(descuento.texto).toContain('No cambia las cotizaciones ni el impuesto');
    const exterior = ejemploConcepto(
      { grupo: 'descuento', imponible: false, tributable: false },
      '3146',
    );
    expect(exterior.texto).toContain('también baja la base de su impuesto');
  });

  it('avisa si el código y las marcas no dicen lo mismo', () => {
    const marcas = { grupo: 'haber', imponible: true, tributable: true } as const;
    expect(avisoClasificacion(marcas, codigoFicticio(1, '2103'))).toBe('');
    expect(avisoClasificacion(marcas, codigoFicticio(2, '2301'))).toContain(
      'no imponible y no tributable',
    );
    expect(avisoClasificacion(marcas, null)).toBe('');
    expect(avisoClasificacion({ ...marcas, grupo: 'descuento' }, codigoFicticio(3, '3110'))).toBe(
      '',
    );
  });

  it('el aviso de la cabecera cuenta los que frenan el libro', () => {
    const conFalta = presentarConceptos(
      [conceptoFicticio(), conceptoFicticio({ idConcepto: 2, ...SIN_CODIGO })],
      HOY,
    );
    expect(avisoConceptos(conFalta)).toMatchObject({
      titulo: '1 concepto sin código',
      cantidad: 1,
    });
    expect(avisoConceptos([conFalta[0]])).toEqual({
      contexto: 'Todos con código del libro',
      titulo: '1 concepto activo',
    });
  });
});
