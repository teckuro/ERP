import { sumarDias } from '../../../shared/dominio/feriados';
import { calcularRima } from '../../nomina-mensual/rules/proceso-mensual-aportes-reforma.rules';
import {
  normalizarTasaNomina,
  resolverTopePesos,
} from '../../nomina-mensual/rules/proceso-mensual-motor.rules';
import type { NaturalezaNomina } from '../../nomina-mensual/models/nomina-periodo.models';
import type { NovedadMensual } from '../../nomina-mensual/novedades/models/novedad-mensual.model';
import type { ParametroGeneral } from '../../parametros-generales/models/parametro-general.model';

export interface PreviredMovimientoPersonalResult {
  codigoMovimientoPersonal: number;
  fechaDesde: string;
  fechaHasta: string;
  /** Solo licencias médicas (códigos 3 y 6). */
  diasLicencia: number;
  /** Los demás movimientos: cada uno va en una línea adicional del archivo. */
  otros: MovimientoPersonalPrevired[];
}

/**
 * 1 contratación a plazo indefinido, 2 retiro, 3 subsidio, 4 permiso sin goce, 6 accidente del
 * trabajo, 7 contratación a plazo fijo, 8 cambio de plazo fijo a indefinido, 11 otras ausencias,
 * 12 reliquidación, premio o bono posterior al finiquito (formato v101, Tabla N° 7). El 5,
 * «incorporación en el lugar de trabajo», no se informa: Previred no publica cuándo se usa.
 */
export type CodigoMovimientoPrevired = 1 | 2 | 3 | 4 | 6 | 7 | 8 | 11 | 12;

export interface MovimientoPersonalPrevired {
  codigo: CodigoMovimientoPrevired;
  /** `aaaa-mm-dd`. Vacío si falta, o si el código no la lleva (ver `FECHA_EXIGIDA`). */
  desde: string;
  hasta: string;
  dias: number;
}

export const ETIQUETAS_MOVIMIENTO_PREVIRED: Readonly<Record<number, string>> = {
  0: 'Sin movimiento',
  1: 'Contratación a plazo indefinido',
  2: 'Retiro',
  3: 'Licencia médica',
  4: 'Permiso sin goce de sueldo',
  6: 'Accidente del trabajo',
  7: 'Contratación a plazo fijo',
  8: 'Paso de plazo fijo a indefinido',
  11: 'Otra ausencia',
  12: 'Pago posterior al finiquito',
};

/** Campos 16 y 17: el retiro lleva la fecha hasta, y el pago posterior al finiquito, ninguna. */
const FECHA_EXIGIDA: Readonly<Record<number, 'desde' | 'hasta' | null>> = { 2: 'hasta', 12: null };

export function faltaFechaMovimiento(
  movimiento: Readonly<{ codigo: number; desde: string; hasta: string }>,
): boolean {
  const exigida = FECHA_EXIGIDA[movimiento.codigo];
  return exigida !== null && !movimiento[exigida ?? 'desde'];
}

/** Contrato con que se calculó la nómina: de ahí salen el ingreso y el retiro del mes. */
export interface ContratoMovimientoPrevired {
  /** `aaaa-mm`. */
  periodo: string;
  tipoContrato: string | null | undefined;
  fechaIngreso: string | null | undefined;
  fechaRetiro: string | null | undefined;
  /** Desde cuándo es indefinido, si partió con plazo fijo u obra. */
  indefinidoDesde?: string | null;
  esRectificacion?: boolean;
}

export interface PreviredRimaInput {
  movimientoPersonal: number;
  diasLicencia: number;
  rentaImponibleMesAnterior: number | null;
  /** Renta imponible del mes (campo 27): con la RIMA no puede superar el tope AFP. */
  baseImponible: number;
  topeImponible: number | null;
}

/** Estados de novedad que ya cuentan para la nómina del período. */
export const NOVEDADES_APROBADAS: ReadonlySet<string> = new Set([
  'aprobada',
  'incorporada_a_pre_nomina',
  'calculada',
]);

