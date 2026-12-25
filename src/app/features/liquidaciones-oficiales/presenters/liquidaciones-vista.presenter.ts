import { normalizarEtiquetaConceptoDocumento } from '../../../shared/components/documento-liquidacion-sheet';
import { textoBusqueda } from '../../../shared/dominio/busqueda';
import { formatearClp } from '../../../shared/dominio/moneda';
import { formatearPeriodo } from '../../../shared/dominio/periodo';
import type { EmpleadoListado } from '../../empleados/models/empleado-listado.model';
import type { FilaLiquidacionInterna } from '../../nomina-mensual/presenters/nomina-liquidaciones-internas.presenter';
import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import { tieneLiquidaciones } from '../../nomina-mensual/rules/admin-nominas.rules';
import type {
  LiquidacionConcepto,
  LiquidacionTrabajador,
} from '../models/liquidacion-oficial.model';
import type {
  AccionLiquidacion,
  DocumentoLiquidacionVista,
  EstadoLiquidacionVista,
  LineaLiquidacionVista,
  LiquidacionFila,
  VistaLiquidaciones,
} from '../models/liquidacion-vista.model';
import { esAporteReferenciaEmpleador } from '../rules/liquidacion-detalle-panel.rules';
import { liquidacionPagada, type PagoAnterior } from '../rules/pago-anterior.rules';
import {
  estadoInicialLiquidacionUi,
  type LiquidacionAccionUiEstado,
} from '../rules/liquidaciones-acciones-ui.rules';

export const ETIQUETAS_ESTADO_LIQUIDACION: Readonly<Record<EstadoLiquidacionVista, string>> = {
  autorizar: 'Falta autorizar',
  rectificar: 'Por rectificar',
  pagar: 'Por pagar',
  pagada: 'Pagada',
};

const ORDEN_ESTADO: Readonly<Record<EstadoLiquidacionVista, number>> = {
  autorizar: 0,
  rectificar: 1,
  pagar: 2,
  pagada: 3,
};

const ESTADO_VISTA: Readonly<Record<LiquidacionAccionUiEstado, EstadoLiquidacionVista>> = {
  pendiente_autorizar: 'autorizar',
  rectificacion_solicitada: 'rectificar',
  autorizada: 'pagar',
  pago_registrado: 'pagada',
  documento_enviado: 'pagada',
};

/** «1 persona», «3 personas». */
export function plural(cantidad: number, uno: string, varios: string): string {
  return `${cantidad} ${cantidad === 1 ? uno : varios}`;
}

export function presentarLiquidaciones(
  liquidaciones: readonly LiquidacionTrabajador[],
  empleados: ReadonlyMap<number, Pick<EmpleadoListado, 'departamento' | 'cargo' | 'rut'>>,
  pagosAnteriores: ReadonlyMap<number, PagoAnterior> = new Map(),
): LiquidacionFila[] {
  return liquidaciones
    .map((liquidacion) =>
      presentarFila(
        liquidacion,
        empleados,
        pagosAnteriores.get(liquidacion.idLiquidacionTrabajador) ?? null,
      ),
    )
    .sort((a, b) => a.ordenEstado - b.ordenEstado || a.nombre.localeCompare(b.nombre, 'es'));
}

