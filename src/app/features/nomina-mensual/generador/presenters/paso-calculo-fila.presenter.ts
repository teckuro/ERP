/**
 * Presenter del paso "Cálculo" del Generador V2.
 *
 * Convierte una `LiquidacionCalculada` del motor V1 en un viewmodel listo
 * para la grilla unificada (fila por trabajador) con desglose expandible.
 *
 * Preferir lenguaje RRHH. No exponer códigos técnicos del motor en
 * los strings visibles; en su lugar, etiquetar cada concepto y cada bloque
 * en español operativo. La trazabilidad técnica completa queda fuera de
 * este presenter (vive en la liquidación cruda para el modal de
 * previsualización).
 *
 * Sin side-effects ni dependencias de Angular: función pura testeable.
 */

import type {
  DataGridColumn,
  DataGridFilter,
  DataGridFilterValue,
} from '../../../../shared/components/ui/data-grid/data-grid.types';
import { formatearClp } from '../../../../shared/dominio/moneda';
import type {
  EstadoTono,
  GridPestana,
} from '../../../../shared/components/ui/data-grid/data-grid-piezas';
import { nombreConceptoCalculo } from '../../rules/nomina-comparacion-mensual.rules';
import type { FilaCalculoTrabajadorListado } from '../../models/nomina-periodo.models';
import type {
  LineaLiquidacionCalculada,
  LiquidacionCalculada,
  MotorCalculoEstadoTrabajador,
} from '../../models/proceso-mensual.model';

/** Clave de persistencia local de la grilla del paso Cálculo. */
export const PERSISTENCIA_GRILLA_CALCULO = 'nomina-v2-calculo-grid-v3';

// -----------------------------------------------------------------------------
// Viewmodel
// -----------------------------------------------------------------------------

/**
 * Una línea individual del desglose presentada en el detalle expandible.
 *
 * No es un `LineaLiquidacionCalculada` directo: añade `tasa`, `base` y
 * `etiqueta`, que permiten renderizar la fórmula simplificada
 * sin obligar al template a buscar en arrays paralelos.
 */
export interface LineaDesgloseCalculo {
  codigo: string;
  descripcion: string;
  monto: number;
  /** «Imponible», «No imponible»… Solo en los haberes. */
  etiqueta: string | null;
  /** Tasa aplicada (ej. 0.1144 para AFP Cuprum). Null si no aplica. */
  tasa: number | null;
  /** Base sobre la que se aplicó la tasa. Null si no aplica. */
  base: number | null;
}

export interface BloqueBaseLegal {
  baseImponiblePrevisional: number;
  baseTributable: number;
}

export interface BloqueCargosEmpleador {
  sis: number;
  sanna: number;
  ley16744: number;
  /** Aportes de la reforma previsional. La fila del listado no los trae: llegan con el detalle. */
  rentabilidadProtegida?: number;
  expectativaVida?: number;
  cuentaIndividual?: number;
  trabajoPesado?: number;
}

/** Estado-chip presentable al usuario (lenguaje RRHH). */
export type EstadoCalculoChip = {
  variant: 'ok' | 'aviso' | 'bloqueo';
  label: string;
};

/** Una fila de la grilla del paso Cálculo. */
export interface FilaCalculoTrabajador {
  trabajadorId: string;
  idPersona: number;
  rut: string;
  nombre: string;
  /** Etiqueta humana de AFP del trabajador (ej. "Cuprum"). */
  afp: string | null;
  /** Etiqueta humana de salud del trabajador (ej. "Fonasa"). */
  salud: string | null;
  /** Tipo de contrato humano (ej. "Indefinido"). */
  tipoContrato: string | null;
  /** Sueldo base con que entró al cálculo. */
  sueldoBase: number;

  totalHaberes: number;
  totalDescuentos: number;
  liquidoAPago: number;

