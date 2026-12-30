import type {
  LineaLiquidacionCalculada,
  LiquidacionCalculada,
  MotorCalculoIssue,
  MotorCalculoPeriodoResultado,
  NominaSnapshotCompletoView,
} from '../models/proceso-mensual.model';
import { avisosAnticipoEnRectificacion } from './proceso-mensual-motor-descuento-anticipo.rules';
import { mapTrabajadorSnapshotToLiquidacion } from './proceso-mensual-snapshot.rules';

function redondear(monto: number): number {
  return Math.round(monto);
}

/** Las nóminas cerradas antes de calcular en pesos enteros guardan montos con centavos. */
function tieneCentavos(origen: LiquidacionCalculada): boolean {
  return [
    ...lineasDe(origen).map((l) => l.monto),
    origen.liquidoAPago,
    origen.cotizacionSis,
    origen.cotizacionSanna,
    origen.cotizacionLey16744,
    origen.cotizacionAfcEmpleador ?? 0,
    origen.cotizacionRentabilidadProtegida ?? 0,
    origen.cotizacionExpectativaVida ?? 0,
    origen.cotizacionCuentaIndividualEmpleador ?? 0,
    origen.cotizacionTrabajoPesadoEmpleador ?? 0,
  ].some((monto) => !Number.isInteger(monto));
}

function lineasDe(liq: LiquidacionCalculada): readonly LineaLiquidacionCalculada[] {
  return [
    ...liq.haberesImponibles,
    ...liq.haberesNoImponibles,
    ...liq.descuentosLegales,
    ...liq.descuentosVoluntarios,
  ];
}

/**
 * Lo que cambió, en pesos enteros. Se redondea cada monto antes de restar porque así se pagó y
 * se declaró. Hasta `margen` pesos es redondeo del cálculo antiguo, no una diferencia.
 */
function diferencia(rectificado: number, original: number, margen: number): number {
  const delta = redondear(rectificado) - redondear(original);
  return Math.abs(delta) <= margen ? 0 : delta;
}

interface LineasDeUnConcepto {
  /** Datos de la línea para el detalle (la última del concepto). */
  linea: LineaLiquidacionCalculada;
  monto: number;
  cantidad: number;
}

/** Un concepto puede venir en varias líneas (dos bonos, dos cuotas): se suman antes de comparar. */
function agruparPorConcepto(
  lineas: readonly LineaLiquidacionCalculada[],
): Map<string, LineasDeUnConcepto> {
  const grupos = new Map<string, LineasDeUnConcepto>();
  for (const linea of lineas) {
    const previo = grupos.get(linea.codigo);
    grupos.set(linea.codigo, {
      linea,
      monto: (previo?.monto ?? 0) + redondear(linea.monto),
      cantidad: (previo?.cantidad ?? 0) + 1,
    });
  }
  return grupos;
}

function diffLineas(
  orig: readonly LineaLiquidacionCalculada[],
  rect: readonly LineaLiquidacionCalculada[],
  margen: number,
): LineaLiquidacionCalculada[] {
  const porOrigen = agruparPorConcepto(orig);
  const porRectificado = agruparPorConcepto(rect);
  const out: LineaLiquidacionCalculada[] = [];

  for (const codigo of new Set([...porOrigen.keys(), ...porRectificado.keys()])) {
    const original = porOrigen.get(codigo);
    const rectificado = porRectificado.get(codigo);
    // El redondeo antiguo arrastra hasta un peso por cada línea del original.
    const margenConcepto = margen * Math.max(1, original?.cantidad ?? 0);
    const delta = diferencia(rectificado?.monto ?? 0, original?.monto ?? 0, margenConcepto);
    if (delta === 0) continue;
    out.push({ ...(rectificado ?? original)!.linea, monto: delta });
  }

  return out;
}

function clasificarLineasDiff(
  orig: LiquidacionCalculada,
  rect: LiquidacionCalculada,
  margen: number,
): Pick<
  LiquidacionCalculada,
  'haberesImponibles' | 'haberesNoImponibles' | 'descuentosLegales' | 'descuentosVoluntarios'
