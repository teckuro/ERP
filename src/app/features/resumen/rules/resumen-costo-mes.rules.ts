import { etiquetaPeriodoDesdeYm } from '../../../core/services/periodo-activo.service';
import { formatearClp } from '../../../shared/dominio/moneda';
import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import {
  construirComposicionCosto,
  filtrarNominasPeriodo,
  periodoAnteriorYm,
  type ResumenComposicionSegmento,
} from './resumen-operativo.rules';

export type EstadoCostoMes = 'sin-nomina' | 'abierto' | 'cerrado';

export interface DetalleCostoMes {
  periodoYm: string;
  /** Nombre del mes en minúscula. Ej.: «diciembre». */
  mes: string;
  estado: EstadoCostoMes;
  estadoTexto: string;
  segmentos: ResumenComposicionSegmento[];
  total: number;
}

/** Entre cuánto y cuánto suele costar un mes. */
export interface RangoHabitual {
  desde: number;
  hasta: number;
}

export interface PuntoCosto {
  periodoYm: string;
  etiqueta: string;
  total: number;
  monto: string;
  descripcion: string;
  estado: EstadoCostoMes;
  /** Alto en el gráfico, en píxeles desde arriba. */
  y: number;
}

export interface GraficoCosto {
  puntos: PuntoCosto[];
  ejes: { etiqueta: string; y: number }[];
  /** Trazos SVG: 100 unidades de ancho por mes. */
  linea: string;
  franja: string;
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
  const { segmentos, total } = construirComposicionCosto(filtrarNominasPeriodo(nominas, periodoYm));
  const estado = estadoCostoMes(nominas, periodoYm);
  return {
    periodoYm,
    mes: nombreMes(periodoYm),
    estado,
    estadoTexto: TEXTO_ESTADO[estado],
    segmentos,
    total,
  };
}

function mismoMesAnioAnterior(periodoYm: string): string {
  return `${Number(periodoYm.slice(0, 4)) - 1}${periodoYm.slice(4)}`;
}

/** Con menos meses que esto, «lo habitual» no significa nada. */
const MESES_MINIMOS = 3;
const MESES_HABITUAL = 6;
const MARGEN_HABITUAL = 0.05;

const costoDe = (nominas: readonly NominaPeriodoResumen[], periodoYm: string): number =>
  construirComposicionCosto(filtrarNominasPeriodo(nominas, periodoYm)).total;

/** Valor central de los seis meses anteriores con costo, con 5 % de margen a cada lado. */
export function rangoHabitual(
  nominas: readonly NominaPeriodoResumen[],
  periodoYm: string,
): RangoHabitual | null {
  const costos: number[] = [];
  let mes = periodoYm;
  for (let i = 0; i < MESES_HABITUAL; i++) {
    mes = periodoAnteriorYm(mes);
    const costo = costoDe(nominas, mes);
    if (costo > 0) costos.push(costo);
  }
  if (costos.length < MESES_MINIMOS) return null;
  costos.sort((a, b) => a - b);
  const mitad = Math.floor(costos.length / 2);
  const central = costos.length % 2 ? costos[mitad] : (costos[mitad - 1] + costos[mitad]) / 2;
  return {
    desde: Math.round(central * (1 - MARGEN_HABITUAL)),
    hasta: Math.round(central * (1 + MARGEN_HABITUAL)),
  };
}

/** «Está dentro de lo habitual». Vacío si no hay con qué comparar. */
export function textoHabitual(total: number, rango: RangoHabitual | null): string {
  if (!rango || total <= 0) return '';
  if (total > rango.hasta) return `Está ${formatearClp(total - rango.hasta)} sobre lo habitual`;
  if (total < rango.desde) return `Está ${formatearClp(rango.desde - total)} bajo lo habitual`;
  return 'Está dentro de lo habitual';
}

export interface ComparacionCosto {
  etiqueta: string;
  diferencia: string;
  porcentaje: string;
}

/** Diferencia con el mes anterior y con el mismo mes del año pasado, si hay con qué comparar. */
export function comparacionesCosto(
  nominas: readonly NominaPeriodoResumen[],
  periodoYm: string,
): ComparacionCosto[] {
  const total = costoDe(nominas, periodoYm);
  if (total <= 0) return [];
  const anterior = periodoAnteriorYm(periodoYm);
  const anioPasado = mismoMesAnioAnterior(periodoYm);
  return [
    { ym: anterior, etiqueta: `Contra ${nombreMes(anterior)}` },
    {
      ym: anioPasado,
      etiqueta: `Contra ${nombreMes(anioPasado)} de ${anioPasado.slice(0, 4)}`,
    },
  ].flatMap(({ ym, etiqueta }) => {
    const otro = costoDe(nominas, ym);
    if (otro <= 0) return [];
    const diferencia = total - otro;
    const pct = Math.round((diferencia / otro) * 1000) / 10;
    const signo = diferencia > 0 ? '+' : diferencia < 0 ? '−' : '';
    const signoPct = pct > 0 ? '+' : pct < 0 ? '−' : '';
    return [
      {
        etiqueta,
        diferencia: `${signo}${formatearClp(Math.abs(diferencia))}`,
        porcentaje: `${signoPct}${Math.abs(pct).toFixed(1).replace('.', ',')} %`,
      },
    ];
  });
}

export const ALTO_GRAFICO = 152;
const ANCHO_MES = 100;
const MESES_GRAFICO = 12;

/** Paso redondo (1, 2 o 5 por una potencia de diez) que deja dos o tres líneas de referencia. */
function pasoRedondo(tramo: number): number {
  const bruto = tramo / 3;
  const potencia = 10 ** Math.floor(Math.log10(bruto));
  return ([1, 2, 5, 10].find((n) => n * potencia >= bruto) ?? 10) * potencia;
}