  bases: BloqueBaseLegal;
  haberes: LineaDesgloseCalculo[];
  descuentosLegales: LineaDesgloseCalculo[];
  descuentosVoluntarios: LineaDesgloseCalculo[];
  cargosEmpleador: BloqueCargosEmpleador;

  estado: EstadoCalculoChip;
  tieneAdvertencias: boolean;
  tieneBloqueos: boolean;
  cuentaIssues: number;

  /** Diferencia de líquido con el mes anterior. `null`: no estaba. Sin definir: no se compara. */
  cambio?: number | null;
  /** La misma diferencia como fracción del líquido anterior. */
  cambioRelativo?: number | null;

  /** Referencia inmutable a la liquidación cruda para el modal de preview. */
  origen?: LiquidacionCalculada;
  /** BKL-09: fila resumida sin desglose hasta expandir o abrir preview. */
  detalleCargado?: boolean;
  idCalculoTrabajador?: number;
}

export function presentarFilaCalculoListado(fila: FilaCalculoTrabajadorListado): FilaCalculoTrabajador {
  const estadoMotor = fila.estado as MotorCalculoEstadoTrabajador;
  const tieneBloqueos = estadoMotor === 'con_bloqueos';
  const tieneAdvertencias = estadoMotor === 'con_advertencias';
  return {
    trabajadorId: fila.trabajadorId,
    idPersona: fila.idPersona,
    rut: fila.rut,
    nombre: fila.nombre,
    afp: null,
    salud: null,
    tipoContrato: null,
    sueldoBase: fila.sueldoBase,
    totalHaberes: fila.totalHaberes,
    totalDescuentos: fila.totalDescuentos,
    liquidoAPago: fila.liquidoAPago,
    bases: {
      baseImponiblePrevisional: fila.baseImponiblePrevisional,
      baseTributable: fila.baseTributable,
    },
    haberes: [],
    descuentosLegales: [],
    descuentosVoluntarios: [],
    cargosEmpleador: {
      sis: fila.cotizacionSis,
      sanna: fila.cotizacionSanna,
      ley16744: fila.cotizacionLey16744,
    },
    estado: presentarEstadoChip(estadoMotor),
    tieneAdvertencias,
    tieneBloqueos,
    cuentaIssues: fila.cuentaIssues,
    detalleCargado: fila.detalleCargado,
    idCalculoTrabajador: fila.idCalculoTrabajador,
  };
}

// -----------------------------------------------------------------------------
// Mapeo principal
// -----------------------------------------------------------------------------

/** Contexto adicional opcional (etiquetas humanas resueltas desde catálogos). */
export interface ContextoFilaCalculo {
  afp?: string | null;
  salud?: string | null;
  tipoContrato?: string | null;
  sueldoBase?: number | null;
}

/**
 * Convierte una liquidación cruda del motor en una `FilaCalculoTrabajador`
 * lista para la grilla.
 */
