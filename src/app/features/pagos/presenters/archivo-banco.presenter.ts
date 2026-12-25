import type { CeldaXlsx } from '../../../shared/dominio/xlsx';
import type { PagoDeArchivo } from '../models/pago.model';

/** Cada plantilla de banco que se agregue es un formato más. */
export type FormatoArchivo = 'general';

const FORMATOS: Readonly<
  Record<FormatoArchivo, (pagos: readonly PagoDeArchivo[]) => CeldaXlsx[][]>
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
};

export function filasArchivo(
  formato: FormatoArchivo,
  pagos: readonly PagoDeArchivo[],
): CeldaXlsx[][] {
  return FORMATOS[formato](pagos);
}

/** Sin datos personales en el nombre. */
export function nombreArchivo(fecha: string, id: number): string {
  return `pagos-${fecha}-${id}.xlsx`;
}
