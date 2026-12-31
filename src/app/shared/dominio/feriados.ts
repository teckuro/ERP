/**
 * Feriados legales de Chile y días hábiles (lunes a viernes sin feriados), que es como la Dirección
 * del Trabajo cuenta sus plazos. No incluye los feriados que fija una ley para un año puntual
 * (elecciones, censo).
 */

const FIJOS = [
  '01-01',
  '05-01',
  '05-21',
  '07-16',
  '08-15',
  '09-18',
  '09-19',
  '11-01',
  '12-08',
  '12-25',
] as const;

const dos = (valor: number): string => String(valor).padStart(2, '0');
const iso = (fecha: Date): string => fecha.toISOString().slice(0, 10);
const utc = (anio: number, mes: number, dia: number): Date =>
  new Date(Date.UTC(anio, mes - 1, dia));

export function sumarDias(fecha: string, dias: number): string {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  return iso(utc(anio, mes, dia + dias));
}

/** Domingo de Pascua (algoritmo gregoriano anónimo). */
function pascua(anio: number): string {
  const a = anio % 19;
  const b = Math.floor(anio / 100);
  const c = anio % 100;
  const d = Math.floor(b / 4);
  const h = (19 * a + b - d - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return iso(utc(anio, Math.floor(n / 31), (n % 31) + 1));
}

/** Ley 19.668: de martes a jueves pasa al lunes de esa semana y el viernes, al lunes siguiente. */
function alLunes(fecha: Date): string {
  const dia = fecha.getUTCDay();
  const corrimiento = dia >= 2 && dia <= 4 ? 1 - dia : dia === 5 ? 3 : 0;
  return sumarDias(iso(fecha), corrimiento);
}

/** Ley 20.299: Iglesias Evangélicas, el martes pasa al viernes anterior y el miércoles, al siguiente. */
function iglesiasEvangelicas(anio: number): string {
  const fecha = utc(anio, 10, 31);
  const dia = fecha.getUTCDay();
  return sumarDias(iso(fecha), dia === 2 ? -4 : dia === 3 ? 2 : 0);
}

const porAnio = new Map<number, ReadonlySet<string>>();

export function feriadosDe(anio: number): ReadonlySet<string> {
  const guardados = porAnio.get(anio);
  if (guardados) return guardados;
  const domingo = pascua(anio);
  const feriados = new Set<string>([
    ...FIJOS.map((dia) => `${anio}-${dia}`),
    sumarDias(domingo, -2),
    sumarDias(domingo, -1),
    alLunes(utc(anio, 6, 29)),
    alLunes(utc(anio, 10, 12)),
    iglesiasEvangelicas(anio),
  ]);
  // Ley 21.357 (desde 2021): Pueblos Indígenas, el día del solsticio de invierno.
  if (anio >= 2021) {
    const el20 = anio % 4 === 0 || (anio % 4 === 1 && anio >= 2025);
    feriados.add(`${anio}-06-${el20 ? 20 : 21}`);
  }
  // Leyes 20.215 y 20.983: días que unen el fin de semana con Fiestas Patrias y Año Nuevo.
  const dieciocho = utc(anio, 9, 18).getUTCDay();
  if (dieciocho === 2 || dieciocho === 6) feriados.add(`${anio}-09-17`);
  if (dieciocho === 3) feriados.add(`${anio}-09-20`);
  if (utc(anio, 1, 1).getUTCDay() === 0) feriados.add(`${anio}-01-02`);
  porAnio.set(anio, feriados);
  return feriados;
}

export function esDiaHabil(fecha: string): boolean {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const semana = utc(anio, mes, dia).getUTCDay();
  return semana !== 0 && semana !== 6 && !feriadosDe(anio).has(fecha);
}

/** `dias` días hábiles después de `fecha`, sin contarla. */
export function sumarDiasHabiles(fecha: string, dias: number): string {
  let dia = fecha;
  for (let quedan = dias; quedan > 0;) {
    dia = sumarDias(dia, 1);
    if (esDiaHabil(dia)) quedan--;
  }
  return dia;
}

/** Fecha del n-ésimo día hábil de un mes `aaaa-mm`. */
export function diaHabilDelMes(mes: string, numero: number): string {
  let fecha = `${mes}-01`;
  for (let quedan = numero; ; fecha = sumarDias(fecha, 1)) {
    if (esDiaHabil(fecha) && --quedan === 0) return fecha;
  }
}
