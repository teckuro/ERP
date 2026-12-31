import {
  calcularDiasCalendarioTrabajados,
  calcularDiasPagablesBase30,
  diasEnMes,
} from '../../nomina-mensual/rules/proceso-mensual-motor-entradas.rules';
import { CAUSALES_TERMINO_LRE } from '../../empleados/catalogs/causal-termino-lre.options';
import { repartirCargas } from '../../remuneraciones-salidas/rules/cargas-familiares.rules';
import {
  calcularRima,
  resolverExclusionAportes,
} from '../../nomina-mensual/rules/proceso-mensual-aportes-reforma.rules';
import { informaReformaLre } from './lre-columnas-oficiales';
import { COMUNAS_CUT_LRE } from './lre-comunas-cut';
import { IPS_EX_CAJA_LRE } from './lre-ips-ex-caja';

/**
 * Columnas de identificación 11xx del LRE (Suplemento Manual LRE de la DT).
 * Reglas puras: reciben los datos de la ficha y de la empresa, y devuelven el valor de cada
 * columna más los datos que faltan para que la DT acepte la fila.
 */

/** Datos del trabajador tomados de la ficha (vw_persona_factores) y de la liquidación. */
export interface LreDatosTrabajador {
  rut: string | null;
  fechaIngreso: string | null;
  fechaRetiro: string | null;
  tipoPrevision: string | null;
  regimenPrevisionalNombre: string | null;
  afpNombre: string | null;
  saludTipo: string | null;
  saludNombre: string | null;
  seguroCesantia: boolean | null;
  cargas: number | null;
  /** Incluidas en `cargas`. */
  cargasMaternales?: number;
  cargasInvalidas?: number;
  /** Letra del tramo de asignación familiar con que se calculó. */
  tramoAsignacionFamiliar?: string | null;
  tipoJornadaNombre: string | null;
  /** Art. 22 inc. 2° del Código del Trabajo: 1107 informa 701. */
  excluidoLimiteJornada?: boolean;
  tipoTrabajadorNombre: string | null;
  diasTrabajados: number | null;
  diasLicencia: number;
  /** Días de ausencia sin goce del período: solo se usan si la liquidación no trae días trabajados. */
  diasAusencia?: number;
  /** 1117: días hábiles de vacaciones tomados en el mes. `null`: no se pudieron leer. */
  diasVacaciones?: number | null;
  /** 1104: código de la Tabla N°1 guardado en el contrato. */
  causalTerminoLre?: number | null;
  /** 1142: ex caja y régimen de la previsión IPS (catálogo o texto libre de la ficha). */
  exCajaNombre?: string | null;
  regimenExCajaNombre?: string | null;
  /** 65 años y pensión: sin cotización de la reforma no hay base que informar (1122). */
  fechaNacimiento?: string | null;
  /** 1108 y 1109: condiciones activas del contrato. */
  pensionado?: boolean;
  pensionadoInvalidezParcial?: boolean;
  /** Exento de AFP en la liquidación del mes (art. 69 DL 3.500). */
  exentoAfp?: boolean;
  /** 1146: exento por la Ley 18.156, sin AFP ni salud en la liquidación del mes. */
  tecnicoExtranjeroExento?: boolean;
  pensionadoInvalidezTotal?: boolean;
  /** 1122: renta imponible del mes anterior a la licencia y la del mes. */
  rentaImponibleMesAnterior?: number | null;
  baseImponible?: number;
}

/** Datos de la empresa para el período. Los códigos CCAF y mutual vienen en formato Previred. */
export interface LreDatosEmpresa {
  comuna: string | null;
  /** `null`: sin confirmar o no reconocida. No se informa como «sin caja» ni como ISL. */
  codigoCcafPrevired: string | null;
  codigoMutualPrevired: string | null;
  /** Tope imponible AFP del período, en pesos (1122). */
  topeImponible?: number | null;
}

/** Datos de la empresa: faltan en todas las personas y se corrigen una sola vez. */
export const CODIGO_LRE_CAJA = '1110';
export const CODIGO_LRE_MUTUAL = '1152';

export interface LreDatoPendiente {
  codigo: string;
  campo: string;
  motivo: string;
}

export interface LreIdentificacionTrabajador {
  valores: ReadonlyMap<string, string>;
  pendientes: readonly LreDatoPendiente[];
  /** Datos por revisar antes de enviar: no impiden el envío. */
  avisos: readonly string[];
}

