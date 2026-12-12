import { describe, expect, it } from 'vitest';

import { crearNominaResumen } from '../models/nomina-periodo.models';
import type { NominaCreatePreview } from '../models/nomina-creacion-preview.models';
import {
  buscarNominaCoincidenteBandeja,
  construirAvisoNominaExistente,
  construirEmptyCreacionPreview,
  construirHandoffCreacionPreview,
  etiquetaPeriodoLegible,
  inferirSiguientePasoPreview,
  nominasAnterioresAbiertas,
  textoAvisoMesesAbiertos,
} from './nomina-creacion-ui.rules';

function resumen(overrides: Parameters<typeof crearNominaResumen>[0] = {}) {
  return crearNominaResumen({
    id: 'nom-1',
    periodo: '2026-07',
    empresaId: '7',
    empresaNombre: 'Demo',
    tipo: 'mensual',
    estado: 'borrador',
    totalTrabajadores: 0,
    totalSegmentos: 0,
    totalHaberes: 0,
    totalDescuentos: 0,
    totalLiquido: 0,
    totalIncidenciasCriticas: 0,
    totalAdvertencias: 0,
    createdAt: '2026-07-01T00:00:00Z',
    updatedAt: '2026-07-01T00:00:00Z',
    ...overrides,
  });
}

function previewParcial(totales: NominaCreatePreview['totales']): Pick<NominaCreatePreview, 'totales'> {
  return { totales };
}

describe('nomina-creacion-ui.rules', () => {
  it('etiquetaPeriodoLegible formatea AAAA-MM en español', () => {
    expect(etiquetaPeriodoLegible('2026-07')).toBe('Julio 2026');
    expect(etiquetaPeriodoLegible('invalido')).toBe('invalido');
  });

  it('buscarNominaCoincidenteBandeja encuentra fila activa por período, empresa y tipo', () => {
    const filas = [
      resumen({ id: 'a', periodo: '2026-07', empresaId: '7', tipo: 'mensual' }),
      resumen({ id: 'b', periodo: '2026-08', empresaId: '7', tipo: 'mensual' }),
    ];
    expect(buscarNominaCoincidenteBandeja(filas, '2026-07', '7', 'mensual')?.id).toBe('a');
    expect(buscarNominaCoincidenteBandeja(filas, '2026-06', '7', 'mensual')).toBeNull();
  });

  it('buscarNominaCoincidenteBandeja excluye nóminas anuladas', () => {
    const filas = [resumen({ estado: 'anulada' })];
    expect(buscarNominaCoincidenteBandeja(filas, '2026-07', '7', 'mensual')).toBeNull();
  });

  it('construirAvisoNominaExistente usa copy RRHH e idempotencia', () => {
    const aviso = construirAvisoNominaExistente(resumen({ estado: 'dotacion_generada' }));
    expect(aviso.title).toContain('Ya hay');
    expect(aviso.estadoLabel).toBe('Dotación lista');
    expect(aviso.detail).toContain('reutilizará');
  });

  it('inferirSiguientePasoPreview elige dotación o parámetros según incluidos', () => {
    expect(inferirSiguientePasoPreview(previewParcial({ incluidos: 3, excluidos: 0, conflictos: 0 })))
      .toBe('dotacion');
    expect(inferirSiguientePasoPreview(previewParcial({ incluidos: 0, excluidos: 2, conflictos: 0 })))
      .toBe('parameters');
  });

  it('construirHandoffCreacionPreview resume trabajadores y paso del generador', () => {
    const handoff = construirHandoffCreacionPreview(
      previewParcial({ incluidos: 5, excluidos: 1, conflictos: 0 }),
    );
    expect(handoff.texto).toContain('5 trabajadores incluidos');
    expect(handoff.texto).toContain('Revisar dotación');
    expect(handoff.icono).toBe('users');
  });

  it('construirEmptyCreacionPreview devuelve acta por tab', () => {
    const incluidos = construirEmptyCreacionPreview('incluidos', { incluidos: 0, excluidos: 0, conflictos: 0 });
    expect(incluidos.icon).toBe('users');
    expect(incluidos.title).toContain('Sin trabajadores');

    const busqueda = construirEmptyCreacionPreview(
      'incluidos',
      { incluidos: 10, excluidos: 0, conflictos: 0 },
      { busquedaActiva: true },
    );
    expect(busqueda.title).toContain('búsqueda');
  });
});

describe('G6 · meses anteriores sin cerrar', () => {
  const lista = [
    resumen({ id: 'a', periodo: '2026-05', estado: 'liquidada' }),
    resumen({ id: 'b', periodo: '2026-06', estado: 'calculada' }),
    resumen({ id: 'c', periodo: '2026-04', estado: 'cerrada' }),
    resumen({ id: 'd', periodo: '2026-03', estado: 'anulada' }),
    resumen({ id: 'e', periodo: '2026-07', estado: 'borrador' }),
    resumen({ id: 'f', periodo: '2026-02', estado: 'borrador', empresaId: '9' }),
    resumen({ id: 'g', periodo: '2026-01', estado: 'borrador', tipo: 'extraordinaria' }),
  ];

  it('solo meses anteriores, mensuales, de la misma empresa y sin cerrar ni anular', () => {
    expect(nominasAnterioresAbiertas(lista, '2026-07', '7').map((r) => r.id)).toEqual(['a', 'b']);
  });

  it('período inválido o sin pendientes: no hay aviso', () => {
    expect(nominasAnterioresAbiertas(lista, '2026-13', '7')).toEqual([]);
    expect(textoAvisoMesesAbiertos(nominasAnterioresAbiertas(lista, '2026-05', '7'))).toBeNull();
  });

  it('nombra los meses con período legible, en singular y plural', () => {
    expect(textoAvisoMesesAbiertos([lista[1]])).toBe(
      `La nómina de ${etiquetaPeriodoLegible('2026-06')} sigue sin cerrar. Puede crear esta igual, pero conviene cerrarla primero.`,
    );
    expect(textoAvisoMesesAbiertos(nominasAnterioresAbiertas(lista, '2026-07', '7'))).toBe(
      `Las nóminas de ${etiquetaPeriodoLegible('2026-05')} y ${etiquetaPeriodoLegible('2026-06')} siguen sin cerrar. Puede crear esta igual, pero conviene cerrarlas primero.`,
    );
  });
});