export function presentarFilaCalculo(
  liq: LiquidacionCalculada,
  ctx: ContextoFilaCalculo = {},
): FilaCalculoTrabajador {
  const sueldoBase =
    ctx.sueldoBase ?? liq.haberesImponibles.find((h) => h.codigo === 'SUELDO_BASE')?.monto ?? 0;

  const haberes: LineaDesgloseCalculo[] = [
    ...liq.haberesImponibles.map((linea) => mapearLineaHaber(linea, true)),
    ...liq.haberesNoImponibles.map((linea) => mapearLineaHaber(linea, false)),
  ];

  const descuentosLegales = mapearDescuentosLegales(liq);
  const descuentosVoluntarios = liq.descuentosVoluntarios.map(mapearLineaDescuento);

  const cuentaIssues = liq.issues.length;
  const tieneBloqueos = liq.estado === 'con_bloqueos';
  const tieneAdvertencias = liq.estado === 'con_advertencias';

  return {
    trabajadorId: String(liq.idPersona),
    idPersona: liq.idPersona,
    rut: liq.rut,
    nombre: liq.nombreCompleto || liq.rut,
    afp: ctx.afp ?? null,
    salud: ctx.salud ?? null,
    tipoContrato: ctx.tipoContrato ?? null,
    sueldoBase,
    totalHaberes: liq.totalHaberes,
    totalDescuentos: liq.totalDescuentos,
    liquidoAPago: liq.liquidoAPago,
    bases: {
      baseImponiblePrevisional: liq.baseImponiblePrevisional,
      baseTributable: liq.baseTributable,
    },
    haberes,
    descuentosLegales,
    descuentosVoluntarios,
    cargosEmpleador: {
      sis: liq.cotizacionSis,
      sanna: liq.cotizacionSanna,
      ley16744: liq.cotizacionLey16744,
      rentabilidadProtegida: liq.cotizacionRentabilidadProtegida,
      expectativaVida: liq.cotizacionExpectativaVida,
      cuentaIndividual: liq.cotizacionCuentaIndividualEmpleador,
      trabajoPesado: liq.cotizacionTrabajoPesadoEmpleador,
    },
    estado: presentarEstadoChip(liq.estado),
    tieneAdvertencias,
    tieneBloqueos,
    cuentaIssues,
    origen: liq,
  };
}

function mapearLineaHaber(
  linea: LineaLiquidacionCalculada,
  imponibleDefault: boolean,
): LineaDesgloseCalculo {
  const imponible = linea.imponible ?? imponibleDefault;
  const tributable = linea.tributable ?? imponible;
  return {
    codigo: linea.codigo,
    descripcion: linea.descripcion,
    monto: linea.monto,
    etiqueta: textoImponibilidad(imponible, tributable),
    tasa: null,
    base: null,
  };
}

function mapearLineaDescuento(linea: LineaLiquidacionCalculada): LineaDesgloseCalculo {
  return {
    codigo: linea.codigo,
    descripcion: linea.descripcion,
    monto: linea.monto,
    etiqueta: null,
    tasa: null,
    base: null,
  };
}

/**
 * Para los descuentos legales, además del nombre y monto, agregamos la
 * tasa y base implícitas a partir de los campos directos de
 * `LiquidacionCalculada` (cotizacionAfp, cotizacionSalud, ...). Si el
 * motor agrega más conceptos legales (p.ej. impuesto único, aportes
 * solidarios) los incluimos preservando el orden del motor.
 */
function mapearDescuentosLegales(liq: LiquidacionCalculada): LineaDesgloseCalculo[] {
  const baseImp = liq.baseImponiblePrevisional;
  const baseTrib = liq.baseTributable;

  return liq.descuentosLegales.map<LineaDesgloseCalculo>((linea) => {
    const monto = linea.monto;
    let tasa: number | null = null;
    let base: number | null = null;
    switch (linea.codigo) {
      case 'AFP':
        tasa = baseImp > 0 ? round4(monto / baseImp) : null;
        base = baseImp;
        break;
      case 'TRABAJO_PESADO':
      case 'SALUD':
        tasa = baseImp > 0 ? round4(monto / baseImp) : null;
        base = baseImp;
        break;
      case 'AFC':
        // AFC se calcula sobre min(baseImp, topeCesantia). Usamos baseImp
        // como aproximación visible (la tasa efectiva queda correcta).
        tasa = baseImp > 0 ? round4(monto / baseImp) : null;
        base = baseImp;
        break;
      case 'IMPUESTO_UNICO':
        tasa = baseTrib > 0 ? round4(monto / baseTrib) : null;
        base = baseTrib;
        break;
      default:
        // Otros descuentos legales (no estándar): mostrar sin fórmula.
        break;
    }
    return {
      codigo: linea.codigo,
      descripcion: linea.descripcion,
      monto,
      etiqueta: null,
      tasa,
      base,
    };
  });
}