function presentarFila(
  liquidacion: LiquidacionTrabajador,
  empleados: ReadonlyMap<number, Pick<EmpleadoListado, 'departamento' | 'cargo' | 'rut'>>,
  pagoAnterior: PagoAnterior | null,
): LiquidacionFila {
  const empleado = empleados.get(liquidacion.idPersona ?? -1);
  const estadoRevision = estadoInicialLiquidacionUi(liquidacion);
  const estado = ESTADO_VISTA[estadoRevision];
  const pagada = liquidacionPagada(liquidacion);
  const porPagar = pagada ? 0 : Math.max(0, liquidacion.liquidoPagar - (pagoAnterior?.monto ?? 0));
  const saldada = pagada || (!!pagoAnterior && porPagar === 0);
  const yaPagada = saldada && !pagada;
  const estadoVisible = yaPagada ? 'pagada' : estado;
  const rut = empleado?.rut || liquidacion.rut || '—';
  return {
    id: liquidacion.idLiquidacionTrabajador,
    nombre: liquidacion.nombreTrabajador,
    rut,
    departamento: liquidacion.centroCosto || empleado?.departamento || 'Sin departamento',
    cargo: liquidacion.cargo || empleado?.cargo || '—',
    estado,
    estadoTexto: yaPagada ? 'Ya pagada' : ETIQUETAS_ESTADO_LIQUIDACION[estado],
    ordenEstado: ORDEN_ESTADO[estadoVisible],
    estadoRevision,
    pagada,
    pagoAnterior,
    saldada,
    porPagar,
    estadoVisible,
    notaEstado: !pagoAnterior
      ? ''
      : saldada
        ? `Con la versión ${pagoAnterior.version}`
        : 'Falta una diferencia',
    pagadaEl: liquidacion.fechaPago ?? (yaPagada ? (pagoAnterior?.fecha ?? '') : ''),
    haberes: liquidacion.totalHaberes,
    descuentos: liquidacion.totalDescuentos,
    liquido: liquidacion.liquidoPagar,
    busqueda: textoBusqueda([liquidacion.nombreTrabajador], rut),
    liquidacion,
  };
}

export function liquidacionesDeVista(
  filas: readonly LiquidacionFila[],
  vista: VistaLiquidaciones,
): LiquidacionFila[] {
  if (vista === 'todas') return [...filas];
  return filas.filter((fila) => fila.saldada === (vista === 'pagadas'));
}

export const totalPorPagar = (filas: readonly LiquidacionFila[]): number =>
  filas.reduce((total, fila) => total + fila.porPagar, 0);

export const totalLiquido = (filas: readonly LiquidacionFila[]): number =>
  filas.reduce((total, fila) => total + fila.liquido, 0);

/** Siguiente paso de una liquidación; `null` si no queda nada por hacer desde el listado. */
export function accionSiguiente(
  fila: LiquidacionFila,
): Exclude<AccionLiquidacion, 'enviar_documento' | 'solicitar_rectificacion'> | null {
  switch (fila.estado) {
    case 'autorizar':
      return 'autorizar';
    case 'pagar':
      return fila.saldada ? null : 'registrar_pago';
    case 'rectificar':
      return 'rectificar_nomina';
    default:
      return null;
  }
}

export interface AvisoLiquidaciones {
  contexto: string;
  titulo: string;
  detalle: string;
  cantidad: number;
  accion: { tipo: 'autorizar' | 'registrar_pago'; label: string; filas: LiquidacionFila[] } | null;
}

/** Lo que falta para terminar los pagos del mes; `null` cuando está todo pagado. */
export function avisoLiquidaciones(
  filas: readonly LiquidacionFila[],
  opciones: { sinLiquidacion: number; puedeEscribir: boolean },
): AvisoLiquidaciones | null {
  const falta = liquidacionesDeVista(filas, 'por-pagar');
  const yaPagadas = filas.filter((fila) => fila.saldada && !fila.pagada).length;
  const { sinLiquidacion } = opciones;
  const detalleSinLiquidacion = sinLiquidacion
    ? `${plural(sinLiquidacion, 'trabajador', 'trabajadores')} de la nómina no ${sinLiquidacion === 1 ? 'tiene' : 'tienen'} liquidación.`
    : '';
  if (falta.length === 0) {
    if (!sinLiquidacion) return null;
    return {
      contexto: 'Faltan liquidaciones',
      titulo: detalleSinLiquidacion,
      detalle: 'Revise la dotación y el cálculo de la nómina.',
      cantidad: sinLiquidacion,
      accion: null,
    };
  }

  const porAutorizar = falta.filter((fila) => fila.estado === 'autorizar');
  const porPagar = falta.filter((fila) => fila.estado === 'pagar');
  const porRectificar = falta.filter((fila) => fila.estado === 'rectificar').length;
  const accion = !opciones.puedeEscribir
    ? null
    : porAutorizar.length
      ? {
          tipo: 'autorizar' as const,
          label: `Autorizar ${plural(porAutorizar.length, 'liquidación', 'liquidaciones')}`,
          filas: porAutorizar,
        }
      : porPagar.length
        ? {
            tipo: 'registrar_pago' as const,
            label: `Registrar ${plural(porPagar.length, 'pago', 'pagos')}`,
            filas: porPagar,
          }
        : null;
  return {
    contexto: falta.length === 1 ? 'Falta 1 pago' : `Faltan ${falta.length} pagos`,
    titulo: `Quedan ${formatearClp(totalPorPagar(falta))} por pagar`,
    detalle: [
      porAutorizar.length ? `${porAutorizar.length} sin autorizar.` : '',
      yaPagadas
        ? `${plural(yaPagadas, 'ya se pagó', 'ya se pagaron')} con una versión anterior.`
        : '',
      porRectificar ? `${porRectificar} por rectificar en la nómina.` : '',
      detalleSinLiquidacion,
    ]
      .filter(Boolean)
      .join(' '),
    cantidad: falta.length,
    accion,
  };
}

