import { describe, expect, it } from 'vitest';

import { PAGINA_VACIA, type PaginaEmpleados } from '../models/empleado-listado-pagina.model';
import {
  casoSinEmpleados,
  vacioSinEmpleados,
  vistaDeAccion,
  type SituacionListado,
} from './empleados-sin-datos.presenter';

/** Una persona al día entre los activos y otra en alta, sin la AFP. */
const pagina = (over: Partial<PaginaEmpleados> = {}): PaginaEmpleados => ({
  ...PAGINA_VACIA,
  vistas: { activos: 1, alta: 1, todos: 2 },
  ...over,
});
const vacia = (vistas: PaginaEmpleados['vistas']) => ({ pagina: pagina({ vistas }) });

function caso(
  situacion: Partial<SituacionListado>,
  contexto: { busqueda?: string; pendientes?: string[]; filtrosPuestos?: number } = {},
) {
  const { busqueda = '', pendientes = [] } = contexto;
  const filtrosPuestos = contexto.filtrosPuestos ?? (pendientes.length ? 1 : 0);
  return casoSinEmpleados(
    {
      pagina: pagina(),
      vista: 'activos',
      opcionesPendientes: [{ value: 'afp', label: 'Falta la AFP' }],
      ...situacion,
    },
    { busqueda, filtrosPuestos, filterValues: { situacionFicha: pendientes } } as Parameters<
      typeof casoSinEmpleados
    >[1],
  );
}
const texto = (resultado: ReturnType<typeof caso>) => JSON.stringify(resultado);

describe('empleados sin datos', () => {
  it('sin nadie en la empresa, «Agregar empleado» es solo para quien puede editar', () => {
    expect(vacioSinEmpleados(true).accion?.label).toBe('Agregar empleado');
    expect(vacioSinEmpleados(false).accion).toBeUndefined();
    expect(caso(vacia({ activos: 0, alta: 0, todos: 0 }))).toBeNull();
  });

  it('una pestaña vacía lleva a Todos', () => {
    const resultado = caso({ ...vacia({ activos: 1, alta: 0, todos: 1 }), vista: 'alta' });
    expect(resultado?.titulo).toBe('Nadie en alta');
    expect(vistaDeAccion(resultado!.accion!.id)).toBe('todos');
    expect(vistaDeAccion('agregar')).toBeNull();
  });

  it('dice si la persona buscada está en otra pestaña y lleva allí', () => {
    const resultado = caso({ pagina: pagina({ busquedaEnTodos: 1 }) }, { busqueda: 'soto' });
    expect(texto(resultado)).toContain('No está entre los activos');
    expect(texto(resultado)).toContain('1 persona');
    expect(vistaDeAccion(resultado!.accion!.id)).toBe('todos');
  });

  it('si no está en ninguna parte ofrece borrar la búsqueda', () => {
    expect(caso({}, { busqueda: 'zzz' })?.accion?.label).toBe('Borrar la búsqueda');
  });

  it('si la oculta un filtro responde la grilla', () => {
    expect(
      caso(
        { pagina: pagina({ sinFiltros: 1, busquedaEnTodos: 1 }) },
        { busqueda: 'ana', pendientes: ['incompletas'] },
      ),
    ).toBeNull();
  });

  it('nadie con pendientes es una buena noticia', () => {
    const resultado = caso({}, { pendientes: ['incompletas'] });
    expect(resultado).toMatchObject({ titulo: 'Nadie tiene pendientes', tono: 'bien' });
  });

  it('no lo celebra sin decir que quedan pendientes en otra pestaña', () => {
    const resultado = caso(
      { pagina: pagina({ situacionEnTodos: 1, situacionEnAlta: 1 }) },
      { pendientes: ['afp'] },
    );
    expect(resultado?.titulo).toBe('Nadie con «Falta la AFP»');
    expect(vistaDeAccion(resultado!.accion!.id)).toBe('alta');
  });

  it('con otros filtros puestos, o buscando a quienes están al día, responde la grilla', () => {
    expect(caso({}, { pendientes: ['incompletas'], filtrosPuestos: 2 })).toBeNull();
    expect(caso({}, { pendientes: ['aptas'] })).toBeNull();
  });
});