function textoImponibilidad(imponible: boolean, tributable: boolean): string {
  if (imponible) return tributable ? 'Imponible' : 'Imponible, no tributable';
  return tributable ? 'No imponible, tributable' : 'No imponible';
}

function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

// -----------------------------------------------------------------------------
// Etiquetas humanas (lenguaje RRHH)
// -----------------------------------------------------------------------------

export function presentarEstadoChip(estado: MotorCalculoEstadoTrabajador): EstadoCalculoChip {
  switch (estado) {
    case 'calculado_preliminar':
      return { variant: 'ok', label: 'Calculado' };
    case 'con_advertencias':
      return { variant: 'aviso', label: 'Con observaciones' };
    case 'con_bloqueos':
      return { variant: 'bloqueo', label: 'Por corregir' };
    default: {
      const _exhaustive: never = estado;
      return _exhaustive;
    }
  }
}

// -----------------------------------------------------------------------------
// Columnas y filtros para la grilla
// -----------------------------------------------------------------------------

const sumar = (filas: readonly FilaCalculoTrabajador[], monto: (f: FilaCalculoTrabajador) => number) =>
  formatearClp(filas.reduce((total, fila) => total + monto(fila), 0));

/** La columna «Cambio» solo existe si hay un mes anterior con qué comparar. */
export function columnasCalculo(
  mesAnterior: string | null,
  cambioTotal: { filas: number; texto: string } | null = null,
): DataGridColumn<FilaCalculoTrabajador>[] {
  const monto = {
    type: 'number',
    minWidth: '7.4rem',
    align: 'right',
    destacada: true,
    sortable: true,
  } as const;
  const cambio: DataGridColumn<FilaCalculoTrabajador> = {
    id: 'cambio',
    header: 'Cambio',
    field: 'cambio',
    type: 'number',
    minWidth: '7.4rem',
    align: 'right',
    priorityResponsive: 'primary',
    sinTituloEnMovil: true,
    sortable: true,
    // Aparece al terminar de leer el mes anterior: fija, para que no dependa de lo guardado.
    hideable: false,
    ayuda: `Cuánto subió o bajó el líquido respecto de ${mesAnterior}.`,
    // Incluye a quienes salieron de la nómina, así que solo corresponde a la lista completa.
    total: (filas) => (filas.length === cambioTotal?.filas ? cambioTotal.texto : ''),
  };
  return [
    {
      id: 'trabajador',
      header: 'Trabajador',
      field: 'nombre',
      type: 'text',
      minWidth: '13rem',
      priorityResponsive: 'primary',
      hideable: false,
      sortable: true,
    },
    {
      id: 'afp',
      header: 'AFP',
      field: 'afp',
      type: 'text',
      minWidth: '5.6rem',
      widthClass: 'data-grid-solo-ancho',
      priorityResponsive: 'tertiary',
      sortable: true,
    },
    {
      id: 'salud',
      header: 'Salud',
      field: 'salud',
      type: 'text',
      minWidth: '5.8rem',
      widthClass: 'data-grid-solo-ancho',
      priorityResponsive: 'tertiary',
      sortable: true,
    },
    {
      ...monto,
      id: 'haberes',
      header: 'Haberes',
      field: 'totalHaberes',
      priorityResponsive: 'tertiary',
      ayuda: 'Todo lo que recibe antes de los descuentos.',
      total: (filas) => sumar(filas, (f) => f.totalHaberes),
    },
    {
      ...monto,
      id: 'descuentos',
      header: 'Descuentos',
      field: 'totalDescuentos',
      priorityResponsive: 'tertiary',
      ayuda: 'AFP, salud, seguro de cesantía, impuesto y otros descuentos del trabajador.',
      total: (filas) => sumar(filas, (f) => f.totalDescuentos),
    },
    {
      ...monto,
      id: 'liquido',
      header: 'Líquido',
      field: 'liquidoAPago',
      priorityResponsive: 'primary',
      ayuda: 'Lo que se le paga: haberes menos descuentos.',
      total: (filas) => sumar(filas, (f) => f.liquidoAPago),
    },
    ...(mesAnterior ? [cambio] : []),
    {
      id: 'estado',
      header: 'Estado',
      field: 'tieneAdvertencias',
      type: 'text',
      minWidth: '9rem',
      priorityResponsive: 'secondary',
      sinTituloEnMovil: true,
      sortable: false,
    },
    {
      id: 'acciones',
      header: 'Acciones',
      type: 'text',
      minWidth: mesAnterior ? '8.4rem' : '6.4rem',
      align: 'center',
      priorityResponsive: 'secondary',
      sortable: false,
      hideable: false,
    },
  ];
}