/** Haberes, descuentos y aportes de la empresa a partir de los conceptos guardados. */
export function presentarDocumento(
  conceptos: readonly LiquidacionConcepto[],
  totales: { haberes: number; liquido: number },
): DocumentoLiquidacionVista {
  const haberes: LineaLiquidacionVista[] = [];
  const descuentos: LineaLiquidacionVista[] = [];
  const aportes: LineaLiquidacionVista[] = [];
  for (const concepto of [...conceptos].sort((a, b) => a.orden - b.orden)) {
    if (concepto.monto === 0) continue;
    const lista = esAporteReferenciaEmpleador(concepto)
      ? aportes
      : concepto.tipo === 'haber'
        ? haberes
        : descuentos;
    lista.push({
      nombre: normalizarEtiquetaConceptoDocumento(concepto.nombre),
      nota: notaConcepto(concepto),
      monto: concepto.monto,
    });
  }
  return {
    haberes,
    descuentos,
    aportes,
    totalAportes: aportes.reduce((total, linea) => total + linea.monto, 0),
    porcentajeLiquido:
      totales.haberes > 0 ? Math.round((totales.liquido / totales.haberes) * 100) : null,
  };
}

function notaConcepto({ base, tasa }: LiquidacionConcepto): string {
  if (!tasa) return '';
  const porcentaje = `${tasa.toLocaleString('es-CL', { maximumFractionDigits: 2 })} %`;
  return base ? `${porcentaje} de ${formatearClp(base)}` : porcentaje;
}

/** Nóminas que se pueden abrir aquí: con liquidaciones, o reabiertas a la espera de otra versión. */
export function nominasConLiquidacion(
  resumenes: readonly NominaPeriodoResumen[],
): NominaPeriodoResumen[] {
  return resumenes
    .filter(
      (nomina) =>
        (tieneLiquidaciones(nomina.estado) || nomina.estado === 'reabierta') &&
        !!nomina.evidenciaCalculo?.idCalculoPeriodo,
    )
    .sort(
      (a, b) =>
        b.periodo.localeCompare(a.periodo) ||
        Number(b.naturaleza === 'liquidacion_legal') - Number(a.naturaleza === 'liquidacion_legal'),
    );
}

/** La nómina pedida, si no la del mes de trabajo y si no la más reciente. */
export function elegirNomina(
  nominas: readonly NominaPeriodoResumen[],
  pedido: { idNomina: string | null; periodo: string },
): NominaPeriodoResumen | null {
  if (pedido.idNomina) return nominas.find((nomina) => nomina.id === pedido.idNomina) ?? null;
  return nominas.find((nomina) => nomina.periodo === pedido.periodo) ?? nominas[0] ?? null;
}

/** Nómina principal del mes anterior y del siguiente que tienen liquidaciones. */
export function nominasVecinas(
  nominas: readonly NominaPeriodoResumen[],
  periodo: string,
): { anterior: NominaPeriodoResumen | null; siguiente: NominaPeriodoResumen | null } {
  const posteriores = [...nominas].filter((nomina) => nomina.periodo > periodo);
  const cercano = posteriores.at(-1)?.periodo;
  return {
    anterior: nominas.find((nomina) => nomina.periodo < periodo) ?? null,
    siguiente: posteriores.find((nomina) => nomina.periodo === cercano) ?? null,
  };
}

