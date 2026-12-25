/** Revisión de una solicitud de feriado: arts. 70 y 76 del Código del Trabajo. */

import { sumarDias } from '../../../shared/dominio/feriados';
import { diasHabilesEntre, esFechaValida, seCruzan, Tramo } from './dias-vacaciones.rules';
import {
  antiguedad,
  calcularSaldo,
  EntradaSaldo,
  redondearDias,
  sumarMeses,
} from './saldo-vacaciones.rules';

export type EstadoSolicitud = 'pendiente' | 'aprobada' | 'rechazada' | 'anulada';

export interface Solicitud extends Tramo {
  id: string;
}

export interface OtraSolicitud extends Solicitud {
  estado: EstadoSolicitud;
  dias: number;
}

/** Los usos del saldo salen de las solicitudes aprobadas, para no contarlos dos veces. */
export type ContratoVacaciones = Omit<EntradaSaldo, 'usos'>;

export interface DatosRevision {
  solicitud: Solicitud;
  contrato: ContratoVacaciones;
  otras: readonly OtraSolicitud[];
  /** Otras ausencias, incluidas licencias médicas: no se informa cuál es (dato de salud). */
  ausencias: readonly Tramo[];
  /** Compañeros de la misma área con vacaciones aprobadas. */
  companeros: readonly (Tramo & { nombre: string })[];
  /** Feriados propios de la empresa que aplican a la persona. */
  feriados?: readonly string[];
}

export interface Revision {
  dias: number;
  /** Saldo a la fecha de la solicitud; `null` si las fechas no sirven. */
  saldoDespues: number | null;
  anticipo: number;
  bloqueos: string[];
  avisos: string[];
}

const TRAMO_MINIMO = 10;
const CIERRE_MINIMO = 15;
const MAXIMO_CORRIDOS = 366;
const TOLERANCIA = 1e-9;

const enTexto = (dias: number): string => {
  const valor = redondearDias(dias);
  return `${String(valor).replace('.', ',')} ${valor === 1 ? 'día hábil' : 'días hábiles'}`;
};

function errorDeFechas({ desde, hasta }: Tramo): string | null {
  if (!esFechaValida(desde) || !esFechaValida(hasta)) {
    return 'Ingrese fechas de inicio y término válidas.';
  }
  if (hasta < desde) return 'El término no puede ser anterior al inicio.';
  return hasta >= sumarDias(desde, MAXIMO_CORRIDOS)
    ? 'Las vacaciones no pueden superar un año.'
    : null;
}

/** Une los tramos sin días hábiles entre medio: para el art. 70 son uno solo. */
function unirContiguos<T extends Tramo & { dias: number; pedido: boolean }>(
  tramos: T[],
  feriados: readonly string[],
): T[] {
  const unidos: T[] = [];
  for (const tramo of [...tramos].sort((a, b) => a.desde.localeCompare(b.desde))) {
    const previo = unidos.at(-1);
    const entre =
      previo && diasHabilesEntre(sumarDias(previo.hasta, 1), sumarDias(tramo.desde, -1), feriados);
    if (previo && entre === 0) {
      previo.hasta = tramo.hasta > previo.hasta ? tramo.hasta : previo.hasta;
      previo.dias += tramo.dias;
      previo.pedido ||= tramo.pedido;
    } else {
      unidos.push({ ...tramo });
    }
  }
  return unidos;
}

