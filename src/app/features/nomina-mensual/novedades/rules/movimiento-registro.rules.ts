import {
  mesCortoDesdeYm,
  primerDiaSqlDesdeYm,
  ultimoDiaSqlDesdeYm,
} from '../../../../core/services/periodo-activo.service';
import {
  esTipoValorMoneda,
  normalizarTipoValorHd,
  PERIODICIDADES_HD,
  type ConceptoListado,
  type HaberDescuentoAsignacionListado,
  type HaberDescuentoAsignacionPayload,
  type PeriodicidadHd,
} from '../../../haberes-descuentos/models/haber-descuento-asignacion.model';
import { esConceptoHorasExtra } from '../../../haberes-descuentos/rules/concepto-horas-extra.rules';
import {
  esCodigoMotivoAusencia,
  requiereFolioLicencia,
  resolverCategoriaDesdeMotivo,
} from '../models/motivo-ausencia.model';
import type {
  CampoFormularioMovimiento,
  ErroresFormularioMovimiento,
  FormularioMovimiento,
  MovimientoVista,
  TipoMovimientoVista,
  UnidadMovimiento,
} from '../models/movimiento-vista.model';
import type { CrearNovedadMensualInput, NovedadMensual } from '../models/novedad-mensual.model';
import {
  calcularDiasInclusiveSql,
  fechaHastaDesdeCantidad,
} from '../utils/novedades-ausencia-rango.util';

const MAXIMO_CUOTAS = 120;
const UNIDADES: readonly UnidadMovimiento[] = ['horas', 'dias', 'porcentaje', 'pesos'];

export function formularioInicial(
  tipo: TipoMovimientoVista,
  periodo: string,
  personas: readonly number[] = [],
): FormularioMovimiento {
  return {
    tipo,
    personas: [...personas],
    idConcepto: null,
    monto: null,
    tipoValor: 'FIJO',
    fecha: '',
    motivo: '',
    desde: tipo === 'repite' ? primerDiaSqlDesdeYm(periodo) : '',
    hasta: '',
    cuotas: null,
    periodicidad: 'MENSUAL',
    idContrato: null,
    cantidad: null,
    unidad: '',
    referencia: '',
    observacion: '',
    autorizaOtraPersona: false,
  };
}

/** Al cambiar entre del mes, se repite y ausencia se conserva a quién y lo que sigue sirviendo. */
export function cambiarTipoFormulario(
  formulario: FormularioMovimiento,
  tipo: TipoMovimientoVista,
  periodo: string,
): FormularioMovimiento {
  if (formulario.tipo === tipo) return formulario;
  return {
    ...formularioInicial(tipo, periodo, formulario.personas),
    idConcepto: tipo === 'ausencia' ? null : formulario.idConcepto,
    monto: tipo === 'ausencia' ? null : formulario.monto,
    idContrato: formulario.idContrato,
    observacion: formulario.observacion,
    autorizaOtraPersona: tipo === 'repite' ? false : formulario.autorizaOtraPersona,
  };
}

export function formularioDesdeMovimiento(
  movimiento: MovimientoVista,
  periodo: string,
): FormularioMovimiento {
  const base = formularioInicial(movimiento.tipo, periodo, [movimiento.idPersona]);
  if (movimiento.asignacion) return formularioDesdeAsignacion(base, movimiento.asignacion);
  return movimiento.novedad ? formularioDesdeNovedad(base, movimiento.novedad) : base;
}

function formularioDesdeAsignacion(
  base: FormularioMovimiento,
  asignacion: HaberDescuentoAsignacionListado,
): FormularioMovimiento {
  const tipoValor = normalizarTipoValorHd(asignacion.tipoValor);
  const desde = asignacion.vigenciaInicio?.slice(0, 10) ?? '';
  const hasta = asignacion.vigenciaFin?.slice(0, 10) ?? '';
  return {
    ...base,
    idConcepto: asignacion.idConcepto,
    idContrato: asignacion.idContrato,
    tipoValor,
    monto:
      tipoValor === 'FIJO'
        ? asignacion.monto
        : tipoValor === 'PORCENTAJE'
          ? asignacion.porcentaje
          : (asignacion.valorMoneda ?? null),
    desde,
    hasta,
    cuotas: cuotasDesdeFechas(desde, hasta),
    periodicidad: periodicidadSegura(asignacion.periodicidad),
    observacion: asignacion.observacion ?? '',
  };
}

