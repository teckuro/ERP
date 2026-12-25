import type { CeldaXlsx } from '../../../shared/dominio/xlsx';
import type { CuentaOrigen, PagoDeArchivo } from '../models/pago.model';

/** Cada plantilla de banco que se agregue es un formato más. */
export type FormatoArchivo = 'general' | 'santander';

/** Código del banco en la CMF. */
const BANCO_SANTANDER = '037';
const MAXIMO_GLOSA_SANTANDER = 30;

/** El formato lo decide el banco desde donde se paga. */
export function formatoDe(origen: CuentaOrigen): FormatoArchivo {
  return origen.bancoCodigo === BANCO_SANTANDER ? 'santander' : 'general';
}

const FORMATOS: Readonly<
  Record<FormatoArchivo, (pagos: readonly PagoDeArchivo[], origen: CuentaOrigen) => CeldaXlsx[][]>
> = {
  general: (pagos) => [
    [
      'RUT',
      'Nombre',
      'Código banco',
      'Banco',
      'Tipo de cuenta',
      'Número de cuenta',
      'Monto',
      'Glosa',
      'Correo',
    ],
    ...pagos.map((p) => [
      `${p.rut}-${p.dv}`,
      p.nombre,
      p.bancoCodigo,
      p.banco,
      p.tipoCuenta,
      p.numeroCuenta,
      Math.round(p.monto),
      p.glosa,
      p.correo,
    ]),
  ],
  // Columnas del conversor tonicanada/conversor_nominas_bancos_chile: el banco no publica las
  // suyas. Pendiente de confirmar con la plantilla de Office Banking.
  santander: (pagos, origen) => [
    [
      'Cta_origen',
      'moneda_origen',
      'Cta_destino',
      'moneda_destino',
      'Cod_banco',
      'RUT benef.',
      'nombre benef.',
      'Mto Total',
      'Glosa TEF',
      'Correo',
      'Glosa correo',
      'Glosa Cartola Cliente',
      'Glosa Cartola Beneficiario',
      'Glosa Cliente',
    ],
    ...pagos.map((p) => {
      const glosa = p.glosa.slice(0, MAXIMO_GLOSA_SANTANDER);
      return [
        soloDigitos(origen.numeroCuenta),
        'CLP',
        soloDigitos(p.numeroCuenta),
        'CLP',
        String(Number(p.bancoCodigo)),
        `${p.rut}${p.dv}`,
        p.nombre,
        Math.round(p.monto),
        glosa,
        p.correo,
        p.correo ? glosa : '',
        '',
        glosa,
        glosa,
      ];
    }),
  ],
};

function soloDigitos(cuenta: string): string {
  return cuenta.replace(/\D/g, '');
}

export function filasArchivo(
  formato: FormatoArchivo,
  pagos: readonly PagoDeArchivo[],
  origen: CuentaOrigen,
): CeldaXlsx[][] {
  return FORMATOS[formato](pagos, origen);
}

/** Sin datos personales en el nombre. */
export function nombreArchivo(fecha: string, id: number): string {
  return `pagos-${fecha}-${id}.xlsx`;
}
