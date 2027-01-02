import { esDiaHabil, sumarDias } from '../../../shared/dominio/feriados';
import { vencimientoDeclaracion } from '../../declaraciones/rules/vencimiento-declaracion.rules';
import type { ObligacionMensual } from '../models/vencimiento.model';
import {
  DIAS_ADELANTE,
  diasEntre,
  moverPeriodo,
  nombreMes,
  ultimoDiaHabil,
} from '../rules/vencimientos.rules';
import { diaLargo, mesCorto } from './calendario-vencimientos.presenter';
import { agruparPlazos, clasePlazo, type ClasePlazo } from './grupos-plazos.presenter';
import { textoPlazo, type FilaVencimiento } from './vencimientos-vista.presenter';

/** Después del último plazo quedan estos días, para que pueda quedar al comienzo de la vista. */
const DIAS_DE_COLA = 35;
/** Hacia atrás se ve al menos el mes anterior; con atrasos muy antiguos, hasta dos años. */
const DIAS_ATRAS = 25;
const MAXIMO_ATRAS = 730;
const MAXIMO_ADELANTE = 740;
/** Entre dos nombres de plazo, para que no se topen. */
const DIAS_ENTRE_NOMBRES = 3;
/** Con más puntos que estos en un día, lo de las personas se funde en una barra. */
const PUNTOS_MAXIMOS = 14;
const ALTO_BARRA = 96;
const ALTO_MINIMO = 64;
/** Espacio bajo el hilo más largo. */
const AIRE = 12;
const LINEAS_DE_AYUDA = 5;

const NOMBRE: Readonly<Record<ObligacionMensual, string>> = {
  sueldos: 'Sueldos',
  previred: 'Previred',
  libro: 'Libro',
};

/** Los puntos que cuelgan de un día, desde arriba. */
export interface Collar {
  empresa: number[];
  personas: number[];
  barra: { y: number; alto: number } | null;
  recordatorios: number[];
  /** Hasta dónde llega el hilo si el día no está elegido. */
  fin: number;
  total: number;
  /** Altura del número; `null` con pocos, que se cuentan de un vistazo. */
  yTotal: number | null;
}

export interface DiaCinta {
  fecha: string;
  numero: number;
  pie: string;
  hoy: boolean;
  antes: boolean;
  libre: boolean;
  /** Vence algo de la empresa. */
  hito: boolean;
  cumplido: boolean;
  collar: Collar | null;
  ayuda: string;
  descripcion: string;
}

export interface Cinta {
  dias: DiaCinta[];
  /** Alto de la parte donde cuelgan los hilos. */
  alto: number;
}

interface Hito {
  nombre: string;
  detalle: string;
  listo: boolean;
}

/**
 * Cuándo vence lo de la empresa. Lo que todavía no se abre también se marca: la fecha ya se sabe
 * por ley. Solo si se leyeron las nóminas; si no, no se sabe qué está pendiente.
 */
function hitosDe(
  filas: readonly FilaVencimiento[],
  hoy: string,
  conNomina: boolean,
): Map<string, Hito> {
  const hitos = new Map<string, Hito>();
  const conocidos = new Set<string>();
  const poner = (fecha: string, hito: Hito) => {
    const otro = hitos.get(fecha);
    if (!otro || (otro.listo && !hito.listo)) hitos.set(fecha, hito);
  };
  for (const { mensual, fecha, titulo, listo } of filas) {
    if (!mensual) continue;
    conocidos.add(`${mensual.obligacion}|${mensual.periodo}`);
    poner(fecha, { nombre: NOMBRE[mensual.obligacion], detalle: titulo, listo });
  }
  if (!conNomina) return hitos;
  const hasta = sumarDias(hoy, DIAS_ADELANTE);
  for (let i = 0; i <= 3; i++) {
    const periodo = moverPeriodo(hoy.slice(0, 7), i);
    const fechas: Record<ObligacionMensual, string> = {
      sueldos: ultimoDiaHabil(periodo),
      previred: vencimientoDeclaracion('previred', periodo),
      libro: vencimientoDeclaracion('lre', periodo),
    };
    for (const [obligacion, fecha] of Object.entries(fechas) as [ObligacionMensual, string][]) {
      if (conocidos.has(`${obligacion}|${periodo}`) || fecha < hoy || fecha > hasta) continue;
      const nombre = NOMBRE[obligacion];
      const detalle = `${nombre} de ${nombreMes(periodo, hoy)}: todavía no se abre`;
      if (!hitos.has(fecha)) hitos.set(fecha, { nombre, detalle, listo: false });
    }
  }
  return hitos;
}

type Cuenta = Record<ClasePlazo, number>;

