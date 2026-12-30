import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { jornadaDj } from './dj1887.mapper';
import { Dj1887Repository } from './dj1887.repository';

type Respuesta = { data: unknown[] | null; error: unknown };

function consulta(respuesta: Respuesta) {
  const q: Record<string, ReturnType<typeof vi.fn>> & PromiseLike<Respuesta> = {
    then: (ok: never, mal: never) => Promise.resolve(respuesta).then(ok, mal),
  } as never;
  for (const metodo of ['select', 'eq', 'in', 'neq', 'gte', 'lte', 'order', 'range', 'returns']) {
    q[metodo] = vi.fn(() => q);
  }
  return q;
}

function crear(tablas: Record<string, ReturnType<typeof consulta>>) {
  TestBed.configureTestingModule({
    providers: [{ provide: SUPABASE_CLIENT, useValue: { from: (tabla: string) => tablas[tabla] } }],
  });
  return TestBed.inject(Dj1887Repository);
}

const LIQUIDACION = {
  id_liquidacion_trabajador: 7,
  id_liquidacion_periodo: 3,
  id_persona: 1,
  nombre_trabajador: 'Ana Prueba Rojas',
  rut: '11.111.111-1',
  base_tributable: '1000.50',
  base_imponible: '1200',
  total_haberes: '1200',
  fecha_pago: null,
  estado_revision: 'pago_registrado',
};

describe('Dj1887Repository', () => {
  it('une cada liquidación con su detalle y completa el código que falta', async () => {
    const conceptos = consulta({
      data: [
        {
          id_liquidacion_trabajador: 7,
          tipo: 'descuento',
          codigo_lre: null,
          monto: '15',
          metadata: { tributable: false, trazabilidad: { codigo: 'IMPUESTO_UNICO' } },
        },
        { id_liquidacion_trabajador: 7, tipo: 'haber', codigo_lre: '2101', monto: 9, metadata: {} },
      ],
      error: null,
    });
    const repository = crear({
      nomina_liquidacion_trabajador: consulta({ data: [LIQUIDACION], error: null }),
      nomina_liquidacion_concepto: conceptos,
    });

    const [fila] = await repository.listarLiquidaciones([3]);

    expect(fila).toMatchObject({ idVersion: 3, baseTributable: 1000.5, pagada: true });
    expect(fila.conceptos).toEqual([
      { tipo: 'descuento', codigoLre: '3161', tributable: false, monto: 15 },
      { tipo: 'haber', codigoLre: '2101', tributable: null, monto: 9 },
    ]);
    expect(conceptos['in']).toHaveBeenCalledWith('id_liquidacion_trabajador', [7]);
  });

  it('trae la rebaja de zona extrema que dejó el cálculo de esa persona', async () => {
    const trazas = consulta({
      data: [
        { valor_resultado: 400000, trabajador: { id_calculo_periodo: 5, id_persona: 1 } },
        { valor_resultado: 999, trabajador: { id_calculo_periodo: 5, id_persona: 2 } },
      ],
      error: null,
    });
    const repository = crear({
      nomina_liquidacion_trabajador: consulta({
        data: [{ ...LIQUIDACION, id_calculo_periodo: 5 }],
        error: null,
      }),
      nomina_liquidacion_concepto: consulta({ data: [], error: null }),
      nomina_calculo_trazabilidad: trazas,
    });

    const [fila] = await repository.listarLiquidaciones([3]);

    expect(fila.rebajaZona).toBe(400_000);
    expect(trazas['eq']).toHaveBeenCalledWith('codigo', 'ZONA_EXTREMA_REBAJA');
    expect(trazas['in']).toHaveBeenCalledWith('id_calculo_periodo', [5]);
  });

  it('sin versiones no consulta', async () => {
    expect(await crear({}).listarLiquidaciones([])).toEqual([]);
  });

  it('lee los finiquitos con término en el año, menos los anulados', async () => {
    const finiquitos = consulta({
      data: [
        {
          estado: 'pagado',
          termino: '2026-03-15',
          lineas: { haberes: [{ clave: 'vacaciones', monto: 5 }], descuentos: [] },
          contrato: {
            id_persona: 1,
            persona: {
              rut: '11111111',
              dv: '1',
              nombres: 'Ana',
              apellido_paterno: 'Prueba',
              apellido_materno: null,
            },
          },
        },
      ],
      error: null,
    });
    const filas = await crear({ finiquito_contrato: finiquitos }).listarFiniquitos(2026);

    expect(filas).toEqual([
      {
        idPersona: 1,
        nombre: 'Ana Prueba',
        rut: '11111111-1',
        termino: '2026-03-15',
        pagado: true,
        lineas: [{ clave: 'vacaciones', monto: 5 }],
        descuentos: [],
      },
    ]);
    expect(finiquitos['neq']).toHaveBeenCalledWith('estado', 'anulado');
    expect(finiquitos['gte']).toHaveBeenCalledWith('termino', '2026-01-01');
    expect(finiquitos['lte']).toHaveBeenCalledWith('termino', '2026-12-31');
  });

  it('traduce un rechazo de permisos', async () => {
    const repository = crear({
      nomina_liquidacion_trabajador: consulta({
        data: null,
        error: { code: '42501', message: 'permission denied for table x' },
      }),
    });
    const error = await repository.listarLiquidaciones([3]).catch((e: Error) => e);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).not.toContain('permission denied');
  });

  it('la jornada del artículo 22 se informa completa y sin dato queda pendiente', () => {
    expect(['COMPLETA', 'Parcial', 'Exenta Art. 22', null].map(jornadaDj)).toEqual([
      'C',
      'P',
      'C',
      null,
    ]);
  });
});
