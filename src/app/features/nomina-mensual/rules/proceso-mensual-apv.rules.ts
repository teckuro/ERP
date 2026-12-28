/**
 * M7: ahorro previsional voluntario (APV) de la ficha.
 *
 * - Se descuenta del líquido el aporte pactado, en pesos o convertido con la UF del período.
 * - Régimen B (art. 42 bis de la LIR y art. 20 L letra b del DL 3.500): rebaja el impuesto del
 *   mes hasta 50 UF. Régimen A (letra a): recibe la bonificación del Estado y no rebaja impuesto.
 * - Sin régimen informado se descuenta igual, sin rebaja, y se avisa: no se supone un beneficio.
 *
 * El depósito convenido lo paga la empresa y no es descuento del trabajador: queda fuera.
 */
import type {
  ApvApvcInstitucion,
  ParametroGeneral,
} from '../../parametros-generales/models/parametro-general.model';
import type { RegimenApv } from '../../empleados/models/empleado.model';
import type { ApvTrabajadorSnapshot } from '../models/proceso-mensual.model';

const LRE_POR_REGIMEN: Readonly<Record<RegimenApv, string>> = { A: '3155', B: '3156' };

export type ApvResuelto =
  | { estado: 'no_aplica' }
  | { estado: 'falta_moneda' }
  | { estado: 'falta_uf' }
  | {
      estado: 'aplica';
      monto: number;
      uf: number | null;
      descripcion: string;
      codigoLre: string | null;
    };

export function resolverApv(
  apv: ApvTrabajadorSnapshot | null | undefined,
  instituciones: readonly ApvApvcInstitucion[],
  parametros: ParametroGeneral | null,
): ApvResuelto {
  if (!apv || !(apv.valor > 0) || noCotiza(apv.idInstitucion, instituciones)) {
    return { estado: 'no_aplica' };
  }
  if (!apv.moneda) return { estado: 'falta_moneda' };
  const uf = apv.moneda === 'UF' ? valorPositivo(parametros?.uf) : null;
  if (apv.moneda === 'UF' && uf == null) return { estado: 'falta_uf' };
  return {
    estado: 'aplica',
    monto: apv.valor * (uf ?? 1),
    uf,
    descripcion: apv.regimen ? `APV régimen ${apv.regimen}` : 'APV',
    codigoLre: apv.regimen ? LRE_POR_REGIMEN[apv.regimen] : null,
  };
}

/** Lo que el APV en régimen B rebaja del impuesto. `null`: falta el tope mensual del período. */
export function rebajaTributariaApv(
  monto: number,
  regimen: RegimenApv | null,
  parametros: ParametroGeneral | null,
): number | null {
  if (regimen !== 'B' || monto <= 0) return 0;
  const topeUf = valorPositivo(parametros?.topeApvMensualUf);
  const uf = valorPositivo(parametros?.uf);
  const tope =
    valorPositivo(parametros?.topeApvMensual) ??
    (topeUf != null && uf != null ? topeUf * uf : null);
  return tope == null ? null : Math.min(monto, tope);
}

/** Un descuento del mes o recurrente que ya es APV: no se descuenta otra vez el de la ficha. */
export function esLineaApv(linea: {
  codigo: string;
  descripcion: string;
  codigoLre?: string | null;
}): boolean {
  const lre = linea.codigoLre?.trim();
  return (
    lre === LRE_POR_REGIMEN.A ||
    lre === LRE_POR_REGIMEN.B ||
    /\bAPVI?\b|AHORRO PREVISIONAL VOLUNTARIO/i.test(`${linea.codigo} ${linea.descripcion}`)
  );
}

/** El catálogo trae una fila «No Cotiza A.P.V.»: elegirla equivale a no tener APV. */
function noCotiza(
  idInstitucion: number | null,
  instituciones: readonly ApvApvcInstitucion[],
): boolean {
  const institucion = instituciones.find((item) => item.idInstitucionApv === idInstitucion);
  return /no\s+cotiza/i.test(institucion?.nombre ?? '');
}

function valorPositivo(valor: number | null | undefined): number | null {
  return valor != null && Number.isFinite(valor) && valor > 0 ? valor : null;
}
