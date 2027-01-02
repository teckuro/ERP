import { formatearPeriodo } from '../shared/dominio/periodo';
import {
  diaYMes,
  vencimientoDeclaracion,
} from '../features/declaraciones/rules/vencimiento-declaracion.rules';
import { moverPeriodo, ultimoDiaHabil } from '../features/vencimientos/rules/vencimientos.rules';

interface Plazo {
  readonly dia: number;
  readonly rotulo: string;
  /** Texto completo para el lector de pantalla. */
  readonly detalle: string;
}

/** Lo que vence un mismo día. */
export interface PlazoDelMes {
  readonly dia: number;
  readonly rotulos: readonly string[];
  readonly detalle: string;
}

export interface PlazosDelMes {
  readonly mes: string;
  readonly etiqueta: string;
  readonly hoy: number;
  readonly diasDelMes: number;
  readonly plazos: readonly PlazoDelMes[];
}

/** Ordena por día y junta los que vencen el mismo. */
export function juntarPorDia(plazos: readonly Plazo[]): readonly PlazoDelMes[] {
  const dias = [...new Set(plazos.map((plazo) => plazo.dia))].sort((a, b) => a - b);
  return dias.map((dia) => {
    const delDia = plazos.filter((plazo) => plazo.dia === dia);
    return {
      dia,
      rotulos: delDia.map((plazo) => plazo.rotulo),
      detalle: delDia.map((plazo) => plazo.detalle).join('. '),
    };
  });
}

/** @param hoy fecha `aaaa-mm-dd` en Chile. */
export function plazosDelMes(hoy: string): PlazosDelMes {
  const mes = hoy.slice(0, 7);
  const [anio, numeroMes] = mes.split('-').map(Number);
  const anterior = moverPeriodo(mes, -1);
  const plazo = (fecha: string, rotulo: string, tarea: string): Plazo => ({
    dia: Number(fecha.slice(8)),
    rotulo,
    detalle: `${tarea}: ${diaYMes(fecha)}`,
  });

  return {
    mes: formatearPeriodo(mes).split(' ')[0],
    etiqueta: `Plazos de ${diaYMes(hoy).split(' ')[2]} de ${anio}`,
    hoy: Number(hoy.slice(8)),
    diasDelMes: new Date(Date.UTC(anio, numeroMes, 0)).getUTCDate(),
    plazos: juntarPorDia([
      plazo(vencimientoDeclaracion('previred', anterior), 'Previred', 'Declarar en Previred'),
      plazo(vencimientoDeclaracion('lre', anterior), 'Libro DT', 'Enviar el libro a la DT'),
      plazo(ultimoDiaHabil(mes), 'Sueldos', 'Pagar los sueldos'),
    ]),
  };
}
