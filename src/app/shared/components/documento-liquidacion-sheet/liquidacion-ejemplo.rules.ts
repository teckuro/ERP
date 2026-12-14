/**
 * Ejemplo ficticio para la vista previa del documento de liquidación (I2).
 *
 * Se calcula con los indicadores del último período cargado para que no envejezca. No es el
 * motor de nómina ni usa datos de trabajadores: el nombre, el RUT y el sueldo son inventados.
 */

export interface ParametrosLiquidacionEjemplo {
  /** Período de los indicadores, `aaaa-mm`. */
  periodo: string;
  uf: number;
  utm: number;
  sueldoMinimo: number;
  topeAfpUf: number;
  topeCesantiaUf: number;
  /** Porcentajes: 7 significa 7 %. */
  saludPorcentaje: number;
  afcTrabajadorPorcentaje: number;
  afpNombre: string;
  afpPorcentaje: number;
}

/** Indicadores de noviembre de 2026: solo se usan si no se pueden leer los vigentes. */
export const PARAMETROS_EJEMPLO_RESPALDO: ParametrosLiquidacionEjemplo = {
  periodo: '2026-11',
  uf: 41_439.89,
  utm: 72_440,
  sueldoMinimo: 553_553,
  topeAfpUf: 90,
  topeCesantiaUf: 135.2,
  saludPorcentaje: 7,
  afcTrabajadorPorcentaje: 0.6,
  afpNombre: 'Uno',
  afpPorcentaje: 10.46,
};

export const SUELDO_BASE_EJEMPLO = 1_200_000;

export interface LiquidacionEjemplo {
  sueldoBase: number;
  gratificacion: number;
  imponible: number;
  afp: number;
  salud: number;
  cesantia: number;
  baseTributable: number;
  impuesto: number;
  totalDescuentos: number;
  liquido: number;
}

/** Último día del mes del período, en ISO. */
export function ultimoDiaPeriodo(periodo: string): string {
  const [anio, mes] = periodo.split('-').map(Number);
  const dia = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  return `${periodo}-${String(dia).padStart(2, '0')}`;
}

/**
 * Sueldo base + gratificación legal (25 % con tope de 4,75 ingresos mínimos al año, art. 50 del
 * Código del Trabajo), cotizaciones con sus topes e impuesto único.
 * El impuesto usa solo los dos primeros tramos (exento hasta 13,5 UTM; 4 % menos 0,54 UTM hasta
 * 30 UTM): alcanzan para el sueldo del ejemplo.
 */
export function calcularLiquidacionEjemplo(
  parametros: ParametrosLiquidacionEjemplo,
  sueldoBase = SUELDO_BASE_EJEMPLO,
): LiquidacionEjemplo {
  const gratificacion = Math.round(
    Math.min(sueldoBase * 0.25, (4.75 * parametros.sueldoMinimo) / 12),
  );
  const imponible = sueldoBase + gratificacion;
  const basePrevisional = Math.min(imponible, parametros.topeAfpUf * parametros.uf);
  const baseCesantia = Math.min(imponible, parametros.topeCesantiaUf * parametros.uf);

  const afp = Math.round((basePrevisional * parametros.afpPorcentaje) / 100);
  const salud = Math.round((basePrevisional * parametros.saludPorcentaje) / 100);
  const cesantia = Math.round((baseCesantia * parametros.afcTrabajadorPorcentaje) / 100);
  const baseTributable = imponible - afp - salud - cesantia;
  const impuesto = Math.max(0, Math.round(baseTributable * 0.04 - 0.54 * parametros.utm));

  const totalDescuentos = afp + salud + cesantia + impuesto;
  return {
    sueldoBase,
    gratificacion,
    imponible,
    afp,
    salud,
    cesantia,
    baseTributable,
    impuesto,
    totalDescuentos,
    liquido: imponible - totalDescuentos,
  };
}
