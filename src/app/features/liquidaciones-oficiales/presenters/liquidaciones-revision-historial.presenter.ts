import { formatearFecha, formatearFechaHora } from '../../../shared/dominio/fecha';
import type {
  LiquidacionEmision,
  LiquidacionRevisionEvento,
  LiquidacionTrabajador,
} from '../models/liquidacion-oficial.model';
import type { LiquidacionAccionUiTipo } from '../rules/liquidaciones-acciones-ui.rules';
import { etiquetaFormaPago, parseFormaPago } from '../rules/liquidaciones-pago.rules';

/** Algo que se hizo con una liquidación, en palabras de RRHH. */
export interface MovimientoLiquidacion {
  id: string;
  accion: string;
  /** Ej.: «Transferencia, 30-11-2026». */
  detalle: string;
  usuario: string;
  fecha: string;
  ordenIso: string;
  trabajador: string;
}

const ETIQUETAS_ACCION: Readonly<Record<LiquidacionAccionUiTipo, string>> = {
  autorizar: 'Autorizada',
  registrar_pago: 'Pagada',
  enviar_documento: 'Entregada al trabajador',
  solicitar_rectificacion: 'Rectificación solicitada',
};

/** Dónde quedaba cada acción en las liquidaciones anteriores a la tabla de eventos. */
const METADATA_ANTIGUA: Readonly<Record<LiquidacionAccionUiTipo, string>> = {
  autorizar: 'autorizacion',
  registrar_pago: 'pago',
  enviar_documento: 'documentoEntrega',
  solicitar_rectificacion: 'rectificacionSolicitada',
};

type Trabajador = Pick<
  LiquidacionTrabajador,
  'idLiquidacionTrabajador' | 'nombreTrabajador' | 'metadata'
>;

export interface HistorialLiquidaciones {
  eventos: readonly LiquidacionRevisionEvento[];
  emisiones: readonly LiquidacionEmision[];
  trabajadores: readonly Trabajador[];
}

/** Une revisión e impresiones de una o varias liquidaciones, lo más reciente primero. */
export function presentarHistorial(historial: HistorialLiquidaciones): MovimientoLiquidacion[] {
  const nombres = new Map(
    historial.trabajadores.map((t) => [t.idLiquidacionTrabajador, t.nombreTrabajador]),
  );
  const conEventos = new Set(historial.eventos.map((evento) => evento.idLiquidacionTrabajador));
  const nombre = (id: number) => nombres.get(id) ?? 'Trabajador no informado';

  return [
    ...historial.eventos.map((evento) =>
      movimiento({
        id: `evento-${evento.idLiquidacionRevisionEvento}`,
        accion: ETIQUETAS_ACCION[evento.accion as LiquidacionAccionUiTipo] ?? 'Cambio registrado',
        detalle: evento.accion === 'registrar_pago' ? detallePago(evento.metadata) : '',
        usuario: evento.usuarioLabel,
        ordenIso: evento.registradoEn,
        trabajador: nombre(evento.idLiquidacionTrabajador),
      }),
    ),
    ...historial.emisiones.map((emision) =>
      movimiento({
        id: `emision-${emision.idLiquidacionEmision}`,
        accion: emision.canal === 'impresion_navegador' ? 'Impresa o guardada en PDF' : 'Vista',
        detalle: `versión ${emision.versionLiquidacion}`,
        usuario: emision.usuarioLabel,
        ordenIso: emision.emitidoEn,
        trabajador: nombre(emision.idLiquidacionTrabajador),
      }),
    ),
    ...historial.trabajadores
      .filter((trabajador) => !conEventos.has(trabajador.idLiquidacionTrabajador))
      .flatMap(movimientosAntiguos),
  ].sort((a, b) => b.ordenIso.localeCompare(a.ordenIso));
}

function movimiento(datos: Omit<MovimientoLiquidacion, 'fecha'>): MovimientoLiquidacion {
  return {
    ...datos,
    usuario: datos.usuario?.trim() || 'Usuario no informado',
    fecha: formatearFechaHora(datos.ordenIso),
  };
}

function detallePago(metadata: Record<string, unknown>): string {
  const forma = parseFormaPago(metadata['formaPago']);
  const fecha = metadata['fechaPago'];
  return [
    forma ? etiquetaFormaPago(forma) : '',
    typeof fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? formatearFecha(fecha) : '',
  ]
    .filter(Boolean)
    .join(', ');
}

function movimientosAntiguos(trabajador: Trabajador): MovimientoLiquidacion[] {
  return Object.entries(METADATA_ANTIGUA).flatMap(([accion, clave]) => {
    const dato = trabajador.metadata[clave] as Record<string, unknown> | null | undefined;
    const registradoEn = dato?.['registradoEn'];
    const usuario = dato?.['usuarioNombre'];
    if (typeof registradoEn !== 'string' || typeof usuario !== 'string') return [];
    return [
      movimiento({
        id: `anterior-${trabajador.idLiquidacionTrabajador}-${accion}`,
        accion: ETIQUETAS_ACCION[accion as LiquidacionAccionUiTipo],
        detalle: '',
        usuario,
        ordenIso: registradoEn,
        trabajador: trabajador.nombreTrabajador,
      }),
    ];
  });
}
