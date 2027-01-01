import {
  repartirCargas,
  type CargasFicha,
} from '../../remuneraciones-salidas/rules/cargas-familiares.rules';
import { resolverExclusionAportes } from '../../nomina-mensual/rules/proceso-mensual-aportes-reforma.rules';

/** APV de la ficha, con los códigos de las tablas 11 y 12 de Previred. */
export interface PreviredApvFicha {
  codigoInstitucion: string | null;
  codigoFormaPago: string | null;
  depositoConvenido: number;
}

/** Trabajo pesado, paso a indefinido y APV con que se calculó la nómina. */
export interface PreviredCotizacionesExtra {
  cargo: string | null;
  tipoTrabajoPesado: string | null;
  indefinidoDesde?: string | null;
  apv: PreviredApvFicha | null;
}

export interface PreviredTrabajadorEnriquecido extends Partial<PreviredCotizacionesExtra> {
  idPersona: number;
  idContrato: number | null;
  rut: string | null;
  dv: string | null;
  apellidoPaterno: string;
  apellidoMaterno: string;
  nombres: string;
  sexo: 'M' | 'F' | null;
  nacionalidad: 0 | 1;
  regimenPrevisional: 'AFP' | 'INP' | 'IPS' | 'SIP' | 'NINGUNA';
  tipoTrabajador: number;
  tipoJornada: 1 | 2;
  codigoAfp: string;
  saludTipo: 'FONASA' | 'ISAPRE' | null;
  codigoSalud: string;
  seguroCesantia: boolean;
  cargasSimples: number;
  cargasMaternales: number;
  cargasInvalidas: number;
  /** Tabla de Previred: A, B o C; D es sin derecho. */
  tramoAsignacionFamiliar: string;
  centroCosto: string | null;
  /** Condición del trabajador: la misma que usa el motor para excluir aportes. */
  fechaNacimiento?: string | null;
  /** Pensionado de vejez o por invalidez total. */
  pensionado?: boolean;
  pensionadoInvalidezParcial?: boolean;
  /** Marca de la ficha; cuenta como exento solo si además no se le descontó AFP. */
  exentoCotizacionPension?: boolean;
  /** Marca de la ficha (Ley 18.156); cuenta solo si no se le descontó AFP ni salud. */
  tecnicoExtranjeroExento?: boolean;
  /** Solo lo usa el Libro (1108); para Previred cuenta como `pensionado`. */
  pensionadoInvalidezTotal?: boolean;
  /** Nombres de la ficha, para mostrar en pantalla. */
  afpNombre?: string | null;
  saludNombre?: string | null;
  tipoContrato?: string | null;
  fechaIngreso?: string | null;
  fechaRetiro?: string | null;
}

export interface PreviredDatosEmpresa {
  /** `00`, sin caja confirmada; `null`, sin confirmar en el mes o la caja no se reconoce. */
  codigoCcaf: string | null;
  /** `00` es ISL; `null`, sin dato o mutual no reconocida. */
  codigoMutual: string | null;
}

export interface PreviredParametrosEmpresa extends PreviredDatosEmpresa {
  /** Tasa SIS del período, como fracción. Sin ella no se controla el SIS de las licencias. */
  tasaSis?: number | null;
  /** Tope imponible AFP del período, en pesos. */
  topeImponible: number | null;
  /** Tope del seguro de cesantía del período, en pesos. */
  topeCesantia?: number | null;
  /** Parte del 7 % de Fonasa que recibe la caja, como fracción. */
  tasaSaludCcaf?: number | null;
}

export interface PreviredDatosPersonaFactoresRow {
  id_persona: number | null;
  id_contrato: number | null;
  rut: string | null;
  dv: string | null;
  apellido_paterno: string | null;
  apellido_materno: string | null;
  nombres: string | null;
  sexo: string | null;
  fecha_nacimiento?: string | null;
  id_pais: number | null;
  pais: string | null;
  tipo_prevision: string | null;
  regimen_previsional_nombre: string | null;
  afp_nombre: string | null;
  tipo_jornada_nombre: string | null;
  tipo_trabajador_nombre: string | null;
  salud_tipo: string | null;
  salud_nombre_full: string | null;
  seguro_cesantia: boolean | null;
  cargas: number | null;
  codigo_tipo_contrato?: string | null;
  fingreso?: string | null;
  fretiro?: string | null;
}