function formularioDesdeNovedad(
  base: FormularioMovimiento,
  novedad: NovedadMensual,
): FormularioMovimiento {
  const esAusencia = base.tipo === 'ausencia';
  return {
    ...base,
    idConcepto: novedad.idConcepto,
    idContrato: novedad.idContrato,
    monto: novedad.monto,
    fecha: esAusencia ? '' : (novedad.fechaEvento ?? ''),
    motivo: esCodigoMotivoAusencia(novedad.codigoMotivoAusencia)
      ? novedad.codigoMotivoAusencia
      : '',
    desde: esAusencia ? (novedad.fechaEvento ?? '') : '',
    hasta: esAusencia ? fechaHastaDesdeCantidad(novedad.fechaEvento, novedad.cantidad) : '',
    cantidad: esAusencia ? null : novedad.cantidad,
    unidad: esAusencia ? '' : unidadSegura(novedad.unidad),
    referencia: novedad.referenciaExterna ?? '',
    observacion: novedad.observacion ?? '',
  };
}

function unidadSegura(valor: string | null): UnidadMovimiento {
  return UNIDADES.includes(valor as UnidadMovimiento) ? (valor as UnidadMovimiento) : '';
}

function periodicidadSegura(valor: string | null): PeriodicidadHd {
  return PERIODICIDADES_HD.includes(valor as PeriodicidadHd)
    ? (valor as PeriodicidadHd)
    : 'MENSUAL';
}

/** Último día del mes en que cae la última cuota. */
export function hastaDesdeCuotas(desde: string, cuotas: number | null): string {
  if (!/^\d{4}-\d{2}/.test(desde) || !cuotas || cuotas < 1) return '';
  const [anio, mes] = desde.split('-').map(Number);
  const indice = anio * 12 + (mes - 1) + (cuotas - 1);
  return ultimoDiaSqlDesdeYm(
    `${Math.floor(indice / 12)}-${String((indice % 12) + 1).padStart(2, '0')}`,
  );
}

/** Cuotas que cubre el rango, solo si termina a fin de mes; si no, se deja vacío. */
export function cuotasDesdeFechas(desde: string, hasta: string): number | null {
  if (!desde || !hasta || hasta !== ultimoDiaSqlDesdeYm(hasta.slice(0, 7))) return null;
  const [a1, m1] = desde.split('-').map(Number);
  const [a2, m2] = hasta.split('-').map(Number);
  const cuotas = (a2 - a1) * 12 + (m2 - m1) + 1;
  return cuotas > 0 ? cuotas : null;
}

export function conceptoDescuenta(
  concepto: Pick<ConceptoListado, 'tipo'> | null | undefined,
): boolean {
  return concepto?.tipo === 'DESCUENTO';
}

/** Un movimiento del mes de horas extra: se piden las horas y el monto lo calcula la nómina. */
export function seRegistraEnHoras(
  formulario: Pick<FormularioMovimiento, 'tipo'>,
  concepto: Pick<ConceptoListado, 'codigo' | 'codigoMotor'> | null | undefined,
): boolean {
  return formulario.tipo === 'mes' && esConceptoHorasExtra(concepto);
}

export function validarFormularioMovimiento(
  formulario: FormularioMovimiento,
  periodo: string,
  concepto: Pick<ConceptoListado, 'codigo' | 'codigoMotor'> | null = null,
): ErroresFormularioMovimiento {
  const errores: ErroresFormularioMovimiento = {};
  if (formulario.personas.length === 0) errores.personas = 'Elija al menos a una persona.';
  if (formulario.tipo === 'ausencia') {
    validarAusencia(formulario, periodo, errores);
  } else {
    if (!formulario.idConcepto) errores.idConcepto = 'Elija un concepto.';
    const enHoras = seRegistraEnHoras(formulario, concepto);
    const errorMonto = enHoras && formulario.monto == null ? '' : validarMonto(formulario);
    if (errorMonto) errores.monto = errorMonto;
    if (formulario.tipo === 'repite') validarDuracion(formulario, errores);
    else validarDelMes(formulario, periodo, enHoras, errores);
  }
  return errores;
}