export function revisarSolicitud(datos: DatosRevision): Revision {
  const { solicitud, contrato, ausencias, companeros, feriados = [] } = datos;
  const { desde, hasta } = solicitud;
  const otras = datos.otras.filter((otra) => otra.id !== solicitud.id);
  const aprobadas = otras.filter((otra) => otra.estado === 'aprobada');

  const errorFechas = errorDeFechas(solicitud);
  if (errorFechas) {
    return { dias: 0, saldoDespues: null, anticipo: 0, bloqueos: [errorFechas], avisos: [] };
  }

  const dias = diasHabilesEntre(desde, hasta, feriados);
  const usos = [...aprobadas, { desde, dias }];
  /** Saldo el día de un uso, sin restar los que vienen después. */
  const saldoAl = (fecha: string): number =>
    calcularSaldo({ ...contrato, usos: usos.filter((uso) => uso.desde <= fecha) }, fecha).saldo;
  const saldoDespues = saldoAl(desde);
  // La solicitud también puede dejar en anticipo a una aprobada posterior.
  const posteriores = aprobadas.filter((otra) => otra.desde >= desde);
  // Redondeado: una diferencia ínfima no es anticipo ni se envía al servidor.
  const anticipo = redondearDias(
    Math.max(0, -saldoDespues, ...posteriores.map((otra) => -saldoAl(otra.desde))),
  );
  const maximo = 2 * contrato.diasAnuales;

  const bloqueos: string[] = [];
  if (dias === 0) bloqueos.push('El tramo elegido no tiene días hábiles.');
  if (desde < contrato.inicioContrato) {
    bloqueos.push('Las vacaciones empiezan antes del inicio del contrato.');
  }
  if (contrato.saldoInicial && desde < contrato.saldoInicial.fecha) {
    bloqueos.push(
      'Las vacaciones empiezan antes de la fecha del saldo inicial. Corrija las fechas o ese saldo.',
    );
  }
  if (contrato.terminoContrato && hasta > contrato.terminoContrato) {
    bloqueos.push('Las vacaciones terminan después del término del contrato.');
  }
  const vigentes = otras.filter((o) => o.estado === 'pendiente' || o.estado === 'aprobada');
  if (vigentes.some((otra) => seCruzan(otra, solicitud))) {
    bloqueos.push('Las fechas se cruzan con otra solicitud pendiente o aprobada.');
  }
  if (ausencias.some((ausencia) => seCruzan(ausencia, solicitud))) {
    bloqueos.push('Tiene otra ausencia registrada en esas fechas.');
  }
  // ORD. 5033/59 de 2015: el anticipo no puede superar dos períodos.
  if (anticipo > maximo + TOLERANCIA) {
    bloqueos.push(`El anticipo supera dos períodos (${enTexto(maximo)}).`);
  }

  const avisos: string[] = [];
  // Art. 67: el derecho a feriado nace al año de servicio.
  const primerAnio =
    dias > 0 &&
    desde >= contrato.inicioContrato &&
    antiguedad(contrato.inicioContrato, desde).meses < 12;
  if (anticipo > 0) {
    avisos.push(
      primerAnio
        ? `Aún no cumple un año: anticipa ${enTexto(anticipo)} y requiere acuerdo por escrito.`
        : `Anticipa ${enTexto(anticipo)}. Requiere acuerdo por escrito.`,
    );
  } else if (primerAnio) {
    avisos.push('Aún no cumple un año: es un anticipo y requiere acuerdo.');
  }
  if (dias > 0 && dias < TRAMO_MINIMO && desde >= contrato.inicioContrato) {
    const anios = Math.floor(antiguedad(contrato.inicioContrato, desde).meses / 12);
    const inicioAnio = sumarMeses(contrato.inicioContrato, 12 * anios);
    const finAnio = sumarMeses(contrato.inicioContrato, 12 * (anios + 1));
    const tramos = unirContiguos(
      [{ desde, hasta, dias, pedido: true }, ...aprobadas.map((o) => ({ ...o, pedido: false }))],
      feriados,
    );
    const hayTramoLargo = tramos.some(
      (t) => t.dias >= TRAMO_MINIMO && (t.pedido || (t.desde >= inicioAnio && t.desde < finAnio)),
    );
    if (!hayTramoLargo) {
      avisos.push('Recuerde dar un tramo de al menos 10 días hábiles seguidos en el año.');
    }
  }
  const nombres = new Set(
    companeros.filter((c) => seCruzan(c, solicitud)).map((companero) => companero.nombre),
  );
  if (nombres.size > 0) {
    avisos.push(`También tienen vacaciones en esas fechas: ${[...nombres].join(', ')}.`);
  }

  return { dias, saldoDespues, anticipo, bloqueos, avisos };
}

/** Art. 76: el feriado colectivo es de al menos 15 días hábiles. */
export function revisarCierreColectivo(
  desde: string,
  hasta: string,
  feriados: readonly string[] = [],
): { dias: number; bloqueos: string[] } {
  const errorFechas = errorDeFechas({ desde, hasta });
  if (errorFechas) return { dias: 0, bloqueos: [errorFechas] };
  const dias = diasHabilesEntre(desde, hasta, feriados);
  return {
    dias,
    bloqueos:
      dias < CIERRE_MINIMO ? ['El cierre colectivo debe tener al menos 15 días hábiles.'] : [],
  };
}