export type PestanaCalculo = 'todos' | 'observaciones' | 'cambios';

/** Desde cuánto conviene mirar un cambio de líquido. */
const CAMBIO_RELEVANTE = 0.1;

const CONDICION_PESTANA: Readonly<
  Record<PestanaCalculo, (fila: FilaCalculoTrabajador) => boolean>
> = {
  todos: () => true,
  observaciones: (fila) => fila.tieneAdvertencias || fila.tieneBloqueos,
  cambios: (fila) => Math.abs(fila.cambioRelativo ?? 0) > CAMBIO_RELEVANTE,
};

export function filasDePestana(
  filas: readonly FilaCalculoTrabajador[],
  pestana: PestanaCalculo,
): FilaCalculoTrabajador[] {
  return filas.filter(CONDICION_PESTANA[pestana]);
}

export function pestanasCalculo(
  filas: readonly FilaCalculoTrabajador[],
  conComparacion: boolean,
): GridPestana[] {
  const pestana = (id: PestanaCalculo, label: string): GridPestana => ({
    id,
    label,
    count: filasDePestana(filas, id).length,
  });
  return [
    pestana('todos', 'Todos'),
    pestana('observaciones', 'Con observaciones'),
    ...(conComparacion ? [pestana('cambios', 'Cambiaron más de 10 %')] : []),
  ];
}

export function tonoEstadoCalculo(estado: EstadoCalculoChip): EstadoTono {
  const tonos: Record<EstadoCalculoChip['variant'], EstadoTono> = {
    ok: 'listo',
    aviso: 'pendiente',
    bloqueo: 'critico',
  };
  return tonos[estado.variant];
}

type FiltroEstadoCalculoValue = 'ok' | 'aviso' | 'bloqueo';

const OPCIONES_FILTRO_ESTADO_CALCULO: ReadonlyArray<{
  label: string;
  value: FiltroEstadoCalculoValue;
}> = [
  { label: 'Calculado', value: 'ok' },
  { label: 'Con observaciones', value: 'aviso' },
  { label: 'Por corregir', value: 'bloqueo' },
];

function predicadoEstadoCalculo(
  fila: FilaCalculoTrabajador,
  valor: FiltroEstadoCalculoValue,
): boolean {
  return fila.estado.variant === valor;
}

function predicadoBusquedaTrabajador(
  fila: FilaCalculoTrabajador,
  valor: DataGridFilterValue,
): boolean {
  const termino = String(valor ?? '').trim().toLowerCase();
  if (!termino) return true;
  const tokens = termino.split(/\s+/).filter(Boolean);
  const texto = `${fila.nombre} ${fila.rut}`.toLowerCase();
  return tokens.every((token) => texto.includes(token));
}

