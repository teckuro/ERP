import { describe, expect, it } from 'vitest';

import type { EstadoNomina } from '../models/nomina-periodo.models';
import { etapasPendientesCierre } from './nomina-cierre-etapas.rules';

describe('etapasPendientesCierre', () => {
  it.each<[EstadoNomina, string[]]>([
    ['calculada', ['validar', 'aprobar', 'liquidaciones', 'cerrar']],
    ['validada', ['aprobar', 'liquidaciones', 'cerrar']],
    ['aprobada', ['liquidaciones', 'cerrar']],
    ['liquidada', ['cerrar']],
    ['cerrada', []],
  ])('desde %s retoma en lo que falta', (estado, etapas) => {
    expect(etapasPendientesCierre(estado, 'cerrada')).toEqual(etapas);
  });

  it('sin permiso de cierre llega hasta las liquidaciones', () => {
    expect(etapasPendientesCierre('calculada', 'liquidada')).toEqual([
      'validar',
      'aprobar',
      'liquidaciones',
    ]);
    expect(etapasPendientesCierre('liquidada', 'liquidada')).toEqual([]);
  });

  it.each<EstadoNomina>(['borrador', 'dotacion_generada', 'en_revision', 'reabierta', 'anulada'])(
    'en %s no se puede completar',
    (estado) => expect(etapasPendientesCierre(estado, 'cerrada')).toBeNull(),
  );
});
