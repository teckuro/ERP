import { esDiaHabil, sumarDias } from '../../../shared/dominio/feriados';
import { formatearClp } from '../../../shared/dominio/moneda';
import { esFechaValida } from '../../vacaciones/rules/dias-vacaciones.rules';
import {
  antiguedad,
  Antiguedad,
  redondearDias,
  sumarMeses,
} from '../../vacaciones/rules/saldo-vacaciones.rules';

/** Códigos de causal de la Tabla N°1 del suplemento LRE. */
const MUERTE = 5;
const OBRA_O_FAENA = 7;
const ARTICULO_161: ReadonlySet<number> = new Set([18, 19]);
const LIQUIDACION_CONCURSAL = 20;

const TOPE_UF = 90;
const TOPE_ANIOS = 11;
const HORAS_JORNADA_PARCIAL = 30;
/** Art. 7 transitorio: los contratos anteriores a esta fecha no tienen tope de años. */
const INICIO_TOPE_ANIOS = '1981-08-14';
const INICIO_OBRA = '2019-01-01';

export interface EntradaFiniquito {
  inicio: string;
  /** Último día trabajado. */
  termino: string;
  causal: number;
  casaParticular: boolean;
  /** Art. 162: se avisó con 30 días de anticipación. */
  avisoConAnticipacion: boolean;
  horasSemanales: number | null;
  /** Licencia médica vigente el día del término. */
  conLicencia: boolean;
  /** Base del art. 172, sin tope. */
  base: number | null;
  /** UF del último día del mes anterior al pago. */
  uf: number | null;
  /** Saldo en días hábiles. */
  saldoVacaciones: number;
  /** Mensual, sin gratificación (ORD. 3553). */
  remuneracionVacaciones: number | null;
  feriadosPropios?: readonly string[];
  aporteSeguroCesantia: number;
  /** Solo si el último mes aún no se paga. */
  liquidoUltimoMes: number;
  otroPago: { monto: number; glosa: string } | null;
  prestamosAnticipos: number;
}

export type ClaveLinea =
  | 'vacaciones'
  | 'anios-servicio'
  | 'aviso-previo'
  | 'obra-faena'
  | 'liquido-mes'
  | 'otro-pago'
  | 'aporte-cesantia'
  | 'prestamos-anticipos';

export interface Linea {
  clave: ClaveLinea;
  titulo: string;
  monto: number;
  detalle: string;
}

export type ClaveAviso =
  | 'licencia-medica'
  | 'descuentos-mayores'
  | 'fechas'
  | 'montos'
  | 'falta-uf'
  | 'falta-base'
  | 'falta-remuneracion-vacaciones'
  | 'saldo-negativo'
  | 'jornada-parcial'
  | 'casa-particular'
  | 'liquidacion-concursal'
  | 'muerte'
  | 'otro-pago'
  | 'descuento-cesantia'
  | 'aporte-sin-indemnizacion'
  | 'obra-anterior-2019'
  | 'anterior-1981';

export interface Aviso {
  clave: ClaveAviso;
  texto: string;
  bloquea: boolean;
}

export interface Finiquito {
  haberes: Linea[];
  descuentos: Linea[];
  totalHaberes: number;
  totalDescuentos: number;
  total: number;
  avisos: Aviso[];
}

/**
 * Art. 73 y consulta DT 60200: el saldo hábil se paga en días corridos. Se cuentan desde el día
 * siguiente al término hasta completar los días hábiles, redondeando hacia arriba la fracción, y se
 * suman los inhábiles del tramo.
 */
export function diasCorridos(
  saldoHabil: number,
  termino: string,
  feriadosPropios: readonly string[] = [],
): number {
  const saldo = redondearDias(saldoHabil);
  if (!(saldo > 0)) return 0;
  let inhabiles = 0;
  let fecha = termino;
  for (let quedan = Math.ceil(saldo); quedan > 0;) {
    fecha = sumarDias(fecha, 1);
    if (esDiaHabil(fecha) && !feriadosPropios.includes(fecha)) quedan--;
    else inhabiles++;
  }
  return redondearDias(saldo + inhabiles);
}

/** Art. 163: la fracción superior a seis meses cuenta como un año. */
function aniosIndemnizables({ meses, dias }: Antiguedad): number {
  const resto = meses % 12;
  return Math.floor(meses / 12) + (resto > 6 || (resto === 6 && dias > 0) ? 1 : 0);
}

/** Ley 21.122: días de remuneración por mes trabajado según la fecha de ese mes. */
function diasDelTramo(fecha: string): number {
  if (fecha >= '2022-01-01') return 2.5;
  if (fecha >= '2021-07-01') return 2;
  if (fecha >= '2020-07-01') return 1.5;
  return 1;
}

/**
 * ORD. 954/9 de 2019 y 557 de 2021: cada mes suma los días del tramo vigente el día 1 del mes
 * calendario en que parte.
 */
function diasDeObra(inicio: string, meses: number): number {
  let dias = 0;
  for (let k = 0; k < meses; k++) {
    dias += diasDelTramo(`${sumarMeses(inicio, k).slice(0, 7)}-01`);
  }
  return dias;
}

