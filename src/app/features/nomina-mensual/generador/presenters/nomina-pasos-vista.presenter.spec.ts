import { describe, expect, it } from 'vitest';

import type { IncidenciaNomina, NominaPeriodo } from '../../models/nomina-periodo.models';
import { construirPasosNomina, contarPendientes } from './nomina-pasos-vista.presenter';

const incidencia = (o: Partial<IncidenciaNomina> = {}): IncidenciaNomina => ({
  id: 'i',
  nominaPeriodoId: 'n1',
  severidad: 'critica',
  tipo: 'dotacion-vacia',
  mensaje: '',
  bloqueante: true,
  ...o,
});

const nomina = (o: Partial<NominaPeriodo> = {}): NominaPeriodo =>
  ({
    estado: 'en_revision',
    incidencias: [],
    trabajadorIds: ['1', '2'],
    evidenciaCalculo: { versionCalculo: 0, calculoVigente: false },
    maximoPasoCompletado: 'dotacion',
    ...o,
  }) as NominaPeriodo;

const detalles = (n: NominaPeriodo | null, movimientosPendientes: number | null = null) =>
  construirPasosNomina({
    nomina: n,
    pasoActual: 'movements',
    indiceMaximoAccesible: 4,
    movimientosPendientes,
  }).map((paso) => `${paso.marca}: ${paso.detalle}`);

describe('construirPasosNomina', () => {
  it('describe una nómina en revisión con movimientos por cargar', () => {
    expect(detalles(nomina(), 3)).toEqual([
      'listo: Confirmados',
      'listo: 2 personas',
      'atencion: 3 por cargar',
      'pendiente: Falta calcular',
      'pendiente: Espera el cálculo',
    ]);
  });

  it('sin nómina cargada no da nada por hecho', () => {
    expect(detalles(null).every((texto) => texto.startsWith('pendiente'))).toBe(true);
    expect(detalles(null)[1]).toBe('pendiente: Sin personas');
  });

  it('avisa que hay que recalcular solo si ya se había calculado', () => {
    const desactualizada = nomina({
      estado: 'calculada',
      evidenciaCalculo: { versionCalculo: 2, calculoVigente: false },
    });
    const pasos = construirPasosNomina({
      nomina: desactualizada,
      pasoActual: 'closure',
      indiceMaximoAccesible: 4,
    });
    expect(pasos[3]).toMatchObject({ detalle: 'Hay que recalcular', marca: 'atencion' });
    expect(pasos[3].ayuda).toContain('recalcule');
    expect(pasos[4].detalle).toBe('Espera el cálculo');
  });

  it('marca Cálculo si cambiaron los parámetros con que se hizo', () => {
    const pasos = construirPasosNomina({
      nomina: nomina({
        estado: 'calculada',
        evidenciaCalculo: { versionCalculo: 1, calculoVigente: true },
      }),
      pasoActual: 'closure',
      indiceMaximoAccesible: 4,
      motivoRecalcular: 'Cambió un parámetro.',
    });
    expect(pasos[3]).toMatchObject({
      detalle: 'Hay que recalcular',
      marca: 'atencion',
      ayuda: 'Cambió un parámetro.',
    });
  });

  it.each([
    ['calculada', 'pendiente: Falta validar'],
    ['validada', 'pendiente: Falta aprobar'],
    ['aprobada', 'pendiente: Falta liquidar'],
    ['liquidada', 'pendiente: Falta cerrar'],
    ['cerrada', 'listo: Nómina cerrada'],
    ['reabierta', 'pendiente: Espera el cálculo'],
  ] as const)('el cierre de una nómina %s dice «%s»', (estado, esperado) => {
    const n = nomina({ estado, evidenciaCalculo: { versionCalculo: 1, calculoVigente: true } });
    expect(detalles(n)[4]).toBe(esperado);
    expect(detalles(n)[3]).toBe('listo: Versión 1');
  });

  it('las incidencias pendientes se cuentan en Dotación y en Cierre', () => {
    const n = nomina({
      estado: 'calculada',
      evidenciaCalculo: { versionCalculo: 1, calculoVigente: true },
      incidencias: [
        incidencia(),
        incidencia({ severidad: 'advertencia' }),
        incidencia({ estadoDecision: 'resuelta' }),
        incidencia({ severidad: 'informativa' }),
      ],
    });
    expect(detalles(n)[1]).toBe('atencion: 1 crítica por resolver');
    expect(detalles(n)[4]).toBe('atencion: Falta resolver 2');
    expect(contarPendientes(n, 'advertencia')).toBe(1);
  });

  it('bloquea los pasos fuera de alcance y dice cuál falta completar', () => {
    const pasos = construirPasosNomina({
      nomina: nomina(),
      pasoActual: 'dotacion',
      indiceMaximoAccesible: 1,
    });
    expect(pasos.map((paso) => paso.deshabilitado)).toEqual([false, false, true, true, true]);
    expect(pasos[2].ayuda).toBe('Complete Dotación para continuar.');
  });

  it('mientras el paso actual guarda se puede volver, pero no avanzar', () => {
    const pasos = construirPasosNomina({
      nomina: nomina(),
      pasoActual: 'dotacion',
      indiceMaximoAccesible: 4,
      avanceBloqueado: true,
    });
    expect(pasos.map((paso) => paso.deshabilitado)).toEqual([false, false, true, true, true]);
  });
});
