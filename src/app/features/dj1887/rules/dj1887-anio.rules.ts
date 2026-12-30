export interface AnioDj {
  /** Año en que se pagaron las rentas. */
  anio: number;
  anioTributario: number;
  /** `aaaa-mm-dd` */
  vence: string;
  /** Porcentaje de actualización de enero a diciembre. */
  porcentajes: readonly number[];
}

/**
 * Lo que el SII fija cada año. Un año sin fila no se puede declarar: se agrega cuando el SII
 * publica el plazo y los porcentajes de diciembre.
 * - Plazo de 2027: Resolución Exenta SII 135 de 2026.
 * - Porcentajes de 2026: tabla de corrección monetaria del SII, columna diciembre
 *   (https://www.sii.cl/valores_y_fechas/correccion_monetaria/correccion2026.htm).
 */
const ANIOS: readonly AnioDj[] = [
  {
    anio: 2026,
    anioTributario: 2027,
    vence: '2027-03-29',
    porcentajes: [5.0, 4.6, 4.6, 3.6, 2.3, 2.1, 2.2, 2.1, 1.4, 1.0, 0.6, 0],
  },
];

export function datosAnioDj(anio: number): AnioDj | null {
  return ANIOS.find((fila) => fila.anio === anio) ?? null;
}

/** Hasta junio se declara el año anterior; después, el que está en curso. */
export function anioPorDeclarar(hoy: string): number {
  const [anio, mes] = hoy.split('-').map(Number);
  return mes <= 6 ? anio - 1 : anio;
}

/** El de la dirección si es un año con sentido; si no, el que toca declarar. */
export function anioDeLaRuta(valor: string | undefined, hoy: string): number {
  return valor && /^20\d{2}$/.test(valor) ? Number(valor) : anioPorDeclarar(hoy);
}

/** Se suma en décimas de punto para no arrastrar decimales binarios. */
export function actualizarMonto(monto: number, porcentaje: number): number {
  return Math.round((monto * (1000 + Math.round(porcentaje * 10))) / 1000);
}