const decimal = (valor: number): string => String(valor).replace('.', ',');
const contar = (n: number, uno: string, varios: string): string =>
  `${decimal(n)} ${n === 1 ? uno : varios}`;

const bloqueo = (clave: ClaveAviso, texto: string): Aviso => ({ clave, texto, bloquea: true });
const advertencia = (clave: ClaveAviso, texto: string): Aviso => ({
  clave,
  texto,
  bloquea: false,
});

function datosImposibles(entrada: EntradaFiniquito): Aviso[] {
  const { inicio, termino } = entrada;
  const avisos: Aviso[] = [];
  if (!esFechaValida(inicio) || !esFechaValida(termino)) {
    avisos.push(bloqueo('fechas', 'Revise las fechas de inicio y término.'));
  } else if (termino < inicio) {
    avisos.push(bloqueo('fechas', 'El término es anterior al inicio del contrato.'));
  }
  const montos = [
    entrada.base,
    entrada.uf,
    entrada.remuneracionVacaciones,
    entrada.horasSemanales,
    entrada.aporteSeguroCesantia,
    entrada.liquidoUltimoMes,
    entrada.otroPago?.monto ?? 0,
    entrada.prestamosAnticipos,
  ];
  const invalido = montos.some((m) => m !== null && (!Number.isFinite(m) || m < 0));
  // El saldo de vacaciones sí puede ser negativo.
  if (invalido || !Number.isFinite(entrada.saldoVacaciones)) {
    avisos.push(bloqueo('montos', 'Revise los montos: hay valores negativos o no válidos.'));
  }
  return avisos;
}

const sumar = (lineas: readonly Linea[]): number =>
  lineas.reduce((total, linea) => total + linea.monto, 0);

