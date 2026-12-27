import { formatearPeriodo } from '../shared/dominio/periodo';
import {
  diaYMes,
  vencimientoDeclaracion,
} from '../features/declaraciones/rules/vencimiento-declaracion.rules';
import { moverPeriodo, ultimoDiaHabil } from '../features/vencimientos/rules/vencimientos.rules';

/** En celular, dos rótulos a esta distancia o menos quedarían pegados. */
const DIAS_CERCA = 5;
/** Y a esta, los círculos se topan (septiembre de 2029: 26 y 28). */
const DIAS_JUNTOS = 3;

export interface PuntoCurva {
  readonly dia: number;
  /** Porcentaje del ancho y del alto de la curva, desde abajo a la izquierda. */
  readonly x: number;
  readonly y: number;
}

export interface Plazo {
  readonly dia: number;
  readonly rotulo: string;
  /** Texto completo para el lector de pantalla. */
  readonly detalle: string;
}

export interface PlazoUbicado extends PuntoCurva {
  readonly rotulos: readonly string[];
  readonly detalle: string;
  /** Líneas que baja el rótulo para no toparse con el del plazo siguiente. */
  readonly lineasAbajo: number;
  /** Tiene otro plazo pegado: en pantallas angostas, el círculo va más chico. */
  readonly junto: boolean;
  /** Es el segundo de dos pegados: en pantallas angostas, su rótulo va sobre la ladera. */
  readonly arriba: boolean;
}

export interface CurvaMes {
  readonly mes: string;
  readonly etiqueta: string;
  readonly dias: readonly PuntoCurva[];
  readonly plazos: readonly PlazoUbicado[];
}

/** El suelo está al 24 %, es plano hasta el 30 % del ancho y de ahí sube como parábola. */
export function puntoDelDia(dia: number, diasDelMes: number): PuntoCurva {
  const x = 4 + (92 * (dia - 0.5)) / diasDelMes;
  return { dia, x, y: 24 + 70 * (Math.max(0, x - 30) / 70) ** 2 };
}

/** Junta en un solo punto los plazos del mismo día y separa los rótulos de los que quedan cerca. */
export function ubicarPlazos(
  plazos: readonly Plazo[],
  diasDelMes: number,
): readonly PlazoUbicado[] {
  const ubicados: PlazoUbicado[] = [];
  const dias = [...new Set(plazos.map((plazo) => plazo.dia))].sort((a, b) => b - a);
  for (const [i, dia] of dias.entries()) {
    const delDia = plazos.filter((plazo) => plazo.dia === dia);
    const siguiente = ubicados[0];
    const hastaSiguiente = siguiente ? siguiente.dia - dia : Infinity;
    const arriba = i + 1 < dias.length && dia - dias[i + 1] <= DIAS_JUNTOS;
    const baja = !arriba && !siguiente?.arriba && hastaSiguiente <= DIAS_CERCA;
    ubicados.unshift({
      ...puntoDelDia(dia, diasDelMes),
      rotulos: delDia.map((plazo) => plazo.rotulo),
      detalle: delDia.map((plazo) => plazo.detalle).join('. '),
      lineasAbajo: baja ? siguiente.lineasAbajo + siguiente.rotulos.length : 0,
      junto: arriba || hastaSiguiente <= DIAS_JUNTOS,
      arriba,
    });
  }
  return ubicados;
}

/** @param hoy fecha `aaaa-mm-dd` en Chile. */
export function curvaDelMes(hoy: string): CurvaMes {
  const mes = hoy.slice(0, 7);
  const [anio, numeroMes] = mes.split('-').map(Number);
  const diasDelMes = new Date(Date.UTC(anio, numeroMes, 0)).getUTCDate();
  const anterior = moverPeriodo(mes, -1);
  const plazo = (fecha: string, rotulo: string, tarea: string): Plazo => ({
    dia: Number(fecha.slice(8)),
    rotulo,
    detalle: `${tarea}: ${diaYMes(fecha)}`,
  });

  return {
    mes: formatearPeriodo(mes).split(' ')[0],
    etiqueta: `Plazos de ${diaYMes(hoy).split(' ')[2]} de ${anio}`,
    dias: Array.from({ length: diasDelMes }, (_, i) => puntoDelDia(i + 1, diasDelMes)),
    plazos: ubicarPlazos(
      [
        plazo(vencimientoDeclaracion('previred', anterior), 'Previred', 'Declarar en Previred'),
        plazo(vencimientoDeclaracion('lre', anterior), 'Libro DT', 'Enviar el libro a la DT'),
        plazo(ultimoDiaHabil(mes), 'Sueldos', 'Pagar los sueldos'),
      ],
      diasDelMes,
    ),
  };
}
