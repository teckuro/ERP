import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import { tieneLiquidaciones } from '../../nomina-mensual/rules/admin-nominas.rules';
import type { MesesPendientes } from '../models/dj1887.model';

const unicos = (periodos: readonly string[]): string[] => [...new Set(periodos)].sort();

/** Meses del año, hasta el de `hoy`, que no están en la declaración o están incompletos. */
export function mesesPendientes(
  nominas: readonly NominaPeriodoResumen[],
  anio: number,
  hoy: string,
): MesesPendientes {
  const delAnio = nominas.filter(
    (n) =>
      n.periodo.startsWith(`${anio}-`) && n.estado !== 'anulada' && n.naturaleza !== 'anticipo',
  );
  const extraordinarias = delAnio.filter((n) => n.naturaleza === 'pago_extraordinario');
  const mensuales = delAnio.filter((n) => n.naturaleza !== 'pago_extraordinario');
  const conNomina = new Set(
    mensuales.filter((n) => n.naturaleza === 'liquidacion_legal').map((n) => n.periodo),
  );
  const meses = Array.from(
    { length: 12 },
    (_, i) => `${anio}-${String(i + 1).padStart(2, '0')}`,
  ).filter((mes) => mes <= hoy.slice(0, 7));
  return {
    sinNomina: meses.filter((mes) => !conNomina.has(mes)),
    sinLiquidar: unicos(
      mensuales.filter((n) => !tieneLiquidaciones(n.estado)).map((n) => n.periodo),
    ),
    extraordinarios: unicos(extraordinarias.map((n) => n.periodo)),
  };
}