export function construirFiltrosCalculo(): DataGridFilter<FilaCalculoTrabajador>[] {
  return [
    {
      id: 'busqueda',
      label: 'Trabajador',
      field: 'nombre',
      type: 'text',
      operator: 'contains',
      matchMode: 'tokens',
      placeholder: 'Nombre o RUT',
      predicate: (row, valor) => predicadoBusquedaTrabajador(row, valor),
    },
    {
      id: 'estado',
      label: 'Estado',
      field: 'estado',
      type: 'select',
      operator: 'equals',
      emptyLabel: 'Todos',
      options: OPCIONES_FILTRO_ESTADO_CALCULO.map((o) => ({ label: o.label, value: o.value })),
      predicate: (row, valor) => {
        if (typeof valor !== 'string' || valor.length === 0) return true;
        return predicadoEstadoCalculo(row, valor as FiltroEstadoCalculoValue);
      },
    },
  ];
}

// -----------------------------------------------------------------------------
// Detalle lateral: el desglose como lista plana de bloques
// -----------------------------------------------------------------------------

export interface LineaBloqueDesglose {
  id: string;
  concepto: string;
  nota: string;
  monto: string;
  esTotal: boolean;
}

export interface BloqueDesglose {
  titulo: string;
  lineas: LineaBloqueDesglose[];
}

export function bloquesDesgloseCalculo(fila: FilaCalculoTrabajador): BloqueDesglose[] {
  const haberes = fila.haberes.map((l) => lineaDesglose(l, l.etiqueta ?? ''));
  const descuentos = [
    ...fila.descuentosLegales.map((l) => lineaDesglose(l, notaTasa(l))),
    ...fila.descuentosVoluntarios.map((l) => lineaDesglose(l, '')),
  ];
  return [
    {
      titulo: 'Haberes',
      lineas: [...haberes, lineaSimple('Total haberes', fila.totalHaberes, true)],
    },
    {
      titulo: 'Descuentos',
      lineas: [...descuentos, lineaSimple('Total descuentos', fila.totalDescuentos, true)],
    },
    { titulo: '', lineas: [lineaSimple('Líquido a pago', fila.liquidoAPago, true)] },
    {
      titulo: 'Bases del cálculo',
      lineas: [
        lineaSimple('Imponible para AFP y salud', fila.bases.baseImponiblePrevisional),
        lineaSimple('Renta tributable', fila.bases.baseTributable),
      ],
    },
    {
      titulo: 'Aportes del empleador, no afectan el líquido',
      lineas: [
        lineaSimple('Seguro de invalidez y sobrevivencia (SIS)', fila.cargosEmpleador.sis),
        lineaSimple('Ley SANNA', fila.cargosEmpleador.sanna),
        lineaSimple('Mutual', fila.cargosEmpleador.ley16744),
        ...lineasReforma(fila.cargosEmpleador),
      ],
    },
  ];
}

function lineasReforma(cargos: BloqueCargosEmpleador): LineaBloqueDesglose[] {
  const aportes: [string, number | undefined][] = [
    ['Rentabilidad protegida', cargos.rentabilidadProtegida],
    ['Expectativa de vida', cargos.expectativaVida],
    ['Cuenta individual empleador', cargos.cuentaIndividual],
    ['Trabajo pesado', cargos.trabajoPesado],
  ];
  return aportes.flatMap(([concepto, monto]) =>
    monto != null && monto > 0 ? [lineaSimple(concepto, monto)] : [],
  );
}

function lineaDesglose(linea: LineaDesgloseCalculo, nota: string): LineaBloqueDesglose {
  return {
    id: linea.codigo,
    concepto: nombreConceptoCalculo(linea.codigo, linea.descripcion),
    nota,
    monto: formatearClp(linea.monto),
    esTotal: false,
  };
}

function lineaSimple(concepto: string, monto: number, esTotal = false): LineaBloqueDesglose {
  return { id: concepto, concepto, nota: '', monto: formatearClp(monto), esTotal };
}

function notaTasa(linea: LineaDesgloseCalculo): string {
  if (linea.tasa == null || linea.base == null) return '';
  const porcentaje = (linea.tasa * 100).toLocaleString('es-CL', {
    maximumFractionDigits: 2,
  });
  return `${porcentaje} % de ${formatearClp(linea.base)}`;
}
