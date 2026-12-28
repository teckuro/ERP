import { formatearClp } from '../../../shared/dominio/moneda';
import type {
  AnticipoNominaTrabajador,
  LineaLiquidacionCalculada,
  MotorCalculoIssue,
} from '../models/proceso-mensual.model';

/** Origen de la línea en el cálculo guardado. La base lo busca antes de validar (ANT-01). */
export const ORIGEN_ANTICIPO_NOMINA = 'nomina_anticipo';

function esLineaDeAnticipo(linea: LineaLiquidacionCalculada): boolean {
  return `${linea.codigo} ${linea.descripcion}`.toUpperCase().includes('ANTICIPO');
}

/**
 * ANT-01: descuenta los anticipos entregados con nóminas de anticipo. Si alguien ya los había
 * digitado como movimiento por el mismo total, queda una sola línea; por otro monto quedan ambas,
 * con una advertencia, porque pueden ser anticipos distintos.
 */
export function descontarAnticipoNomina(
  descuentos: readonly LineaLiquidacionCalculada[],
  anticipo: AnticipoNominaTrabajador | undefined,
  idPersona: number,
): { descuentos: LineaLiquidacionCalculada[]; monto: number; issues: MotorCalculoIssue[] } {
  const issues: MotorCalculoIssue[] = [];
  const avisar = (
    codigo: string,
    severidad: MotorCalculoIssue['severidad'],
    mensaje: string,
  ): void => {
    issues.push({
      codigo,
      severidad,
      mensaje,
      origen: ORIGEN_ANTICIPO_NOMINA,
      entidadId: idPersona,
      campo: 'monto',
    });
  };

  if (anticipo && anticipo.porCerrar > 0) {
    avisar(
      'ANTICIPO_POR_CERRAR',
      'ADVERTENCIA',
      `Tiene un anticipo de ${formatearClp(anticipo.porCerrar)} en una nómina sin cerrar. No se descontó: ciérrela o anúlela y vuelva a calcular.`,
    );
  }
  const monto = Math.round(anticipo?.monto ?? 0);
  if (!anticipo || monto <= 0) return { descuentos: [...descuentos], monto: 0, issues };

  const digitados = descuentos.filter(esLineaDeAnticipo);
  const totalDigitado = digitados.reduce((total, linea) => total + linea.monto, 0);
  const yaDigitado = digitados.length > 0 && totalDigitado === monto;
  if (yaDigitado) {
    avisar(
      'ANTICIPO_YA_DIGITADO',
      'ADVERTENCIA',
      `El anticipo de ${formatearClp(monto)} también está en Movimientos. Se descontó una sola vez.`,
    );
  } else if (digitados.length > 0) {
    avisar(
      'ANTICIPO_POSIBLE_DUPLICADO',
      'ADVERTENCIA',
      `Se descontaron ${formatearClp(monto)} de la nómina de anticipo y ${formatearClp(totalDigitado)} de Movimientos. Compruebe que sean anticipos distintos.`,
    );
  }
  avisar(
    'ANTICIPO_DESCONTADO',
    'INFO',
    anticipo.sinPago > 0
      ? `Anticipo de ${formatearClp(monto)} descontado. Falta registrar el pago de ${formatearClp(anticipo.sinPago)}.`
      : `Anticipo de ${formatearClp(monto)} descontado.`,
  );

  return {
    descuentos: [
      ...(yaDigitado ? descuentos.filter((linea) => !esLineaDeAnticipo(linea)) : descuentos),
      {
        codigo: 'ANTICIPO_NOMINA',
        descripcion: 'Anticipo de remuneraciones',
        monto,
        origen: ORIGEN_ANTICIPO_NOMINA,
      },
    ],
    monto,
    issues,
  };
}