function collarDe(
  { empresa, persona, recordatorio }: Cuenta,
  tope: number,
  enBarra: boolean,
): Collar {
  let y = 8;
  const bajar = (veces: number, radio: number, paso: number) =>
    Array.from({ length: veces }, () => {
      const centro = y + radio;
      y += paso;
      return centro;
    });
  const total = empresa + persona + recordatorio;
  const grandes = bajar(Math.min(empresa, 3), 6, 16);
  let barra: Collar['barra'] = null;
  let chicos: number[] = [];
  if (enBarra && persona) {
    const alto = Math.max(8, Math.round((persona / tope) * ALTO_BARRA));
    barra = { y, alto };
    y += alto + 4;
  } else {
    chicos = bajar(persona, 4, 10);
  }
  const huecos = bajar(enBarra ? Math.min(recordatorio, 3) : recordatorio, 4, 10);
  return {
    empresa: grandes,
    personas: chicos,
    barra,
    recordatorios: huecos,
    fin: y - 6,
    total,
    yTotal: total > 4 ? y + 10 : null,
  };
}

/** Todos los días, uno al lado del otro: lo atrasado, hoy y lo que viene. */
export function construirCinta(
  filas: readonly FilaVencimiento[],
  hoy: string,
  conNomina: boolean,
): Cinta {
  const hitos = hitosDe(filas, hoy, conNomina);
  const porDia = new Map<string, FilaVencimiento[]>();
  for (const fila of filas) {
    if (fila.listo) continue;
    porDia.set(fila.fecha, [...(porDia.get(fila.fecha) ?? []), fila]);
  }
  const cuentas = new Map(
    [...porDia].map(([fecha, delDia]) => {
      const cuenta: Cuenta = { empresa: 0, persona: 0, recordatorio: 0 };
      for (const fila of delDia) cuenta[clasePlazo(fila)]++;
      return [fecha, cuenta] as const;
    }),
  );
  const valores = [...cuentas.values()];
  const tope = Math.max(0, ...valores.map(({ persona }) => persona));
  const enBarra = valores.some((c) => c.persona + c.recordatorio > PUNTOS_MAXIMOS);

  const fechas = [...porDia.keys(), ...hitos.keys()].sort();
  const atras = Math.min(
    MAXIMO_ATRAS,
    Math.max(DIAS_ATRAS, fechas.length ? diasEntre(fechas[0], hoy) : 0),
  );
  const adelante = Math.min(
    MAXIMO_ADELANTE,
    Math.max(DIAS_ADELANTE, fechas.length ? diasEntre(hoy, fechas[fechas.length - 1]) : 0) +
      DIAS_DE_COLA,
  );
  const inicio = `${sumarDias(hoy, -atras).slice(0, 7)}-01`;

  let ultimoNombre = -DIAS_ENTRE_NOMBRES;
  const dias = Array.from({ length: diasEntre(inicio, hoy) + adelante + 1 }, (_, i): DiaCinta => {
    const fecha = sumarDias(inicio, i);
    const falta = diasEntre(hoy, fecha);
    const numero = Number(fecha.slice(8));
    const delDia = porDia.get(fecha);
    const cuenta = cuentas.get(fecha);
    const hito = hitos.get(fecha);
    let pie = '';
    if (falta === 0) pie = 'hoy';
    else if (i - ultimoNombre >= DIAS_ENTRE_NOMBRES) {
      pie = hito?.nombre ?? (numero === 1 ? mesCorto(fecha) : '');
    }
    if (pie) ultimoNombre = i;
    const cuando =
      falta === 0
        ? `${diaLargo(fecha)}, hoy`
        : `${diaLargo(fecha, falta)}, ${textoPlazo(falta).toLowerCase()}`;
    const lineas = delDia
      ? agruparPlazos(delDia, fecha).map(({ titulo }) => titulo)
      : hito
        ? [hito.listo ? `${hito.detalle}: listo` : hito.detalle]
        : [];
    const vistas = lineas.slice(0, LINEAS_DE_AYUDA);
    if (lineas.length > vistas.length) vistas.push(`y ${lineas.length - vistas.length} más`);
    return {
      fecha,
      numero,
      pie,
      hoy: falta === 0,
      antes: falta < 0,
      libre: !esDiaHabil(fecha),
      hito: hito !== undefined,
      cumplido: hito?.listo ?? false,
      collar: cuenta ? collarDe(cuenta, tope, enBarra) : null,
      ayuda: [cuando, ...vistas].join('\n'),
      descripcion: [cuando, ...vistas].join('. '),
    };
  });
  const alto = Math.max(
    ALTO_MINIMO,
    ...dias.map(({ collar }) => (collar ? (collar.yTotal ?? collar.fin) + AIRE : 0)),
  );
  return { dias, alto };
}
