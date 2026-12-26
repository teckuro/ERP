import { Injectable } from '@angular/core';

import type { Json } from '../../../core/models/database.types';
import { injectSupabase } from '../../../core/services/supabase.service';
import type { DataGridFilterValue } from '../../../shared/components/ui/data-grid';
import {
  comoLista,
  comoRango,
  filtroPuesto,
} from '../../../shared/components/ui/data-grid/data-grid-filtros.rules';
import {
  mapPaginaEmpleados,
  type PaginaEmpleadosDb,
} from '../mappers/empleado-listado-pagina.mapper';
import type { ConsultaEmpleados, PaginaEmpleados } from '../models/empleado-listado-pagina.model';
import { buildRepositoryError } from '../utils/empleados-repository-errors';

const FILTRO_BUSQUEDA = 'busqueda';
const FILTROS_DE_RANGO: ReadonlySet<string> = new Set(['fechaIngreso', 'sueldoBase']);

/** Listado de Empleados: la base busca, filtra, ordena y pagina (EMP-03). */
@Injectable({ providedIn: 'root' })
export class EmpleadosListadoRepository {
  private readonly supabase = injectSupabase();

  async listar(consulta: ConsultaEmpleados, periodoYm: string): Promise<PaginaEmpleados> {
    const { vista, filtros, orden, pagina, porPagina, rangos = {} } = consulta;
    const { data, error } = await this.supabase.rpc('listar_empleados', {
      p_periodo: periodoYm,
      p_vista: vista,
      p_filtros: filtrosParaLaBase(filtros),
      p_rangos: rangos as Json,
      p_orden: orden.columnId,
      p_descendente: orden.direction === 'desc',
      p_limite: porPagina,
      p_desde: porPagina === null ? 0 : (pagina - 1) * porPagina,
    });

    if (error) {
      throw buildRepositoryError('No fue posible cargar el listado de empleados.', error.message);
    }
    return mapPaginaEmpleados(data as unknown as PaginaEmpleadosDb);
  }
}

/** Cada filtro con la forma que espera la base; los vacíos no van. */
function filtrosParaLaBase(filtros: ConsultaEmpleados['filtros']): Json {
  const puestos = Object.entries(filtros).filter(([, valor]) => filtroPuesto(valor));
  return Object.fromEntries(puestos.map(([id, valor]) => [id, valorParaLaBase(id, valor)]));
}

function valorParaLaBase(id: string, valor: DataGridFilterValue): Json {
  if (id === FILTRO_BUSQUEDA) return String(valor);
  return FILTROS_DE_RANGO.has(id) ? { ...comoRango(valor) } : comoLista(valor);
}