/** 1124 de quienes ya estaban en AFP al partir el Seguro Social (Suplemento LRE, A.1.3). */
const INICIO_SEGURO_SOCIAL = '2025-08-01';
const AVISO_INCORPORACION = `Se informa ${fechaLre(INICIO_SEGURO_SOCIAL)} como incorporación al Seguro Social. Si este es su primer trabajo con AFP, cambie la fecha en Mi DT por la de ingreso.`;
const AVISO_SIN_RENTA_ANTERIOR =
  'No se conoce la renta imponible anterior a la licencia. La columna 1122 va vacía: complétela en Mi DT.';
const AVISO_TECNICO_EXTRANJERO =
  'Es técnico extranjero exento: la salud (1143) va vacía, porque la tabla de la Dirección del Trabajo no tiene un código para este caso.';
const AVISO_COTIZACION_EXTERIOR =
  'No lleva cotización fuera de Chile (3146). Si la empresa se la descuenta, falta en la nómina.';
const AVISO_SIN_VACACIONES =
  'No se pudieron leer las vacaciones: el código 1117 va en 0. Revíselo antes de declarar.';

/** 1141: códigos AFP del LRE. 100 = no está en AFP. */
const AFP_LRE: readonly (readonly [fragmento: string, codigo: string])[] = [
  ['provida', '6'],
  ['planvital', '11'],
  ['plan vital', '11'],
  ['cuprum', '13'],
  ['habitat', '14'],
  ['uno', '19'],
  ['capital', '31'],
  ['modelo', '103'],
];

/** 1143: códigos de salud del LRE. 102 = FONASA. */
const ISAPRE_LRE: readonly (readonly [fragmento: string, codigo: string])[] = [
  ['cruz blanca', '1'],
  ['banmedica', '3'],
  ['colmena', '4'],
  ['consalud', '9'],
  ['vida tres', '12'],
  ['vidatres', '12'],
  ['chuquicamata', '37'],
  ['cruz del norte', '38'],
  ['fusat', '39'],
  ['fundacion', '40'],
  ['rio blanco', '41'],
  ['san lorenzo', '42'],
  ['masvida', '43'],
  ['mas vida', '43'],
];

const CCAF_PREVIRED_A_LRE: Readonly<Record<string, string>> = {
  '01': '1',
  '02': '2',
  '03': '3',
  '04': '4',
};

const MUTUAL_PREVIRED_A_LRE: Readonly<Record<string, string>> = {
  '01': '1',
  '02': '2',
  '03': '3',
};

const COMUNA_POR_NOMBRE: ReadonlyMap<string, number> = new Map(
  COMUNAS_CUT_LRE.map(([codigo, nombre]) => [normalizar(nombre), codigo]),
);

/**
 * 1117 por contrato a partir de `vacacion_dias_por_mes`, que entrega una fila por solicitud y mes.
 * Se suman solo los días gozados: los suspendidos (p. ej. por licencia) no van.
 */
export function diasVacacionesPorContrato(
  filas: readonly { id_contrato: number; dias: number }[],
): Map<number, number> {
  const dias = new Map<number, number>();
  for (const fila of filas) {
    dias.set(fila.id_contrato, (dias.get(fila.id_contrato) ?? 0) + Number(fila.dias));
  }
  return dias;
}

