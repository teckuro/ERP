import { formatearPeriodo } from '../../../shared/dominio/periodo';
import type { ObligacionMensual } from '../models/vencimiento.model';
import { agruparPlazos, type GrupoPlazos } from './grupos-plazos.presenter';
import { textoPlazo, type FilaVencimiento } from './vencimientos-vista.presenter';

/** Con más atrasos de la empresa que estos, se leen mejor en una tabla por mes. */
const MAXIMO_EN_FILAS = 4;
/** Cuántos grupos se muestran de un día; el resto se abre en el panel. */
export const MAXIMO_POR_DIA = 6;
/** Con más plazos que estos, el día ofrece buscarlos en el panel. */
const PLAZOS_PARA_PANEL = 12;
/** Cuántos atrasos se muestran; el resto se ve en la lista. */
export const MAXIMO_ATRASOS = 12;

export const COLUMNAS_ATRASO: readonly { id: ObligacionMensual; nombre: string }[] = [
  { id: 'sueldos', nombre: 'Sueldos' },
  { id: 'previred', nombre: 'Previred' },
  { id: 'libro', nombre: 'Libro' },
];

export interface CeldaAtraso {
  obligacion: ObligacionMensual;
  estado: 'vencido' | 'pendiente' | 'listo' | 'sin-datos' | 'sin-nomina';
  /** «22 dic»; vacío si ya está hecho o no se sabe. */
  fecha: string;
  /** «11 días», «Pagado», «Sin datos». */
  texto: string;
  /** La frase completa, para el cursor y para quien no ve la tabla. */
  descripcion: string;
  fila: FilaVencimiento | null;
}

export interface MesAtrasado {
  periodo: string;
  /** «Dic 26»; el año va donde cambia. */
  corto: string;
  nombre: string;
  celdas: CeldaAtraso[];
}

export interface DiaPlazos {
  fecha: string;
  /** «Lunes 4 de enero». */
  titulo: string;
  /** «Lunes», para el celular, donde la fecha va al lado. */
  semana: string;
  numero: number;
  /** «4 ene». */
  corta: string;
  mesCorto: string;
  /** «En 2 días», «Vence hoy». */
  cuando: string;
  esHoy: boolean;
  grupos: GrupoPlazos[];
  /** Los que se muestran; el resto, en el panel. */
  visibles: GrupoPlazos[];
  filas: FilaVencimiento[];
  conPanel: boolean;
  /** Lo que sigue al primer grupo: «y 3 más». */
  resto: string;
}

export interface Atrasos {
  total: number;
  titulo: string;
  cuando: string;
  /** Vacío con pocos atrasos mensuales: van en `grupos`. */
  meses: MesAtrasado[];
  grupos: GrupoPlazos[];
  ocultos: number;
}

export interface VistaCalendario {
  /** Desde hoy, solo los que tienen algo pendiente. */
  dias: DiaPlazos[];
  /** `null`: nada atrasado. */
  atrasos: Atrasos | null;
}