function validarMonto(formulario: FormularioMovimiento): string {
  const { monto } = formulario;
  const tipoValor = formulario.tipo === 'repite' ? formulario.tipoValor : 'FIJO';
  if (monto == null || !Number.isFinite(monto) || monto <= 0) {
    if (tipoValor === 'PORCENTAJE') return 'Escriba el porcentaje.';
    return esTipoValorMoneda(tipoValor)
      ? `Escriba la cantidad en ${tipoValor}.`
      : 'Escriba un monto mayor que 0.';
  }
  if (tipoValor === 'FIJO' && !Number.isInteger(monto)) return 'Use pesos, sin decimales.';
  if (tipoValor === 'PORCENTAJE' && monto > 100) return 'El porcentaje no puede superar 100.';
  return '';
}

function validarDelMes(
  formulario: FormularioMovimiento,
  periodo: string,
  enHoras: boolean,
  errores: ErroresFormularioMovimiento,
): void {
  if (formulario.fecha && !formulario.fecha.startsWith(periodo)) {
    errores.fecha = `Debe ser un día de ${mesCortoDesdeYm(periodo).toLowerCase()}.`;
  }
  if (enHoras) {
    // Un registro antiguo con solo el monto sigue siendo válido.
    const faltan =
      formulario.cantidad == null ? formulario.monto == null : !(formulario.cantidad > 0);
    if (faltan) errores.cantidad = 'Escriba las horas.';
  } else if (formulario.unidad && !((formulario.cantidad ?? 0) > 0)) {
    errores.cantidad = 'Escriba la cantidad.';
  } else if (formulario.cantidad != null && !(formulario.cantidad > 0)) {
    errores.cantidad = 'Debe ser mayor que 0.';
  } else if (formulario.cantidad != null && !formulario.unidad) {
    errores.cantidad = 'Elija si son horas, días u otra unidad.';
  }
}

function validarDuracion(
  formulario: FormularioMovimiento,
  errores: ErroresFormularioMovimiento,
): void {
  if (!formulario.desde) errores.desde = 'Indique desde cuándo.';
  if (
    formulario.cuotas != null &&
    (!Number.isInteger(formulario.cuotas) ||
      formulario.cuotas < 1 ||
      formulario.cuotas > MAXIMO_CUOTAS)
  ) {
    errores.cuotas = `Use un número entre 1 y ${MAXIMO_CUOTAS}.`;
  }
  if (formulario.desde && formulario.hasta && formulario.hasta < formulario.desde) {
    errores.hasta = 'Debe ser igual o posterior a la fecha desde.';
  }
}

function validarAusencia(
  formulario: FormularioMovimiento,
  periodo: string,
  errores: ErroresFormularioMovimiento,
): void {
  const mes = mesCortoDesdeYm(periodo).toLowerCase();
  if (!formulario.motivo) errores.motivo = 'Elija el motivo.';
  if (!formulario.desde) errores.desde = 'Indique el primer día.';
  else if (!formulario.desde.startsWith(periodo)) errores.desde = `Debe ser un día de ${mes}.`;
  if (!formulario.hasta) errores.hasta = 'Indique el último día.';
  else if (formulario.desde && formulario.hasta < formulario.desde) {
    errores.hasta = 'Debe ser igual o posterior al primer día.';
  } else if (!formulario.hasta.startsWith(periodo)) {
    errores.hasta = `Llega hasta el fin de ${mes}. Registre el resto en el mes siguiente.`;
  }
  if (requiereFolioLicencia(formulario.motivo) && !formulario.referencia.trim()) {
    errores.referencia = 'Escriba el folio de la licencia.';
  }
}

/** Orden en que se ven los campos: el foco va al primero con error. */
export const ORDEN_CAMPOS: readonly CampoFormularioMovimiento[] = [
  'personas',
  'idConcepto',
  'motivo',
  'monto',
  'fecha',
  'desde',
  'cuotas',
  'hasta',
  'cantidad',
  'referencia',
];

/**
 * Registro del mes o ausencia. Al editar se conservan el origen y, en lo que no es ausencia, la
 * categoría original: es lo que el motor usa para saber si es un anticipo, una hora extra, etc.
 */
