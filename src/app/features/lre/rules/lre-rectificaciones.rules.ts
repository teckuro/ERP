import type {
  LiquidacionConcepto,
  LiquidacionTrabajador,
} from '../../liquidaciones-oficiales/models/liquidacion-oficial.model';
import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import { nominasConLiquidacionesDisponibles } from '../../nomina-mensual/rules/nomina-liquidaciones-internas-ui.rules';

/** Liquidación de una persona con sus conceptos. */
export interface DetalleLiquidacion {
  trabajador: LiquidacionTrabajador;
  conceptos: readonly LiquidacionConcepto[];
}

export interface RectificacionLibro {
  idNomina: string;
  /** Todas las personas que rectificó, aunque alguna haya quedado sin diferencia. */
  idsPersona: ReadonlySet<number>;
  detalles: readonly DetalleLiquidacion[];
}

export interface DetalleLibro extends DetalleLiquidacion {
  /** Nómina de la rectificación aplicada; `null` si vale la original tal cual. */
  idNominaRectificacion: string | null;
}

/** Rectificaciones con liquidaciones de una nómina, la más reciente primero. */
export function rectificacionesDe(
  idNominaOriginal: string,
  nominas: readonly NominaPeriodoResumen[],
): NominaPeriodoResumen[] {
  return nominasConLiquidacionesDisponibles(nominas)
    .filter((n) => n.naturaleza === 'rectificacion' && n.nominaOrigenId === idNominaOriginal)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * El Libro se declara por mes completo (M20): cada persona va una vez, con su liquidación original
 * más la diferencia de la rectificación. Las rectificaciones se calculan contra la original, así
 * que por persona vale solo la más reciente, igual que en Pagos y Reportes.
 *
 * `rectificaciones`: la más reciente primero.
 */
export function unirRectificaciones(
  original: readonly DetalleLiquidacion[],
  rectificaciones: readonly RectificacionLibro[],
): DetalleLibro[] {
  const usadas = new Set<DetalleLiquidacion>();
  const unidas = original.map((detalle): DetalleLibro => {
    const { idPersona } = detalle.trabajador;
    const vigente =
      idPersona == null ? undefined : rectificaciones.find((r) => r.idsPersona.has(idPersona));
    const diferencia = vigente?.detalles.find((d) => d.trabajador.idPersona === idPersona);
    if (!vigente || !diferencia) return { ...detalle, idNominaRectificacion: null };
    usadas.add(diferencia);
    return { ...sumarDetalles(detalle, diferencia), idNominaRectificacion: vigente.idNomina };
  });
  // Nadie se pierde: quien no está en la original va con lo que diga su rectificación.
  const originales = new Set(original.map((d) => d.trabajador.idPersona));
  const agregadas = rectificaciones.flatMap((r) =>
    r.detalles
      .filter((d) => !usadas.has(d) && !originales.has(d.trabajador.idPersona))
      .map((d): DetalleLibro => ({ ...d, idNominaRectificacion: r.idNomina })),
  );
  return [...unidas, ...agregadas];
}

function sumarDetalles(
  original: DetalleLiquidacion,
  diferencia: DetalleLiquidacion,
): DetalleLiquidacion {
  const a = original.trabajador;
  const b = diferencia.trabajador;
  return {
    trabajador: {
      ...a,
      // Los días de la rectificación son los del mes ya corregido, no una diferencia.
      diasTrabajados: b.diasTrabajados ?? a.diasTrabajados,
      baseImponible: sumar(a.baseImponible, b.baseImponible),
      baseTributable: sumar(a.baseTributable, b.baseTributable),
      totalHaberes: sumar(a.totalHaberes, b.totalHaberes),
      totalDescuentos: sumar(a.totalDescuentos, b.totalDescuentos),
      liquidoPagar: sumar(a.liquidoPagar, b.liquidoPagar),
    },
    conceptos: sumarConceptos([...original.conceptos, ...diferencia.conceptos]),
  };
}

/** Un concepto corregido queda en una sola línea; el que se anula por completo desaparece. */
function sumarConceptos(conceptos: readonly LiquidacionConcepto[]): LiquidacionConcepto[] {
  const porClave = new Map<string, LiquidacionConcepto>();
  for (const concepto of conceptos) {
    const clave = [concepto.tipo, concepto.codigoLre?.trim() ?? '', concepto.nombre].join('|');
    const previo = porClave.get(clave);
    porClave.set(clave, {
      ...(previo ?? concepto),
      monto: sumar(previo?.monto ?? 0, concepto.monto),
    });
  }
  return [...porClave.values()].filter((c) => c.monto !== 0);
}

/** En pesos enteros: así se declaró la original y así se calculó la diferencia. */
function sumar(a: number, b: number): number {
  return Math.round(a) + Math.round(b);
}