/** Con datos imposibles no calcula nada: devuelve solo los avisos. */
export function calcularFiniquito(entrada: EntradaFiniquito): Finiquito {
  const imposibles = datosImposibles(entrada);
  if (imposibles.length) {
    return {
      haberes: [],
      descuentos: [],
      totalHaberes: 0,
      totalDescuentos: 0,
      total: 0,
      avisos: imposibles,
    };
  }

  const { inicio, termino, causal, base, uf } = entrada;
  const haberes: Linea[] = [];
  const descuentos: Linea[] = [];
  const avisos: Aviso[] = [];
  const agregar = (
    lista: Linea[],
    clave: ClaveLinea,
    titulo: string,
    monto: number,
    detalle: string,
  ): number => {
    const redondeado = Math.round(monto);
    if (redondeado > 0) lista.push({ clave, titulo, monto: redondeado, detalle });
    return redondeado;
  };

  const saldo = redondearDias(entrada.saldoVacaciones);
  if (saldo > 0) {
    const remuneracion = entrada.remuneracionVacaciones;
    if (!remuneracion) {
      avisos.push(
        bloqueo('falta-remuneracion-vacaciones', 'Falta la remuneración para las vacaciones.'),
      );
    } else {
      const corridos = diasCorridos(saldo, termino, entrada.feriadosPropios);
      agregar(
        haberes,
        'vacaciones',
        'Vacaciones pendientes',
        (Math.round(corridos * 100) * remuneracion) / 3000,
        `${contar(saldo, 'día hábil', 'días hábiles')}, ${contar(corridos, 'corrido', 'corridos')}`,
      );
    }
  }

  // El último día trabajado cuenta para la antigüedad.
  const tiempo = antiguedad(inicio, sumarDias(termino, 1));
  const por161 = ARTICULO_161.has(causal);
  const tieneAnios = por161 && tiempo.meses >= 12 && !entrada.casaParticular;
  const sinTope = tieneAnios && inicio < INICIO_TOPE_ANIOS;
  const conAnios = tieneAnios && !sinTope;
  const conAviso = por161 && !entrada.avisoConAnticipacion;
  const esObra = causal === OBRA_O_FAENA && tiempo.meses >= 1;
  const conObra = esObra && inicio >= INICIO_OBRA;
  let porTiempoServido = 0;

  const usaBase = conAnios || conAviso || conObra;
  const faltaBaseOUf = usaBase && (!uf || !base);
  if (usaBase) {
    if (!uf) {
      avisos.push(bloqueo('falta-uf', 'Falta la UF del último día del mes anterior al pago.'));
    }
    if (!base) avisos.push(bloqueo('falta-base', 'Falta la base de las indemnizaciones.'));
  }

  if (uf && base) {
    // En diezmilésimas de UF: 90 × 38.000,45 en coma flotante baja un peso y la base (NUMERIC) no.
    const tope = (Math.round(uf * 10_000) * TOPE_UF) / 10_000;
    const baseTopada = Math.round(Math.min(base, tope));
    const conTope = base > tope;
    const textoTope = `Base con tope de ${TOPE_UF} UF`;
    const textoBase = `base de ${formatearClp(baseTopada)}`;

    if (conAnios) {
      const anios = aniosIndemnizables(tiempo);
      const pagados = Math.min(anios, TOPE_ANIOS);
      const cuantos = contar(pagados, 'año', 'años');
      let detalle = conTope ? `${cuantos}. ${textoTope}` : `${cuantos}, ${textoBase}`;
      if (anios > TOPE_ANIOS) {
        detalle = `${cuantos}, tope legal${conTope ? `. ${textoTope}` : ''}`;
      }
      porTiempoServido = agregar(
        haberes,
        'anios-servicio',
        'Indemnización por años de servicio',
        baseTopada * pagados,
        detalle,
      );
    }
    if (conAviso) {
      agregar(
        haberes,
        'aviso-previo',
        'Indemnización por aviso previo',
        baseTopada,
        conTope ? textoTope : `Un mes, ${textoBase}`,
      );
    }
    if (conObra) {
      const meses = tiempo.meses + (tiempo.dias > 15 ? 1 : 0);
      const dias = diasDeObra(inicio, meses);
      porTiempoServido = agregar(
        haberes,
        'obra-faena',
        'Indemnización por obra o faena',
        (baseTopada * dias) / 30,
        `${contar(meses, 'mes', 'meses')}, ${contar(dias, 'día', 'días')} de remuneración` +
          (conTope ? `. ${textoTope}` : ''),
      );
    }
  }

  agregar(
    haberes,
    'liquido-mes',
    'Líquido del último mes',
    entrada.liquidoUltimoMes,
    'Pendiente de pago',
  );
  const otro = entrada.otroPago;
  if (otro && agregar(haberes, 'otro-pago', 'Otro pago acordado', otro.monto, otro.glosa) > 0) {
    avisos.push(advertencia('otro-pago', 'El otro pago acordado puede tributar.'));
  }

  // Art. 13 de la Ley 19.728: solo se imputa a la indemnización por tiempo servido.
  const aporte = Math.min(Math.round(entrada.aporteSeguroCesantia), porTiempoServido);
  const descontado = agregar(
    descuentos,
    'aporte-cesantia',
    'Aporte de la empresa al seguro de cesantía',
    aporte,
    aporte < Math.round(entrada.aporteSeguroCesantia)
      ? 'Hasta el monto de la indemnización'
      : 'Art. 13 Ley 19.728',
  );
  if (descontado > 0) {
    avisos.push(
      advertencia(
        'descuento-cesantia',
        'Si un tribunal declara injustificado el despido, el descuento del seguro de cesantía se devuelve.',
      ),
    );
  }
  if (Math.round(entrada.aporteSeguroCesantia) > 0 && !tieneAnios && !conObra) {
    avisos.push(
      advertencia(
        'aporte-sin-indemnizacion',
        'El aporte al seguro de cesantía no se descuenta: no hay indemnización que lo permita.',
      ),
    );
  }
  agregar(
    descuentos,
    'prestamos-anticipos',
    'Préstamos y anticipos',
    entrada.prestamosAnticipos,
    'Saldo pendiente',
  );

  if (entrada.conLicencia && por161) {
    // Art. 161 inciso final.
    avisos.push(
      bloqueo(
        'licencia-medica',
        'La persona tiene licencia médica el día del término: no puede usar esta causal.',
      ),
    );
  }
  if (saldo < 0) {
    avisos.push(
      advertencia(
        'saldo-negativo',
        'El saldo de vacaciones es negativo. No se descuenta solo: pida acuerdo.',
      ),
    );
  }
  const horas = entrada.horasSemanales;
  if ((por161 || conObra) && horas !== null && horas <= HORAS_JORNADA_PARCIAL) {
    avisos.push(
      advertencia(
        'jornada-parcial',
        'Jornada parcial: revise el art. 40 bis D, puede corresponder un promedio mayor.',
      ),
    );
  }
  if (por161 && entrada.casaParticular) {
    avisos.push(
      advertencia(
        'casa-particular',
        'Casa particular: la indemnización por años se paga con el fondo de la AFP.',
      ),
    );
  }
  if (sinTope) {
    avisos.push(
      bloqueo(
        'anterior-1981',
        'Contrato anterior al 14-08-1981: no tiene tope de años y el sistema no lo calcula.',
      ),
    );
  }
  if (esObra && !conObra) {
    avisos.push(
      advertencia(
        'obra-anterior-2019',
        'Contrato por obra anterior a 2019: no tiene indemnización por obra o faena.',
      ),
    );
  }
  if (causal === LIQUIDACION_CONCURSAL) {
    avisos.push(
      advertencia(
        'liquidacion-concursal',
        'El sistema no calcula las indemnizaciones del art. 163 bis.',
      ),
    );
  }
  if (causal === MUERTE) {
    avisos.push(advertencia('muerte', 'Revise a quién se paga (art. 60).'));
  }

  const totalHaberes = sumar(haberes);
  const totalDescuentos = sumar(descuentos);
  if (!faltaBaseOUf && totalDescuentos > totalHaberes) {
    avisos.push(bloqueo('descuentos-mayores', 'Los descuentos superan a los haberes.'));
  }

  return {
    haberes,
    descuentos,
    totalHaberes,
    totalDescuentos,
    total: totalHaberes - totalDescuentos,
    avisos,
  };
}