const MAPEO_AFP_NOMBRE: Readonly<Record<string, string>> = {
  cuprum: '03',
  habitat: '05',
  provida: '08',
  planvital: '29',
  capital: '33',
  modelo: '34',
  uno: '35',
};

const MAPEO_SALUD_NOMBRE: Readonly<Record<string, string>> = {
  banmedica: '01',
  banmédica: '01',
  consalud: '02',
  vidatres: '03',
  'vida tres': '03',
  colmena: '04',
  'cruz blanca': '05',
  fonasa: '07',
  'nueva masvida': '10',
  masvida: '10',
  isalud: '11',
  fundacion: '12',
  'cruz del norte': '25',
  esencial: '28',
};

const MAPEO_CCAF_ERP_PREVIRED: Readonly<Record<string, string>> = {
  LOS_ANDES: '01',
  LA_ARAUCANA: '02',
  LOS_HEROES: '03',
  '18_SEPTIEMBRE': '04',
};

const MAPEO_MUTUAL_ERP_PREVIRED: Readonly<Record<string, string>> = {
  ACHS: '01',
  MUSEG: '02',
  IST: '03',
  ISL: '00',
};

export function mapearCodigoAfpDesdeNombre(nombre: string | null | undefined): string {
  if (!nombre?.trim()) return '00';
  const clave = normalizarClave(nombre);
  for (const [fragmento, codigo] of Object.entries(MAPEO_AFP_NOMBRE)) {
    if (clave.includes(fragmento)) return codigo;
  }
  return '00';
}

export function mapearCodigoSaludDesdeNombre(
  nombre: string | null | undefined,
  saludTipo: 'FONASA' | 'ISAPRE' | null,
): string {
  if (saludTipo === 'FONASA') return '07';
  if (!nombre?.trim()) return '00';
  const clave = normalizarClave(nombre);
  for (const [fragmento, codigo] of Object.entries(MAPEO_SALUD_NOMBRE)) {
    if (clave.includes(fragmento)) return codigo;
  }
  return '00';
}

/** Código de la caja elegida; `null` si no se reconoce: no se declara «sin caja» por error. */
export function mapearCodigoCcafPrevired(codigoErp: string | null | undefined): string | null {
  return MAPEO_CCAF_ERP_PREVIRED[codigoErp?.trim().toUpperCase() ?? ''] ?? null;
}

/** Campo 11: AFP, INP (ex caja, hoy IPS) o SIP (sin institución previsional). */
export function codigoRegimenPrevired(
  regimen: PreviredTrabajadorEnriquecido['regimenPrevisional'],
): 'AFP' | 'INP' | 'SIP' {
  if (regimen === 'AFP') return 'AFP';
  return regimen === 'IPS' || regimen === 'INP' ? 'INP' : 'SIP';
}

export function mapearCodigoMutualPrevired(codigoErp: string | null | undefined): string | null {
  return MAPEO_MUTUAL_ERP_PREVIRED[codigoErp?.trim().toUpperCase() ?? ''] ?? null;
}

export function mapearRegimenPrevisional(
  tipoPrevision: string | null | undefined,
  nombreRegimen: string | null | undefined,
): PreviredTrabajadorEnriquecido['regimenPrevisional'] {
  const tipo = (tipoPrevision ?? '').toUpperCase();
  const nombre = normalizarClave(nombreRegimen ?? '');
  if (tipo.includes('AFP') || nombre.includes('afp')) return 'AFP';
  if (nombre.includes('ips') || nombre.includes('inp')) return 'IPS';
  if (tipo.includes('SIP')) return 'SIP';
  if (tipo.includes('NINGUNA') || nombre.includes('sin institucion')) return 'NINGUNA';
  return 'AFP';
}

export function mapearTipoTrabajadorPrevired(
  nombreTipo: string | null | undefined,
): number {
  const clave = normalizarClave(nombreTipo ?? '');
  // «no cotiza» contiene «cotiza»: va primero.
  if (clave.includes('pensionado') && clave.includes('no cotiza')) return 2;
  if (clave.includes('pensionado') && clave.includes('cotiza')) return 1;
  if (clave.includes('mayor') && clave.includes('65')) return 3;
  if (clave.includes('exento')) return 8;
  return 0;
}

