/**
 * M6: topes del art. 58 del Código del Trabajo para los descuentos pactados con el trabajador.
 *
 * - Hasta 15 % de la remuneración total: descuentos acordados por escrito, de cualquier tipo.
 * - Hasta 30 %: cuotas de vivienda, ahorro para la vivienda o educación.
 * - Hasta 45 % entre ambos.
 *
 * No cuentan los obligatorios (cotizaciones, impuesto, cuota sindical, crédito de caja, pensión de
 * alimentos) ni los anticipos, que son parte del sueldo ya pagada (DT, ord. 7051/332). Tampoco el
 * APV, que es ahorro previsional. La base es la remuneración: haberes imponibles, sin colación,
 * movilización ni asignación familiar. Solo avisa: quien paga decide si el descuento corresponde.
 */
import { formatearClp } from '../../../shared/dominio/moneda';
import type { LineaLiquidacionCalculada } from '../models/proceso-mensual.model';

const TOPE_ACUERDO = 0.15;
const TOPE_VIVIENDA_EDUCACION = 0.3;
const TOPE_CONJUNTO = 0.45;

const LRE_VIVIENDA_EDUCACION = '3181';
/** Ordenados por ley o por un tribunal: no son del art. 58, incisos 2 y 3. */
const LRE_FUERA_DE_TOPE = new Set([
  '3110', // crédito social de caja de compensación
  '3166', // retención del préstamo de clase media
  '3182', // crédito de cooperativa de ahorro
  '3186', // pensión de alimentos
  '3187', // descuento del art. 59
]);

export const ORIGEN_APV = 'apv';

function fueraDeTope(linea: LineaLiquidacionCalculada): boolean {
  const lre = linea.codigoLre?.trim() ?? '';
  const nombre = `${linea.codigo} ${linea.descripcion}`.toUpperCase();
  return (
    linea.origen === ORIGEN_APV ||
    LRE_FUERA_DE_TOPE.has(lre) ||
    /^31[4-7]\d$|^3180$/.test(lre) || // cotizaciones, APV, impuesto y cuotas sindicales
    /ANTICIPO|SINDICA|ALIMENTO/.test(nombre)
  );
}

/** Mensajes de los topes superados. Vacío: dentro de los topes o sin remuneración que comparar. */
export function avisosTopeDescuentos(
  descuentos: readonly LineaLiquidacionCalculada[],
  remuneracion: number,
): string[] {
  if (remuneracion <= 0) return [];
  let acuerdo = 0;
  let vivienda = 0;
  for (const linea of descuentos) {
    if (fueraDeTope(linea)) continue;
    if (linea.codigoLre?.trim() === LRE_VIVIENDA_EDUCACION) vivienda += linea.monto;
    else acuerdo += linea.monto;
  }

  const avisos: string[] = [];
  const revisar = (monto: number, tope: number, nombre: string): void => {
    const maximo = Math.floor(remuneracion * tope + 1e-6);
    if (monto <= maximo) return;
    avisos.push(
      `${nombre} suman ${formatearClp(monto)} y superan el ${Math.round(tope * 100)} % de la remuneración (${formatearClp(maximo)}), el tope del artículo 58 del Código del Trabajo.`,
    );
  };
  revisar(acuerdo, TOPE_ACUERDO, 'Los descuentos acordados con el trabajador');
  revisar(vivienda, TOPE_VIVIENDA_EDUCACION, 'Las cuotas de vivienda y educación');
  if (acuerdo > 0 && vivienda > 0) {
    revisar(acuerdo + vivienda, TOPE_CONJUNTO, 'Los descuentos acordados y las cuotas de vivienda');
  }
  return avisos;
}