/**
 * Accidente del trabajo o enfermedad profesional (código 6). Manda el motivo registrado; el texto
 * de la observación solo se mira en novedades antiguas sin motivo, porque un «accidente común»
 * también lo contiene.
 */
function esLicenciaLey16744(novedad: NovedadMensual): boolean {
  if (novedad.codigoMotivoAusencia) return novedad.codigoMotivoAusencia === 'LICENCIA_ACCIDENTE';
  return (novedad.observacion ?? '').toLowerCase().includes('accidente');
}

/**
 * Código de la Tabla N° 7 de Previred («Movimiento de personal»). El permiso con goce no se
 * informa: esos días se pagan y se cotizan como trabajados.
 */
function codigoMovimiento(novedad: NovedadMensual): CodigoMovimientoPrevired | null {
  if (novedad.codigoMotivoAusencia === 'PERMISO_LEGAL') return null;
  if (novedad.codigoMotivoAusencia === 'PERMISO_SIN_GOCE') return 4;
  if (novedad.categoria === 'licencia_permiso') return esLicenciaLey16744(novedad) ? 6 : 3;
  if (novedad.categoria === 'ausencia_descuento_tiempo') return 11;
  return null;
}

/** Orden en el archivo. Los que pagan subsidio van en la línea principal, junto a la RIMA. */
const PRIORIDAD: readonly CodigoMovimientoPrevired[] = [6, 3, 1, 7, 8, 2, 4, 11, 12];

/**
 * Ingreso, paso a indefinido y retiro que caen dentro del mes. La obra o faena se informa como plazo
 * fijo. Lo que se paga a quien ya se había retirado es un pago posterior al finiquito.
 */
function movimientosContrato(contrato: ContratoMovimientoPrevired): MovimientoPersonalPrevired[] {
  const mes = contrato.periodo.slice(0, 7);
  const mesRetiro = contrato.fechaRetiro?.trim().slice(0, 7) ?? '';
  if (mesRetiro && (mesRetiro < mes || (contrato.esRectificacion && mesRetiro === mes))) {
    return [{ codigo: 12, desde: '', hasta: '', dias: 0 }];
  }
  const delMes = (fecha: string | null | undefined) => {
    const dia = fecha?.trim().slice(0, 10) ?? '';
    return dia.startsWith(`${mes}-`) ? dia : '';
  };
  const ingreso = delMes(contrato.fechaIngreso);
  const retiro = delMes(contrato.fechaRetiro);
  // Con la fecha de ingreso, siempre fue indefinido.
  const cambio =
    contrato.tipoContrato === 'INDEFINIDO' &&
    (contrato.indefinidoDesde ?? '') > (contrato.fechaIngreso ?? '')
      ? contrato.indefinidoDesde
      : null;
  const paso = delMes(cambio);
  const conPlazo =
    contrato.tipoContrato === 'PLAZO_FIJO' || contrato.tipoContrato === 'OBRA_SERVICIO' || !!cambio;
  return [
    ...(ingreso ? [{ codigo: conPlazo ? 7 : 1, desde: ingreso, hasta: '', dias: 0 } as const] : []),
    ...(paso ? [{ codigo: 8, desde: paso, hasta: '', dias: 0 } as const] : []),
    ...(retiro ? [{ codigo: 2, desde: '', hasta: retiro, dias: 0 } as const] : []),
  ];
}

export function movimientosPersonalPrevired(
  novedades: readonly NovedadMensual[],
  contrato: ContratoMovimientoPrevired | null = null,
): MovimientoPersonalPrevired[] {
  const movimientos = contrato ? movimientosContrato(contrato) : [];
  const porFecha = novedades
    .filter((n) => NOVEDADES_APROBADAS.has(n.estado) && !/hora/i.test(n.unidad ?? ''))
    .sort((a, b) => (a.fechaEvento ?? '').localeCompare(b.fechaEvento ?? ''));
  for (const novedad of porFecha) {
    const codigo = codigoMovimiento(novedad);
    const dias = Math.max(0, Number(novedad.cantidad ?? 0));
    if (codigo == null || dias === 0) continue;
    const { desde, hasta } = rango(novedad, dias);
    const previo = movimientos.filter((m) => m.codigo === codigo).at(-1);
    // Dos licencias seguidas son un solo movimiento.
    if (previo && (!desde || (previo.hasta && desde <= sumarDias(previo.hasta, 1)))) {
      previo.hasta = hasta > previo.hasta ? hasta : previo.hasta;
      previo.dias += dias;
      continue;
    }
    movimientos.push({ codigo, desde, hasta, dias });
  }
  return movimientos.sort(
    (a, b) => PRIORIDAD.indexOf(a.codigo) - PRIORIDAD.indexOf(b.codigo) || b.dias - a.dias,
  );
}

