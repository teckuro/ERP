import { describe, expect, it } from 'vitest';

import type { AfcParametro } from '../../parametros-generales/models/parametro-general.model';
import {
  aniosCumplidos,
  buscarParametroAfc,
  resolverAfcTrabajador,
} from './proceso-mensual-afc.rules';

function afc(over: Partial<AfcParametro> = {}): AfcParametro {
  return {
    idAfcParametro: 1,
    codigoTipoContrato: 'INDEFINIDO',
    aplicaSeguro: true,
    aplicaTrabajador: true,
    tasaTrabajador: 0.6,
    tasaEmpleador: 2.4,
    periodo: null,
    vigenciaInicio: '2024-01-01',
    vigenciaFin: null,
    observacion: null,
    ...over,
  };
}

const catalogo = [
  afc(),
  afc({
    idAfcParametro: 2,
    codigoTipoContrato: 'PLAZO_FIJO',
    aplicaTrabajador: false,
    tasaTrabajador: 0,
    tasaEmpleador: 3,
  }),
  afc({
    idAfcParametro: 3,
    codigoTipoContrato: 'CASA_PARTICULAR',
    aplicaTrabajador: false,
    tasaTrabajador: 0,
    tasaEmpleador: 3,
  }),
];

describe('resolverAfcTrabajador (Ley 19.728)', () => {
  const base = { catalogo, periodo: '2026-07', tipoContrato: 'INDEFINIDO' };

  it('indefinido: 0,6 % trabajador y 2,4 % empleador (art. 5)', () => {
    expect(resolverAfcTrabajador(base)).toMatchObject({
      estado: 'aplica',
      tasaTrabajador: 0.6,
      tasaEmpleador: 2.4,
      onceAniosOMas: false,
    });
  });

  it('plazo fijo y casa particular (Ley 21.269): solo empleador 3 %', () => {
    for (const tipoContrato of ['PLAZO_FIJO', 'CASA_PARTICULAR']) {
      expect(resolverAfcTrabajador({ ...base, tipoContrato })).toMatchObject({
        estado: 'aplica',
        tasaTrabajador: 0,
        tasaEmpleador: 3,
      });
    }
  });

  it('aplica_trabajador = false anula la tasa del trabajador aunque venga cargada', () => {
    const r = resolverAfcTrabajador({ ...base, catalogo: [afc({ aplicaTrabajador: false })] });
    expect(r).toMatchObject({ estado: 'aplica', tasaTrabajador: 0, tasaEmpleador: 2.4 });
  });

  it('aplica_seguro = false: no aplica', () => {
    const r = resolverAfcTrabajador({ ...base, catalogo: [afc({ aplicaSeguro: false })] });
    expect(r).toMatchObject({ estado: 'no_aplica', motivo: 'CONTRATO_SIN_SEGURO' });
  });

  it('sin tipo de contrato o sin tasa para el tipo: falta parámetro', () => {
    expect(resolverAfcTrabajador({ ...base, tipoContrato: null })).toEqual({
      estado: 'falta_parametro',
    });
    expect(resolverAfcTrabajador({ ...base, catalogo: [] })).toEqual({ estado: 'falta_parametro' });
  });

  describe('menores de 18 (art. 2)', () => {
    it('no aplica si no ha cumplido 18 al último día del período', () => {
      const r = resolverAfcTrabajador({ ...base, fechaNacimiento: '2008-08-01' });
      expect(r).toMatchObject({ estado: 'no_aplica', motivo: 'MENOR_18' });
    });

    it('aplica desde el mes en que cumple 18', () => {
      const r = resolverAfcTrabajador({ ...base, fechaNacimiento: '2008-07-31' });
      expect(r.estado).toBe('aplica');
    });
  });

  describe('pensionados (art. 2)', () => {
    it('pensionado: no aplica', () => {
      expect(resolverAfcTrabajador({ ...base, pensionado: true })).toMatchObject({
        estado: 'no_aplica',
        motivo: 'PENSIONADO',
      });
    });

    it('pensionado por invalidez parcial: aplica', () => {
      const r = resolverAfcTrabajador({
        ...base,
        pensionado: true,
        pensionadoInvalidezParcial: true,
      });
      expect(r.estado).toBe('aplica');
    });
  });

  describe('11 años o más en la relación laboral (art. 5)', () => {
    it('indefinido con 11 años al cierre del período: trabajador 0 y empleador 0,8 %', () => {
      const r = resolverAfcTrabajador({
        ...base,
        fechaIngreso: '2015-07-31',
        tasaEmpleadorOnceAniosMas: 0.8,
      });
      expect(r).toMatchObject({
        estado: 'aplica',
        tasaTrabajador: 0,
        tasaEmpleador: 0.8,
        onceAniosOMas: true,
      });
    });

    it('un día antes de cumplir 11 años sigue con la tasa normal', () => {
      const r = resolverAfcTrabajador({
        ...base,
        fechaIngreso: '2015-08-01',
        tasaEmpleadorOnceAniosMas: 0.8,
      });
      expect(r).toMatchObject({ tasaTrabajador: 0.6, onceAniosOMas: false });
    });

    it('los años antes del 01-10-2002 no cuentan', () => {
      const r = resolverAfcTrabajador({
        ...base,
        periodo: '2013-08',
        fechaIngreso: '1995-03-01',
        tasaEmpleadorOnceAniosMas: 0.8,
      });
      expect(r).toMatchObject({ onceAniosOMas: false, tasaTrabajador: 0.6 });
    });

    it('sin el parámetro del 0,8 % conserva la tasa empleador del contrato', () => {
      const r = resolverAfcTrabajador({ ...base, fechaIngreso: '2010-01-01' });
      expect(r).toMatchObject({ tasaTrabajador: 0, tasaEmpleador: 2.4, onceAniosOMas: true });
    });

    it('a plazo fijo no corre el tope de 11 años', () => {
      const r = resolverAfcTrabajador({
        ...base,
        tipoContrato: 'PLAZO_FIJO',
        fechaIngreso: '2010-01-01',
      });
      expect(r).toMatchObject({ tasaEmpleador: 3, onceAniosOMas: false });
    });
  });
});

describe('aniosCumplidos', () => {
  it('cuenta años completos, con bisiestos y fin de mes', () => {
    expect(aniosCumplidos('2000-02-29', '2018-02-28')).toBe(17);
    expect(aniosCumplidos('2000-02-29', '2018-03-01')).toBe(18);
    expect(aniosCumplidos('2015-07-31', '2026-07-31')).toBe(11);
  });

  it('fecha mal formada: 0', () => {
    expect(aniosCumplidos('sin-fecha', '2026-07-31')).toBe(0);
  });
});

describe('buscarParametroAfc', () => {
  it('compara sin importar mayúsculas ni espacios', () => {
    expect(buscarParametroAfc(catalogo, ' plazo_fijo ')?.idAfcParametro).toBe(2);
    expect(buscarParametroAfc(catalogo, null)).toBeNull();
  });
});