> {
  return {
    haberesImponibles: diffLineas(orig.haberesImponibles, rect.haberesImponibles, margen),
    haberesNoImponibles: diffLineas(orig.haberesNoImponibles, rect.haberesNoImponibles, margen),
    descuentosLegales: diffLineas(orig.descuentosLegales, rect.descuentosLegales, margen),
    descuentosVoluntarios: diffLineas(orig.descuentosVoluntarios, rect.descuentosVoluntarios, margen),
  };
}

function sumarLineas(lineas: readonly LineaLiquidacionCalculada[]): number {
  return lineas.reduce((acc, l) => acc + l.monto, 0);
}

/**
 * Hay algo que rectificar si cambia lo del trabajador (haberes, descuentos, líquido)
 * o lo que declara el empleador (SIS, SANNA, mutual, AFC empleador, reforma previsional), aunque el
 * líquido no se mueva: esos aportes también van a Previred y al LRE.
 */
function tieneDelta(liquidacion: LiquidacionCalculada): boolean {
  return (
    // Dos conceptos que se compensan dejan los totales en 0, pero el Libro los informa por separado.
    lineasDe(liquidacion).length > 0
    || liquidacion.totalHaberes !== 0
    || liquidacion.totalDescuentos !== 0
    || liquidacion.liquidoAPago !== 0
    || liquidacion.cotizacionSis !== 0
    || liquidacion.cotizacionSanna !== 0
    || liquidacion.cotizacionLey16744 !== 0
    || (liquidacion.cotizacionAfcEmpleador ?? 0) !== 0
    || (liquidacion.cotizacionRentabilidadProtegida ?? 0) !== 0
    || (liquidacion.cotizacionExpectativaVida ?? 0) !== 0
    || (liquidacion.cotizacionCuentaIndividualEmpleador ?? 0) !== 0
    || (liquidacion.cotizacionTrabajoPesadoEmpleador ?? 0) !== 0
  );
}

