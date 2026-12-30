import type { AvanceMes, IdEtapaMes } from '../../proceso-mes/models/avance-mes.model';
import { nominaLegalDelMes } from '../../proceso-mes/rules/avance-mes.rules';
import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import {
  accionDePlazo,
  cuentaRegresiva,
  type PlazoMensual,
} from '../../vencimientos/rules/plazos-regla.rules';

/** Lo primero que se lee en Resumen: qué vence antes, cuánto es y qué falta para cumplirlo. */
export interface PrincipalResumen {
  titulo: string;
  /** Líquido total del mes; solo al pagar sueldos y con las liquidaciones generadas. */
  monto: number | null;
  detalle: string;
  accion: { label: string; ruta: string; queryParams?: Record<string, string> } | null;
  /** Etapa del mes que ya se dice aquí, para no repetirla en los pendientes. */
  etapa: IdEtapaMes | null;
}

const enMinuscula = (texto: string): string => texto.charAt(0).toLowerCase() + texto.slice(1);

/**
 * El primer plazo pendiente manda. Si es del mes que se trabaja, el botón lleva a la etapa que lo
 * frena; si es de otro mes, a la pantalla del plazo. Sin plazos se usa la siguiente etapa del mes.
 */
export function construirPrincipal(
  plazo: PlazoMensual | null,
  avance: AvanceMes | null,
  periodoYm: string,
  nominas: readonly NominaPeriodoResumen[],
): PrincipalResumen | null {
  const siguiente = avance?.siguiente ?? null;
  const deEtapa = siguiente && {
    label: siguiente.accion,
    ruta: siguiente.ruta,
    queryParams: siguiente.queryParams,
  };
  if (!plazo) {
    return siguiente
      ? {
          titulo: siguiente.titulo,
          monto: null,
          detalle: siguiente.detalle,
          accion: deEtapa,
          etapa: siguiente.id,
        }
      : null;
  }

  const esDeclaracion = plazo.obligacion !== 'sueldos';
  const frena =
    siguiente !== null &&
    plazo.periodo === periodoYm &&
    // La etapa Declaraciones abre primero Previred: el Libro usa su propio enlace.
    (esDeclaracion
      ? !['declaraciones', 'pagos'].includes(siguiente.id) && !siguiente.alFinal
      : siguiente.id !== 'declaraciones' && !siguiente.alFinal);
  const nomina = esDeclaracion ? null : nominaLegalDelMes(nominas, plazo.periodo);
  const conLiquidaciones = nomina?.estado === 'liquidada' || nomina?.estado === 'cerrada';
  const falta = !frena
    ? ''
    : siguiente.id === 'pagos'
      ? siguiente.detalle
      : `Falta ${enMinuscula(siguiente.titulo)}.`;
  const monto = conLiquidaciones && nomina.totalLiquido > 0 ? nomina.totalLiquido : null;
  return {
    titulo: cuentaRegresiva(plazo),
    monto,
    detalle: [monto === null ? '' : 'Líquido total del mes.', falta].filter(Boolean).join(' '),
    accion: frena
      ? deEtapa
      : plazo.destino && { label: accionDePlazo(plazo.destino), ...plazo.destino },
    etapa: frena ? siguiente.id : null,
  };
}
