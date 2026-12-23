import {
  mesCortoDesdeYm,
  primerDiaSqlDesdeYm,
  ultimoDiaSqlDesdeYm,
} from '../../../../core/services/periodo-activo.service';
import { formatearFecha } from '../../../../shared/dominio/fecha';
import { formatearClp } from '../../../../shared/dominio/moneda';
import type { EmpleadoListado } from '../../../empleados/models/empleado-listado.model';
import {
  normalizarTipoValorHd,
  type ConceptoListado,
  type HaberDescuentoAsignacionListado,
  type HaberDescuentoAsignacionPrevalidacionMensualFila,
} from '../../../haberes-descuentos/models/haber-descuento-asignacion.model';
import { normalizarTasaNomina } from '../../rules/proceso-mensual-motor.rules';
import {
  esRegistroAusenciaLicencia,
  etiquetaMotivoAusencia,
  requiereFolioLicencia,
} from '../models/motivo-ausencia.model';
import type {
  EstadoMovimientoVista,
  EstadoTrabajadorMovimientos,
  MovimientoVista,
  PersonaMovimientos,
  TrabajadorMovimientosFila,
  ValoresPeriodoMovimientos,
  VistaMovimientos,
} from '../models/movimiento-vista.model';
import type { NovedadMensual } from '../models/novedad-mensual.model';
import { novedadPorAutorizar } from '../rules/novedades-mensuales.rules';
import { fechaHastaDesdeCantidad } from '../utils/novedades-ausencia-rango.util';

const SIN_DATO = '—';

export const ETIQUETAS_ESTADO_TRABAJADOR: Readonly<Record<EstadoTrabajadorMovimientos, string>> = {
  autorizar: 'Falta autorizar',
  incompleta: 'Ficha incompleta',
  listo: 'Listo',
  sin: 'Sin movimientos',
};

const ORDEN_ESTADO: Readonly<Record<EstadoTrabajadorMovimientos, number>> = {
  autorizar: 0,
  incompleta: 1,
  listo: 2,
  sin: 3,
};

const UNIDADES: Readonly<Record<string, readonly [string, string]>> = {
  horas: ['hora', 'horas'],
  dias: ['día', 'días'],
  porcentaje: ['%', '%'],
  pesos: ['peso', 'pesos'],
};