export function normalizar(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9' ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Fecha ISO (aaaa-mm-dd, con o sin hora) a dd/mm/aaaa. Vacío si no es válida. */
export function fechaLre(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((iso ?? '').trim());
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/** 1106: código de comuna por nombre. Acepta tildes y mayúsculas distintas. */
export function codigoComunaLre(nombre: string | null | undefined): number | null {
  if (!nombre?.trim()) return null;
  return COMUNA_POR_NOMBRE.get(normalizar(nombre)) ?? null;
}

/** 1105: la región son los dígitos del código de comuna sin los tres últimos. */
export function codigoRegionDesdeComuna(codigoComuna: number): number {
  return Math.floor(codigoComuna / 1000);
}

export function codigoAfpLre(datos: Pick<LreDatosTrabajador, 'tipoPrevision' | 'regimenPrevisionalNombre' | 'afpNombre'>): string | null {
  const tipo = normalizar(datos.tipoPrevision ?? '');
  const regimen = normalizar(datos.regimenPrevisionalNombre ?? '');
  const enAfp = tipo.includes('afp') || regimen.includes('afp') || !!datos.afpNombre?.trim();
  if (!enAfp) return '100';
  const nombre = normalizar(datos.afpNombre ?? '');
  if (!nombre) return null;
  for (const [fragmento, codigo] of AFP_LRE) {
    if (fragmento === 'uno' ? /\buno\b/.test(nombre) : nombre.includes(fragmento)) return codigo;
  }
  return null;
}

export function codigoSaludLre(saludTipo: string | null, saludNombre: string | null): string | null {
  const tipo = (saludTipo ?? '').toUpperCase();
  const nombre = normalizar(saludNombre ?? '');
  if (tipo === 'FONASA' || nombre.includes('fonasa')) return '102';
  if (!nombre) return null;
  for (const [fragmento, codigo] of ISAPRE_LRE) {
    if (nombre.includes(fragmento)) return codigo;
  }
  return null;
}

export function codigoJornadaLre(nombre: string | null): string | null {
  const clave = normalizar(nombre ?? '');
  if (!clave) return null;
  if (clave.includes('parcial')) return '201';
  if (clave.includes('exenta') || clave.includes('art 22')) return '701';
  if (clave.includes('completa') || clave.includes('ordinaria')) return '101';
  return null;
}


const CAUSALES_TERMINO_VALIDAS = new Set(CAUSALES_TERMINO_LRE.map((c) => c.value));

export function esCausalTerminoLreValida(codigo: number | null | undefined): codigo is number {
  return codigo != null && CAUSALES_TERMINO_VALIDAS.has(codigo);
}

const IPS_POR_CLAVE: ReadonlyMap<string, number> = new Map(
  IPS_EX_CAJA_LRE.map(([codigo, exCaja, regimen]) => [`${normalizar(exCaja)}|${regimen}`, codigo]),
);

/** 1142: código de la Tabla N°10 según la ex caja y el régimen («Régimen 4» o «4»). */
export function codigoIpsLre(
  exCaja: string | null | undefined,
  regimen: string | null | undefined,
): number | null {
  const caja = normalizar(exCaja ?? '');
  const numero = /(\d+)/.exec(regimen ?? '')?.[1];
  if (!caja || !numero) return null;
  return IPS_POR_CLAVE.get(`${caja}|${Number(numero)}`) ?? null;
}

function terminaEnPeriodo(fechaRetiro: string | null, periodoYm: string): boolean {
  const iso = (fechaRetiro ?? '').trim();
  return iso.length >= 7 && iso.slice(0, 7) === periodoYm.slice(0, 7);
}

/**
 * 1115 según el manual de la DT. Sin licencia: base 30 (o lo guardado en la liquidación). Con
 * licencia se restan los días del total real: el mes, o el tramo si ingresó o se retiró en él.
 */
export function diasTrabajadosLre(input: {
  periodo: string;
  fechaIngreso: string | null;
  fechaRetiro: string | null;
  diasTrabajados: number | null;
  diasLicencia: number;
  diasAusencia?: number;
}): number {
  const anioMes = input.periodo.slice(0, 7);
  const diasAusencia = Number(input.diasAusencia ?? 0);
  if (input.diasLicencia > 0) {
    const tramo = calcularDiasCalendarioTrabajados(anioMes, input.fechaIngreso, input.fechaRetiro);
    return Math.max(0, Math.round(tramo - input.diasLicencia - diasAusencia));
  }
  // Liquidaciones generadas antes de guardar los días: se calculan con la regla del motor.
  const dias =
    input.diasTrabajados ??
    calcularDiasPagablesBase30({
      anioMes,
      fechaIngreso: input.fechaIngreso,
      fechaRetiro: input.fechaRetiro,
      diasAusencia,
      diasLicencia: 0,
    });
  return Math.min(30, Math.max(0, Math.round(dias)));
}

/**
 * Construye las columnas 11xx de un trabajador. Lo que falta en la ficha (por ejemplo, la
 * causal de término o la ex caja IPS) se informa como pendiente en vez de inventarlo.
 */
export function construirIdentificacionLre(input: {
  periodo: string;
  trabajador: LreDatosTrabajador;
  empresa: LreDatosEmpresa;
  /** Códigos de monto informados, para marcar APV individual o colectivo. */
  codigosConMonto?: ReadonlySet<string>;
  /** Una rectificación o un anticipo no traen la renta del mes completo: sin base de licencia. */
  soloDiferencias?: boolean;
}): LreIdentificacionTrabajador {
  const { trabajador: t, empresa } = input;
  const valores = new Map<string, string>();
  const pendientes: LreDatoPendiente[] = [];
  const avisos: string[] = [];
  const conReforma = informaReformaLre(input.periodo);
  const pendiente = (codigo: string, campo: string, motivo: string) =>
    pendientes.push({ codigo, campo, motivo });

  valores.set('1101', normalizarRutLreIdentificacion(t.rut ?? ''));
  if (!valores.get('1101')) pendiente('1101', 'RUT', 'El trabajador no tiene RUT.');

  const inicio = fechaLre(t.fechaIngreso);
  valores.set('1102', inicio);
  if (!inicio) pendiente('1102', 'Fecha de inicio del contrato', 'Falta la fecha de ingreso en la ficha.');

  if (terminaEnPeriodo(t.fechaRetiro, input.periodo)) {
    valores.set('1103', fechaLre(t.fechaRetiro));
    if (esCausalTerminoLreValida(t.causalTerminoLre)) {
      valores.set('1104', String(t.causalTerminoLre));
    } else {
      valores.set('1104', '');
      pendiente('1104', 'Causal de término', 'El contrato termina este mes y no tiene la causal de término en la ficha.');
    }
  } else {
    valores.set('1103', '');
    valores.set('1104', '');
  }

  const comuna = codigoComunaLre(empresa.comuna);
  if (comuna != null) {
    valores.set('1105', String(codigoRegionDesdeComuna(comuna)));
    valores.set('1106', String(comuna));
  } else {
    valores.set('1105', '');
    valores.set('1106', '');
    pendiente(
      '1106',
      'Comuna de prestación de servicios',
      empresa.comuna?.trim()
        ? `La comuna «${empresa.comuna.trim()}» de la empresa no se reconoce.`
        : 'La empresa no tiene comuna registrada.',
    );
  }

  valores.set('1170', '1');
  const tecnico = t.tecnicoExtranjeroExento === true;
  valores.set('1146', tecnico ? '1' : '0');
  if (tecnico) avisos.push(AVISO_TECNICO_EXTRANJERO);
  if (tecnico && !input.codigosConMonto?.has('3146')) avisos.push(AVISO_COTIZACION_EXTERIOR);

  const jornada = t.excluidoLimiteJornada ? '701' : codigoJornadaLre(t.tipoJornadaNombre);
  valores.set('1107', jornada ?? '');
  if (!jornada) pendiente('1107', 'Tipo de jornada', 'Falta el tipo de jornada en el contrato.');

  const tipoTrabajador = normalizar(t.tipoTrabajadorNombre ?? '');
  let invalidez = tipoTrabajador.includes('invalidez') ? '2' : '0';
  let vejez = /(?<!no )pensionado/.test(tipoTrabajador) && invalidez === '0' ? '1' : '0';
  if (conReforma) {
    // Las condiciones del contrato mandan sobre el nombre del tipo de trabajador.
    if (t.pensionadoInvalidezTotal) [invalidez, vejez] = ['2', '0'];
    else if (t.pensionadoInvalidezParcial) [invalidez, vejez] = ['3', '0'];
    else if (t.pensionado) vejez = '1';
  }
  valores.set('1108', invalidez);
  valores.set('1109', vejez);

  const afp = tecnico ? '100' : codigoAfpLre(t);
  valores.set('1141', afp ?? '');
  if (!afp) pendiente('1141', 'AFP', `No se reconoce la AFP «${t.afpNombre ?? ''}».`);

  const regimen = normalizar(`${t.tipoPrevision ?? ''} ${t.regimenPrevisionalNombre ?? ''}`);
  if (regimen.includes('ips') || regimen.includes('inp')) {
    const ips = codigoIpsLre(t.exCajaNombre, t.regimenExCajaNombre);
    valores.set('1142', ips == null ? '' : String(ips));
    if (ips == null) {
      pendiente(
        '1142',
        'Caja IPS (ex INP)',
        t.exCajaNombre?.trim()
          ? `La ex caja «${[t.exCajaNombre.trim(), t.regimenExCajaNombre?.trim()].filter(Boolean).join(' ')}» no está en la tabla de la DT.`
          : 'El trabajador cotiza en IPS y no tiene la ex caja y el régimen en la ficha.',
      );
    }
  } else {
    valores.set('1142', '0');
  }

  // La tabla del 1143 solo trae Fonasa e isapres: para quien no cotiza salud va vacío y se avisa.
  const salud = tecnico ? '' : codigoSaludLre(t.saludTipo, t.saludNombre);
  valores.set('1143', salud ?? '');
  if (!salud && !tecnico) pendiente('1143', 'Salud', `No se reconoce la institución de salud «${t.saludNombre ?? ''}».`);

  valores.set('1151', t.seguroCesantia ? '1' : '0');
  const { codigoCcafPrevired: caja, codigoMutualPrevired: mutual } = empresa;
  valores.set('1110', caja == null ? '' : (CCAF_PREVIRED_A_LRE[caja] ?? '0'));
  if (caja == null) {
    pendiente(CODIGO_LRE_CAJA, 'Caja de compensación', 'Falta la caja de compensación del mes en Parámetros.');
  }
  valores.set('1152', mutual == null ? '' : (MUTUAL_PREVIRED_A_LRE[mutual] ?? '0'));
  if (mutual == null) {
    pendiente(CODIGO_LRE_MUTUAL, 'Mutual', 'Falta la mutual de la empresa.');
  }

  const cargas = repartirCargas(t.cargas, t);
  valores.set('1111', String(cargas.simples));
  valores.set('1112', String(cargas.maternales));
  valores.set('1113', String(cargas.invalidas));
  // A, B o C según la renta; D es sin derecho y S, sin información (Suplemento LRE, 1114).
  const tramo = t.tramoAsignacionFamiliar?.trim().toUpperCase() ?? '';
  valores.set('1114', Object.values(cargas).every((n) => n === 0) ? 'D' : /^[ABCD]$/.test(tramo) ? tramo : 'S');

  for (let n = 1171; n <= 1180; n++) valores.set(String(n), '');

  valores.set('1115', String(diasTrabajadosLre({ ...t, periodo: input.periodo })));
  const diasMes = diasEnMes(input.periodo.slice(0, 7));
  valores.set('1116', String(Math.min(diasMes, Math.max(0, Math.round(t.diasLicencia)))));
  // Suplemento LRE, 1117: días hábiles de feriado (legal o progresivo) gozados dentro del mes.
  valores.set('1117', String(t.diasVacaciones ?? 0));
  if (t.diasVacaciones === null) avisos.push(AVISO_SIN_VACACIONES);
  valores.set('1118', '0');
  valores.set('1154', '');

  if (conReforma) {
    const enAfp = afp !== '100';
    let base = '';
    const cotiza = !resolverExclusionAportes({
      periodo: input.periodo.slice(0, 7),
      fechaNacimiento: t.fechaNacimiento ?? null,
      pensionado: t.pensionado ?? null,
      pensionadoInvalidezParcial: t.pensionadoInvalidezParcial ?? null,
      exentoAfp: t.exentoAfp,
    }).reforma;
    if (enAfp && cotiza && t.diasLicencia > 0 && !input.soloDiferencias) {
      if (t.rentaImponibleMesAnterior) {
        base = String(
          calcularRima({
            rentaMesAnterior: t.rentaImponibleMesAnterior,
            diasLicencia: t.diasLicencia,
            baseImponible: t.baseImponible ?? 0,
            tope: empresa.topeImponible ?? null,
          }),
        );
      } else {
        avisos.push(AVISO_SIN_RENTA_ANTERIOR);
      }
    }
    valores.set('1122', base);
    valores.set('1123', enAfp ? '1' : '0');
    valores.set('1124', enAfp ? fechaLre(INICIO_SEGURO_SOCIAL) : '');
    if (enAfp && (t.fechaIngreso ?? '') >= INICIO_SEGURO_SOCIAL) avisos.push(AVISO_INCORPORACION);
  }

  const codigos = input.codigosConMonto ?? new Set<string>();
  valores.set('1155', codigos.has('3155') || codigos.has('3156') ? '1' : '0');
  valores.set('1157', codigos.has('3157') || codigos.has('3158') ? '1' : '0');
  valores.set('1131', '0');
  valores.set('1132', '');

  return { valores, pendientes, avisos };
}

function normalizarRutLreIdentificacion(rut: string): string {
  const limpio = rut.trim().replace(/\./g, '').replace(/\s/g, '').toUpperCase();
  if (!limpio) return '';
  if (limpio.includes('-')) return limpio;
  if (limpio.length < 2) return limpio;
  return `${limpio.slice(0, -1)}-${limpio.slice(-1)}`;
}