function calcularTrabajadorRectificacion(args: {
  periodo: string;
  trabajadorRectificado: LiquidacionCalculada;
  trabajadorOrigen: LiquidacionCalculada | null;
  nominaOrigenId: string;
  versionCalculoOrigen: number;
}): LiquidacionCalculada | null {
  const { periodo, trabajadorRectificado, trabajadorOrigen, nominaOrigenId, versionCalculoOrigen } = args;
  let issues: MotorCalculoIssue[] = [...trabajadorRectificado.issues];

  if (!trabajadorOrigen) {
    issues.push({
      codigo: 'TRABAJADOR_NO_EN_ORIGEN',
      severidad: 'BLOQUEO',
      mensaje: 'El trabajador no pertenece a la nómina original cerrada.',
      origen: 'rectificacion',
      entidadId: trabajadorRectificado.idPersona,
      campo: 'idPersona',
    });
    return {
      ...trabajadorRectificado,
      haberesImponibles: [],
      haberesNoImponibles: [],
      descuentosLegales: [],
      descuentosVoluntarios: [],
      totalHaberes: 0,
      totalDescuentos: 0,
      liquidoAPago: 0,
      issues,
      estado: 'con_bloqueos',
    };
  }

  const conCentavos = tieneCentavos(trabajadorOrigen);
  const margen = conCentavos ? 1 : 0;
  // Bases y líquido suman varias líneas: arrastran hasta un peso por cada una.
  const margenSuma = conCentavos ? lineasDe(trabajadorOrigen).length : 0;
  const lineas = clasificarLineasDiff(trabajadorOrigen, trabajadorRectificado, margen);
  issues = avisosAnticipoEnRectificacion(
    issues,
    trabajadorRectificado.descuentosVoluntarios,
    lineas.descuentosVoluntarios,
  );
  const totalHaberes = redondear(
    sumarLineas(lineas.haberesImponibles) + sumarLineas(lineas.haberesNoImponibles),
  );
  const totalDescuentos = redondear(
    sumarLineas(lineas.descuentosLegales) + sumarLineas(lineas.descuentosVoluntarios),
  );
  // Si solo los separa el redondeo antiguo, manda la suma de las líneas.
  const liquidoLineas = totalHaberes - totalDescuentos;
  const liquidoAPago =
    liquidoLineas
    + diferencia(
      trabajadorRectificado.liquidoAPago - liquidoLineas,
      trabajadorOrigen.liquidoAPago,
      margenSuma,
    );

  const diff: LiquidacionCalculada = {
    periodo,
    idPersona: trabajadorRectificado.idPersona,
    rut: trabajadorRectificado.rut,
    nombreCompleto: trabajadorRectificado.nombreCompleto,
    ...lineas,
    baseImponiblePrevisional: diferencia(
      trabajadorRectificado.baseImponiblePrevisional,
      trabajadorOrigen.baseImponiblePrevisional,
      margenSuma,
    ),
    baseTributable: diferencia(
      trabajadorRectificado.baseTributable,
      trabajadorOrigen.baseTributable,
      margenSuma,
    ),
    gratificacionLegal: diferencia(
      trabajadorRectificado.gratificacionLegal,
      trabajadorOrigen.gratificacionLegal,
      margen,
    ),
    asignacionFamiliar: diferencia(
      trabajadorRectificado.asignacionFamiliar,
      trabajadorOrigen.asignacionFamiliar,
      margen,
    ),
    cotizacionAfp: diferencia(
      trabajadorRectificado.cotizacionAfp,
      trabajadorOrigen.cotizacionAfp,
      margen,
    ),
    cotizacionSalud: diferencia(
      trabajadorRectificado.cotizacionSalud,
      trabajadorOrigen.cotizacionSalud,
      margen,
    ),
    cotizacionAfc: diferencia(
      trabajadorRectificado.cotizacionAfc,
      trabajadorOrigen.cotizacionAfc,
      margen,
    ),
    cotizacionAfcEmpleador: diferencia(
      trabajadorRectificado.cotizacionAfcEmpleador ?? 0,
      trabajadorOrigen.cotizacionAfcEmpleador ?? 0,
      margen,
    ),
    cotizacionSis: diferencia(
      trabajadorRectificado.cotizacionSis,
      trabajadorOrigen.cotizacionSis,
      margen,
    ),
    cotizacionSanna: diferencia(
      trabajadorRectificado.cotizacionSanna,
      trabajadorOrigen.cotizacionSanna,
      margen,
    ),
    cotizacionLey16744: diferencia(
      trabajadorRectificado.cotizacionLey16744,
      trabajadorOrigen.cotizacionLey16744,
      margen,
    ),
    cotizacionRentabilidadProtegida: diferencia(
      trabajadorRectificado.cotizacionRentabilidadProtegida ?? 0,
      trabajadorOrigen.cotizacionRentabilidadProtegida ?? 0,
      margen,
    ),
    cotizacionExpectativaVida: diferencia(
      trabajadorRectificado.cotizacionExpectativaVida ?? 0,
      trabajadorOrigen.cotizacionExpectativaVida ?? 0,
      margen,
    ),
    cotizacionCuentaIndividualEmpleador: diferencia(
      trabajadorRectificado.cotizacionCuentaIndividualEmpleador ?? 0,
      trabajadorOrigen.cotizacionCuentaIndividualEmpleador ?? 0,
      margen,
    ),
    cotizacionTrabajoPesadoEmpleador: diferencia(
      trabajadorRectificado.cotizacionTrabajoPesadoEmpleador ?? 0,
      trabajadorOrigen.cotizacionTrabajoPesadoEmpleador ?? 0,
      margen,
    ),
    impuestoUnico: diferencia(
      trabajadorRectificado.impuestoUnico,
      trabajadorOrigen.impuestoUnico,
      margen,
    ),
    totalHaberes,
    totalDescuentos,
    liquidoAPago,
    issues,
    trazabilidad: [
      ...trabajadorRectificado.trazabilidad,
      {
        codigo: 'RECTIFICACION_ORIGEN',
        origen: 'rectificacion',
        tabla: 'nomina_periodo',
        campo: 'nomina_origen_id',
        valorEntrada: nominaOrigenId,
        formula: `versionCalculoOrigen=${versionCalculoOrigen}`,
        valorResultado: liquidoAPago,
      },
    ],
    estado: issues.some((i) => i.severidad === 'BLOQUEO') ? 'con_bloqueos' : 'calculado_preliminar',
  };

  return tieneDelta(diff) ? diff : null;
}

