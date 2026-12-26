import { describe, expect, it } from 'vitest';

import type { EmpleadoListado } from '../models/empleado-listado.model';
import {
  casoSinEmpleados,
  vacioSinEmpleados,
  vistaDeAccion,
  type SituacionListado,
} from './empleados-sin-datos.presenter';

const persona = (over: Partial<EmpleadoListado>) =>
  ({
    id: 1,
    rut: '11.111.111-1',
    nombre: 'Ana Rojas',
    estado: 'activo',
    estadoFicha: 'VALIDO',
    aptoParaRemuneraciones: true,
    pasoAltaAvanzada: null,
    ...over,
  }) as EmpleadoListado;
const alDia = persona({});
const enAlta = persona({
  id: 2,
  rut: '22.222.222-2',
  nombre: 'Luis Soto',
  estado: 'en_proceso',
  estadoFicha: 'INCOMPLETO',
  aptoParaRemuneraciones: false,
  pendientes: [{ id: 'afp', texto: 'Falta la AFP' }],
});

function caso(
  situacion: Partial<SituacionListado>,
  contexto: { busqueda?: string; pendientes?: string[]; filtrosPuestos?: number } = {},
) {
  const { busqueda = '', pendientes = [] } = contexto;
  const filtrosPuestos = contexto.filtrosPuestos ?? (pendientes.length ? 1 : 0);
  return casoSinEmpleados(
    {
      todos: [alDia, enAlta],
      enVista: [alDia],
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
    expect(caso({ todos: [], enVista: [] })).toBeNull();
  });

  it('una pestaña vacía lleva a Todos', () => {
    const resultado = caso({ todos: [alDia], enVista: [], vista: 'alta' });
    expect(resultado?.titulo).toBe('Nadie en alta');
    expect(vistaDeAccion(resultado!.accion!.id)).toBe('todos');
    expect(vistaDeAccion('agregar')).toBeNull();
  });

  it('dice si la persona buscada está en otra pestaña y lleva allí', () => {
    const resultado = caso({}, { busqueda: 'soto' });
    expect(texto(resultado)).toContain('No está entre los activos');
    expect(texto(resultado)).toContain('1 persona');
    expect(vistaDeAccion(resultado!.accion!.id)).toBe('todos');
  });

  it('si no está en ninguna parte ofrece borrar la búsqueda', () => {
    expect(caso({}, { busqueda: 'zzz' })?.accion?.label).toBe('Borrar la búsqueda');
  });

  it('si la oculta un filtro responde la grilla', () => {
    expect(caso({}, { busqueda: 'ana', pendientes: ['incompletas'] })).toBeNull();
  });

  it('nadie con pendientes es una buena noticia', () => {
    const resultado = caso({ todos: [alDia] }, { pendientes: ['incompletas'] });
    expect(resultado).toMatchObject({ titulo: 'Nadie tiene pendientes', tono: 'bien' });
  });

  it('no lo celebra sin decir que quedan pendientes en otra pestaña', () => {
    const resultado = caso({}, { pendientes: ['afp'] });
    expect(resultado?.titulo).toBe('Nadie con «Falta la AFP»');
    expect(vistaDeAccion(resultado!.accion!.id)).toBe('alta');
  });

  it('con otros filtros puestos, o buscando a quienes están al día, responde la grilla', () => {
    expect(caso({}, { pendientes: ['incompletas'], filtrosPuestos: 2 })).toBeNull();
    expect(caso({}, { pendientes: ['aptas'] })).toBeNull();
  });
});
