import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import type { ConsultaEmpleados } from '../models/empleado-listado-pagina.model';
import { EmpleadosListadoRepository } from './empleados-listado.repository';

const RESPUESTA = {
  total: 1,
  ids: [7],
  filas: [],
  vistas: { activos: 1, alta: 0, todos: 1 },
  opciones: {},
  pendientes: {},
  sueldos: {},
  fuera_solo_por: { cargo: 3 },
  sin_filtros: 4,
  busqueda_en_todos: 5,
  situacion_en_todos: 6,
  situacion_en_alta: 2,
  desactualizadas: [9],
};
const consulta = (over: Partial<ConsultaEmpleados> = {}): ConsultaEmpleados => ({
  vista: 'activos',
  filtros: {},
  orden: { columnId: 'nombre', direction: 'asc' },
  pagina: 1,
  porPagina: 25,
  ...over,
});

function crear(respuesta: unknown = { data: RESPUESTA, error: null }) {
  const rpc = vi.fn().mockResolvedValue(respuesta);
  TestBed.configureTestingModule({
    providers: [{ provide: SUPABASE_CLIENT, useValue: { rpc } }],
  });
  return { repository: TestBed.inject(EmpleadosListadoRepository), rpc };
}

describe('EmpleadosListadoRepository', () => {
  it('pide la página con sus filtros y no envía los vacíos', async () => {
    const { repository, rpc } = crear();
    await repository.listar(
      consulta({
        pagina: 3,
        orden: { columnId: 'sueldoBase', direction: 'desc' },
        filtros: {
          busqueda: 'soto',
          cargo: ['Analista'],
          estado: 'activo',
          salud: [],
          jornada: '',
          sueldoBase: { from: '500000', to: '' },
        },
      }),
      '2026-12',
    );
    expect(rpc).toHaveBeenCalledWith('listar_empleados', {
      p_periodo: '2026-12',
      p_vista: 'activos',
      p_filtros: {
        busqueda: 'soto',
        cargo: ['Analista'],
        estado: ['activo'],
        sueldoBase: expect.objectContaining({ from: '500000' }),
      },
      p_rangos: {},
      p_orden: 'sueldoBase',
      p_descendente: true,
      p_limite: 25,
      p_desde: 50,
    });
  });

  it('sin tamaño de página pide todas las filas', async () => {
    const { repository, rpc } = crear();
    await repository.listar(consulta({ pagina: 4, porPagina: null }), '2026-12');
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_limite: null, p_desde: 0 });
  });

  it('entrega las cantidades del resultado', async () => {
    const { repository } = crear();
    expect(await repository.listar(consulta(), '2026-12')).toMatchObject({
      total: 1,
      ids: [7],
      fueraSoloPor: { cargo: 3 },
      sinFiltros: 4,
      busquedaEnTodos: 5,
      situacionEnTodos: 6,
      situacionEnAlta: 2,
      desactualizadas: [9],
    });
  });

  it('un error de la base no se confunde con una lista vacía', async () => {
    const { repository } = crear({ data: null, error: { message: 'timeout' } });
    await expect(repository.listar(consulta(), '2026-12')).rejects.toThrow(
      'No fue posible cargar el listado de empleados.',
    );
  });
});