const parte = (fecha: string, opciones: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat('es-CL', { ...opciones, timeZone: 'UTC' }).format(new Date(fecha));
const mayuscula = (texto: string): string => texto.charAt(0).toUpperCase() + texto.slice(1);
const minuscula = (texto: string): string => texto.charAt(0).toLowerCase() + texto.slice(1);

export const mesCorto = (fecha: string): string =>
  parte(fecha, { month: 'short' }).replace('.', '');
const fechaCorta = (fecha: string): string => `${Number(fecha.slice(8))} ${mesCorto(fecha)}`;
/** «22 de diciembre», con el año si está lejos. */
function fechaLarga(fecha: string, dias = 0): string {
  const texto = `${Number(fecha.slice(8))} de ${parte(fecha, { month: 'long' })}`;
  return Math.abs(dias) < 300 ? texto : `${texto} de ${fecha.slice(0, 4)}`;
}

/** «Lunes 4 de enero». */
export const diaLargo = (fecha: string, dias = 0): string =>
  `${mayuscula(parte(fecha, { weekday: 'long' }))} ${fechaLarga(fecha, dias)}`;

function restoDe(grupos: readonly GrupoPlazos[]): string {
  const resto = grupos.slice(1);
  if (!resto.length) return '';
  if (resto.length === 1 && resto[0].clase !== 'recordatorio') {
    return `y ${minuscula(resto[0].titulo)}`;
  }
  const cuantos = resto.reduce((suma, { filas }) => suma + filas.length, 0);
  return resto.length === 1 ? 'y 1 recordatorio' : `y ${cuantos} más`;
}

function presentarDia(fecha: string, filas: FilaVencimiento[]): DiaPlazos {
  const { dias } = filas[0];
  const grupos = agruparPlazos(filas, fecha);
  return {
    fecha,
    titulo: diaLargo(fecha, dias),
    semana: mayuscula(parte(fecha, { weekday: 'long' })),
    numero: Number(fecha.slice(8)),
    corta: fechaCorta(fecha),
    mesCorto: mesCorto(fecha),
    cuando: dias === 0 ? 'Vence hoy' : textoPlazo(dias),
    esHoy: dias === 0,
    grupos,
    visibles: grupos.slice(0, MAXIMO_POR_DIA),
    filas,
    conPanel: grupos.length > MAXIMO_POR_DIA || filas.length > PLAZOS_PARA_PANEL,
    resto: restoDe(grupos),
  };
}

function celda(
  obligacion: ObligacionMensual,
  fila: FilaVencimiento | undefined,
  siFalta: 'listo' | 'sin-datos' | 'sin-nomina',
): CeldaAtraso {
  if (!fila || fila.listo) {
    const estado = fila ? 'listo' : siFalta;
    const texto = {
      listo: obligacion === 'sueldos' ? 'Pagado' : 'Enviado',
      'sin-datos': 'Sin datos',
      'sin-nomina': 'Falta la nómina',
    }[estado];
    return { obligacion, estado, fecha: '', texto, descripcion: texto, fila: null };
  }
  const vencido = fila.dias < 0;
  const fecha = fechaCorta(fila.fecha);
  return {
    obligacion,
    estado: vencido ? 'vencido' : 'pendiente',
    fecha,
    texto: vencido ? fila.plazo.replace(/^Hace /, '') : '',
    descripcion: `${fila.titulo}. ${vencido ? 'Venció' : 'Vence'} el ${fechaLarga(fila.fecha, fila.dias)}, ${minuscula(fila.plazo)}`,
    fila,
  };
}

/** Del mes más nuevo al más antiguo, los que tienen algo vencido. */
function presentarMeses(
  filas: readonly FilaVencimiento[],
  vencidas: readonly FilaVencimiento[],
  hoy: string,
  fallos: readonly string[],
): MesAtrasado[] {
  const porMes = new Map(
    filas.flatMap((fila) =>
      fila.mensual ? [[`${fila.mensual.obligacion}|${fila.mensual.periodo}`, fila] as const] : [],
    ),
  );
  const periodos = [
    ...new Set(vencidas.flatMap((fila) => (fila.mensual ? [fila.mensual.periodo] : []))),
  ].sort((a, b) => b.localeCompare(a));
  // Un mes antiguo que ya se cumplió no llega como vencimiento. El mes en curso llega siempre,
  // salvo que no tenga nómina: ahí no hay nada enviado.
  const siFalta = (periodo: string, id: ObligacionMensual) => {
    if (fallos.includes(id === 'sueldos' ? 'pagos de sueldos' : 'declaraciones')) {
      return 'sin-datos';
    }
    return periodo === hoy.slice(0, 7) ? 'sin-nomina' : 'listo';
  };
  let anterior = hoy.slice(0, 4);
  return periodos.map((periodo) => {
    const anio = periodo.slice(0, 4);
    const mes = mayuscula(mesCorto(`${periodo}-01`));
    const corto = anio === anterior ? mes : `${mes} ${anio.slice(2)}`;
    anterior = anio;
    return {
      periodo,
      corto,
      nombre: formatearPeriodo(periodo),
      celdas: COLUMNAS_ATRASO.map(({ id }) =>
        celda(id, porMes.get(`${id}|${periodo}`), siFalta(periodo, id)),
      ),
    };
  });
}

function detalleAtraso(grupo: GrupoPlazos): GrupoPlazos {
  const [primera] = grupo.filas;
  if (grupo.filas.length === 1) {
    const cuando = `Venció el ${fechaLarga(primera.fecha, primera.dias)}, ${minuscula(textoPlazo(primera.dias))}`;
    return { ...grupo, detalle: cuando };
  }
  const antiguo = Math.min(...grupo.filas.map(({ dias }) => dias));
  return { ...grupo, detalle: `${textoPlazo(antiguo)}. ${grupo.detalle}` };
}

function presentarAtrasos(
  filas: readonly FilaVencimiento[],
  hoy: string,
  fallos: readonly string[],
): Atrasos | null {
  const vencidas = filas.filter((fila) => !fila.listo && fila.dias < 0);
  if (!vencidas.length) return null;
  const mensuales = vencidas.filter((fila) => fila.mensual);
  const enTabla = mensuales.length > MAXIMO_EN_FILAS;
  const reciente = (grupo: GrupoPlazos) => Math.max(...grupo.filas.map(({ dias }) => dias));
  const grupos = agruparPlazos(
    enTabla ? vencidas.filter((fila) => !fila.mensual) : vencidas,
    'atraso',
  )
    .sort((a, b) => reciente(b) - reciente(a))
    .map(detalleAtraso);
  const antigua = vencidas.reduce((a, b) => (b.dias < a.dias ? b : a));
  const total = vencidas.length;
  return {
    total,
    titulo: total === 1 ? '1 atrasado' : `${total} atrasados`,
    cuando:
      antigua.fecha.slice(0, 4) !== hoy.slice(0, 4) && enTabla
        ? `Desde ${parte(antigua.fecha, { month: 'long' })} de ${antigua.fecha.slice(0, 4)}`
        : total === 1
          ? 'Ya venció'
          : `El más antiguo, ${minuscula(textoPlazo(antigua.dias))}`,
    meses: enTabla ? presentarMeses(filas, mensuales, hoy, fallos) : [],
    grupos: grupos.slice(0, MAXIMO_ATRASOS),
    ocultos: Math.max(0, grupos.length - MAXIMO_ATRASOS),
  };
}

/** `fallos`: fuentes que no se pudieron leer; lo que falta de ellas no se da por hecho. */
export function presentarCalendario(
  filas: readonly FilaVencimiento[],
  hoy: string,
  fallos: readonly string[] = [],
): VistaCalendario {
  const porDia = new Map<string, FilaVencimiento[]>();
  for (const fila of filas) {
    if (fila.listo || fila.dias < 0) continue;
    const dia = porDia.get(fila.fecha);
    if (dia) dia.push(fila);
    else porDia.set(fila.fecha, [fila]);
  }
  return {
    dias: [...porDia]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([fecha, delDia]) => presentarDia(fecha, delDia)),
    atrasos: presentarAtrasos(filas, hoy, fallos),
  };
}
