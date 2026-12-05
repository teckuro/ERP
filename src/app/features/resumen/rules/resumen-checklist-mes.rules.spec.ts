import { describe, expect, it } from 'vitest';

import { crearNominaResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import {
  construirChecklistMes,
  contarLicenciasDelPeriodo,
  nominaPrincipalDelMes,
  type EntradaChecklistMes,
} from './resumen-checklist-mes.rules';

function nomina(overrides: Partial<NominaPeriodoResumen> = {}): NominaPeriodoResumen {
  return crearNominaResumen({
    id: 'nom-1',
    periodo: '2026-12',
    tipo: 'mensual',
    naturaleza: 'liquidacion_legal',
    estado: 'en_revision',
    totalTrabajadores: 12,
    ...overrides,
  });
}

function entrada(overrides: Partial<EntradaChecklistMes> = {}): EntradaChecklistMes {
  return {
    periodoYm: '2026-12',
    etiquetaMes: 'diciembre 2026',
    nominas: [],
    parametros: { periodo: '2026-12', faltantes: [] },
    empleados: { activos: 12, aptos: 12, incompletas: 0 },
    licenciasPendientes: 0,
    movimientosRevision: 0,
    declaraciones: null,
    ...overrides,
  };
}

function estados(e: EntradaChecklistMes): Record<string, string> {
  return Object.fromEntries(construirChecklistMes(e).pasos.map((p) => [p.id, p.estado]));
}

describe('construirChecklistMes (G1)', () => {
  it('sin nómina del mes, la acción siguiente es crearla', () => {
    const checklist = construirChecklistMes(entrada());
    expect(checklist.total).toBe(7);
    expect(checklist.listos).toBe(3);
    expect(checklist.siguiente?.id).toBe('nomina');
    expect(checklist.siguiente?.accion).toBe('Crear nómina de diciembre 2026');
    expect(checklist.siguiente?.queryParams).toEqual({ nueva: '1' });
    expect(estados(entrada())).toMatchObject({
      liquidaciones: 'bloqueado',
      declaraciones: 'bloqueado',
      cierre: 'bloqueado',
    });
  });

  it('parámetros de un mes anterior no cuentan como del mes', () => {
    const paso = construirChecklistMes(
      entrada({ parametros: { periodo: '2026-11', faltantes: [] } }),
    ).pasos[0];
    expect(paso.estado).toBe('pendiente');
    expect(paso.detalle).toContain('diciembre 2026');
  });

  it('las fichas incompletas no bloquean: quedan por revisar', () => {
    const checklist = construirChecklistMes(
      entrada({ empleados: { activos: 12, aptos: 10, incompletas: 2 } }),
    );
    const fichas = checklist.pasos[1];
    expect(fichas.estado).toBe('revisar');
    expect(fichas.detalle).toBe('2 fichas incompletas. La nómina sigue con 10 aptas.');
    expect(checklist.siguiente?.id).toBe('nomina');
  });

  it('movimientos por aprobar van antes que la nómina', () => {
    const checklist = construirChecklistMes(
      entrada({ movimientosRevision: 3, licenciasPendientes: 1, nominas: [nomina()] }),
    );
    expect(checklist.siguiente?.id).toBe('movimientos');
    expect(checklist.siguiente?.detalle).toBe('3 movimientos por aprobar y 1 licencia por revisar.');
  });

  it('nómina en curso continúa en el paso que corresponde a su estado', () => {
    const checklist = construirChecklistMes(
      entrada({ nominas: [nomina({ estado: 'dotacion_generada' })] }),
    );
    expect(checklist.siguiente?.ruta).toBe('/remuneraciones/nominas/nom-1');
    expect(checklist.siguiente?.accion).toBe('Continuar en Dotación');
  });

  it('nómina aprobada habilita generar liquidaciones', () => {
    const e = entrada({ nominas: [nomina({ estado: 'aprobada' })] });
    expect(estados(e)).toMatchObject({ nomina: 'listo', liquidaciones: 'pendiente', declaraciones: 'bloqueado' });
    expect(construirChecklistMes(e).siguiente?.id).toBe('liquidaciones');
  });

  it('liquidada: pide LRE y Previred y luego el cierre', () => {
    const base = { nominas: [nomina({ estado: 'liquidada' as const })] };
    const sinDescargas = construirChecklistMes(entrada({ ...base, declaraciones: { lre: false, previred: false } }));
    expect(sinDescargas.siguiente?.id).toBe('declaraciones');

    const soloLre = construirChecklistMes(entrada({ ...base, declaraciones: { lre: true, previred: false } }));
    expect(soloLre.siguiente?.ruta).toBe('/remuneraciones/previred');

    const ambas = construirChecklistMes(entrada({ ...base, declaraciones: { lre: true, previred: true } }));
    expect(ambas.siguiente?.id).toBe('cierre');
    expect(ambas.siguiente?.accion).toBe('Cerrar nómina');
  });

  it('nómina cerrada con declaraciones descargadas deja el mes completo', () => {
    const checklist = construirChecklistMes(
      entrada({
        nominas: [nomina({ estado: 'cerrada' })],
        declaraciones: { lre: true, previred: true },
      }),
    );
    expect(checklist.listos).toBe(7);
    expect(checklist.siguiente).toBeNull();
  });

  it('una carga fallida se muestra como sin datos, no como listo', () => {
    const e = entrada({ nominas: null, empleados: null, parametros: null });
    expect(estados(e)).toMatchObject({ parametros: 'sin-datos', fichas: 'sin-datos', nomina: 'sin-datos' });
  });
});

describe('nominaPrincipalDelMes', () => {
  it('prefiere la mensual legal vigente del período', () => {
    const anulada = nomina({ id: 'a', estado: 'anulada' });
    const anticipo = nomina({ id: 'b', naturaleza: 'anticipo' });
    const legal = nomina({ id: 'c' });
    const otroMes = nomina({ id: 'd', periodo: '2026-11' });
    expect(nominaPrincipalDelMes([anulada, anticipo, legal, otroMes], '2026-12')?.id).toBe('c');
  });
});

describe('contarLicenciasDelPeriodo', () => {
  it('cuenta solo las licencias que tocan el mes', () => {
    const licencias = [
      { fechaInicio: '2026-11-25', fechaTermino: '2026-12-03' },
      { fechaInicio: '2026-12-10', fechaTermino: null },
      { fechaInicio: '2026-10-01', fechaTermino: '2026-10-15' },
      { fechaInicio: '2027-01-02', fechaTermino: '2027-01-05' },
      { fechaInicio: null, fechaTermino: null },
    ];
    expect(contarLicenciasDelPeriodo(licencias, '2026-12')).toBe(3);
  });
});