/** Por qué no hay nada que mostrar y qué hacer. */
export function textoSinLiquidaciones(resumenes: readonly NominaPeriodoResumen[]): {
  titulo: string;
  descripcion: string;
} {
  if (resumenes.length === 0) {
    return {
      titulo: 'Todavía no hay liquidaciones',
      descripcion: 'Aparecen aquí cuando cree la nómina del mes y complete su último paso.',
    };
  }
  const [reciente] = [...resumenes].sort((a, b) => b.periodo.localeCompare(a.periodo));
  return {
    titulo: 'Todavía no hay liquidaciones',
    descripcion: `La nómina de ${formatearPeriodo(reciente.periodo).toLowerCase()} está en proceso. Complete su último paso para crearlas.`,
  };
}

/** Versión que se abre al entrar: la vigente o, si la nómina está cerrada, la última. */
export function versionInicial(
  versiones: readonly FilaLiquidacionInterna[],
): FilaLiquidacionInterna | null {
  return versiones.find((version) => version.clasificacion === 'vigente') ?? versiones[0] ?? null;
}

export type ConfirmacionLiquidaciones =
  'autorizar' | 'enviar_documento' | 'solicitar_rectificacion' | 'imprimir' | 'generar';

/** Qué se va a hacer y qué pasa después, antes de confirmar. */
export function textosConfirmacion(
  accion: ConfirmacionLiquidaciones,
  filas: readonly LiquidacionFila[],
  versionSiguiente = 1,
): { titulo: string; mensaje: string; boton: string } {
  const una = filas.length === 1;
  const quien = una ? `la liquidación de ${filas[0].nombre}` : `${filas.length} liquidaciones`;
  switch (accion) {
    case 'autorizar': {
      const yaPagadas = filas.filter((fila) => fila.saldada).length;
      const avisoPago = !yaPagadas
        ? 'Después de autorizar se puede registrar el pago.'
        : una
          ? 'Ya se pagó con una versión anterior: no la pague otra vez.'
          : `${plural(yaPagadas, 'ya se pagó', 'ya se pagaron')} con una versión anterior: no las pague otra vez.`;
      return {
        titulo: `Autorizar ${quien}`,
        mensaje: `${una ? 'Líquido' : 'Suman'} ${formatearClp(totalLiquido(filas))}. ${avisoPago}`,
        boton: una ? 'Autorizar' : `Autorizar ${filas.length}`,
      };
    }
    case 'enviar_documento':
      return {
        titulo: `Marcar como entregada ${quien}`,
        mensaje:
          'Deja constancia de que la persona recibió su comprobante. No envía nada por correo.',
        boton: 'Marcar entregada',
      };
    case 'solicitar_rectificacion':
      return {
        titulo: `Solicitar rectificación de ${quien}`,
        mensaje: 'La liquidación no cambia hasta que se rectifique la nómina.',
        boton: 'Solicitar rectificación',
      };
    case 'imprimir': {
      const borradores = filas.filter((fila) => fila.estado === 'autorizar').length;
      return {
        titulo: `Imprimir ${quien}`,
        mensaje: [
          'Se abre la ventana de impresión, donde también puede guardar un PDF. Queda registrada la emisión, con fecha y usuario.',
          una && borradores ? 'Saldrá con la marca BORRADOR porque falta autorizarla.' : '',
          !una && borradores
            ? `Las que faltan por autorizar (${borradores}) saldrán con la marca BORRADOR.`
            : '',
        ]
          .filter(Boolean)
          .join(' '),
        boton: una ? 'Imprimir' : `Imprimir ${filas.length}`,
      };
    }
    case 'generar':
      return {
        titulo: `Generar la versión ${versionSiguiente}`,
        mensaje:
          versionSiguiente > 1
            ? 'Toma el cálculo vigente de la nómina. La versión anterior queda guardada como superada y las nuevas se autorizan otra vez.'
            : 'Crea una liquidación por persona con el cálculo vigente de la nómina.',
        boton: 'Generar',
      };
  }
}