export function novedadDesdeFormulario(
  formulario: FormularioMovimiento,
  idPersona: number,
  periodo: string,
  concepto: Pick<ConceptoListado, 'tipo' | 'codigo' | 'codigoMotor'> | null,
  original: NovedadMensual | null = null,
): CrearNovedadMensualInput {
  const comun = {
    periodo,
    idPersona,
    idContrato: formulario.idContrato,
    moneda: original?.moneda ?? 'CLP',
    origen: original?.origen ?? ('manual' as const),
    observacion: formulario.observacion.trim() || null,
    referenciaExterna: formulario.referencia.trim() || null,
  };
  if (formulario.tipo === 'ausencia') {
    const codigo = esCodigoMotivoAusencia(formulario.motivo) ? formulario.motivo : null;
    return {
      ...comun,
      ...(codigo
        ? resolverCategoriaDesdeMotivo(codigo)
        : { categoria: 'licencia_permiso' as const, tipoMovimiento: 'informativo' as const }),
      idConcepto: null,
      cantidad: calcularDiasInclusiveSql(formulario.desde, formulario.hasta),
      unidad: 'dias',
      monto: null,
      fechaEvento: formulario.desde || null,
      codigoMotivoAusencia: codigo,
    };
  }
  const mismoConcepto = original != null && original.idConcepto === formulario.idConcepto;
  return {
    ...comun,
    idConcepto: formulario.idConcepto,
    categoria: mismoConcepto ? original.categoria : 'haber_variable',
    tipoMovimiento: mismoConcepto
      ? original.tipoMovimiento
      : conceptoDescuenta(concepto)
        ? 'descuento'
        : 'haber',
    cantidad: formulario.cantidad,
    unidad:
      formulario.cantidad == null
        ? null
        : seRegistraEnHoras(formulario, concepto)
          ? 'horas'
          : formulario.unidad || null,
    monto: formulario.monto,
    fechaEvento: formulario.fecha || null,
    codigoMotivoAusencia: null,
  };
}

export function asignacionDesdeFormulario(
  formulario: FormularioMovimiento,
  idPersona: number,
  concepto: Pick<ConceptoListado, 'naturaleza'> | null,
): HaberDescuentoAsignacionPayload {
  const { tipoValor, monto } = formulario;
  return {
    idPersona,
    idConcepto: formulario.idConcepto ?? 0,
    idContrato: formulario.idContrato,
    tipoValor,
    monto: tipoValor === 'FIJO' ? monto : null,
    porcentaje: tipoValor === 'PORCENTAJE' ? monto : null,
    valorMoneda: esTipoValorMoneda(tipoValor) ? monto : null,
    tipohaber: concepto?.naturaleza ?? null,
    periodicidad: formulario.periodicidad,
    vigenciaInicio: formulario.desde || null,
    vigenciaFin: formulario.hasta || null,
    observacion: formulario.observacion.trim() || null,
    estado: true,
  };
}

/** Lo que empezó antes se termina a fin de mes y sigue contando; lo que recién empieza se anula. */
export function asignacionTerminaEnPeriodo(
  asignacion: Pick<HaberDescuentoAsignacionListado, 'vigenciaInicio'>,
  periodo: string,
): boolean {
  return !!asignacion.vigenciaInicio && asignacion.vigenciaInicio.slice(0, 7) < periodo;
}

export function asignacionTerminada(
  asignacion: HaberDescuentoAsignacionListado,
  periodo: string,
): HaberDescuentoAsignacionPayload {
  return {
    idPersona: asignacion.idPersona,
    idConcepto: asignacion.idConcepto,
    idContrato: asignacion.idContrato,
    tipoValor: normalizarTipoValorHd(asignacion.tipoValor),
    monto: asignacion.monto,
    porcentaje: asignacion.porcentaje,
    valorMoneda: asignacion.valorMoneda ?? null,
    tipohaber: asignacion.tipohaber,
    periodicidad: periodicidadSegura(asignacion.periodicidad),
    vigenciaInicio: asignacion.vigenciaInicio,
    vigenciaFin: ultimoDiaSqlDesdeYm(periodo),
    observacion: asignacion.observacion,
    estado: true,
  };
}
