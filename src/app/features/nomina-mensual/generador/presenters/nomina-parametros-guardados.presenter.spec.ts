import { describe, expect, it } from 'vitest';

import type { EventoTrazabilidadNomina } from '../models/nomina-trazabilidad.models';
import {
  agruparParametrosGuardados,
  parametrosGuardadosEnEventos,
} from './nomina-parametros-guardados.presenter';

const valor = (o: Record<string, unknown> = {}) => ({
  grupo: 'uf_utm',
  clave: 'uf',
  valor: '39842.16',
  vigencia: '2026-12',
  origen: 'oficial',
  ...o,
});
const evento = (valores: unknown): EventoTrazabilidadNomina =>
  ({
    paso: 'parameters',
    tipoEvento: 'PARAMETROS_CONGELADOS',
    metadataPublica: { valoresParametrosBase: valores },
  }) as unknown as EventoTrazabilidadNomina;

describe('agruparParametrosGuardados', () => {
  it('junta por grupo y nombra cada valor en palabras', () => {
    const grupos = agruparParametrosGuardados([
      valor(),
      valor({ clave: 'utm', valor: '69889' }),
      valor({
        grupo: 'ccaf_mutual',
        clave: 'ccaf',
        valor: 'true',
        vigencia: null,
        origen: 'manual',
      }),
    ]);
    expect(grupos.map((g) => [g.titulo, g.filas.map((f) => f.nombre)])).toEqual([
      ['Datos oficiales', ['UF', 'UTM']],
      ['CCAF / Mutual', ['Caja de compensación']],
    ]);
    expect(grupos[0].filas[0].fuente).toBe('Dato oficial, 2026-12');
    expect(grupos[1].filas[0]).toMatchObject({ valor: 'Sí', fuente: 'Ingreso manual' });
  });

  it('una clave desconocida se lee sin guiones', () => {
    const [grupo] = agruparParametrosGuardados([valor({ clave: 'otro_dato', valor: ' ' })]);
    expect(grupo.filas[0]).toMatchObject({ nombre: 'Otro dato', valor: 'Sin valor' });
  });
});

describe('parametrosGuardadosEnEventos', () => {
  it('lee los valores del evento de Parámetros', () => {
    expect(parametrosGuardadosEnEventos([evento([valor(), null, 'sis'])])).toHaveLength(2);
  });

  it('sin evento o sin valores entrega una lista vacía', () => {
    expect(parametrosGuardadosEnEventos([])).toEqual([]);
    expect(parametrosGuardadosEnEventos([evento('no es lista')])).toEqual([]);
  });
});
