import { formatearClp } from '../../../shared/dominio/moneda';
import { formatearFecha } from '../../../shared/dominio/fecha';
import { formatearPeriodo } from '../../../shared/dominio/periodo';
import { sumarMeses } from '../../vacaciones/rules/saldo-vacaciones.rules';
import type {
  ContextoCalculo,
  DatosGuardar,
  Finiquito,
  Trabajador,
} from '../models/finiquito.model';
import {
  calcularFiniquito,
  type Finiquito as CalculoFiniquito,
} from '../rules/calculo-finiquito.rules';
import { plazoPago } from '../rules/plazo-finiquito.rules';

const ARTICULO_161: readonly number[] = [18, 19];
const OBRA_O_FAENA = 7;

export interface FormFiniquito {
  idContrato: number | null;
  causal: number | null;
  termino: string;
  fechaPago: string;
  avisado: boolean | null;
  /** Solo si la persona la escribió. */
  base: number | null;
  /** Para las vacaciones; solo si la persona la escribió. */
  remuneracion: number | null;
  aporte: number | null;
  prestamos: number | null;
  otro: number | null;
  glosa: string;
  incluirLiquido: boolean;
}

export type ErroresFiniquito = Partial<
  Record<'idContrato' | 'causal' | 'termino' | 'fechaPago' | 'avisado' | 'montos' | 'glosa', string>
>;

export const conAviso = (causal: number | null): boolean => ARTICULO_161.includes(causal ?? 0);
export const conAporte = (causal: number | null): boolean =>
  conAviso(causal) || causal === OBRA_O_FAENA;

export function formInicial(idContrato: number | null = null): FormFiniquito {
  return {
    idContrato,
    causal: null,
    termino: '',
    fechaPago: '',
    avisado: null,
    base: null,
    remuneracion: null,
    aporte: null,
    prestamos: null,
    otro: null,
    glosa: '',
    incluirLiquido: false,
  };
}

export function formDe(finiquito: Finiquito): FormFiniquito {
  return {
    idContrato: finiquito.idContrato,
    causal: finiquito.causal,
    termino: finiquito.termino,
    fechaPago: finiquito.fechaPagoPrevista,
    avisado: conAviso(finiquito.causal) ? finiquito.avisoAnticipado : null,
    base: finiquito.baseManual ? finiquito.baseIndemnizacion : null,
    remuneracion: finiquito.remuneracionVacacionesManual ? finiquito.remuneracionVacaciones : null,
    aporte: finiquito.aporteCesantia || null,
    prestamos: finiquito.prestamos || null,
    otro: finiquito.otroPago || null,
    glosa: finiquito.otroPagoGlosa,
    incluirLiquido: finiquito.idLiquidacion !== null,
  };
}

export function erroresFormulario(
  form: FormFiniquito,
  trabajador: Trabajador | null,
  hoy: string,
): ErroresFiniquito {
  const errores: ErroresFiniquito = {};
  if (!trabajador) errores.idContrato = 'Elija a la persona.';
  if (form.causal === null) errores.causal = 'Elija la causal.';
  if (!form.termino) errores.termino = 'Indique la fecha.';
  else if (trabajador && form.termino < trabajador.inicio) {
    errores.termino = `No puede ser anterior a su ingreso, el ${formatearFecha(trabajador.inicio)}.`;
  } else if (form.termino > sumarMeses(hoy, 12)) {
    errores.termino = 'No puede ser posterior a un año desde hoy.';
  }
  if (!form.fechaPago) errores.fechaPago = 'Indique la fecha.';
  else if (form.fechaPago < form.termino) {
    errores.fechaPago = 'No puede ser anterior al último día de trabajo.';
  }
  if (conAviso(form.causal) && form.avisado === null) errores.avisado = 'Elija una opción.';
  const montos = [form.base, form.remuneracion, form.aporte, form.prestamos, form.otro];
  if (montos.some((m) => m !== null && (!Number.isFinite(m) || m < 0))) {
    errores.montos = 'Los montos no pueden ser negativos.';
  }
  if ((form.otro ?? 0) > 0 && !form.glosa.trim()) errores.glosa = 'Describa el otro pago.';
  return errores;
}

export interface Calculo {
  resultado: CalculoFiniquito;
  datos: DatosGuardar;
  bloqueado: boolean;
}

