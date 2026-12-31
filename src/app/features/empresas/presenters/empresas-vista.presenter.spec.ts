import { describe, expect, it } from 'vitest';

import { empresaFicticia, filaFicticia, MUTUALES_FICTICIAS } from '../testing/empresas.fixtures';
import {
  avisoEmpresas,
  paresEmpresa,
  presentarEmpresas,
  textoFaltantes,
} from './empresas-vista.presenter';

describe('empresas-vista.presenter', () => {
  it('escribe lo que falta en una frase', () => {
    expect(textoFaltantes([])).toBe('');
    expect(textoFaltantes(['comuna'])).toBe('Falta la comuna');
    expect(textoFaltantes(['comuna', 'mutual', 'tasa'])).toBe(
      'Falta la comuna, la mutual y la tasa de la mutual',
    );
  });

  it('presenta cada empresa, con sus trabajadores si se pudieron contar', () => {
    const [completa, incompleta] = presentarEmpresas(
      [filaFicticia(), filaFicticia({ idEmpresa: 8, mutual: null, faltan: ['mutual'] })],
      new Map([[7, 12]]),
    );
    expect(completa).toMatchObject({
      mutualNombre: 'ACHS',
      ausencias: 'Sobre 30 días',
      trabajadores: 12,
      completa: 'si',
      datosTexto: 'Completos',
    });
    expect(incompleta).toMatchObject({
      mutualNombre: '',
      trabajadores: null,
      completa: 'no',
      datosTexto: 'Falta la mutual',
    });
  });

  it('la ficha no lista lo que está vacío', () => {
    const empresa = empresaFicticia({ comuna: null, region: null });
    const nombres = paresEmpresa(empresa, MUTUALES_FICTICIAS, 'datos').map((par) => par.nombre);
    expect(nombres).toEqual(['Plan', 'Razón social', 'RUT', 'Giro', 'Dirección']);
    expect(paresEmpresa(empresa, MUTUALES_FICTICIAS, 'mutual')).toEqual([
      { nombre: 'Mutual', valor: 'ACHS' },
      { nombre: 'Tasa adicional', valor: '1,02 %' },
      { nombre: 'Días no trabajados', valor: 'Sobre 30 días' },
    ]);
  });

  it('distingue lo que frena declarar de lo demás', () => {
    const aviso = (faltan: Parameters<typeof textoFaltantes>[0][number][]) =>
      avisoEmpresas(presentarEmpresas([filaFicticia({ faltan })], new Map())).titulo;
    expect(aviso(['comuna'])).toBe('Faltan datos para declarar');
    expect(aviso(['representante'])).toBe('Faltan datos de la empresa');
    expect(aviso([])).toBe('Su empresa puede declarar');
  });
});
