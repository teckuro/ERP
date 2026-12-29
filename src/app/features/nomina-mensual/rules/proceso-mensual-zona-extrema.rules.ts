/**
 * Rebaja del impuesto único por zona extrema (DL 889 de 1975, artículos 13, 23 y 29). No es un
 * haber ni cambia lo imponible: solo baja la base del impuesto. La renta incluye la asignación
 * presunta, así que la rebaja es renta × p / (100 + p), con el tope del sueldo grado 1-A × p / 100.
 */

/** Código de la traza que guarda el monto rebajado; de ahí lo lee la DJ 1887. */
export const TRAZA_REBAJA_ZONA_EXTREMA = 'ZONA_EXTREMA_REBAJA';

/** La Ley 19.354 aumenta en 40 % los porcentajes del artículo 7 del DL 249 de 1974. */
export const porcentajeConAumento = (porcentajeLey: number): number =>
  Math.round(porcentajeLey * 14) / 10;

/**
 * Sueldo grado 1-A de la Escala Única, desde cada mes. Circulares SII 7, 42 y 50 de 2026.
 * Al agregar un valor nuevo, mover también `ULTIMO_MES_PUBLICADO`.
 */
const SUELDO_GRADO_1A: readonly { desde: string; monto: number }[] = [
  { desde: '2026-06', monto: 745_136 },
  { desde: '2025-12', monto: 734_848 },
];
const ULTIMO_MES_PUBLICADO = '2027-01';

export interface SueldoGrado1A {
  monto: number;
  /** El SII todavía no publica el del mes en este ERP: se usa el último conocido. */
  porConfirmar: boolean;
}

export function sueldoGrado1A(periodo: string): SueldoGrado1A | null {
  const vigente = SUELDO_GRADO_1A.find(({ desde }) => desde <= periodo);
  return vigente ? { monto: vigente.monto, porConfirmar: periodo > ULTIMO_MES_PUBLICADO } : null;
}

export function calcularRebajaZonaExtrema(args: {
  base: number;
  porcentaje: number;
  grado1A: number;
}): number {
  const { base, porcentaje, grado1A } = args;
  if (!(base > 0) || !(porcentaje > 0) || !(grado1A > 0)) return 0;
  return Math.round(
    Math.min((base * porcentaje) / (100 + porcentaje), (grado1A * porcentaje) / 100),
  );
}

export interface TerritorioZonaExtrema {
  nombre: string;
  /** Porcentaje de la ley, sin el aumento de 40 %. */
  porcentajeLey: number;
}

/**
 * DL 249 de 1974, artículo 7, solo en los lugares a los que alcanza el DL 889. La provincia de
 * Palena no está: falta que el SII confirme si le corresponde. Se puede escribir a mano.
 */
export const TERRITORIOS_ZONA_EXTREMA: readonly TerritorioZonaExtrema[] = [
  { nombre: 'Arica', porcentajeLey: 40 },
  { nombre: 'Iquique y Alto Hospicio', porcentajeLey: 40 },
  { nombre: 'Putre, Visviri, Belén o Socoroma', porcentajeLey: 80 },
  { nombre: 'Colchane, Camiña, Chusmiza o Mamiña', porcentajeLey: 80 },
  { nombre: 'Camarones, Codpa o Poconchile', porcentajeLey: 55 },
  { nombre: 'Pozo Almonte, Huara, Matilla o Pisagua', porcentajeLey: 55 },
  { nombre: 'Isla Grande de Chiloé', porcentajeLey: 40 },
  { nombre: 'Otras islas de la provincia de Chiloé', porcentajeLey: 70 },
  { nombre: 'Melinka y Las Guaitecas', porcentajeLey: 90 },
  { nombre: 'Región de Aysén, otros lugares', porcentajeLey: 60 },
  { nombre: 'Coyhaique, Balmaceda o Puerto Aysén', porcentajeLey: 105 },
  { nombre: 'Chile Chico, Cochrane, Puerto Cisnes o Tortel', porcentajeLey: 125 },
  { nombre: 'Punta Arenas y Región de Magallanes, otros lugares', porcentajeLey: 70 },
  { nombre: 'Última Esperanza (Puerto Natales)', porcentajeLey: 85 },
  { nombre: 'Tierra del Fuego (Porvenir)', porcentajeLey: 85 },
  { nombre: 'Villa Tehuelches, Punta Delgada o Isla Dawson', porcentajeLey: 95 },
  { nombre: 'Puerto Williams e Isla Navarino', porcentajeLey: 105 },
  { nombre: 'Puerto Edén', porcentajeLey: 115 },
];

/** Porcentaje ya aumentado del territorio elegido; `null` si se escribió otro nombre. */
export function porcentajeDeTerritorio(nombre: string | null | undefined): number | null {
  const buscado = (nombre ?? '').trim().toLowerCase();
  const territorio = TERRITORIOS_ZONA_EXTREMA.find((t) => t.nombre.toLowerCase() === buscado);
  return territorio ? porcentajeConAumento(territorio.porcentajeLey) : null;
}
