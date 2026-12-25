/**
 * Conteo de días de feriado anual. Art. 69 del Código del Trabajo: el sábado se considera siempre
 * inhábil, así que se cuentan de lunes a viernes sin feriados. Fechas `aaaa-mm-dd`.
 */

import { esDiaHabil, feriadosDe, sumarDias } from '../../../shared/dominio/feriados';

export interface Tramo {
  desde: string;
  hasta: string;
}

export interface DiasDelMes {
  /** `aaaa-mm` */
  mes: string;
  dias: number;
}

/** Fecha que existe en el calendario, escrita `aaaa-mm-dd`. */
export function esFechaValida(fecha: string): boolean {
  return /^(19|2\d)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(fecha)
    ? sumarDias(fecha, 0) === fecha
    : false;
}

/** Dos tramos, con ambos extremos incluidos, comparten al menos un día. */
export function seCruzan(a: Tramo, b: Tramo): boolean {
  return a.desde <= b.hasta && b.desde <= a.hasta;
}

function fechasEntre(desde: string, hasta: string): string[] {
  const fechas: string[] = [];
  for (let fecha = desde; fecha <= hasta; fecha = sumarDias(fecha, 1)) fechas.push(fecha);
  return fechas;
}

/** `propios`: feriados que registró la empresa, además de los legales. */
export function diasHabilesEntre(
  desde: string,
  hasta: string,
  propios: readonly string[] = [],
): number {
  return fechasEntre(desde, hasta).filter((fecha) => esDiaHabil(fecha) && !propios.includes(fecha))
    .length;
}

/** Feriados del tramo que caen de lunes a viernes. */
export function feriadosEntre(desde: string, hasta: string): string[] {
  return fechasEntre(desde, hasta).filter((fecha) => {
    const semana = new Date(`${fecha}T00:00:00Z`).getUTCDay();
    return semana !== 0 && semana !== 6 && feriadosDe(Number(fecha.slice(0, 4))).has(fecha);
  });
}

export function diaDeRegreso(hasta: string, propios: readonly string[] = []): string {
  let fecha = sumarDias(hasta, 1);
  while (!esDiaHabil(fecha) || propios.includes(fecha)) fecha = sumarDias(fecha, 1);
  return fecha;
}

/** Último día del tramo que empieza en `desde` y completa `dias` días hábiles. */
export function hastaParaDias(desde: string, dias: number): string {
  if (!Number.isInteger(dias) || dias < 1) {
    throw new RangeError('Los días deben ser un número entero mayor que cero.');
  }
  let fecha = desde;
  for (let quedan = dias; ; fecha = sumarDias(fecha, 1)) {
    if (esDiaHabil(fecha) && --quedan === 0) return fecha;
  }
}

/**
 * Fechas hábiles del tramo sin licencia médica. Dictamen DT 6256/279 de 1995: la licencia suspende
 * el feriado.
 */
function fechasEfectivas(tramo: Tramo, licencias: readonly Tramo[]): string[] {
  return fechasEntre(tramo.desde, tramo.hasta).filter(
    (fecha) =>
      esDiaHabil(fecha) &&
      !licencias.some((licencia) => licencia.desde <= fecha && fecha <= licencia.hasta),
  );
}

/** Días efectivos de cada mes del tramo, para el código 1117 del Libro de Remuneraciones. */
export function diasHabilesPorMes(tramo: Tramo, licencias: readonly Tramo[] = []): DiasDelMes[] {
  const porMes = new Map<string, number>();
  for (const fecha of fechasEfectivas(tramo, licencias)) {
    const mes = fecha.slice(0, 7);
    porMes.set(mes, (porMes.get(mes) ?? 0) + 1);
  }
  return [...porMes].map(([mes, dias]) => ({ mes, dias }));
}

export function diasEfectivos(tramo: Tramo, licencias: readonly Tramo[]): number {
  return fechasEfectivas(tramo, licencias).length;
}
