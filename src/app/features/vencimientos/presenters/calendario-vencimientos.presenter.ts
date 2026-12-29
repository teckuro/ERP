import { formatearPeriodo } from '../../../shared/dominio/periodo';
import type { ObligacionMensual } from '../models/vencimiento.model';
import { accionDePlazo } from '../rules/plazos-regla.rules';
import type { FilaVencimiento } from './vencimientos-vista.presenter';

/** Cuántos plazos muestra cada lista del calendario; el resto se ve en Pendientes. */
export const MAXIMO_POR_LISTA = 8;

export const COLUMNAS_ATRASO: readonly { id: ObligacionMensual; largo: string; corto: string }[] = [
  { id: 'sueldos', largo: 'Sueldos', corto: 'Sueldos' },
  { id: 'previred', largo: 'Previred', corto: 'Previred' },
  { id: 'libro', largo: 'Libro de remuneraciones', corto: 'Libro' },
];

export interface PlazoAgenda {
  fila: FilaVencimiento;
  dia: string;
  /** El día de la semana si cae dentro de seis días; si no, el mes. */
  pie: string;
  accion: string;
}

export interface CeldaAtraso {
  obligacion: ObligacionMensual;
  estado: 'vencido' | 'pendiente' | 'listo' | 'sin-datos';
  /** «22 de diciembre»; vacío si ya está hecho o no se sabe. */
  fecha: string;
  fechaCorta: string;
  plazo: string;
  plazoCorto: string;
  fila: FilaVencimiento | null;
}

export interface MesAtrasado {
  periodo: string;
  nombre: string;
  corto: string;
  celdas: CeldaAtraso[];
}

export interface ListaPlazos {
  visibles: PlazoAgenda[];
  ocultos: number;
}

export interface VistaCalendario {
  /** De la empresa: lo mensual y los recordatorios. */
  viene: ListaPlazos;
  /** Contratos, vacaciones, licencias y finiquitos. */
  personas: ListaPlazos;
  atrasados: number;
  meses: MesAtrasado[];
  /** Atrasos que no se repiten cada mes, desde el más reciente. */
  otrosAtrasados: ListaPlazos;
}

const parte = (fecha: string, opciones: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat('es-CL', { ...opciones, timeZone: 'UTC' }).format(new Date(fecha));

const mesDe = (fecha: string): string => parte(fecha, { month: 'long' });

function agenda(filas: readonly FilaVencimiento[]): ListaPlazos {
  return {
    visibles: filas.slice(0, MAXIMO_POR_LISTA).map((fila) => ({
      fila,
      dia: String(Number(fila.fecha.slice(8))),
      pie:
        fila.dias === 0
          ? 'hoy'
          : fila.dias > 0 && fila.dias < 7
            ? parte(fila.fecha, { weekday: 'long' })
            : mesDe(fila.fecha),
      accion: accionDePlazo(fila),
    })),
    ocultos: Math.max(0, filas.length - MAXIMO_POR_LISTA),
  };
}

function celda(
  obligacion: ObligacionMensual,
  fila: FilaVencimiento | undefined,
  sinDatos: boolean,
): CeldaAtraso {
  if (!fila || fila.listo) {
    // Un mes antiguo que ya se cumplió no llega como vencimiento.
    const estado = !fila && sinDatos ? 'sin-datos' : 'listo';
    const hecho = obligacion === 'sueldos' ? 'Pagado' : 'Enviado';
    const plazo = estado === 'listo' ? hecho : 'Sin datos';
    return { obligacion, estado, fecha: '', fechaCorta: '', plazo, plazoCorto: plazo, fila: null };
  }
  const dia = Number(fila.fecha.slice(8));
  const mes = mesDe(fila.fecha);
  return {
    obligacion,
    estado: fila.dias < 0 ? 'vencido' : 'pendiente',
    fecha: `${dia} de ${mes}`,
    fechaCorta: `${dia} ${mes.slice(0, 3)}`,
    plazo: fila.plazo,
    plazoCorto: fila.plazo.replace(/^Hace /, ''),
    fila,
  };
}

/** `fallos`: fuentes que no se pudieron leer; lo que falta de ellas no se da por hecho. */
export function presentarCalendario(
  filas: readonly FilaVencimiento[],
  hoy: string,
  fallos: readonly string[] = [],
): VistaCalendario {
  const pendientes = filas.filter((fila) => !fila.listo);
  const vencidas = pendientes.filter((fila) => fila.dias < 0);
  const vigentes = pendientes.filter((fila) => fila.dias >= 0);
  const deEmpresa = (fila: FilaVencimiento) => !!fila.mensual || fila.tipo === 'Recordatorio';

  const periodos = [
    ...new Set(vencidas.flatMap((fila) => (fila.mensual ? [fila.mensual.periodo] : []))),
  ].sort((a, b) => b.localeCompare(a));
  const meses = periodos.map((periodo): MesAtrasado => {
    const [mes, anio] = formatearPeriodo(periodo).split(' ');
    const otroAnio = anio !== hoy.slice(0, 4);
    return {
      periodo,
      nombre: otroAnio ? `${mes} ${anio}` : mes,
      corto: otroAnio ? `${mes.slice(0, 3)} ${anio.slice(2)}` : mes.slice(0, 3),
      celdas: COLUMNAS_ATRASO.map(({ id }) =>
        celda(
          id,
          filas.find((f) => f.mensual?.periodo === periodo && f.mensual.obligacion === id),
          fallos.includes(id === 'sueldos' ? 'pagos de sueldos' : 'declaraciones'),
        ),
      ),
    };
  });

  return {
    viene: agenda(vigentes.filter(deEmpresa)),
    personas: agenda(vigentes.filter((fila) => !deEmpresa(fila))),
    atrasados: vencidas.length,
    meses,
    otrosAtrasados: agenda(vencidas.filter((fila) => !fila.mensual).reverse()),
  };
}
