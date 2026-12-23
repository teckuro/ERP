import { etiquetaPeriodoDesdeYm } from '../../../core/services/periodo-activo.service';
import { formatearClp } from '../../../shared/dominio/moneda';
import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import {
  construirComposicionCosto,
  filtrarNominasPeriodo,
  periodoAnteriorYm,
  type ResumenComposicionSegmento,
  type ResumenEvolucionCosto,
} from './resumen-operativo.rules';

export type EstadoCostoMes = 'sin-nomina' | 'abierto' | 'cerrado';

export interface DetalleCostoMes {
  periodoYm: string;
  /** Nombre del mes en minúscula. Ej.: «diciembre». */
  mes: string;
  estado: EstadoCostoMes;
  estadoTexto: string;
  /** Frase que resume el mes frente al anterior. */
  titular: string;
  /** Comparación con el mismo mes del año anterior, si hay con qué comparar. */
  notaAnual: string | null;
  segmentos: ResumenComposicionSegmento[];
  total: number;
}

export interface BarraCostoMes {
  periodoYm: string;
  etiqueta: string;
  inicial: string;
  monto: string;
  descripcion: string;
  /** Alto respecto del mes más caro (0 a 100). */
  altoPct: number;
  abierto: boolean;
}

const TEXTO_ESTADO: Record<EstadoCostoMes, string> = {
  'sin-nomina': 'Sin nómina',
  abierto: 'Aún sin cerrar',
  cerrado: 'Mes cerrado',
};

export function nombreMes(periodoYm: string): string {
  return etiquetaPeriodoDesdeYm(periodoYm).split(' ')[0].toLowerCase();
}

export function estadoCostoMes(
  nominas: readonly NominaPeriodoResumen[],
  periodoYm: string,
): EstadoCostoMes {
  const vigentes = filtrarNominasPeriodo(nominas, periodoYm).filter((n) => n.estado !== 'anulada');
  if (!vigentes.length) {
    return 'sin-nomina';
  }
  return vigentes.every((n) => n.estado === 'cerrada') ? 'cerrado' : 'abierto';
}

export function construirDetalleCostoMes(
  nominas: readonly NominaPeriodoResumen[],
  periodoYm: string,
): DetalleCostoMes {
  const costoDe = (ym: string) => construirComposicionCosto(filtrarNominasPeriodo(nominas, ym));
  const { segmentos, total } = costoDe(periodoYm);
  const anteriorYm = periodoAnteriorYm(periodoYm);
  const estado = estadoCostoMes(nominas, periodoYm);
  return {
    periodoYm,
    mes: nombreMes(periodoYm),
    estado,
    estadoTexto: TEXTO_ESTADO[estado],
    titular: titularCosto(periodoYm, total, anteriorYm, costoDe(anteriorYm).total),
    notaAnual: notaAnual(periodoYm, total, costoDe(mismoMesAnioAnterior(periodoYm)).total),
    segmentos,
    total,
  };
}

function titularCosto(
  periodoYm: string,
  total: number,
  anteriorYm: string,
  totalAnterior: number,
): string {
  const mes = nombreMes(periodoYm);
  if (total <= 0) {
    return `Las remuneraciones de ${mes} aún no tienen costo calculado`;
  }
  if (totalAnterior <= 0) {
    return `En ${mes} las remuneraciones cuestan ${formatearClp(total)}`;
  }
  const otroAnio = anteriorYm.slice(0, 4) !== periodoYm.slice(0, 4);
  const anterior = nombreMes(anteriorYm) + (otroAnio ? ` de ${anteriorYm.slice(0, 4)}` : '');
  const diferencia = total - totalAnterior;
  if (diferencia === 0) {
    return `En ${mes} las remuneraciones cuestan lo mismo que en ${anterior}`;
  }
  const sentido = diferencia > 0 ? 'más' : 'menos';
  return `En ${mes} las remuneraciones cuestan ${formatearClp(Math.abs(diferencia))} ${sentido} que en ${anterior}`;
}

function mismoMesAnioAnterior(periodoYm: string): string {
  return `${Number(periodoYm.slice(0, 4)) - 1}${periodoYm.slice(4)}`;
}

function notaAnual(periodoYm: string, total: number, totalAnioAnterior: number): string | null {
  if (total <= 0 || totalAnioAnterior <= 0) {
    return null;
  }
  const mes = `${nombreMes(periodoYm)} de ${Number(periodoYm.slice(0, 4)) - 1}`;
  const pct = Math.round(((total - totalAnioAnterior) / totalAnioAnterior) * 1000) / 10;
  if (pct === 0) {
    return `Igual que en ${mes}`;
  }
  const valor = Math.abs(pct).toFixed(1).replace('.', ',');
  return `${valor} % ${pct > 0 ? 'más' : 'menos'} que en ${mes}`;
}

export function construirBarrasCosto(
  evolucion: ResumenEvolucionCosto,
  nominas: readonly NominaPeriodoResumen[],
): BarraCostoMes[] {
  const maximo = Math.max(0, ...evolucion.puntos.map((p) => p.valorActual));
  return evolucion.puntos.map((punto) => ({
    periodoYm: punto.periodoYm,
    etiqueta: punto.etiquetaMes,
    inicial: punto.etiquetaMes.charAt(0),
    monto: punto.valorActual > 0 ? montoCorto(punto.valorActual) : '',
    descripcion: `${etiquetaPeriodoDesdeYm(punto.periodoYm)}: ${
      punto.valorActual > 0 ? formatearClp(punto.valorActual) : 'sin costo registrado'
    }`,
    altoPct: maximo > 0 ? Math.round((punto.valorActual / maximo) * 1000) / 10 : 0,
    abierto: estadoCostoMes(nominas, punto.periodoYm) === 'abierto',
  }));
}

/** Monto para la etiqueta de una barra: `$58,0 M`, `$850 mil`. */
export function montoCorto(valor: number): string {
  if (valor >= 999_500) {
    return `$${(valor / 1_000_000).toFixed(1).replace('.', ',')} M`;
  }
  return valor >= 1_000 ? `$${Math.round(valor / 1_000)} mil` : formatearClp(valor);
}