/** La fecha desde debe caer dentro del período (campo 16); la fecha hasta puede pasarlo. */
function rango(novedad: NovedadMensual, dias: number): { desde: string; hasta: string } {
  const inicio = /^\d{4}-\d{2}-\d{2}/.exec(novedad.fechaEvento?.trim() ?? '')?.[0] ?? '';
  if (!inicio) return { desde: '', hasta: '' };
  const primerDia = /^\d{4}-\d{2}$/.test(novedad.periodo ?? '') ? `${novedad.periodo}-01` : inicio;
  const desde = inicio < primerDia ? primerDia : inicio;
  return { desde, hasta: sumarDias(desde, Math.ceil(dias) - 1) };
}

export function resolverMovimientoPersonalPrevired(
  novedades: readonly NovedadMensual[],
  contrato: ContratoMovimientoPrevired | null = null,
): PreviredMovimientoPersonalResult {
  const movimientos = movimientosPersonalPrevired(novedades, contrato);
  const [principal, ...otros] = movimientos;
  return {
    codigoMovimientoPersonal: principal?.codigo ?? 0,
    fechaDesde: formatearFechaPrevired(principal?.desde),
    fechaHasta: formatearFechaPrevired(principal?.hasta),
    diasLicencia: movimientos
      .filter((m) => m.codigo === 3 || m.codigo === 6)
      .reduce((total, m) => total + m.dias, 0),
    otros,
  };
}

/**
 * Topes, tasa SIS y parte de la caja, de la misma tabla que usa el motor. Una rectificación o un anticipo no traen el
 * mes completo: ahí el SIS no se puede contrastar con la renta y la licencia.
 */
export function parametrosLicenciaPrevired(
  parametros: ParametroGeneral | null,
  naturaleza: NaturalezaNomina,
): {
  topeImponible: number | null;
  topeCesantia: number | null;
  tasaSis: number | null;
  tasaSaludCcaf: number | null;
} {
  const sis = naturaleza === 'liquidacion_legal' ? parametros?.sis : null;
  return {
    topeImponible: resolverTopePesos(parametros, 'afp')?.valor ?? null,
    topeCesantia: resolverTopePesos(parametros, 'cesantia')?.valor ?? null,
    tasaSis: sis == null ? null : normalizarTasaNomina(sis),
    tasaSaludCcaf: normalizarTasaNomina(parametros?.saludCcaf ?? null),
  };
}

export function calcularRimaPrevired(input: PreviredRimaInput): number {
  if (input.movimientoPersonal !== 3 && input.movimientoPersonal !== 6) {
    return 0;
  }
  if (!input.rentaImponibleMesAnterior || input.diasLicencia <= 0) {
    return 0;
  }
  return calcularRima({
    rentaMesAnterior: input.rentaImponibleMesAnterior,
    diasLicencia: input.diasLicencia,
    baseImponible: input.baseImponible,
    tope: input.topeImponible,
  });
}

export function periodoAnteriorErp(periodo: string): string | null {
  const match = /^(\d{4})-(\d{2})$/.exec(periodo.trim());
  if (!match) return null;
  let anio = Number(match[1]);
  let mes = Number(match[2]) - 1;
  if (mes === 0) {
    mes = 12;
    anio -= 1;
  }
  return `${anio}-${String(mes).padStart(2, '0')}`;
}

export function formatearFechaPrevired(fechaIso: string | undefined): string {
  if (!fechaIso?.trim()) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(fechaIso.trim());
  if (!match) return '';
  return `${match[3]}-${match[2]}-${match[1]}`;
}
