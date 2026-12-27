import { leerNumero, numeroEditable } from '../../../shared/dominio/numero';
import {
  esTipoValorMoneda,
  normalizarTipoValorHd,
  PERIODICIDADES_HD,
  type HaberDescuentoAsignacionListado,
  type HaberDescuentoAsignacionPayload,
  type PeriodicidadHd,
} from '../models/haber-descuento-asignacion.model';
import type { FormularioMovimientoFijo } from '../models/movimiento-fijo.model';

export type ErroresMovimientoFijo = Partial<Record<keyof FormularioMovimientoFijo, string>>;

export function formularioNuevoMovimientoFijo(desde: string): FormularioMovimientoFijo {
  return {
    idConcepto: null,
    idContrato: null,
    tipoValor: 'FIJO',
    valor: '',
    periodicidad: 'MENSUAL',
    desde,
    hasta: '',
    observacion: '',
    activo: true,
  };
}

export function formularioDesdeAsignacion(
  asignacion: HaberDescuentoAsignacionListado,
): FormularioMovimientoFijo {
  const tipoValor = normalizarTipoValorHd(asignacion.tipoValor);
  const valor = esTipoValorMoneda(tipoValor)
    ? asignacion.valorMoneda
    : tipoValor === 'PORCENTAJE'
      ? asignacion.porcentaje
      : asignacion.monto;
  return {
    idConcepto: asignacion.idConcepto,
    idContrato: asignacion.idContrato,
    tipoValor,
    valor: numeroEditable(valor),
    periodicidad: asignacion.periodicidad?.trim() || 'MENSUAL',
    desde: asignacion.vigenciaInicio?.slice(0, 10) ?? '',
    hasta: asignacion.vigenciaFin?.slice(0, 10) ?? '',
    observacion: asignacion.observacion ?? '',
    activo: asignacion.estado,
  };
}

/** Las mismas exigencias que `HaberesDescuentosService`, dichas junto a cada campo. */
export function validarMovimientoFijo(formulario: FormularioMovimientoFijo): ErroresMovimientoFijo {
  const errores: ErroresMovimientoFijo = {};
  const { tipoValor, desde, hasta } = formulario;
  const valor = leerNumero(formulario.valor);

  if (!formulario.idConcepto) errores.idConcepto = 'Elija el concepto.';

  if (valor === null) {
    errores.valor = formulario.valor.trim() ? 'Escriba solo números.' : 'Escriba el valor.';
  } else if (esTipoValorMoneda(tipoValor)) {
    if (valor <= 0) errores.valor = `Escriba una cantidad en ${tipoValor} mayor que 0.`;
  } else if (valor < 0) {
    errores.valor = 'No puede ser menor que 0.';
  } else if (tipoValor === 'PORCENTAJE' && valor > 100) {
    errores.valor = 'No puede pasar de 100 %.';
  }

  if (!PERIODICIDADES_HD.includes(formulario.periodicidad as PeriodicidadHd)) {
    errores.periodicidad = 'Elija cada cuánto se aplica.';
  }
  if (!desde) errores.desde = 'Elija desde cuándo se aplica.';
  else if (hasta && hasta < desde) errores.hasta = 'No puede ser antes de la fecha de inicio.';

  return errores;
}

/** Llamar solo con un formulario ya validado. */
export function asignacionDesdeMovimientoFijo(
  formulario: FormularioMovimientoFijo,
  idPersona: number,
  naturaleza: string | null,
): HaberDescuentoAsignacionPayload {
  const { tipoValor } = formulario;
  const valor = leerNumero(formulario.valor);
  return {
    idPersona,
    idConcepto: formulario.idConcepto ?? 0,
    idContrato: formulario.idContrato,
    tipoValor,
    monto: tipoValor === 'FIJO' ? valor : null,
    porcentaje: tipoValor === 'PORCENTAJE' ? valor : null,
    valorMoneda: esTipoValorMoneda(tipoValor) ? valor : null,
    tipohaber: naturaleza,
    periodicidad: formulario.periodicidad as PeriodicidadHd,
    vigenciaInicio: formulario.desde || null,
    vigenciaFin: formulario.hasta || null,
    observacion: formulario.observacion.trim() || null,
    estado: formulario.activo,
  };
}
