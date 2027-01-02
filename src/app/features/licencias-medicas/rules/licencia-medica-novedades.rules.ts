import { formatearPeriodo } from '../../../shared/dominio/periodo';
import { calcularDiasAusenciaEnPeriodo } from '../../nomina-mensual/novedades/utils/novedades-ausencia-rango.util';
import { ETIQUETAS_TIPO_LICENCIA, type LicenciaMedicaTipo } from '../models/licencia-medica.model';

const MILISEGUNDOS_POR_DIA = 86_400_000;

export function licenciaMedicaEstadoEsFinal(estado: string | null | undefined): boolean {
  return estado === 'vinculada_nomina' || estado === 'rechazada';
}

function parseSqlDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) {
    return null;
  }
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

/** Meses calendario (YYYY-MM) que intersectan el rango de la licencia. */
export function periodosIntersectadosLicencia(
  fechaInicio: string,
  fechaTermino: string,
): string[] {
  const inicio = parseSqlDate(fechaInicio);
  const fin = parseSqlDate(fechaTermino);
  if (!inicio || !fin || fin.getTime() < inicio.getTime()) {
    return [];
  }

  const out: string[] = [];
  let year = inicio.getUTCFullYear();
  let month = inicio.getUTCMonth();
  const endYear = fin.getUTCFullYear();
  const endMonth = fin.getUTCMonth();

  while (year < endYear || (year === endYear && month <= endMonth)) {
    out.push(`${year}-${String(month + 1).padStart(2, '0')}`);
    month += 1;
    if (month > 11) {
      month = 0;
      year += 1;
    }
  }
  return out;
}

/** Accidentes del trabajo y enfermedades profesionales (Ley 16.744) van aparte en Previred. */
export function codigoMotivoDesdeTipoLicencia(tipo: LicenciaMedicaTipo | null | undefined): string {
  if (tipo === 'accidente' || tipo === 'enf_profesional') {
    return 'LICENCIA_ACCIDENTE';
  }
  return 'LICENCIA_MEDICA';
}

export function fechaEventoTramoEnPeriodo(
  fechaInicio: string,
  fechaTermino: string,
  periodoYm: string,
): string | null {
  const iniMes = `${periodoYm}-01`;
  const [y, m] = periodoYm.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const finMes = `${periodoYm}-${String(lastDay).padStart(2, '0')}`;
  const clipDesde = fechaInicio > iniMes ? fechaInicio : iniMes;
  const clipHasta = fechaTermino < finMes ? fechaTermino : finMes;
  if (clipDesde > clipHasta) {
    return null;
  }
  return clipDesde;
}

export interface NovedadLicenciaPeriodoPlan {
  periodo: string;
  cantidad: number;
  fechaEvento: string;
  codigoMotivoAusencia: string;
}

export function planificarNovedadesLicencia(input: {
  fechaInicio: string;
  fechaTermino: string;
  tipo: LicenciaMedicaTipo | null;
}): NovedadLicenciaPeriodoPlan[] {
  const codigo = codigoMotivoDesdeTipoLicencia(input.tipo);
  return periodosIntersectadosLicencia(input.fechaInicio, input.fechaTermino)
    .map((periodo) => {
      const cantidad = calcularDiasAusenciaEnPeriodo(input.fechaInicio, input.fechaTermino, periodo);
      const fechaEvento = fechaEventoTramoEnPeriodo(input.fechaInicio, input.fechaTermino, periodo);
      if (cantidad == null || cantidad <= 0 || !fechaEvento) {
        return null;
      }
      return {
        periodo,
        cantidad,
        fechaEvento,
        codigoMotivoAusencia: codigo,
      };
    })
    .filter((item): item is NovedadLicenciaPeriodoPlan => item !== null);
}

type TramoLicencia = Pick<NovedadLicenciaPeriodoPlan, 'periodo' | 'cantidad'>;

function describirTramos(tramos: readonly TramoLicencia[]): string {
  const partes = tramos.map(
    ({ cantidad, periodo }) =>
      `${cantidad} ${cantidad === 1 ? 'día' : 'días'} de ${formatearPeriodo(periodo).toLowerCase()}`,
  );
  return new Intl.ListFormat('es', { type: 'conjunction' }).format(partes);
}

/** Qué quedó descontado, qué falta y cómo completarlo cuando un mes aún no tiene parámetros. */
export function mensajeMesesSinParametros(
  listos: readonly TramoLicencia[],
  pendientes: readonly TramoLicencia[],
): string {
  const hecho = listos.length > 0 ? `Ya en la nómina: ${describirTramos(listos)}. ` : '';
  const varios = pendientes.length > 1;
  return (
    `${hecho}Falta descontar ${describirTramos(pendientes)}, porque ` +
    `${varios ? 'esos meses aún no tienen' : 'ese mes aún no tiene'} parámetros cargados. ` +
    `La licencia queda por revisar: cuando se carguen, ábrala y presione «Vincular a la nómina».`
  );
}

export function mensajeMesesCerrados(cerrados: readonly TramoLicencia[]): string {
  return (
    `Falta descontar ${describirTramos(cerrados)}, porque la nómina ya está cerrada. ` +
    `La licencia queda por revisar: reabra la nómina, abra la licencia y presione ` +
    `«Vincular a la nómina».`
  );
}

export function calcularDiasLicenciaInclusive(
  fechaInicio: string | null | undefined,
  fechaTermino: string | null | undefined,
): number | null {
  const inicio = fechaInicio ? parseSqlDate(fechaInicio) : null;
  const fin = fechaTermino ? parseSqlDate(fechaTermino) : null;
  if (!inicio || !fin || fin.getTime() < inicio.getTime()) {
    return null;
  }
  return Math.floor((fin.getTime() - inicio.getTime()) / MILISEGUNDOS_POR_DIA) + 1;
}

export function etiquetaTipoLicenciaMedica(tipo: string | null | undefined): string {
  if (!tipo?.trim()) return '—';
  return ETIQUETAS_TIPO_LICENCIA[tipo as LicenciaMedicaTipo] ?? tipo;
}

export function etiquetaOrigenLicenciaMedica(origen: string | null | undefined): string {
  return origen === 'correo' ? 'Correo' : 'Manual';
}
