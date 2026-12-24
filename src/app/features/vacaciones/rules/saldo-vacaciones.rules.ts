/**
 * Saldo de feriado anual: arts. 67, 68, 70 y 73 del Código del Trabajo. Los resultados no se
 * redondean; para mostrarlos se usa `redondearDias`.
 */

export interface UsoVacaciones {
  desde: string;
  dias: number;
}

export interface EntradaSaldo {
  inicioContrato: string;
  /** Art. 67: 20 en Magallanes, Aysén y Palena. */
  diasAnuales: 15 | 20;
  /** Meses trabajados con otros empleadores (art. 68). */
  mesesOtrosEmpleadores: number;
  /** Meses de contratos anteriores con esta empresa; cuentan sin tope (ORD. 2786 de 2016). */
  mesesMismaEmpresa: number;
  acreditadoEl: string | null;
  /** Lo que la persona tenía a esa fecha, incluido lo proporcional. */
  saldoInicial: { fecha: string; dias: number } | null;
  terminoContrato: string | null;
  /** Vacaciones aprobadas, en cualquier orden. */
  usos: readonly UsoVacaciones[];
}

export interface Antiguedad {
  meses: number;
  dias: number;
}

export interface Anualidad {
  numero: number;
  completadaEl: string;
  /** Incluye los progresivos. */
  ganados: number;
  progresivos: number;
  usados: number;
  pendientes: number;
}

export interface SaldoVacaciones extends Antiguedad {
  diasAnuales: 15 | 20;
  anualidades: Anualidad[];
  /** Días del saldo inicial; 0 si no hay. */
  inicial: number;
  /**
   * Anualidades completas, con progresivos, desde la fecha del saldo inicial. Siempre se cumple
   * `saldo = inicial + ganados + proporcional − tomados − comprometidos`.
   */
  ganados: number;
  progresivos: number;
  /** Anualidad en curso, desde la fecha del saldo inicial. */
  proporcional: number;
  tomados: number;
  comprometidos: number;
  saldo: number;
  disponible: number;
  /** Lo tomado sin haberlo ganado; lo agendado a futuro no es anticipo. */
  anticipados: number;
  periodosPendientes: number;
  proximoAniversario: string;
}

export type SituacionSaldo = 'primer-anio' | 'sobre-maximo' | 'programar' | 'al-dia';

const TOLERANCIA = 1e-9;
/** El saldo inicial se escribe con dos decimales: esa diferencia no son días reales. */
const REDONDEO = 0.01 + TOLERANCIA;

const limpiar = (valor: number): number => (Math.abs(valor) < TOLERANCIA ? 0 : valor);

export function redondearDias(valor: number): number {
  const redondeado = Math.round((Math.abs(valor) + TOLERANCIA) * 100) / 100;
  return valor < 0 && redondeado !== 0 ? -redondeado : redondeado;
}

/** Mismo día `meses` después; si ese mes no lo tiene, su último día. */
export function sumarMeses(fecha: string, meses: number): string {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const ultimo = new Date(Date.UTC(anio, mes + meses, 0));
  ultimo.setUTCDate(Math.min(dia, ultimo.getUTCDate()));
  return ultimo.toISOString().slice(0, 10);
}

/** Meses completos y días sueltos, sin contar el día `al` (ejemplo del art. 73 de la DT). */
export function antiguedad(inicio: string, al: string): Antiguedad {
  if (al <= inicio) return { meses: 0, dias: 0 };
  let meses =
    (Number(al.slice(0, 4)) - Number(inicio.slice(0, 4))) * 12 +
    Number(al.slice(5, 7)) -
    Number(inicio.slice(5, 7));
  if (sumarMeses(inicio, meses) > al) meses -= 1;
  const dias = (Date.parse(al) - Date.parse(sumarMeses(inicio, meses))) / 86_400_000;
  return { meses, dias };
}

/** Parte proporcional de la anualidad en curso: un mes es 1/12 y un día, 1/30 de mes. */
function ganadoEnCurso(inicio: string, al: string, diasAnuales: number): number {
  const { meses, dias } = antiguedad(inicio, al);
  return (diasAnuales * ((meses % 12) * 30 + Math.min(dias, 30))) / 360;
}

/** Art. 68: un día más por cada tres años sobre diez; de otros empleadores valen hasta diez. */
function diasProgresivos(
  otrosEmpleadores: number,
  mismaEmpresa: number,
  anualidad: number,
): number {
  const meses = Math.min(120, otrosEmpleadores) + mismaEmpresa + 12 * anualidad;
  return Math.max(0, Math.floor((meses - 120) / 36));
}

