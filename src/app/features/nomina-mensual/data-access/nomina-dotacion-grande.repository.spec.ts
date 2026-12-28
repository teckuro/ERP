import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { EmpleadosRepository } from '../../empleados/data-access/empleados.repository';
import { HaberesDescuentosRepository } from '../../haberes-descuentos/data-access/haberes-descuentos.repository';
import { MovimientosVariablesRepository } from '../../movimientos-variables/data-access/movimientos-variables.repository';
import { NovedadesMensualesRepository } from '../novedades/data-access/novedades-mensuales.repository';
import { NominaCalculoSnapshotRepository } from './nomina-calculo-snapshot.repository';
import { NominaPeriodoRepository } from './nomina-periodo.repository';

type Fila = Record<string, unknown>;

/** Máximo de filas por respuesta de la base real. */
const TOPE_RESPUESTA = 1000;
/** Con más ids, la dirección de la consulta supera lo que acepta el servidor. */
const TOPE_IDS = 200;
const PERSONAS = 2_300;

/** Base simulada que, como la real, corta cada respuesta en 1000 filas. */
function baseSimulada(tablas: Record<string, Fila[]>) {
  const consulta = (filasIniciales: Fila[]) => {
    let filas = filasIniciales;
    let desde = 0;
    let hasta = Infinity;
    const b: Record<string, unknown> = {};
    b['select'] = b['order'] = b['eq'] = () => b;
    b['in'] = (columna: string, ids: unknown[]) => {
      if (ids.length > TOPE_IDS) throw new Error(`URI demasiado larga: ${ids.length} ids`);
      filas = filas.filter((fila) => ids.includes(fila[columna]));
      return b;
    };
    b['range'] = (a: number, z: number) => {
      desde = a;
      hasta = z;
      return b;
    };
    b['maybeSingle'] = async () => ({ data: filas[0] ?? null, error: null });
    b['then'] = (ok: (v: unknown) => unknown, mal: (e: unknown) => unknown) =>
      Promise.resolve({
        data: filas.slice(desde, Math.min(hasta + 1, desde + TOPE_RESPUESTA)),
        error: null,
      }).then(ok, mal);
    return b;
  };
  return {
    from: (tabla: string) => consulta(tablas[tabla] ?? []),
    rpc: (nombre: string) => consulta(tablas[nombre] ?? []),
  };
}

function inyectar<T>(repositorio: new () => T, tablas: Record<string, Fila[]>): T {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      { provide: SUPABASE_CLIENT, useValue: baseSimulada(tablas) },
      { provide: EmpresaActivaService, useValue: {} },
    ],
  });
  return TestBed.inject(repositorio);
}

const filas = (total: number, fila: (i: number) => Fila) =>
  Array.from({ length: total }, (_, i) => fila(i + 1));

describe('M24: una nómina de más de 1000 personas se lee completa', () => {
  it('movimientos del mes', async () => {
    const repo = inyectar(NovedadesMensualesRepository, {
      novedad_remuneracion_periodo: filas(PERSONAS, (i) => ({
        id_novedad_remuneracion_periodo: i,
        id_persona: i,
        periodo: '2026-06',
      })),
    });
    expect(await repo.listarPorPeriodo('2026-06')).toHaveLength(PERSONAS);
  });

  it('movimientos variables anteriores', async () => {
    const repo = inyectar(MovimientosVariablesRepository, {
      movimiento_variable_mensual: filas(PERSONAS, (i) => ({
        id_movimiento_variable: i,
        id_persona: i,
        periodo: '2026-06',
      })),
    });
    expect(await repo.listarPorPeriodo('2026-06')).toHaveLength(PERSONAS);
  });

  it('haberes y descuentos recurrentes', async () => {
    const repo = inyectar(HaberesDescuentosRepository, {
      haberdescuento_persona: filas(PERSONAS, (i) => ({ id_asignacion: i, id_persona: i })),
    });
    expect(await repo.listarTodasAsignacionesConConcepto()).toHaveLength(PERSONAS);
  });

  it('movimientos, observaciones, dotación y nombres de la nómina', async () => {
    const repo = inyectar(NominaPeriodoRepository, {
      nomina_periodo: [{ id: 'nom-1', id_empresa: 1, periodo: '2026-06' }],
      segmento_nomina: [
        {
          id: 'seg-1',
          ordinal: 1,
          trabajador_ids: filas(PERSONAS, (i) => ({ i })).map((f) => f['i']),
        },
      ],
      movimiento_nomina: filas(PERSONAS, (i) => ({ id: `m-${i}`, id_persona: i })),
      incidencia_nomina: filas(PERSONAS, (i) => ({ id: `i-${i}`, id_persona: i })),
      listar_ids_dotacion_nomina: filas(PERSONAS, (i) => ({ trabajador_id: i })),
      persona: filas(PERSONAS, (i) => ({ id_persona: i, nombres: `Persona ${i}` })),
    });

    expect(await repo.listarMovimientos('nom-1')).toHaveLength(PERSONAS);
    expect(await repo.listarIncidencias('nom-1')).toHaveLength(PERSONAS);
    expect(await repo.listarIdsDotacion('nom-1', {})).toHaveLength(PERSONAS);
    const ids = Array.from({ length: PERSONAS }, (_, i) => i + 1);
    expect(await repo.listarPersonasResumidas(ids)).toHaveLength(PERSONAS);
    const nomina = await repo.obtenerNominaCompleta('nom-1');
    expect(nomina?.movimientos).toHaveLength(PERSONAS);
    expect(nomina?.incidencias).toHaveLength(PERSONAS);
  });

  it('cálculo guardado: trabajadores, conceptos y observaciones', async () => {
    const repo = inyectar(NominaCalculoSnapshotRepository, {
      nomina_calculo_periodo: [{ id_calculo_periodo: 9, periodo: '2026-06' }],
      nomina_calculo_trabajador: filas(PERSONAS, (i) => ({
        id_calculo_trabajador: i,
        id_calculo_periodo: 9,
        id_persona: i,
      })),
      nomina_calculo_concepto: filas(PERSONAS * 2, (i) => ({
        id_calculo_concepto: i,
        id_calculo_trabajador: Math.ceil(i / 2),
      })),
      nomina_calculo_issue: filas(PERSONAS, (i) => ({ id_issue: i, id_calculo_trabajador: i })),
    });

    const completo = await repo.obtenerSnapshotCompletoPorId(9);

    expect(completo?.trabajadores).toHaveLength(PERSONAS);
    expect(completo?.trabajadores.every((t) => t.conceptos.length === 2)).toBe(true);
    expect(completo?.observaciones).toHaveLength(PERSONAS);
  });

  it('fichas congeladas al calcular', async () => {
    const insumos = filas(PERSONAS, (i) => ({
      id_persona: i,
      datos: { persona: { id_persona: i }, resumen: { id_persona: i, id_contrato: i } },
    }));
    const repo = inyectar(EmpleadosRepository, {
      congelar_insumos_nomina: insumos,
      nomina_insumo_trabajador: insumos,
    });

    expect(await repo.congelarFichasNomina('nom-1')).toHaveLength(PERSONAS);
    expect(await repo.leerFichasCongeladasNomina('nom-1')).toHaveLength(PERSONAS);
  });
});
