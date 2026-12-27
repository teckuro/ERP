import { convertToParamMap } from '@angular/router';

import { enlaceCompletarFicha, leerContextoCompletarFicha } from './enlace-completar-ficha.rules';

const NOMINA = '3f2b8c1e-0000-4000-8000-0123456789ab';

describe('enlace «Completar ficha»', () => {
  it('ida y vuelta desde una nómina: abre la sección y vuelve al paso Cálculo', () => {
    const enlace = enlaceCompletarFicha(12, { tipo: 'nomina', nominaId: NOMINA }, 'prevision');
    expect(enlace.ruta).toEqual(['/empleados', '12']);
    expect(leerContextoCompletarFicha(convertToParamMap(enlace.queryParams))).toEqual({
      seccion: 'prevision',
      volver: {
        ruta: ['/remuneraciones/nominas', NOMINA],
        queryParams: { paso: 'calculation' },
      },
      etiquetaVolver: 'Volver a la nómina',
    });
  });

  it('desde el alta de una nómina vuelve a abrirla', () => {
    const { queryParams } = enlaceCompletarFicha(12, { tipo: 'nueva-nomina' });
    expect(leerContextoCompletarFicha(convertToParamMap(queryParams))).toEqual({
      seccion: null,
      volver: { ruta: ['/remuneraciones/nominas'], queryParams: { nueva: '1' } },
      etiquetaVolver: 'Volver a la nómina',
    });
  });

  it('desde una declaración vuelve a su pestaña y a su nómina', () => {
    const origen = { tipo: 'declaracion', nominaId: NOMINA, pestana: 'previred' } as const;
    const { queryParams } = enlaceCompletarFicha(12, origen, 'prevision');
    expect(leerContextoCompletarFicha(convertToParamMap(queryParams))).toEqual({
      seccion: 'prevision',
      volver: {
        ruta: ['/remuneraciones/declaraciones'],
        queryParams: { pestana: 'previred', nominaPeriodoId: NOMINA },
      },
      etiquetaVolver: 'Volver a Declaraciones',
    });
  });

  it.each([undefined, '', '//sitio.externo', '../administracion', `${NOMINA}/x`])(
    'ignora un origen que no es una nómina: %s',
    (desdeNomina) => {
      expect(leerContextoCompletarFicha(convertToParamMap({ desdeNomina }))).toBeNull();
    },
  );

  it('una sección desconocida deja que la ficha elija el primer pendiente', () => {
    const params = convertToParamMap({ desdeNomina: NOMINA, seccion: 'historial' });
    expect(leerContextoCompletarFicha(params)?.seccion).toBeNull();
  });
});
