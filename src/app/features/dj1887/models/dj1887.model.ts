/** Código de la columna del mes: C jornada completa, P parcial, F finiquitado, vacío sin renta. */
export type CodigoMes = '' | 'C' | 'P' | 'F';

export type JornadaDj = 'C' | 'P';

/** Montos de un mes o de un año, en pesos enteros. */
export interface MontosDj {
  /** Renta neta: haberes tributables menos cotizaciones. */
  renta: number;
  impuesto: number;
  mayorRetencion: number;
  noGravada: number;
  /** Rebaja de zona extrema (DL 889): no está dentro de la renta neta. */
  zonaExtrema: number;
}

export interface MesDj extends MontosDj {
  codigo: CodigoMes;
  imponible: number;
}

export interface AvisoDj {
  /** `corregir` impide descargar el archivo. */
  nivel: 'corregir' | 'revisar';
  titulo: string;
  detalle: string;
}

export interface TrabajadorDj {
  /** RUT sin puntos ni guion, o el id de la persona si no tiene un RUT válido. */
  clave: string;
  idPersona: number | null;
  nombre: string;
  rut: string;
  dv: string;
  /** `false`: no tiene montos que declarar, solo algo que revisar. No va en el archivo. */
  informa: boolean;
  /** Correlativo dentro de la declaración; 0 si no se informa. */
  certificado: number;
  /** Doce meses, de enero a diciembre, sin actualizar. */
  meses: readonly MesDj[];
  anual: MontosDj;
  actualizado: MontosDj;
  avisos: readonly AvisoDj[];
}

export interface TotalesDj {
  anual: MontosDj;
  actualizado: MontosDj;
  leyesSociales: number;
  /** Renta imponible para las cotizaciones, actualizada. */
  imponible: number;
  casos: number;
}

export interface DeclaracionDj {
  anio: number;
  trabajadores: readonly TrabajadorDj[];
  totales: TotalesDj;
  pendientes: MesesPendientes;
}

export interface ConceptoDj {
  tipo: string;
  codigoLre: string | null;
  /** `null`: la liquidación no lo guardó. */
  tributable: boolean | null;
  monto: number;
}

export interface LiquidacionDj {
  /** `aaaa-mm` en que se ganó la renta. */
  periodo: string;
  idPersona: number | null;
  nombre: string;
  rut: string | null;
  baseTributable: number;
  baseImponible: number;
  totalHaberes: number;
  /** Rebaja de zona extrema del cálculo del mes. */
  rebajaZona?: number;
  /** Trae solo diferencias contra la nómina original. */
  esRectificacion: boolean;
  pagada: boolean;
  /** `aaaa-mm-dd`, si se registró. */
  fechaPago: string | null;
  conceptos: readonly ConceptoDj[];
}

export interface FiniquitoDj {
  idPersona: number | null;
  nombre: string;
  rut: string | null;
  /** `aaaa-mm-dd` */
  termino: string;
  pagado: boolean;
  lineas: readonly { clave: string; monto: number }[];
  descuentos: readonly { clave: string; monto: number }[];
}

/** Situación de las nóminas del año que no entran en el cálculo. */
export interface MesesPendientes {
  /** Meses ya partidos sin ninguna nómina. */
  sinNomina: readonly string[];
  /** Meses con una nómina o rectificación sin liquidar. */
  sinLiquidar: readonly string[];
  /** Meses con pagos extraordinarios, que el cálculo no incluye. */
  extraordinarios: readonly string[];
}
