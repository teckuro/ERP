import { TestBed } from '@angular/core/testing';

import {
  mismasRespuestas,
  normalizarRespuestasUso,
  PREGUNTAS_USO,
  TEMAS_USO,
} from './uso-empresa.rules';
import { UsoEmpresaStore } from './uso-empresa.store';

describe('uso de la empresa', () => {
  it('hay una pregunta por tema', () => {
    expect(PREGUNTAS_USO.map((p) => p.tema)).toEqual([...TEMAS_USO]);
  });

  it('descarta temas desconocidos y valores que no son sí o no', () => {
    expect(
      normalizarRespuestasUso({
        variables: false,
        honorarios: 'no',
        zona_extrema: null,
        otro: true,
      }),
    ).toEqual({ variables: false });
    for (const malo of [null, undefined, 'x', 3, [true]]) {
      expect(normalizarRespuestasUso(malo)).toEqual({});
    }
  });

  it('«No sé» y «No» no son la misma respuesta', () => {
    expect(mismasRespuestas({}, { variables: false })).toBe(false);
    expect(mismasRespuestas({ variables: false }, { variables: false })).toBe(true);
  });

  it('solo un «No» oculta, y nunca lo que ya está en uso', () => {
    const store = TestBed.inject(UsoEmpresaStore);
    expect(store.oculta('honorarios')).toBe(false);
    store.respuestas.set(null);
    expect(store.oculta('honorarios')).toBe(false);
    store.respuestas.set({ honorarios: false, variables: true });
    expect(store.oculta('honorarios')).toBe(true);
    expect(store.oculta('honorarios', true)).toBe(false);
    expect(store.oculta('variables')).toBe(false);
    expect(store.oculta('zona_extrema')).toBe(false);
  });
});