export function calcularSaldo(entrada: EntradaSaldo, al: string): SaldoVacaciones {
  const { inicioContrato: inicio, diasAnuales, saldoInicial: base } = entrada;
  // Después del término no se gana nada. La DT cuenta con fin exclusivo (ejemplo del art. 73).
  const termino = entrada.terminoContrato;
  const hasta = termino !== null && termino < al ? termino : al;
  const corte = base && base.fecha > hasta ? base.fecha : hasta;
  const completas = Math.floor(antiguedad(inicio, corte).meses / 12);
  const primera = base ? Math.floor(antiguedad(inicio, base.fecha).meses / 12) + 1 : 1;
  const yaContado = base ? ganadoEnCurso(inicio, base.fecha, diasAnuales) : 0;

  const cuentas = new Map<number, { progresivos: number; ganados: number; usados: number }>();
  /** ORD. 2237 de 2019: los años anteriores valen si se acreditan antes de usar la anualidad. */
  const abrir = (numero: number, primerUso: string | null) => {
    let cuenta = cuentas.get(numero);
    if (!cuenta) {
      const { acreditadoEl } = entrada;
      const acreditado =
        acreditadoEl !== null &&
        acreditadoEl <= al &&
        (primerUso === null || acreditadoEl < primerUso);
      const progresivos = diasProgresivos(
        acreditado ? entrada.mesesOtrosEmpleadores : 0,
        entrada.mesesMismaEmpresa,
        numero,
      );
      cuenta = { progresivos, ganados: diasAnuales + progresivos, usados: 0 };
      cuentas.set(numero, cuenta);
    }
    return cuenta;
  };

  // El saldo inicial trae lo proporcional de la anualidad en curso, que aquí se abre entera: el
  // resto son períodos anteriores y lo que falte ya se había usado de ella.
  const inicial = base?.dias ?? 0;
  const diferencia = Math.abs(inicial - yaContado) <= REDONDEO ? 0 : inicial - yaContado;
  let anteriores = Math.max(0, diferencia);
  const deuda = Math.max(0, -diferencia);
  /** Consume primero lo más antiguo: períodos anteriores y luego cada anualidad. */
  const consumir = (dias: number, desde: string): void => {
    const deAnteriores = Math.min(dias, anteriores);
    anteriores = limpiar(anteriores - deAnteriores);
    let quedan = dias - deAnteriores;
    for (let numero = primera; quedan > REDONDEO; numero++) {
      const cuenta = abrir(numero, desde);
      const toma = Math.max(0, Math.min(quedan, cuenta.ganados - cuenta.usados));
      cuenta.usados += toma;
      quedan -= toma;
    }
  };

  if (base) consumir(deuda, base.fecha);
  const usos = entrada.usos
    .filter((uso) => !base || uso.desde >= base.fecha)
    .sort((a, b) => a.desde.localeCompare(b.desde));
  for (const uso of usos) consumir(uso.dias, uso.desde);

  const anualidades: Anualidad[] = [];
  for (let numero = primera; numero <= completas; numero++) {
    const cuenta = abrir(numero, null);
    anualidades.push({
      numero,
      completadaEl: sumarMeses(inicio, 12 * numero),
      ...cuenta,
      pendientes: limpiar(cuenta.ganados - cuenta.usados),
    });
  }

  const sumar = <T>(lista: readonly T[], valor: (item: T) => number): number =>
    lista.reduce((total, item) => total + valor(item), 0);
  // Lo proporcional a la fecha del saldo inicial ya está en `inicial`: no se cuenta de nuevo.
  const ganados = limpiar(
    sumar(anualidades, (a) => a.ganados) - (completas >= primera ? yaContado : 0),
  );
  const proporcional = limpiar(
    ganadoEnCurso(inicio, corte, diasAnuales) - (completas + 1 === primera ? yaContado : 0),
  );
  const tomados = sumar(
    usos.filter((uso) => uso.desde <= al),
    (uso) => uso.dias,
  );
  const comprometidos = sumar(
    usos.filter((uso) => uso.desde > al),
    (uso) => uso.dias,
  );
  const saldo = limpiar(inicial + ganados + proporcional - tomados - comprometidos);
  const { meses, dias } = antiguedad(inicio, hasta);

  // Lo que queda de períodos anteriores es lo más reciente: se cuenta hacia atrás.
  let periodosAnteriores = 0;
  for (let quedan = anteriores, numero = primera - 1; quedan > REDONDEO; numero--) {
    const acreditado =
      base !== null && entrada.acreditadoEl !== null && entrada.acreditadoEl < base.fecha;
    const otros = acreditado ? entrada.mesesOtrosEmpleadores : 0;
    quedan -= diasAnuales + diasProgresivos(otros, entrada.mesesMismaEmpresa, numero);
    periodosAnteriores++;
  }

  return {
    meses,
    dias,
    diasAnuales,
    anualidades,
    inicial,
    ganados,
    progresivos: sumar(anualidades, (a) => a.progresivos),
    proporcional,
    tomados,
    comprometidos,
    saldo,
    disponible: limpiar(anteriores + sumar(anualidades, (a) => a.pendientes)),
    anticipados: Math.max(0, -limpiar(saldo + comprometidos)),
    periodosPendientes:
      periodosAnteriores + anualidades.filter((a) => a.pendientes > REDONDEO).length,
    proximoAniversario: sumarMeses(inicio, 12 * (Math.floor(meses / 12) + 1)),
  };
}

/**
 * Art. 70: se acumulan hasta dos períodos. Tener más no hace perder días (ORD. 6287 de 2017); es
 * una infracción del empleador.
 */
export function situacionSaldo(
  saldo: Pick<SaldoVacaciones, 'meses' | 'periodosPendientes'>,
): SituacionSaldo {
  if (saldo.periodosPendientes >= 3) return 'sobre-maximo';
  if (saldo.periodosPendientes === 2) return 'programar';
  return saldo.meses < 12 ? 'primer-anio' : 'al-dia';
}