export function generarCalculoRectificacionPeriodo(input: {
  periodo: string;
  snapshotOrigen: NominaSnapshotCompletoView;
  resultadoRectificado: MotorCalculoPeriodoResultado;
  nominaOrigenId: string;
  versionCalculoOrigen: number;
  generadoEn: string;
}): MotorCalculoPeriodoResultado {
  const origenPorPersona = new Map<number, LiquidacionCalculada>();
  for (const trab of input.snapshotOrigen.trabajadores) {
    origenPorPersona.set(
      trab.idPersona,
      mapTrabajadorSnapshotToLiquidacion(trab, input.periodo),
    );
  }

  const liquidaciones: LiquidacionCalculada[] = [];
  const issues: MotorCalculoIssue[] = [];

  for (const rect of input.resultadoRectificado.liquidaciones) {
    const diff = calcularTrabajadorRectificacion({
      periodo: input.periodo,
      trabajadorRectificado: rect,
      trabajadorOrigen: origenPorPersona.get(rect.idPersona) ?? null,
      nominaOrigenId: input.nominaOrigenId,
      versionCalculoOrigen: input.versionCalculoOrigen,
    });
    if (diff) {
      liquidaciones.push(diff);
      issues.push(...diff.issues);
    }
  }

  const resumen = liquidaciones.reduce(
    (acc, liq) => ({
      totalTrabajadoresCalculados: acc.totalTrabajadoresCalculados + 1,
      totalBloqueados: acc.totalBloqueados + (liq.estado === 'con_bloqueos' ? 1 : 0),
      totalConAdvertencias: acc.totalConAdvertencias + (liq.issues.some((i) => i.severidad === 'ADVERTENCIA') ? 1 : 0),
      totalHaberes: acc.totalHaberes + liq.totalHaberes,
      totalDescuentos: acc.totalDescuentos + liq.totalDescuentos,
      totalLiquidoPreliminar: acc.totalLiquidoPreliminar + liq.liquidoAPago,
    }),
    {
      totalTrabajadoresCalculados: 0,
      totalBloqueados: 0,
      totalConAdvertencias: 0,
      totalHaberes: 0,
      totalDescuentos: 0,
      totalLiquidoPreliminar: 0,
    },
  );

  const bloqueos = issues.filter((i) => i.severidad === 'BLOQUEO');

  return {
    periodo: input.periodo,
    estado: bloqueos.length > 0 ? 'con_bloqueos' : 'calculado_preliminar',
    generadoEn: input.generadoEn,
    resumen,
    liquidaciones,
    issues,
  };
}

export interface TotalesRectificacionVista {
  original: { haberes: number; descuentos: number; liquido: number };
  diferencia: { haberes: number; descuentos: number; liquido: number };
  acumulado: { haberes: number; descuentos: number; liquido: number };
}

export function calcularTotalesRectificacionVista(args: {
  totalesOrigen: { haberes: number; descuentos: number; liquido: number };
  totalesDiferencia: { haberes: number; descuentos: number; liquido: number };
}): TotalesRectificacionVista {
  const { totalesOrigen, totalesDiferencia } = args;
  return {
    original: totalesOrigen,
    diferencia: totalesDiferencia,
    acumulado: {
      haberes: redondear(totalesOrigen.haberes + totalesDiferencia.haberes),
      descuentos: redondear(totalesOrigen.descuentos + totalesDiferencia.descuentos),
      liquido: redondear(totalesOrigen.liquido + totalesDiferencia.liquido),
    },
  };
}