const numero = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 1 });
const etiquetaEje = (valor: number): string =>
  valor >= 1_000_000
    ? `${numero.format(valor / 1_000_000)} mill.`
    : valor >= 1_000
      ? `${numero.format(valor / 1_000)} mil`
      : numero.format(valor);

type Coordenada = readonly [x: number, y: number];

/** Curva que pasa por cada punto sin inventar alzas entre medio (cúbica monótona). */
export function curvaMonotona(puntos: readonly Coordenada[], inicio: 'M' | 'L' = 'M'): string {
  if (!puntos.length) return '';
  const pendientes = puntos.slice(1).map(([x, y], i) => (y - puntos[i][1]) / (x - puntos[i][0]));
  const tangentes = puntos.map((_, i) => {
    const antes = pendientes[i - 1];
    const despues = pendientes[i];
    if (antes === undefined) return despues ?? 0;
    if (despues === undefined) return antes;
    return antes * despues <= 0 ? 0 : (2 * antes * despues) / (antes + despues);
  });
  const r = (n: number): number => Math.round(n * 10) / 10;
  return puntos.slice(1).reduce((trazo, [x, y], i) => {
    const [x0, y0] = puntos[i];
    const h = (x - x0) / 3;
    return `${trazo}C${r(x0 + h)} ${r(y0 + tangentes[i] * h)} ${r(x - h)} ${r(y - tangentes[i + 1] * h)} ${x} ${y}`;
  }, `${inicio}${puntos[0][0]} ${puntos[0][1]}`);
}

/** Meses seguidos con dato: un mes sin costo corta la línea en vez de cruzarlo. */
function tramosSeguidos<T>(lista: readonly (T | null)[]): { desde: number; valores: T[] }[] {
  const tramos: { desde: number; valores: T[] }[] = [];
  lista.forEach((valor, i) => {
    if (valor === null) return;
    const ultimo = tramos[tramos.length - 1];
    if (ultimo && ultimo.desde + ultimo.valores.length === i) ultimo.valores.push(valor);
    else tramos.push({ desde: i, valores: [valor] });
  });
  return tramos;
}

/**
 * Doce meses hasta `hastaYm`. La escala no parte de cero: desde cero todos los meses se ven iguales,
 * y lo que importa es cuánto se aparta uno. Por eso los valores van escritos al costado.
 */
export function construirGraficoCosto(
  nominas: readonly NominaPeriodoResumen[],
  hastaYm: string,
): GraficoCosto | null {
  const meses: string[] = [hastaYm];
  while (meses.length < MESES_GRAFICO) meses.unshift(periodoAnteriorYm(meses[0]));
  const datos = meses.map((ym) => ({
    ym,
    total: costoDe(nominas, ym),
    rango: rangoHabitual(nominas, ym),
  }));
  const valores = datos.flatMap(({ total, rango }) => [
    ...(total > 0 ? [total] : []),
    ...(rango ? [rango.desde, rango.hasta] : []),
  ]);
  if (!datos.some(({ total }) => total > 0)) return null;

  const minimo = Math.min(...valores);
  const maximo = Math.max(...valores);
  const aire = (maximo - minimo) * 0.1 || maximo * 0.1;
  const desde = Math.max(0, minimo - aire);
  const hasta = maximo + aire;
  const alto = (valor: number): number =>
    Math.round((ALTO_GRAFICO - ((valor - desde) / (hasta - desde)) * ALTO_GRAFICO) * 10) / 10;
  const centro = (i: number): number => (i + 0.5) * ANCHO_MES;

  const paso = pasoRedondo(hasta - desde);
  const ejes: GraficoCosto['ejes'] = [];
  for (let valor = Math.ceil(desde / paso) * paso; valor <= hasta; valor += paso) {
    ejes.push({ etiqueta: etiquetaEje(valor), y: Math.round(alto(valor)) });
  }

  const linea = tramosSeguidos(datos.map(({ total }) => (total > 0 ? alto(total) : null)))
    .map((tramo) => curvaMonotona(tramo.valores.map((y, k) => [centro(tramo.desde + k), y])))
    .join('');
  const franja = tramosSeguidos(datos.map(({ rango }) => rango))
    .map(({ desde: inicio, valores: rangos }) => {
      // Medio mes más a cada lado, para que el punto de la orilla quede sobre la franja.
      const borde = (cual: keyof RangoHabitual): Coordenada[] => {
        const ys = rangos.map((rango) => alto(rango[cual]));
        const fin = (inicio + rangos.length) * ANCHO_MES;
        return [
          [inicio * ANCHO_MES, ys[0]],
          ...ys.map((y, k): Coordenada => [centro(inicio + k), y]),
          [fin, ys[ys.length - 1]],
        ];
      };
      return `${curvaMonotona(borde('hasta'))}${curvaMonotona(borde('desde').reverse(), 'L')}Z`;
    })
    .join('');

  return {
    ejes,
    linea,
    franja,
    puntos: datos.map(({ ym, total, rango }) => {
      const estado = estadoCostoMes(nominas, ym);
      const monto = total > 0 ? formatearClp(total) : 'Sin costo';
      const sinCerrar = total > 0 && estado === 'abierto' ? ', sin cerrar' : '';
      return {
        periodoYm: ym,
        etiqueta: etiquetaPeriodoDesdeYm(ym).slice(0, 3),
        total,
        monto,
        descripcion: `${etiquetaPeriodoDesdeYm(ym)}: ${total > 0 ? monto : 'sin costo registrado'}${sinCerrar}`,
        estado,
        y:
          total > 0
            ? alto(total)
            : rango
              ? alto((rango.desde + rango.hasta) / 2)
              : ALTO_GRAFICO / 2,
      };
    }),
  };
}
