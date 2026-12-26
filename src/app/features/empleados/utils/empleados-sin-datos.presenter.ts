import type {
  DataGridCasoVacio,
  DataGridContextoVacio,
  DataGridFilterValue,
} from '../../../shared/components/ui/data-grid';
import { ACCION_GRILLA } from '../../../shared/components/ui/data-grid/data-grid-filtros.rules';
import type {
  PaginaEmpleados,
  VistaListadoEmpleados,
} from '../models/empleado-listado-pagina.model';
import { tituloPendiente } from '../rules/pendiente-ficha-lugar.rules';

export const ACCION_AGREGAR = 'agregar';
const IR_A = 'vista:';
const VER_EN_TODOS = { id: `${IR_A}todos`, label: 'Ver en Todos' };
const VER_EN_ALTA = { id: `${IR_A}alta`, label: 'Ver en alta' };

/** Pestaña a la que lleva una acción del recuadro, si lleva a alguna. */
export function vistaDeAccion(accion: string): VistaListadoEmpleados | null {
  return accion.startsWith(IR_A) ? (accion.slice(IR_A.length) as VistaListadoEmpleados) : null;
}

/** La empresa todavía no tiene a nadie. */
export function vacioSinEmpleados(puedeEditar: boolean): DataGridCasoVacio {
  return {
    icono: 'vacio',
    titulo: 'Aún no hay empleados',
    texto: puedeEditar
      ? 'Agregue a la primera persona para empezar a preparar la nómina.'
      : 'Aparecerán aquí cuando alguien con permiso para editar agregue a la primera persona.',
    ...(puedeEditar ? { accion: { id: ACCION_AGREGAR, label: 'Agregar empleado' } } : {}),
  };
}

export interface SituacionListado {
  /** Lo que respondió la base, con las cantidades de las otras pestañas. */
  pagina: PaginaEmpleados;
  vista: VistaListadoEmpleados;
  /** Nombre de cada opción de «Pendientes», para nombrar el dato que se filtra. */
  opcionesPendientes: readonly { value: string; label: string }[];
}

/**
 * Lo que solo esta pantalla sabe cuando no queda nadie: qué hay en las otras pestañas. Con `null`
 * responde la grilla (qué filtro quitar, borrar la búsqueda).
 */
export function casoSinEmpleados(
  { pagina, vista, opcionesPendientes }: SituacionListado,
  { busqueda, filtrosPuestos, filterValues }: DataGridContextoVacio,
): DataGridCasoVacio | null {
  if (pagina.vistas.todos === 0) return null;
  if (busqueda) return sinCoincidencias(pagina, vista, busqueda);
  if (pagina.vistas[vista] === 0) return pestanaVacia(vista);

  const elegidos = elegidosDe(filterValues['situacionFicha']);
  return filtrosPuestos === 1 && elegidos.length > 0 && !elegidos.includes('aptas')
    ? sinPendientes(pagina, vista, elegidos, opcionesPendientes)
    : null;
}

function sinCoincidencias(
  { sinFiltros, busquedaEnTodos }: PaginaEmpleados,
  vista: VistaListadoEmpleados,
  busqueda: string,
): DataGridCasoVacio | null {
  // Está aquí, pero la ocultan los filtros: la grilla ofrece quitarlos.
  if (sinFiltros > 0) return null;

  const titulo = `Nadie coincide con «${busqueda}»`;
  if (busquedaEnTodos === 0) {
    return {
      icono: 'busqueda',
      titulo,
      texto: 'Revise si el nombre o el RUT está bien escrito.',
      accion: { id: ACCION_GRILLA.borrarBusqueda, label: 'Borrar la búsqueda' },
    };
  }
  return {
    icono: 'busqueda',
    titulo,
    texto: [
      vista === 'activos' ? 'No está entre los activos' : 'No está en esta pestaña',
      ', pero hay ',
      { fuerte: personas(busquedaEnTodos) },
      ' en Todos.',
    ],
    accion: VER_EN_TODOS,
  };
}

function pestanaVacia(vista: VistaListadoEmpleados): DataGridCasoVacio {
  return {
    icono: 'vacio',
    titulo: vista === 'alta' ? 'Nadie en alta' : 'Nadie activo',
    texto:
      vista === 'alta'
        ? 'Aquí aparecen las altas que guarde como borrador y las fichas en proceso.'
        : 'No hay personas en esta pestaña.',
    accion: VER_EN_TODOS,
  };
}

function sinPendientes(
  { situacionEnTodos, situacionEnAlta }: PaginaEmpleados,
  vista: VistaListadoEmpleados,
  elegidos: readonly string[],
  opciones: SituacionListado['opcionesPendientes'],
): DataGridCasoVacio {
  const uno = elegidos.length === 1 && elegidos[0] !== 'incompletas' ? elegidos[0] : null;
  const nombre =
    opciones.find(({ value }) => value === uno)?.label ?? (uno && tituloPendiente(uno));
  const titulo = uno ? `Nadie con «${nombre}»` : 'Nadie tiene pendientes';

  if (situacionEnTodos > 0) {
    return {
      icono: 'listo',
      tono: 'bien',
      titulo,
      texto: [
        vista === 'activos'
          ? 'Entre los activos no queda nada de esto, pero '
          : 'En esta pestaña no queda nada de esto, pero ',
        situacionEnAlta ? 'en alta hay ' : 'en Todos hay ',
        { fuerte: personas(situacionEnAlta || situacionEnTodos) },
        '.',
      ],
      accion: situacionEnAlta ? VER_EN_ALTA : VER_EN_TODOS,
    };
  }
  return {
    icono: 'listo',
    tono: 'bien',
    titulo,
    texto: uno
      ? 'No queda ninguna ficha así.'
      : 'No queda ninguna ficha por completar ni por validar.',
    accion: { id: ACCION_GRILLA.quitarFiltros, label: 'Ver la lista' },
  };
}

function elegidosDe(valor: DataGridFilterValue | undefined): string[] {
  return Array.isArray(valor) ? valor : [];
}

function personas(cantidad: number): string {
  return `${cantidad.toLocaleString('es-CL')} ${cantidad === 1 ? 'persona' : 'personas'}`;
}