/**
 * Un técnico extranjero exento se informa sin institución previsional ni de salud, aunque su ficha
 * conserve la AFP de antes. Si la liquidación le descontó alguna, todavía no estaba exento ese mes.
 */
export function aplicarExencionTecnicoExtranjero(
  trabajador: PreviredTrabajadorEnriquecido,
  cotizaAfpOSalud: boolean,
): PreviredTrabajadorEnriquecido {
  if (trabajador.tecnicoExtranjeroExento !== true || cotizaAfpOSalud) return trabajador;
  return {
    ...trabajador,
    regimenPrevisional: 'SIP',
    codigoAfp: '00',
    afpNombre: null,
    saludTipo: null,
    codigoSalud: '00',
    saludNombre: null,
  };
}

export function esTecnicoExtranjeroSinCotizar(
  trabajador: Pick<PreviredTrabajadorEnriquecido, 'tecnicoExtranjeroExento' | 'regimenPrevisional'>,
): boolean {
  return trabajador.tecnicoExtranjeroExento === true && trabajador.regimenPrevisional === 'SIP';
}

/**
 * Tipo de trabajador (campo 12) con la condición y la edad que usa el motor. Si nada aplica,
 * queda el que sale del nombre del tipo de trabajador.
 */
export function resolverTipoTrabajadorPrevired(
  trabajador: Pick<
    PreviredTrabajadorEnriquecido,
    | 'tipoTrabajador'
    | 'fechaNacimiento'
    | 'pensionado'
    | 'pensionadoInvalidezParcial'
    | 'exentoCotizacionPension'
    | 'tecnicoExtranjeroExento'
    | 'regimenPrevisional'
  >,
  periodo: string,
  cotizaAfp: boolean,
): number {
  // Previred: 8 es «exento de cotizar», e incluye a los extranjeros.
  if (esTecnicoExtranjeroSinCotizar(trabajador)) return 8;
  const mayor65 =
    resolverExclusionAportes({
      periodo,
      fechaNacimiento: trabajador.fechaNacimiento ?? null,
      pensionado: false,
      pensionadoInvalidezParcial: false,
    }).motivo === 'EDAD_65';
  const parcial = trabajador.pensionadoInvalidezParcial === true;
  const exento = trabajador.exentoCotizacionPension === true && !cotizaAfp;
  // Previred: «exento de cotizar» (mujer desde los 60) no lleva SIS ni los aportes nuevos.
  if (exento && !mayor65 && trabajador.pensionado !== true) return 8;
  // Con 65 años, la invalidez parcial deja de cotizar como tal: es un pensionado.
  if (parcial && !mayor65) return 9;
  if (parcial || trabajador.pensionado === true) return cotizaAfp ? 1 : 2;
  return mayor65 ? 3 : trabajador.tipoTrabajador;
}

export function mapearTipoJornadaPrevired(
  nombreJornada: string | null | undefined,
): 1 | 2 {
  const clave = normalizarClave(nombreJornada ?? '');
  if (clave.includes('parcial') || clave.includes('part')) return 2;
  return 1;
}

export function mapearNacionalidadPrevired(
  idPais: number | null | undefined,
  nombrePais: string | null | undefined,
): 0 | 1 {
  if (idPais === 1) return 0;
  const pais = normalizarClave(nombrePais ?? '');
  if (pais.includes('chile') || pais.includes('chilena')) return 0;
  if (!idPais && !nombrePais) return 0;
  return 1;
}

export function parsearNombreCompletoLiquidacion(nombreCompleto: string): {
  apellidoPaterno: string;
  apellidoMaterno: string;
  nombres: string;
} {
  const partes = nombreCompleto.trim().split(/\s+/).filter(Boolean);
  if (partes.length >= 3) {
    return {
      apellidoPaterno: partes[0],
      apellidoMaterno: partes[1],
      nombres: partes.slice(2).join(' '),
    };
  }
  if (partes.length === 2) {
    return { apellidoPaterno: partes[0], apellidoMaterno: '', nombres: partes[1] };
  }
  const unico = partes[0] ?? '—';
  return { apellidoPaterno: unico, apellidoMaterno: '', nombres: unico };
}

