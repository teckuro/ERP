/**
 * Orden canónico de columnas LRE (carga masiva DT).
 * Fuente: suplemento Manual LRE / validación `90_validaciones_v11.sql` (catálogo mínimo).
 */
export const LRE_COLUMNAS_OFICIALES: readonly string[] = [
  '1101', '1102', '1103', '1104', '1105', '1106', '1170', '1146', '1107', '1108',
  '1109', '1141', '1142', '1143', '1151', '1110', '1152', '1111', '1112', '1113',
  '1114', '1171', '1172', '1173', '1174', '1175', '1176', '1177', '1178', '1179',
  '1180', '1115', '1116', '1117', '1118', '1154', '1155', '1157', '1131', '1132',
  '2101', '2102', '2103', '2104', '2105', '2106', '2107', '2108', '2109', '2110',
  '2111', '2112', '2113', '2114', '2115', '2116', '2117', '2118', '2119', '2120',
  '2121', '2122', '2123', '2124', '2161', '2201', '2202', '2203', '2204', '2301',
  '2302', '2303', '2304', '2305', '2311', '2306', '2307', '2308', '2309', '2347',
  '2310', '2312', '2313', '2314', '2315', '2316', '2331', '2417', '2418', '3141',
  '3143', '3144', '3151', '3146', '3147', '3155', '3156', '3157', '3158', '3161',
  '3162', '3163', '3164', '3165', '3166', '3167', '3171', '3172', '3173', '3174',
  '3175', '3176', '3177', '3178', '3179', '3180', '3110', '3181', '3182', '3183',
  '3154', '3184', '3185', '3186', '3187', '3188', '4151', '4152', '4131', '4154',
  '4155', '4157', '5201', '5210', '5220', '5230', '5240', '5301', '5361', '5362',
  '5341', '5302', '5410', '5501', '5502', '5564', '5565',
] as const;

/** Aportes del empleador de la reforma previsional (Ley 21.735) que trae el manual de la DT. */
export const LRE_CODIGOS_REFORMA: readonly string[] = ['4158', '4159', '4160'];

/**
 * Columnas 11xx de la reforma. La guía exige todos los encabezados pero no documenta el orden:
 * van después del 1118 y antes del 1154.
 */
const LRE_COLUMNAS_IDENTIFICACION_REFORMA: readonly string[] = ['1122', '1123', '1124'];

/** Primer período (`aaaa-mm`) con los códigos de la reforma (Suplemento LRE, A.6). */
export const LRE_REFORMA_DESDE = '2025-08';

export function informaReformaLre(periodo: string): boolean {
  return periodo >= LRE_REFORMA_DESDE;
}

export function columnasLre(periodo: string): readonly string[] {
  if (!informaReformaLre(periodo)) return LRE_COLUMNAS_OFICIALES;
  const columnas = [...LRE_COLUMNAS_OFICIALES];
  columnas.splice(columnas.indexOf('4157') + 1, 0, ...LRE_CODIGOS_REFORMA);
  columnas.splice(columnas.indexOf('1118') + 1, 0, ...LRE_COLUMNAS_IDENTIFICACION_REFORMA);
  return columnas;
}

/** Códigos de monto (haberes / descuentos / aportes) vs identificación / totales. */
export function esCodigoMontoLre(codigo: string): boolean {
  const n = Number(codigo);
  return Number.isFinite(n) && n >= 2101 && n < 5200;
}

export function esCodigoTotalLre(codigo: string): boolean {
  const n = Number(codigo);
  return Number.isFinite(n) && n >= 5201 && n <= 5565;
}
