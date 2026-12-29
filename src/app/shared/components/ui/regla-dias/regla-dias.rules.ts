import { esDiaHabil, sumarDias } from '../../../dominio/feriados';
import { formatearPeriodo } from '../../../dominio/periodo';

/** Cinco semanas: siempre cabe entero el ciclo de un mes, y cada día mide lo mismo todo el año. */
export const DIAS_REGLA = 35;

/** Entre dos nombres de plazo tiene que haber al menos estos días para que no se topen. */
const DIAS_ENTRE_ETIQUETAS = 3;
/** Un mes con menos días a la vista no alcanza para escribir su nombre. */
const DIAS_PARA_NOMBRAR_MES = 4;

export interface MarcaRegla {
  /** `aaaa-mm-dd` */
  fecha: string;
  /** Una palabra, para la regla compacta. Ej.: «Previred». */
  etiqueta: string;
  /** Qué vence ese día, completo. */
  detalle: string;
}

export interface DiaRegla {
  fecha: string;
  numero: number;
  /** Bajo el número: «hoy», el día de la semana o el nombre del plazo. */
  pie: string;
  hoy: boolean;
  /** Fin de semana o feriado. */
  libre: boolean;
  /** Entre hoy y el plazo que se destaca. */
  tramo: boolean;
  marca: boolean;
  detalle: string;
  /** Hacia dónde crece un nombre más ancho que el día. */
  lado: 'inicio' | 'centro' | 'fin';
}

export interface MesRegla {
  periodo: string;
  nombre: string;
  dias: number;
}

const SEMANA = ['do', 'lu', 'ma', 'mi', 'ju', 'vi', 'sá'] as const;

const diaSemana = (fecha: string): string => SEMANA[new Date(`${fecha}T00:00:00Z`).getUTCDay()];

/** Columna del día, desde 0; `null` si queda fuera de la regla. */
export function columnaDe(hoy: string, fecha: string): number | null {
  const dias = Math.round((Date.parse(fecha) - Date.parse(hoy)) / 86_400_000);
  return dias >= 0 && dias < DIAS_REGLA ? dias : null;
}

/** `hasta`: plazo que se destaca, con el tramo que queda desde hoy. */
export function diasDeRegla(
  hoy: string,
  marcas: readonly MarcaRegla[],
  { compacta, hasta }: { compacta: boolean; hasta: string | null },
): DiaRegla[] {
  let ultimaEtiqueta = -DIAS_ENTRE_ETIQUETAS;
  return Array.from({ length: DIAS_REGLA }, (_, i): DiaRegla => {
    const fecha = sumarDias(hoy, i);
    const delDia = marcas.filter((marca) => marca.fecha === fecha);
    let pie = i === 0 ? 'hoy' : compacta ? '' : diaSemana(fecha);
    let lado: DiaRegla['lado'] = 'centro';
    if (compacta && i > 0 && delDia.length && i - ultimaEtiqueta >= DIAS_ENTRE_ETIQUETAS) {
      pie = delDia[0].etiqueta;
      ultimaEtiqueta = i;
      // Centrado, el nombre taparía «hoy» o se saldría por la derecha.
      if (i === 1) lado = 'inicio';
      if (i === DIAS_REGLA - 1) lado = 'fin';
    }
    return {
      fecha,
      numero: Number(fecha.slice(8)),
      pie,
      hoy: i === 0,
      libre: !esDiaHabil(fecha),
      tramo: i > 0 && hasta !== null && fecha <= hasta,
      marca: delDia.length > 0,
      detalle: delDia.map((marca) => marca.detalle).join(' · '),
      lado,
    };
  });
}

/** Meses bajo los días, con el año solo si no es el de hoy. */
export function mesesDeRegla(hoy: string): MesRegla[] {
  const meses: MesRegla[] = [];
  for (let i = 0; i < DIAS_REGLA; i++) {
    const periodo = sumarDias(hoy, i).slice(0, 7);
    const ultimo = meses[meses.length - 1];
    if (ultimo?.periodo === periodo) ultimo.dias++;
    else meses.push({ periodo, nombre: '', dias: 1 });
  }
  return meses.map((mes) => {
    const [nombre, anio] = formatearPeriodo(mes.periodo).split(' ');
    const completo = anio === hoy.slice(0, 4) ? nombre : `${nombre} ${anio}`;
    return { ...mes, nombre: mes.dias >= DIAS_PARA_NOMBRAR_MES ? completo : '' };
  });
}

/** Lo mismo en una frase, para quien no ve la regla. */
export function textoRegla(marcas: readonly MarcaRegla[] | null): string {
  if (!marcas) return 'Calendario: revisando los plazos.';
  if (!marcas.length) return 'Calendario: sin plazos en las próximas cinco semanas.';
  const plazos = marcas.map(({ fecha, detalle }) => {
    const [, mes, dia] = fecha.split('-').map(Number);
    return `${detalle}, ${dia}-${String(mes).padStart(2, '0')}`;
  });
  return `Calendario de plazos. ${plazos.join('. ')}.`;
}