/** `null` mientras falten datos o el contexto sea de otra persona o fecha. */
export function calcular(
  trabajador: Trabajador | null,
  form: FormFiniquito,
  contexto: ContextoCalculo | null,
): Calculo | null {
  if (
    !trabajador ||
    !contexto ||
    form.causal === null ||
    !form.termino ||
    contexto.idContrato !== trabajador.idContrato ||
    contexto.termino !== form.termino ||
    contexto.fechaPago !== form.fechaPago
  ) {
    return null;
  }
  const causal = form.causal;
  const base = form.base === null ? contexto.base : Math.round(form.base);
  const remuneracion =
    form.remuneracion === null ? contexto.remuneracionVacaciones : Math.round(form.remuneracion);
  const aporte = conAporte(causal) ? Math.round(form.aporte ?? 0) : 0;
  const prestamos = Math.round(form.prestamos ?? 0);
  const otro = Math.round(form.otro ?? 0);
  const glosa = otro > 0 ? form.glosa.trim() : '';
  const liquidacion = form.incluirLiquido ? contexto.liquidacionMes : null;
  const avisado = conAviso(causal) && form.avisado === true;
  const resultado = calcularFiniquito({
    inicio: trabajador.inicio,
    termino: form.termino,
    causal,
    casaParticular: trabajador.casaParticular,
    // Sin respuesta no se suma el aviso previo hasta que la persona conteste.
    avisoConAnticipacion: form.avisado !== false,
    horasSemanales: contexto.horasSemanales,
    conLicencia: contexto.conLicencia,
    base,
    uf: contexto.uf,
    saldoVacaciones: contexto.saldoVacaciones,
    remuneracionVacaciones: remuneracion,
    feriadosPropios: contexto.feriadosPropios,
    aporteSeguroCesantia: aporte,
    liquidoUltimoMes: liquidacion?.liquido ?? 0,
    otroPago: otro > 0 ? { monto: otro, glosa } : null,
    prestamosAnticipos: prestamos,
  });
  return {
    resultado,
    bloqueado: resultado.avisos.some((a) => a.bloquea),
    datos: {
      causal,
      termino: form.termino,
      avisoAnticipado: avisado,
      fechaPagoPrevista: form.fechaPago,
      saldoVacaciones: contexto.saldoVacaciones,
      remuneracionVacaciones: remuneracion,
      remuneracionVacacionesManual: form.remuneracion !== null,
      baseIndemnizacion: base,
      baseManual: form.base !== null,
      aporteCesantia: aporte,
      prestamos,
      otroPago: otro,
      otroPagoGlosa: glosa,
      idLiquidacion: liquidacion?.id ?? null,
    },
  };
}

/** De dónde sale la base que se usa si no se escribe otra. */
export function notaBase(contexto: ContextoCalculo | null): string {
  if (!contexto) return 'Vacía: se usa la calculada con sus liquidaciones.';
  if (contexto.base === null) return 'No hay liquidaciones de meses completos: escríbala.';
  const meses = contexto.periodosBase.map((p) => formatearPeriodo(p).toLowerCase()).join(', ');
  const extra = contexto.horasExtraHabituales
    ? ' Tiene horas extra habituales: revise si deben sumarse.'
    : '';
  return `Vacía: ${formatearClp(contexto.base)}, de sus liquidaciones de ${meses}.${extra}`;
}

/** De dónde sale la remuneración de vacaciones que se usa si no se escribe otra. */
export function notaRemuneracion(contexto: ContextoCalculo | null): string {
  if (!contexto) return 'Vacía: se usa el sueldo de la ficha y el promedio de lo variable.';
  if (contexto.remuneracionVacaciones !== null) {
    const enUf = contexto.monedaSueldo === 'UF' ? ' El sueldo en UF se pasó a pesos.' : '';
    return `Vacía: ${formatearClp(contexto.remuneracionVacaciones)}, sueldo y promedio variable.${enUf}`;
  }
  return ['CLP', 'UF'].includes(contexto.monedaSueldo)
    ? 'No hay sueldo para calcularla: escríbala en pesos.'
    : `Su sueldo está en ${contexto.monedaSueldo}: escríbala en pesos.`;
}

/** Fecha de pago que se propone: el último día del plazo legal. */
export function fechaPagoSugerida(termino: string, hoy: string): string {
  const plazo = plazoPago(termino);
  if (!plazo) return '';
  return plazo > hoy ? plazo : hoy;
}