export function mapearFilaPersonaFactores(
  row: PreviredDatosPersonaFactoresRow,
  fallbackNombreCompleto?: string | null,
  condiciones: ReadonlySet<string> = new Set(),
  cargasFicha: CargasFicha | null = null,
  extra: PreviredCotizacionesExtra | null = null,
): PreviredTrabajadorEnriquecido | null {
  if (row.id_persona == null) return null;

  const parsedFallback = fallbackNombreCompleto
    ? parsearNombreCompletoLiquidacion(fallbackNombreCompleto)
    : null;

  const saludTipo =
    row.salud_tipo === 'FONASA'
      ? 'FONASA'
      : row.salud_tipo === 'ISAPRE'
        ? 'ISAPRE'
        : null;

  const cargas = repartirCargas(row.cargas, cargasFicha);
  const conCargas = cargas.simples + cargas.maternales + cargas.invalidas > 0;
  const letraTramo = cargasFicha?.tramoAsignacionFamiliar?.trim().toUpperCase() ?? '';
  const sexoRaw = (row.sexo ?? '').trim().toUpperCase();
  const sexo: 'M' | 'F' | null = sexoRaw === 'M' || sexoRaw === 'F' ? sexoRaw : null;

  return {
    idPersona: row.id_persona,
    idContrato: row.id_contrato,
    rut: row.rut,
    dv: row.dv,
    apellidoPaterno: row.apellido_paterno?.trim() || parsedFallback?.apellidoPaterno || '—',
    apellidoMaterno: row.apellido_materno?.trim() || parsedFallback?.apellidoMaterno || '',
    nombres: row.nombres?.trim() || parsedFallback?.nombres || '—',
    sexo,
    nacionalidad: mapearNacionalidadPrevired(row.id_pais, row.pais),
    regimenPrevisional: mapearRegimenPrevisional(row.tipo_prevision, row.regimen_previsional_nombre),
    tipoTrabajador: mapearTipoTrabajadorPrevired(row.tipo_trabajador_nombre),
    tipoJornada: mapearTipoJornadaPrevired(row.tipo_jornada_nombre),
    codigoAfp: mapearCodigoAfpDesdeNombre(row.afp_nombre),
    saludTipo,
    codigoSalud: mapearCodigoSaludDesdeNombre(row.salud_nombre_full, saludTipo),
    seguroCesantia: row.seguro_cesantia === true,
    cargasSimples: cargas.simples,
    cargasMaternales: cargas.maternales,
    cargasInvalidas: cargas.invalidas,
    // Sin cargas o sin tramo no hay monto que informar: D, sin derecho.
    tramoAsignacionFamiliar: conCargas && /^[ABC]$/.test(letraTramo) ? letraTramo : 'D',
    centroCosto: null,
    fechaNacimiento: row.fecha_nacimiento ?? null,
    pensionado: condiciones.has('PENSIONADO') || condiciones.has('PENSIONADO_INVALIDEZ_TOTAL'),
    pensionadoInvalidezParcial: condiciones.has('PENSIONADO_INVALIDEZ_PARCIAL'),
    pensionadoInvalidezTotal: condiciones.has('PENSIONADO_INVALIDEZ_TOTAL'),
    exentoCotizacionPension: condiciones.has('EXENTO_COTIZACION_PENSION'),
    tecnicoExtranjeroExento: condiciones.has('TECNICO_EXTRANJERO_EXENTO'),
    afpNombre: row.afp_nombre?.trim() || null,
    saludNombre: row.salud_nombre_full?.trim() || (saludTipo === 'FONASA' ? 'Fonasa' : null),
    tipoContrato: row.codigo_tipo_contrato ?? null,
    fechaIngreso: row.fingreso ?? null,
    fechaRetiro: row.fretiro ?? null,
    cargo: extra?.cargo ?? null,
    tipoTrabajoPesado: extra?.tipoTrabajoPesado ?? null,
    indefinidoDesde: extra?.indefinidoDesde ?? null,
    apv: extra?.apv ?? null,
  };
}

function normalizarClave(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function claveTrabajadorPrevired(idPersona: number, idContrato: number | null): string {
  return `${idPersona}:${idContrato ?? 'null'}`;
}