/** Sin tildes, en minúscula y con los espacios en orden: para buscar y comparar nombres. */
export function normalizarTexto(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function cantidadEnTexto(cantidad: number, unidad: string | null): string {
  const numero = cantidad.toLocaleString('es-CL', { maximumFractionDigits: 2 });
  if (unidad === 'porcentaje') return `${numero} %`;
  const nombres = UNIDADES[unidad ?? ''];
  if (!nombres) return numero;
  return `${numero} ${cantidad === 1 ? nombres[0] : nombres[1]}`;
}

/** Quienes pueden tener movimientos: se deja fuera a inactivos y desvinculados. */
export function presentarPersonas(empleados: readonly EmpleadoListado[]): PersonaMovimientos[] {
  return empleados
    .filter((empleado) => empleado.estado !== 'inactivo' && empleado.estado !== 'desvinculado')
    .map(presentarPersona);
}

function presentarPersona(empleado: EmpleadoListado): PersonaMovimientos {
  const enPesos = !empleado.monedaContrato || empleado.monedaContrato === 'CLP';
  return {
    idPersona: empleado.id,
    nombre: empleado.nombre,
    rut: empleado.rut,
    cargo: empleado.cargo || 'Sin cargo',
    departamento: empleado.departamento || 'Sin departamento',
    contrato: !empleado.idContrato
      ? 'Sin contrato vigente'
      : empleado.fechaIngreso
        ? `Vigente desde ${empleado.fechaIngreso}`
        : 'Vigente',
    sueldoBase: enPesos && empleado.sueldoBase > 0 ? empleado.sueldoBase : null,
    fichaIncompleta: !empleado.aptoParaRemuneraciones || empleado.estadoFicha !== 'VALIDO',
  };
}

export interface FuentesMovimientos {
  periodo: string;
  empleados: readonly EmpleadoListado[];
  conceptos: readonly ConceptoListado[];
  novedades: readonly NovedadMensual[];
  asignaciones: readonly HaberDescuentoAsignacionPrevalidacionMensualFila[];
  valores: ValoresPeriodoMovimientos;
}

/** Une en una sola lista lo del mes, lo que se repite y las ausencias. */
export function presentarMovimientos(fuentes: FuentesMovimientos): MovimientoVista[] {
  const empleados = new Map(fuentes.empleados.map((empleado) => [empleado.id, empleado]));
  const conceptos = new Map(fuentes.conceptos.map((concepto) => [concepto.idConcepto, concepto]));

  const delMes = fuentes.novedades.map((novedad) =>
    presentarNovedad(novedad, empleados.get(novedad.idPersona), conceptos),
  );
  const seRepiten = fuentes.asignaciones
    .filter((fila) => fila.intersectaPeriodo && fila.asignacion.estado)
    .map((fila) =>
      presentarAsignacion(fila.asignacion, empleados.get(fila.asignacion.idPersona), fuentes),
    );
  return [...delMes, ...seRepiten];
}

function presentarNovedad(
  novedad: NovedadMensual,
  empleado: EmpleadoListado | undefined,
  conceptos: ReadonlyMap<number, ConceptoListado>,
): MovimientoVista {
  const esAusencia = esRegistroAusenciaLicencia(novedad.categoria);
  const estado = estadoNovedad(novedad);
  const descuenta = novedad.tipoMovimiento === 'descuento';
  const nombre = esAusencia
    ? etiquetaMotivoAusencia(novedad.codigoMotivoAusencia) || 'Ausencia'
    : ((novedad.idConcepto != null ? conceptos.get(novedad.idConcepto)?.nombre : undefined) ??
      'Concepto no disponible');
  const dias = esAusencia ? novedad.cantidad : null;
  return completar(
    {
      clave: `mes-${novedad.idNovedad}`,
      tipo: esAusencia ? 'ausencia' : 'mes',
      idPersona: novedad.idPersona,
      persona: nombrePersona(empleado),
      departamento: empleado?.departamento ?? '',
      nombre,
      detalle: esAusencia ? rangoAusencia(novedad) : detalleDelMes(novedad),
      descuenta,
      monto: esAusencia ? null : novedad.monto,
      montoTexto:
        esAusencia || novedad.monto == null ? SIN_DATO : montoConSigno(novedad.monto, descuenta),
      dias,
      efecto: esAusencia ? efectoAusencia(novedad) : '',
      estado,
      estadoTexto:
        estado === 'autorizar' ? 'Falta autorizar' : estado === 'listo' ? 'Listo' : 'Anulado',
      motivo: estado === 'autorizar' ? motivoPendiente(novedad) : '',
      novedad,
      asignacion: null,
    },
    empleado,
  );
}

function presentarAsignacion(
  asignacion: HaberDescuentoAsignacionListado,
  empleado: EmpleadoListado | undefined,
  fuentes: FuentesMovimientos,
): MovimientoVista {
  const descuenta = asignacion.tipoConcepto === 'DESCUENTO';
  const monto = montoAsignacion(asignacion, empleado, fuentes.valores);
  return completar(
    {
      clave: `repite-${asignacion.idAsignacion}`,
      tipo: 'repite',
      idPersona: asignacion.idPersona,
      persona: nombrePersona(empleado),
      departamento: empleado?.departamento ?? '',
      nombre: asignacion.nombreConcepto,
      detalle: duracionAsignacion(asignacion, fuentes.periodo, descuenta),
      descuenta,
      monto,
      montoTexto: monto != null ? montoConSigno(monto, descuenta) : valorPactado(asignacion),
      dias: null,
      efecto: '',
      estado: 'listo',
      estadoTexto: 'Listo',
      motivo: '',
      novedad: null,
      asignacion,
    },
    empleado,
  );
}

function completar(
  movimiento: Omit<MovimientoVista, 'busqueda'>,
  empleado: EmpleadoListado | undefined,
): MovimientoVista {
  return {
    ...movimiento,
    busqueda: normalizarTexto(
      `${movimiento.nombre} ${movimiento.persona} ${empleado?.rut ?? ''} ${soloDigitosRut(empleado?.rut)}`,
    ),
  };
}

function soloDigitosRut(rut: string | undefined): string {
  return (rut ?? '').replace(/[^0-9kK]/g, '');
}

function nombrePersona(empleado: EmpleadoListado | undefined): string {
  return empleado?.nombre ?? 'Trabajador sin ficha visible';
}

function estadoNovedad(novedad: NovedadMensual): EstadoMovimientoVista {
  if (novedad.estado === 'anulada') return 'anulado';
  return novedadPorAutorizar(novedad.estado) ? 'autorizar' : 'listo';
}

function motivoPendiente(novedad: NovedadMensual): string {
  if (novedad.estado === 'rechazada') {
    return novedad.observacion?.trim() || 'Observado: hay que corregirlo antes de autorizar';
  }
  if (novedad.idLicencia != null) return 'Llegó desde Licencias médicas y falta autorizarla';
  return 'Otra persona debe autorizarlo antes de que entre a la nómina';
}

function detalleDelMes(novedad: NovedadMensual): string {
  if (novedad.cantidad != null) return cantidadEnTexto(novedad.cantidad, novedad.unidad);
  if (novedad.fechaEvento) return formatearFecha(novedad.fechaEvento);
  return 'Solo este mes';
}

function rangoAusencia(novedad: NovedadMensual): string {
  if (!novedad.fechaEvento) return SIN_DATO;
  const hasta = fechaHastaDesdeCantidad(novedad.fechaEvento, novedad.cantidad);
  const desde = formatearFecha(novedad.fechaEvento);
  return hasta && hasta !== novedad.fechaEvento ? `${desde} al ${formatearFecha(hasta)}` : desde;
}

function efectoAusencia(novedad: NovedadMensual): string {
  if (requiereFolioLicencia(novedad.codigoMotivoAusencia)) return 'Según la licencia';
  return novedad.tipoMovimiento === 'descuento' ? 'Descuenta los días' : 'No cambia el sueldo';
}

export function montoConSigno(monto: number, descuenta: boolean): string {
  return `${descuenta ? '−' : '+'}${formatearClp(monto)}`;
}

/** Monto en pesos de lo que se repite; `null` cuando falta el valor del período o el sueldo. */
export function montoAsignacion(
  asignacion: Pick<
    HaberDescuentoAsignacionListado,
    'tipoValor' | 'monto' | 'porcentaje' | 'valorMoneda'
  >,
  empleado: Pick<EmpleadoListado, 'sueldoBase' | 'monedaContrato'> | undefined,
  valores: ValoresPeriodoMovimientos,
): number | null {
  const tipo = normalizarTipoValorHd(asignacion.tipoValor);
  if (tipo === 'FIJO') return asignacion.monto;
  if (tipo === 'PORCENTAJE') {
    const tasa = normalizarTasaNomina(asignacion.porcentaje);
    const enPesos = !empleado?.monedaContrato || empleado.monedaContrato === 'CLP';
    if (tasa == null || !empleado || !enPesos || !(empleado.sueldoBase > 0)) return null;
    return Math.round(empleado.sueldoBase * tasa);
  }
  const valor = tipo === 'UF' ? valores.uf : valores.utm;
  if (valor == null || asignacion.valorMoneda == null) return null;
  return Math.round(asignacion.valorMoneda * valor);
}

/** Cómo se pactó: «2,5 UF», «10 % del sueldo base». */
export function valorPactado(
  asignacion: Pick<
    HaberDescuentoAsignacionListado,
    'tipoValor' | 'monto' | 'porcentaje' | 'valorMoneda'
  >,
): string {
  const tipo = normalizarTipoValorHd(asignacion.tipoValor);
  const numero = (valor: number) => valor.toLocaleString('es-CL', { maximumFractionDigits: 4 });
  if (tipo === 'FIJO') return asignacion.monto == null ? SIN_DATO : formatearClp(asignacion.monto);
  if (tipo === 'PORCENTAJE') {
    const tasa = normalizarTasaNomina(asignacion.porcentaje);
    return tasa == null ? SIN_DATO : `${numero(tasa * 100)} % del sueldo base`;
  }
  return asignacion.valorMoneda == null ? SIN_DATO : `${numero(asignacion.valorMoneda)} ${tipo}`;
}

/** «Cada mes, sin término», «Cuota 7 de 24», «Mes 2 de 6» o «Hasta el 31-03-2027». */
export function duracionAsignacion(
  asignacion: Pick<HaberDescuentoAsignacionListado, 'vigenciaInicio' | 'vigenciaFin'>,
  periodo: string,
  descuenta: boolean,
): string {
  const { vigenciaInicio, vigenciaFin } = asignacion;
  if (!vigenciaFin) return 'Cada mes, sin término';
  if (!vigenciaInicio) return `Hasta el ${formatearFecha(vigenciaFin)}`;
  const total = mesesEntre(vigenciaInicio.slice(0, 7), vigenciaFin.slice(0, 7)) + 1;
  const actual = mesesEntre(vigenciaInicio.slice(0, 7), periodo) + 1;
  const mesesCompletos =
    vigenciaInicio.slice(0, 10) === primerDiaSqlDesdeYm(vigenciaInicio.slice(0, 7)) &&
    vigenciaFin.slice(0, 10) === ultimoDiaSqlDesdeYm(vigenciaFin.slice(0, 7));
  if (!mesesCompletos || actual < 1 || actual > total) {
    return `Hasta el ${formatearFecha(vigenciaFin)}`;
  }
  return `${descuenta ? 'Cuota' : 'Mes'} ${actual} de ${total}`;
}

function mesesEntre(desde: string, hasta: string): number {
  const [a1, m1] = desde.split('-').map(Number);
  const [a2, m2] = hasta.split('-').map(Number);
  return (a2 - a1) * 12 + (m2 - m1);
}

/** Una fila por persona, con la suma de lo que tiene en el período. */
export function presentarTrabajadores(
  personas: readonly PersonaMovimientos[],
  movimientos: readonly MovimientoVista[],
): TrabajadorMovimientosFila[] {
  const porPersona = new Map<number, MovimientoVista[]>();
  for (const movimiento of movimientos) {
    if (movimiento.estado === 'anulado') continue;
    const lista = porPersona.get(movimiento.idPersona);
    if (lista) lista.push(movimiento);
    else porPersona.set(movimiento.idPersona, [movimiento]);
  }
  return personas
    .map((persona) => presentarTrabajador(persona, porPersona.get(persona.idPersona) ?? []))
    .sort((a, b) => a.ordenEstado - b.ordenEstado || a.nombre.localeCompare(b.nombre, 'es'));
}

function presentarTrabajador(
  persona: PersonaMovimientos,
  movimientos: readonly MovimientoVista[],
): TrabajadorMovimientosFila {
  const sumar = (descuenta: boolean) =>
    movimientos
      .filter((movimiento) => movimiento.descuenta === descuenta)
      .reduce((total, movimiento) => total + (movimiento.monto ?? 0), 0);
  const estado: EstadoTrabajadorMovimientos = movimientos.some((m) => m.estado === 'autorizar')
    ? 'autorizar'
    : persona.fichaIncompleta
      ? 'incompleta'
      : movimientos.length > 0
        ? 'listo'
        : 'sin';
  return {
    ...persona,
    movimientos: movimientos.map((movimiento) => movimiento.nombre).join(', '),
    diasAusencia: movimientos.reduce((total, movimiento) => total + (movimiento.dias ?? 0), 0),
    suma: sumar(false),
    descuenta: sumar(true),
    estado,
    estadoTexto: ETIQUETAS_ESTADO_TRABAJADOR[estado],
    ordenEstado: ORDEN_ESTADO[estado],
    busqueda: normalizarTexto(`${persona.nombre} ${persona.rut} ${soloDigitosRut(persona.rut)}`),
  };
}

/** Movimientos de una pestaña, sin los anulados y con lo pendiente primero. */
export function movimientosDeVista(
  movimientos: readonly MovimientoVista[],
  vista: Exclude<VistaMovimientos, 'trabajador'>,
): MovimientoVista[] {
  const tipo = vista === 'mes' ? 'mes' : vista === 'repiten' ? 'repite' : 'ausencia';
  return movimientos
    .filter((movimiento) => movimiento.tipo === tipo && movimiento.estado !== 'anulado')
    .sort(
      (a, b) =>
        Number(a.estado === 'listo') - Number(b.estado === 'listo') ||
        a.nombre.localeCompare(b.nombre, 'es') ||
        a.persona.localeCompare(b.persona, 'es'),
    );
}

/** «$250.000», y con signo menos cuando los descuentos superan a los haberes. */
export function totalConSigno(movimientos: readonly MovimientoVista[]): string {
  const total = movimientos.reduce(
    (suma, movimiento) => suma + (movimiento.monto ?? 0) * (movimiento.descuenta ? -1 : 1),
    0,
  );
  return total < 0 ? `−${formatearClp(-total)}` : formatearClp(total);
}

/** «Movimientos de diciembre». */
export function tituloMovimientosDelMes(periodo: string): string {
  return `Movimientos de ${mesCortoDesdeYm(periodo).toLowerCase()}`;
}
