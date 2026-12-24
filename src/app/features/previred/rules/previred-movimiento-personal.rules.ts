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
  /** Movimientos que no caben en la línea de la persona y se agregan a mano en Previred. */
  otros: MovimientoPersonalPrevired[];
}

/** 3 subsidio, 4 permiso sin goce, 6 accidente del trabajo, 11 otras ausencias. */
export type CodigoMovimientoPrevired = 3 | 4 | 6 | 11;

export interface MovimientoPersonalPrevired {
  codigo: CodigoMovimientoPrevired;
  /** `aaaa-mm-dd`, o vacío si la novedad no tiene fecha. */
  desde: string;
  hasta: string;
  dias: number;
}

export const ETIQUETAS_MOVIMIENTO_PREVIRED: Readonly<Record<number, string>> = {
  0: 'Sin movimiento',
  3: 'Licencia médica',
  4: 'Permiso sin goce de sueldo',
  6: 'Accidente del trabajo',
  11: 'Otra ausencia',
};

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

/** El archivo lleva un movimiento por persona: primero los que pagan subsidio. */
const PRIORIDAD: readonly CodigoMovimientoPrevired[] = [6, 3, 4, 11];

export function movimientosPersonalPrevired(
  novedades: readonly NovedadMensual[],
): MovimientoPersonalPrevired[] {
  const movimientos: MovimientoPersonalPrevired[] = [];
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
): PreviredMovimientoPersonalResult {
  const movimientos = movimientosPersonalPrevired(novedades);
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
 * Tope y tasa SIS de la misma tabla que usa el motor. Una rectificación o un anticipo no traen el
 * mes completo: ahí el SIS no se puede contrastar con la renta y la licencia.
 */
export function parametrosLicenciaPrevired(
  parametros: ParametroGeneral | null,
  naturaleza: NaturalezaNomina,
): { topeImponible: number | null; tasaSis: number | null } {
  const sis = naturaleza === 'liquidacion_legal' ? parametros?.sis : null;
  return {
    topeImponible: resolverTopePesos(parametros, 'afp')?.valor ?? null,
    tasaSis: sis == null ? null : normalizarTasaNomina(sis),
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

function formatearFechaPrevired(fechaIso: string | undefined): string {
  if (!fechaIso?.trim()) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(fechaIso.trim());
  if (!match) return '';
  return `${match[3]}-${match[2]}-${match[1]}`;
}
