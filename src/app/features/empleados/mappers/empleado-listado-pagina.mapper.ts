import type { Enums } from '../../../core/models/database.types';
import type { EmpleadoListado, PendienteListado } from '../models/empleado-listado.model';
import type { PaginaEmpleados } from '../models/empleado-listado-pagina.model';
import { BLOQUES_FICHA, type CompletitudFicha } from '../rules/empleado-completitud-ficha.rules';
import type { EmpleadoFichaValidacionTab } from '../rules/empleado-ficha-validacion.rules';
import { textoPendienteFicha } from '../rules/empleado-pendientes-ficha.rules';
import { buildFaltantesCriticosDedup } from '../rules/ficha-empleado-presentacion.rules';
import { TEXTOS_ARREGLO, pendientesVisibles } from '../rules/pendiente-ficha-lugar.rules';
import { mapPersonaFactorToEmpleado } from './empleado-listado.mapper';

/** Una fila de `listar_empleados` (EMP-03). */
export interface FilaEmpleadoDb {
  id_persona: number;
  id_contrato: number | null;
  rut: string;
  dv: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  cargo: string | null;
  departamento: string | null;
  centro_costo: string | null;
  fecha_inicio: string | null;
  sueldo_base: number | null;
  moneda: string | null;
  estado: Enums<'tipo_estado_persona_enum'>;
  estado_ficha: Enums<'tipo_estado_ficha_enum'>;
  apto_registrado: boolean;
  paso_alta: number | null;
  honorarios: boolean;
  tipo_contrato: string | null;
  jornada: string | null;
  regimen_previsional: string | null;
  salud: string | null;
  /** Ids de la regla de la ficha que faltan, en su orden. */
  faltan: string[];
}

export interface PaginaEmpleadosDb {
  total: number;
  ids: number[];
  filas: FilaEmpleadoDb[];
  vistas: PaginaEmpleados['vistas'];
  opciones: PaginaEmpleados['opciones'];
  pendientes: PaginaEmpleados['pendientes'];
  sueldos: PaginaEmpleados['sueldos'];
  fuera_solo_por: PaginaEmpleados['fueraSoloPor'];
  sin_filtros: number;
  busqueda_en_todos: number;
  situacion_en_todos: number;
  situacion_en_alta: number;
  desactualizadas: number[];
}

export function mapPaginaEmpleados(pagina: PaginaEmpleadosDb): PaginaEmpleados {
  return {
    filas: pagina.filas.map(mapFilaEmpleado),
    total: pagina.total,
    ids: pagina.ids,
    vistas: pagina.vistas,
    opciones: pagina.opciones,
    pendientes: pagina.pendientes,
    sueldos: pagina.sueldos,
    fueraSoloPor: pagina.fuera_solo_por,
    sinFiltros: pagina.sin_filtros,
    busquedaEnTodos: pagina.busqueda_en_todos,
    situacionEnTodos: pagina.situacion_en_todos,
    situacionEnAlta: pagina.situacion_en_alta,
    desactualizadas: pagina.desactualizadas,
  };
}

export function mapFilaEmpleado(fila: FilaEmpleadoDb): EmpleadoListado {
  const contrato = fila.id_contrato;
  const nombreDe = (nombre: string | null): Map<number, string> =>
    new Map(contrato !== null && nombre ? [[contrato, nombre]] : []);

  return {
    ...mapPersonaFactorToEmpleado(
      {
        ...fila,
        fingreso: fila.fecha_inicio,
        base: fila.sueldo_base,
        estado_contrato: null,
        apto_para_remuneraciones: fila.apto_registrado,
        paso_alta_avanzada: fila.paso_alta,
      },
      nombreDe(fila.centro_costo),
      fila.moneda,
      nombreDe(fila.departamento),
    ),
    tipoContrato: fila.tipo_contrato ?? undefined,
    jornada: fila.jornada ?? undefined,
    regimenPrevisional: fila.regimen_previsional ?? undefined,
    salud: fila.salud ?? undefined,
    // En un alta sin terminar, lo que falta es seguir el alta.
    pendientes: fila.paso_alta === null ? pendientesDesdeFaltantes(fila.faltan) : undefined,
    completitud: completitudDesdeFaltantes(fila.faltan, fila.honorarios),
  };
}

const DE_REMUNERACION: ReadonlySet<string> = new Set([
  'contract.salary',
  'contract.currency',
  'honorarios.amount',
  'honorarios.currency',
  'contract.week-run',
  'contract.extreme-zone-area',
  'contract.extreme-zone-rate',
]);

const BLOQUE_POR_PREFIJO: Readonly<Record<string, EmpleadoFichaValidacionTab>> = {
  personal: 'general',
  contact: 'general',
  prevision: 'prevision',
  bank: 'pago',
};

/** Bloque de la ficha donde se completa un dato: el `tabFicha` de la regla. */
export function bloqueDeFaltante(id: string): EmpleadoFichaValidacionTab {
  if (DE_REMUNERACION.has(id)) return 'remuneracion';
  return BLOQUE_POR_PREFIJO[id.split('.')[0]] ?? 'laboral';
}

/** A honorarios no se le pide previsión ni cuenta: esos bloques no cuentan. */
function completitudDesdeFaltantes(
  faltan: readonly string[],
  honorarios: boolean,
): CompletitudFicha {
  const conFaltantes = new Set(faltan.map(bloqueDeFaltante));
  const bloquesPendientes = BLOQUES_FICHA.filter((bloque) => conFaltantes.has(bloque));
  const totalBloques = honorarios ? 3 : BLOQUES_FICHA.length;
  const bloquesCompletos = totalBloques - bloquesPendientes.length;
  return {
    porcentaje: Math.round((bloquesCompletos / totalBloques) * 100),
    bloquesCompletos,
    totalBloques,
    completa: faltan.length === 0,
    bloquesPendientes,
    participaEnNomina: !honorarios,
  };
}

/** Los mismos textos que muestra la ficha, con lo que se resuelve junto reunido en uno. */
export function pendientesDesdeFaltantes(faltan: readonly string[]): PendienteListado[] {
  const pendientes = faltan.map((id) => ({
    id,
    bloque: bloqueDeFaltante(id),
    mensaje: id,
    obligatorio: true,
  }));
  return pendientesVisibles(
    buildFaltantesCriticosDedup({
      evaluacion: { pendientes },
      textoPendiente: textoPendienteFicha,
      maximoElementos: Number.POSITIVE_INFINITY,
    }),
  ).map(({ id, titulo, accion, arreglo }) =>
    // «Falta el banco» y «Falta el número de cuenta» se resuelven juntos y se filtran juntos.
    arreglo && accion === 'Registrar'
      ? { id: arreglo, texto: TEXTOS_ARREGLO[arreglo].titulo }
      : { id, texto: titulo },
  );
}
