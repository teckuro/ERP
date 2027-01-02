import { formatearClp } from '../../../shared/dominio/moneda';
import { cargasPagadas } from '../../remuneraciones-salidas/rules/cargas-familiares.rules';
import { esConceptoHorasExtra } from '../../haberes-descuentos/rules/concepto-horas-extra.rules';
import type {
  AfpParametro,
  IsapreParametro,
  ParametroGeneral,
  TablaImpuestoUnicoParametro,
  TramoCargaParametro,
} from '../../parametros-generales/models/parametro-general.model';
import type {
  EntradaMensualMotor,
  LineaLiquidacionCalculada,
  LiquidacionCalculada,
  MotorCalculoInput,
  MotorCalculoIssue,
  MotorCalculoPeriodoResultado,
  MotorCalculoSeveridad,
  MotorCalculoTrazabilidad,
  TrabajadorMotorCalculoSnapshot,
} from '../models/proceso-mensual.model';
import {
  DIAS_BASE_MES,
  calcularDiasAusenciaEntradas,
  calcularDiasLicenciaMedicaEntradas,
  calcularDiasPagablesBase30,
  calcularFraccionPagadaMes,
  clasificarEntradaMensualMotor,
  esLicenciaMedicaEntrada,
  esPermisoPagadoEntrada,
  normalizarMetodoDescuentoAusencias,
  type EntradaMotorClasificada,
} from './proceso-mensual-motor-entradas.rules';
import { descontarAnticipoNomina } from './proceso-mensual-motor-descuento-anticipo.rules';
import { resolverAfcTrabajador } from './proceso-mensual-afc.rules';
import { resolverSueldoMinimoTrabajador } from './proceso-mensual-sueldo-minimo.rules';
import { esLineaApv, rebajaTributariaApv, resolverApv } from './proceso-mensual-apv.rules';
import { resolverCotizacionExterior } from './proceso-mensual-cotizacion-exterior.rules';
import { horasInformadas, montoHorasExtra } from './proceso-mensual-horas-extra.rules';
import {
  ausenciasJustificadas,
  calcularSemanaCorrida,
  type ResultadoSemanaCorrida,
} from './proceso-mensual-semana-corrida.rules';
import {
  TRAZA_REBAJA_ZONA_EXTREMA,
  calcularRebajaZonaExtrema,
  sueldoGrado1A,
} from './proceso-mensual-zona-extrema.rules';
import { ORIGEN_APV, avisosTopeDescuentos } from './proceso-mensual-tope-descuentos.rules';
import {
  PERIODO_INICIO_SIS_CEV,
  puedeEximirseDeAfp,
  calcularRima,
  requiereReforma,
  resolverExclusionAportes,
  resolverReformaPeriodo,
  tasaExpectativaVida,
} from './proceso-mensual-aportes-reforma.rules';

/** Art. 84 inc. 3° DL 3.500: tope de salud que no paga impuesto, sobre el límite imponible. */
const TASA_SALUD_TRIBUTARIA = 0.07;

export function generarCalculoPreliminarPeriodo(
  input: MotorCalculoInput,
  generadoEn: string,
): MotorCalculoPeriodoResultado {
  const issuesPeriodo = validarEntradaPeriodo(input);
  const liquidaciones = input.trabajadores.map((trabajador) => calcularTrabajador({ input, trabajador }));
  const issues = [...issuesPeriodo, ...liquidaciones.flatMap((l) => l.issues)];
  const totalBloqueados = liquidaciones.filter((l) => l.estado === 'con_bloqueos').length;
  const totalConAdvertencias = liquidaciones.filter((l) => l.estado === 'con_advertencias').length;
  const totalTrabajadoresCalculados = liquidaciones.filter((l) => l.estado !== 'con_bloqueos').length;

  return {
    periodo: input.periodo,
    estado: issuesPeriodo.some((i) => i.severidad === 'BLOQUEO') || totalBloqueados > 0
      ? 'con_bloqueos'
      : 'calculado_preliminar',
    generadoEn,
    resumen: {
      totalTrabajadoresCalculados,
      totalBloqueados,
      totalConAdvertencias,
      totalHaberes: sumar(liquidaciones.map((l) => l.totalHaberes)),
      totalDescuentos: sumar(liquidaciones.map((l) => l.totalDescuentos)),
      totalLiquidoPreliminar: sumar(liquidaciones.map((l) => l.liquidoAPago)),
    },
    liquidaciones,
    issues,
  };
}

export function calcularTrabajador(args: {
  input: MotorCalculoInput;
  trabajador: TrabajadorMotorCalculoSnapshot;
}): LiquidacionCalculada {
  const { input, trabajador } = args;
  const issues: MotorCalculoIssue[] = [];
  const trazabilidad: MotorCalculoTrazabilidad[] = [];
  const haberesImponibles: LineaLiquidacionCalculada[] = [];
  const haberesNoImponibles: LineaLiquidacionCalculada[] = [];
  const descuentosLegales: LineaLiquidacionCalculada[] = [];
  const descuentosVoluntarios: LineaLiquidacionCalculada[] = [];

  if (!trabajador.aptoParaRemuneraciones || trabajador.estado !== 'activo') {
    pushIssue(issues, 'TRABAJADOR_NO_CALCULABLE', 'BLOQUEO', 'Trabajador no calculable segun pre-nomina.', 'pre_nomina', trabajador.idPersona, 'estado');
  }
  if (!trabajador.idContrato || !trabajador.tipoContrato) {
    pushIssue(issues, 'FALTA_CONTRATO', 'BLOQUEO', 'Falta contrato vigente o tipo de contrato.', 'empleados', trabajador.idPersona, 'contrato');
  }
  if (trabajador.sueldoBase == null || trabajador.sueldoBase <= 0) {
    pushIssue(issues, 'FALTA_SUELDO_BASE', 'BLOQUEO', 'Falta sueldo base del trabajador.', 'empleados', trabajador.idPersona, 'sueldoBase');
  }
  if (!input.parametrosPeriodo) {
    pushIssue(issues, 'FALTA_PARAMETROS_GENERALES', 'BLOQUEO', 'Falta fila de parametros_generales para el periodo.', 'parametros_generales', input.periodo, 'periodo');
  }

  const entradasTrabajador = input.entradasMensuales.filter((e) => e.idPersona === trabajador.idPersona);
  const diasAusencia = calcularDiasAusenciaEntradas(entradasTrabajador);
  const diasLicenciaMedica = calcularDiasLicenciaMedicaEntradas(entradasTrabajador);
  const parametrosDias = {
    anioMes: input.periodo,
    fechaIngreso: trabajador.fechaIngreso ?? null,
    fechaRetiro: trabajador.fechaRetiro ?? null,
    diasAusencia,
    diasLicencia: diasLicenciaMedica,
  };
  // Mirror de fn_calcular_dias_trabajados (ingreso/retiro/licencia) sobre base 30 chilena.
  const diasTrabajados = calcularDiasPagablesBase30(parametrosDias);
  // LRE-DT: la liquidación toma de esta traza los días trabajados (columna 1115 del LRE).
  pushTraza(trazabilidad, 'DIAS_TRABAJADOS', 'motor', 'resultado', 'diasTrabajados', `ausencias ${diasAusencia}, licencias ${diasLicenciaMedica}`, 'dias del mes o tramo (30 si trabajo el mes completo) - licencias - ausencias', diasTrabajados, input.parametrosPeriodo?.periodo ?? null, null);
  // CONC-02: el prorrateo de montos sigue el método de ausencias de la empresa (base 30 o días del mes).
  const metodoAusencias = normalizarMetodoDescuentoAusencias(input.metodoDescuentoAusencias);
  const fraccion = calcularFraccionPagadaMes(parametrosDias, metodoAusencias);
  const prorrateaSueldo = fraccion.dias < fraccion.divisor;
  const prorratear = (monto: number): number =>
    redondear(prorrateaSueldo ? (monto * fraccion.dias) / fraccion.divisor : monto);

  const sueldoBase = trabajador.sueldoBase ?? 0;
  const sueldoBaseProrrateado = prorratear(sueldoBase);
  if (sueldoBase > 0) {
    haberesImponibles.push({ codigo: 'SUELDO_BASE', descripcion: 'Sueldo base', monto: sueldoBaseProrrateado, origen: 'contrato', imponible: true, tributable: true });
    pushTraza(trazabilidad, 'SUELDO_BASE', 'empleados', 'contrato', 'sueldoBase', sueldoBase, 'sueldoBase', sueldoBaseProrrateado);
    if (prorrateaSueldo) {
      pushIssue(issues, 'SUELDO_PRORRATEADO_AUSENCIA', 'INFO', `Sueldo base prorrateado a ${fraccion.dias}/${fraccion.divisor} dia(s) trabajado(s) del periodo.`, 'empleados', trabajador.idPersona, 'sueldoBase');
      pushTraza(trazabilidad, 'SUELDO_BASE_PRORRATEADO', 'motor', 'resultado', 'sueldoBase/diasTrabajados', `${sueldoBase} * ${fraccion.dias} / ${fraccion.divisor}`, metodoAusencias === 'DIAS_MES' ? 'sueldoBase * diasTrabajados / diasDelMes' : 'sueldoBase * diasTrabajados / diasBaseMes', sueldoBaseProrrateado, input.parametrosPeriodo?.periodo ?? null, null);
    }
  }

  const recurrentesTrabajador = input.recurrentes.filter(
    (r) => r.asignacion.idPersona === trabajador.idPersona && r.intersectaPeriodo && r.asignacion.estado,
  );
  // L3: sueldo del mes completo sobre el que se paga la hora extra (los días no trabajados no lo bajan).
  let sueldoHoraExtra = sueldoBase;
  // Art. 45 del Código del Trabajo: solo los haberes que la empresa marcó como variables.
  let baseSemanaCorrida = 0;
  for (const r of recurrentesTrabajador) {
    const a = r.asignacion;
    const tipo = normalizar(a.tipoConcepto);
    const naturaleza = normalizar(a.naturalezaConcepto);
    if (!tipo || (tipo === 'HABER' && !naturaleza)) {
      pushIssue(issues, 'CONCEPTO_SIN_CLASIFICACION', 'BLOQUEO', 'Concepto recurrente sin tipo o naturaleza para motor.', 'concepto', a.idConcepto, 'tipo/naturaleza');
      continue;
    }
    const montoValor = resolverMontoAsignacion(a, sueldoBase, input.parametrosPeriodo);
    if (montoValor.falta) {
      pushIssue(issues, 'FALTA_VALOR_MONEDA', 'BLOQUEO', `Falta el valor de la ${montoValor.falta} del período para convertir ${a.nombreConcepto}.`, 'parametros_generales', input.periodo, montoValor.falta.toLowerCase());
      continue;
    }
    let monto = montoValor.monto;
    if (montoValor.moneda) {
      pushTraza(trazabilidad, 'RECURRENTE_CONVERTIDO_MONEDA', 'parametros', 'parametros_generales', montoValor.moneda.toLowerCase(), montoValor.valorMoneda ?? null, `cantidad * ${montoValor.moneda}`, monto, input.parametrosPeriodo?.periodo ?? null, null);
    }
    if (tipo === 'HABER' && a.afectoHorasExtra === true) sueldoHoraExtra += monto;
    if (a.proporcionalDias === true && prorrateaSueldo) {
      const proporcional = prorratear(monto);
      pushTraza(trazabilidad, 'RECURRENTE_PRORRATEADO_DIAS', 'motor', 'concepto', a.codigoConcepto, `${monto} * ${fraccion.dias} / ${fraccion.divisor}`, 'monto * diasTrabajados / divisor', proporcional, a.vigenciaInicio, a.vigenciaFin);
      monto = proporcional;
    }
    if (tipo === 'HABER') {
      const linea = {
        codigo: a.codigoConcepto,
        descripcion: a.nombreConcepto,
        monto,
        origen: 'haber_recurrente',
        imponible: a.imponible,
        tributable: a.tributable,
        codigoLre: a.codigoLre,
        idConcepto: a.idConcepto,
      };
      if (a.imponible || naturaleza === 'IMPONIBLE') {
        haberesImponibles.push(linea);
        if (a.afectoSemanaCorrida === true) baseSemanaCorrida += monto;
        pushTraza(trazabilidad, 'HABER_IMPONIBLE_SUMADO', 'haber_recurrente', 'concepto', 'imponible', a.imponible ? 'true' : naturaleza, 'suma haber imponible', monto, a.vigenciaInicio, a.vigenciaFin);
      } else if (naturaleza === 'NO_IMPONIBLE') {
        haberesNoImponibles.push(linea);
        pushTraza(trazabilidad, 'HABER_NO_IMPONIBLE_SUMADO', 'haber_recurrente', 'concepto', 'naturaleza', naturaleza, 'suma haber no imponible', monto, a.vigenciaInicio, a.vigenciaFin);
      } else {
        pushIssue(issues, 'CONCEPTO_SIN_CLASIFICACION', 'BLOQUEO', 'Haber recurrente sin clasificacion imponible/no imponible.', 'concepto', a.idConcepto, 'naturaleza');
      }
    } else if (tipo === 'DESCUENTO') {
      descuentosVoluntarios.push({
        codigo: a.codigoConcepto,
        descripcion: a.nombreConcepto,
        monto,
        origen: 'descuento_recurrente',
        codigoLre: a.codigoLre,
        idConcepto: a.idConcepto,
      });
    }
  }

  validarImmJornada(input.periodo, input.parametrosPeriodo, trabajador, issues, trazabilidad);

  for (const entrada of entradasTrabajador) {
    const clasificada = clasificarEntradaMensualMotor(entrada);
    const periodoEntrada = entrada.periodo ?? input.periodo;
    if (clasificada.clase === 'AUSENCIA') {
      pushTraza(trazabilidad, 'ENTRADA_AUSENCIA_DIAS', 'entrada_mensual', 'novedad', 'cantidad', entrada.cantidad ?? 0, 'dias de ausencia', entrada.cantidad ?? 0, periodoEntrada, null);
      // Sin días no hay qué descontar: se avisa para que no se pague el mes completo sin saberlo.
      if (!((entrada.cantidad ?? 0) > 0)) {
        pushIssue(issues, 'AUSENCIA_SIN_DIAS', 'ADVERTENCIA', 'Ausencia sin días: no se descontó del sueldo.', 'entrada_mensual', entrada.idEntrada, 'cantidad');
      }
      continue;
    }
    // Sus días ya se descontaron arriba (DIAS_TRABAJADOS): no es una entrada sin soporte.
    if (esLicenciaMedicaEntrada(entrada) || esPermisoPagadoEntrada(entrada)) continue;
    if (clasificada.clase === 'NO_SOPORTADO') {
      pushIssue(issues, 'ENTRADA_NO_SOPORTADA', 'INFO', `Entrada mensual ${clasificada.descripcion} aun no soportada por el motor. No altera montos.`, 'entrada_mensual', entrada.idEntrada, 'tipoEntrada');
      continue;
    }
    let monto = entrada.monto;
    const horasExtra = horasExtraSinMonto(entrada, clasificada);
    if (horasExtra != null) {
      const horasSemanales = trabajador.horasSemanales ?? 0;
      if (horasSemanales <= 0) {
        pushIssue(issues, 'HORAS_EXTRA_SIN_JORNADA', 'BLOQUEO', 'Falta la jornada semanal para calcular las horas extra.', 'empleados', trabajador.idPersona, 'horasSemanales');
        continue;
      }
      if (sueldoBase <= 0) continue; // Ya quedó el bloqueo FALTA_SUELDO_BASE.
      monto = montoHorasExtra(sueldoHoraExtra, horasSemanales, horasExtra);
      pushTraza(trazabilidad, 'HORAS_EXTRA_CALCULADAS', 'entrada_mensual', 'novedad', 'cantidad', `${horasExtra} h, sueldo ${sueldoHoraExtra}, jornada ${horasSemanales} h`, 'sueldo / 30 * 28 / (horasSemanales * 4) * 1,5 * horas', redondear(monto), periodoEntrada, null);
    }
    if (monto == null || !Number.isFinite(monto) || monto <= 0) {
      pushIssue(issues, 'ENTRADA_SIN_MONTO', 'ADVERTENCIA', `Entrada mensual ${clasificada.descripcion} sin monto valido. No se calcula.`, 'entrada_mensual', entrada.idEntrada, 'monto');
      continue;
    }
    const montoRed = redondear(monto);
    switch (clasificada.clase) {
      case 'HABER_IMPONIBLE':
        haberesImponibles.push({ codigo: clasificada.codigo, descripcion: clasificada.descripcion, monto: montoRed, origen: 'entrada_mensual', codigoLre: clasificada.codigoLre ?? null, imponible: true, tributable: clasificada.tributable });
        if (entrada.metadata?.['afectoSemanaCorrida'] === true) baseSemanaCorrida += montoRed;
        pushTraza(trazabilidad, 'ENTRADA_HABER_IMPONIBLE', 'entrada_mensual', 'novedad', clasificada.codigo, montoRed, 'suma haber imponible', montoRed, periodoEntrada, null);
        break;
      case 'HABER_NO_IMPONIBLE':
        haberesNoImponibles.push({ codigo: clasificada.codigo, descripcion: clasificada.descripcion, monto: montoRed, origen: 'entrada_mensual', codigoLre: clasificada.codigoLre ?? null, imponible: false, tributable: clasificada.tributable });
        pushTraza(trazabilidad, 'ENTRADA_HABER_NO_IMPONIBLE', 'entrada_mensual', 'novedad', clasificada.codigo, montoRed, 'suma haber no imponible', montoRed, periodoEntrada, null);
        break;
      case 'DESCUENTO_LEGAL':
        descuentosLegales.push({ codigo: clasificada.codigo, descripcion: clasificada.descripcion, monto: montoRed, origen: 'entrada_mensual', codigoLre: clasificada.codigoLre ?? null });
        pushTraza(trazabilidad, 'ENTRADA_DESCUENTO_LEGAL', 'entrada_mensual', 'novedad', clasificada.codigo, montoRed, 'descuento legal informado', montoRed, periodoEntrada, null);
        break;
      case 'ANTICIPO':
        descuentosVoluntarios.push({ codigo: 'ANTICIPO', descripcion: clasificada.descripcion, monto: montoRed, origen: 'entrada_mensual' });
        pushIssue(issues, 'ANTICIPO_DESCONTADO', 'INFO', `Anticipo descontado del liquido del periodo.`, 'entrada_mensual', entrada.idEntrada, 'monto');
        pushTraza(trazabilidad, 'ENTRADA_ANTICIPO', 'entrada_mensual', 'novedad', 'ANTICIPO', montoRed, 'descuento de anticipo del liquido', montoRed, periodoEntrada, null);
        break;
      case 'DESCUENTO_VOLUNTARIO':
      default:
        descuentosVoluntarios.push({ codigo: clasificada.codigo, descripcion: clasificada.descripcion, monto: montoRed, origen: 'entrada_mensual', codigoLre: clasificada.codigoLre ?? null });
        pushTraza(trazabilidad, 'ENTRADA_DESCUENTO_VOLUNTARIO', 'entrada_mensual', 'novedad', clasificada.codigo, montoRed, 'descuento voluntario informado', montoRed, periodoEntrada, null);
        break;
    }
  }

  // Antes de la gratificación: también es remuneración del mes.
  aplicarSemanaCorrida(input.periodo, trabajador, entradasTrabajador, baseSemanaCorrida, haberesImponibles, issues, trazabilidad);

  const gratificacionRecurrente = sumar(
    [...haberesImponibles, ...haberesNoImponibles]
      .filter((h) => esConceptoGratificacion(h.codigo, h.descripcion))
      .map((h) => h.monto),
  );
  const gratificacionAutomatica = gratificacionRecurrente > 0
    ? 0
    : calcularGratificacionArticulo50(input.parametrosPeriodo, trabajador, haberesImponibles, input.periodo, issues, trazabilidad);
  if (gratificacionAutomatica > 0) {
    haberesImponibles.push({
      codigo: 'GRATIFICACION_ART_50',
      descripcion: 'Gratificacion legal art. 50',
      monto: gratificacionAutomatica,
      origen: 'motor_gratificacion_art_50',
      imponible: true,
      tributable: true,
    });
    pushTraza(trazabilidad, 'HABER_IMPONIBLE_SUMADO', 'motor', 'concepto', 'GRATIFICACION_ART_50', gratificacionAutomatica, 'gratificacion_art_50', gratificacionAutomatica);
  }
  const gratificacionLegal = redondear(gratificacionRecurrente + gratificacionAutomatica);

  const asignacionFamiliar = calcularAsignacionFamiliar(input.catalogos.tramosCarga, trabajador, issues, trazabilidad);
  if (asignacionFamiliar > 0) {
    haberesNoImponibles.push({
      codigo: 'ASIGNACION_FAMILIAR',
      descripcion: 'Asignacion familiar',
      monto: asignacionFamiliar,
      origen: 'tramo_carga',
      imponible: false,
      tributable: false,
    });
    pushTraza(trazabilidad, 'HABER_NO_IMPONIBLE_SUMADO', 'parametros', 'tramo_carga', 'valor', asignacionFamiliar, 'cargasFamiliares * valor tramo', asignacionFamiliar);
  }

  const baseImponibleSinTope = sumar(haberesImponibles.map((h) => h.monto));
  const topePrevisional = resolverTopePesos(input.parametrosPeriodo, 'afp');
  if (topePrevisional == null) {
    pushIssue(issues, 'TOPE_IMPONIBLE_NO_DISPONIBLE', 'ADVERTENCIA', 'No hay tope previsional claro en parametros_generales. No se hardcodea limite.', 'parametros_generales', input.periodo, 'topeAfp/topeAfpUf');
  }
  const baseImponiblePrevisional = topePrevisional == null
    ? baseImponibleSinTope
    : redondear(Math.min(baseImponibleSinTope, topePrevisional.valor));
  if (topePrevisional != null && baseImponiblePrevisional < baseImponibleSinTope) {
    pushIssue(issues, 'TOPE_IMPONIBLE_APLICADO', 'INFO', 'Base imponible previsional limitada por tope disponible en parametros_generales.', 'parametros_generales', input.periodo, topePrevisional.campo);
    pushTraza(trazabilidad, 'TOPE_IMPONIBLE_APLICADO', 'parametros', 'parametros_generales', topePrevisional.campo, topePrevisional.valor, 'min(baseImponibleSinTope, tope)', baseImponiblePrevisional, input.parametrosPeriodo?.periodo ?? null, null);
  }
  pushTraza(trazabilidad, 'BASE_IMPONIBLE_PREVISIONAL', 'motor', 'resultado', 'haberesImponibles', baseImponibleSinTope, 'min(sum(haberesImponibles), topePrevisionalDisponible)', baseImponiblePrevisional);

  // Ley 18.156: el técnico extranjero exento no cotiza pensión ni salud en Chile, desde que la empresa lo
  // comunica por escrito a la AFP. El seguro de cesantía, el de accidentes y SANNA siguen (DT, ord. 659 de 2025).
  const tecnicoExento = trabajador.tecnicoExtranjeroExento === true && condicionVigente(trabajador, input.periodo);
  if (tecnicoExento) {
    if (trabajador.exencionPensionConRespaldo !== true || !trabajador.exencionPensionDesde) {
      pushIssue(issues, 'TECNICO_EXTRANJERO_SIN_RESPALDO', 'BLOQUEO', 'Su ficha dice técnico extranjero exento, pero falta marcar el respaldo o la fecha en que se comunicó a la AFP.', 'empleados', trabajador.idPersona, 'respaldoRegistrado');
    } else if (empiezaAMitadDeMes(trabajador, input.periodo)) {
      pushIssue(issues, 'TECNICO_EXTRANJERO_MES_PARCIAL', 'ADVERTENCIA', 'La exención de técnico extranjero empezó este mes, después de su ingreso. No se descontó AFP ni salud en todo el mes: revise los días anteriores.', 'empleados', trabajador.idPersona, 'vigenciaInicio');
    }
    pushTraza(trazabilidad, 'TECNICO_EXTRANJERO_EXENTO', 'empleados', 'condicion_trabajador', 'tecnicoExtranjeroExento', 'true', 'sin AFP, SIS, aportes de la reforma ni salud (Ley 18.156)', 0);
  }

  const afp = resolverAfp(input.catalogos.afp, trabajador.idAfp);
  const exencionVigente = !tecnicoExento && trabajador.exentoCotizacionPension === true && condicionVigente(trabajador, input.periodo);
  const cumpleExencion = puedeEximirseDeAfp({
    periodo: input.periodo,
    fechaNacimiento: trabajador.fechaNacimiento ?? null,
    sexo: trabajador.sexo ?? null,
    pensionado: trabajador.pensionado ?? null,
  });
  const exentoAfp = exencionVigente && trabajador.exencionPensionConRespaldo === true && cumpleExencion;
  const tasaAfp = exentoAfp || tecnicoExento ? null : tasaAfpTrabajador(afp);
  if (exencionVigente && !exentoAfp) {
    const mensaje = cumpleExencion
      ? 'Su ficha dice que está exento de cotizar pensión, pero falta marcar el respaldo de la solicitud escrita. Se descontó AFP igual.'
      : 'Su ficha dice que está exento de cotizar pensión, pero no figura como pensionado ni cumple la edad. Se descontó AFP igual.';
    pushIssue(issues, 'EXENCION_AFP_NO_APLICADA', 'ADVERTENCIA', mensaje, 'empleados', trabajador.idPersona, 'exentoCotizacionPension');
  }
  const exclusion = resolverExclusionAportes({
    periodo: input.periodo,
    fechaNacimiento: trabajador.fechaNacimiento ?? null,
    pensionado: trabajador.pensionado ?? null,
    pensionadoInvalidezParcial: trabajador.pensionadoInvalidezParcial ?? null,
    exentoAfp,
    tecnicoExtranjeroExento: tecnicoExento,
  });
  if (exentoAfp) {
    pushTraza(trazabilidad, 'AFP_EXENTO', 'empleados', 'condicion_trabajador', 'exentoCotizacionPension', 'true', 'sin cotizacion AFP (art. 69 DL 3.500)', 0);
  } else if (!tecnicoExento && (!trabajador.idAfp || !afp)) {
    pushIssue(issues, 'FALTA_AFP_VIGENTE', 'BLOQUEO', 'Falta AFP vigente del trabajador para el periodo.', 'afp_vigencia', trabajador.idPersona, 'idAfp');
  } else if (!tecnicoExento && tasaAfp == null) {
    pushIssue(issues, 'FALTA_AFP_TASA', 'BLOQUEO', 'Falta tasa obligatoria o comisión AFP vigente.', 'afp_vigencia', afp?.idAfp ?? null, 'tasa_obligatoria/comision');
  }
  const cotizacionAfp = tasaAfp == null ? 0 : redondear(baseImponiblePrevisional * tasaAfp);
  if (tasaAfp != null) {
    descuentosLegales.push({ codigo: 'AFP', descripcion: 'Cotizacion AFP trabajador', monto: cotizacionAfp, origen: 'afp_vigencia' });
    pushTraza(trazabilidad, 'AFP_TASA_APLICADA', 'parametros', 'afp_vigencia', 'tasa_obligatoria+comision', tasaAfp, 'baseImponiblePrevisional * tasa', cotizacionAfp, afp?.vigenciaInicio, afp?.vigenciaFin);
  }

  // Ley 19.404 (art. 17 bis del DL 3.500): misma base que la AFP, a cargo de ambos.
  let cotizacionTrabajoPesado = 0;
  let cotizacionTrabajoPesadoEmpleador = 0;
  // SP, oficio 1.476 de 2016: financia adelantar la pensión, así que ya pensionado por vejez o invalidez
  // total no se cobra a ninguno de los dos. La exención del art. 69 por sí sola no la quita.
  const pensionadoSinPesado = trabajador.pensionado === true && trabajador.pensionadoInvalidezParcial !== true;
  if (trabajador.tipoTrabajoPesado && tecnicoExento) {
    pushIssue(issues, 'TRABAJO_PESADO_TECNICO_EXTRANJERO', 'ADVERTENCIA', 'Es técnico extranjero exento: no se cobró trabajo pesado, porque no tiene cuenta en una AFP.', 'empleados', trabajador.idPersona, 'tipoTrabajoPesado');
  } else if (trabajador.tipoTrabajoPesado && pensionadoSinPesado) {
    pushTraza(trazabilidad, 'TRABAJO_PESADO_NO_APLICA', 'empleados', 'condicion_trabajador', 'pensionado', 'true', 'sin trabajo pesado (SP, oficio 1.476 de 2016)', 0);
    const cumplioEdadLegal = puedeEximirseDeAfp({
      periodo: input.periodo,
      fechaNacimiento: trabajador.fechaNacimiento ?? null,
      sexo: trabajador.sexo ?? null,
      pensionado: false,
    });
    if (!cumplioEdadLegal) {
      pushIssue(issues, 'TRABAJO_PESADO_PENSIONADO', 'ADVERTENCIA', 'Es pensionado: no se cobró trabajo pesado. Si su pensión es de Capredena o Dipreca y aún no cumple la edad legal, sí corresponde: revíselo antes de pagar.', 'empleados', trabajador.idPersona, 'pensionado');
    }
  } else if (trabajador.tipoTrabajoPesado) {
    const codigo = trabajador.tipoTrabajoPesado;
    const pesado = input.catalogos.trabajosPesados?.find((t) => normalizar(t.codigo) === codigo);
    if (!pesado) {
      pushIssue(issues, 'FALTA_TRABAJO_PESADO', 'BLOQUEO', 'Falta la tasa de cotización por trabajo pesado del período.', 'trabajo_pesado_parametro', input.periodo, 'tasa_trabajador');
    } else {
      const tasaTrabajador = porcentajeAFraccion(pesado.tasaTrabajador) ?? 0;
      const tasaEmpleador = porcentajeAFraccion(pesado.tasaEmpleador) ?? 0;
      cotizacionTrabajoPesado = redondear(baseImponiblePrevisional * tasaTrabajador);
      cotizacionTrabajoPesadoEmpleador = redondear(baseImponiblePrevisional * tasaEmpleador);
      if (cotizacionTrabajoPesado > 0) {
        descuentosLegales.push({ codigo: 'TRABAJO_PESADO', descripcion: 'Trabajo pesado', monto: cotizacionTrabajoPesado, origen: 'trabajo_pesado_parametro' });
      }
      pushTraza(trazabilidad, 'TRABAJO_PESADO_TRABAJADOR_APLICADO', 'parametros', 'trabajo_pesado_parametro', 'tasa_trabajador', tasaTrabajador, 'baseImponiblePrevisional * tasaTrabajador', cotizacionTrabajoPesado, pesado.vigenciaInicio, pesado.vigenciaFin);
      pushTraza(trazabilidad, 'TRABAJO_PESADO_EMPLEADOR_APLICADO', 'parametros', 'trabajo_pesado_parametro', 'tasa_empleador', tasaEmpleador, 'baseImponiblePrevisional * tasaEmpleador', cotizacionTrabajoPesadoEmpleador, pesado.vigenciaInicio, pesado.vigenciaFin, 'Cargo empleador separado de descuentos trabajador');
    }
  }

  // SIS y aportes de la reforma (Ley 21.735): cargo empleador, no afectan el líquido.
  const reforma = exclusion.reforma
    ? null
    : resolverReformaPeriodo(input.catalogos.reformaPrevisional ?? [], input.periodo);
  if (!exclusion.reforma && !reforma && requiereReforma(input.periodo)) {
    pushIssue(issues, 'REFORMA_PREVISIONAL_NO_DISPONIBLE', 'ADVERTENCIA', 'Falta el parámetro de la reforma previsional del período. No se calculan los aportes del empleador.', 'reforma_previsional_parametro', input.periodo, 'vigencia');
  }
  if (exclusion.motivo) {
    pushTraza(trazabilidad, 'APORTES_EMPLEADOR_EXCLUSION', 'motor', 'empleados', exclusion.motivo === 'EDAD_65' ? 'fecha_nacimiento' : 'condicion_trabajador', exclusion.motivo, exclusion.reforma ? 'sin SIS ni aportes de la reforma' : 'sin SIS, con aportes de la reforma', 0);
  }

  const tasaSis = normalizarTasa(input.parametrosPeriodo?.sis ?? afp?.sis ?? null);
  // Desde 2026-08 la expectativa de vida depende del SIS, aunque el trabajador no lo pague.
  const necesitaSis = !exclusion.sis || (reforma != null && input.periodo >= PERIODO_INICIO_SIS_CEV);
  if (tasaSis == null && necesitaSis) {
    pushIssue(issues, 'FALTA_SIS', 'BLOQUEO', 'Falta SIS confirmado en parametros_generales.sis o afp_vigencia.sis.', 'parametros_generales', input.periodo, 'sis');
  }

  // Con licencia médica, SIS y expectativa de vida suman la RIMA; el resto va sobre la renta del mes.
  let rima = 0;
  if (input.periodo >= PERIODO_INICIO_SIS_CEV && diasLicenciaMedica > 0 && (!exclusion.sis || reforma)) {
    const rentaAnterior = input.rentasImponiblesMesAnterior?.get(trabajador.idPersona) ?? 0;
    if (rentaAnterior > 0) {
      rima = calcularRima({
        rentaMesAnterior: rentaAnterior,
        diasLicencia: diasLicenciaMedica,
        baseImponible: baseImponiblePrevisional,
        tope: topePrevisional?.valor ?? null,
      });
      pushTraza(trazabilidad, 'RIMA_LICENCIA_APLICADA', 'motor', 'nomina_liquidacion_trabajador', 'base_imponible', `${rentaAnterior} / 30 * ${diasLicenciaMedica}`, 'min(renta mes anterior / 30 * min(dias licencia, 30), tope - baseImponiblePrevisional)', rima);
    } else {
      pushIssue(issues, 'RIMA_NO_DISPONIBLE', 'ADVERTENCIA', 'Sin renta imponible del mes anterior a la licencia: SIS y expectativa de vida quedan sin los dias de licencia.', 'nomina_liquidacion_trabajador', trabajador.idPersona, 'base_imponible');
    }
  }
  const baseSisCev = redondear(baseImponiblePrevisional + rima);

  const cotizacionSis = tasaSis == null || exclusion.sis ? 0 : redondear(baseSisCev * tasaSis);
  if (tasaSis != null && !exclusion.sis) {
    pushTraza(trazabilidad, 'SIS_PARAMETRO_APLICADO', 'parametros', input.parametrosPeriodo?.sis != null ? 'parametros_generales' : 'afp_vigencia', 'sis', tasaSis, rima > 0 ? '(baseImponiblePrevisional + RIMA) * sis' : 'baseImponiblePrevisional * sis', cotizacionSis, input.parametrosPeriodo?.periodo ?? afp?.vigenciaInicio, afp?.vigenciaFin);
  }

  let cotizacionRentabilidadProtegida = 0;
  let cotizacionExpectativaVida = 0;
  let cotizacionCuentaIndividualEmpleador = 0;
  if (reforma) {
    const aplicar = (codigo: string, campo: string, base: number, tasa: number, formula: string): number => {
      const monto = redondear(base * tasa);
      pushTraza(trazabilidad, codigo, 'parametros', 'reforma_previsional_parametro', campo, tasa, formula, monto, reforma.vigenciaInicio, reforma.vigenciaFin);
      return monto;
    };
    const tasaCrp = porcentajeAFraccion(reforma.cotizacionRentabilidadProtegida) ?? 0;
    const tasaCuenta = porcentajeAFraccion(reforma.cuentaCapitalizacionIndividual) ?? 0;
    cotizacionRentabilidadProtegida = aplicar('RENTABILIDAD_PROTEGIDA_APLICADA', 'cotizacion_rentabilidad_protegida', baseImponiblePrevisional, tasaCrp, 'baseImponiblePrevisional * tasa');
    cotizacionCuentaIndividualEmpleador = aplicar('CUENTA_INDIVIDUAL_EMPLEADOR_APLICADA', 'cuenta_capitalizacion_individual', baseImponiblePrevisional, tasaCuenta, 'baseImponiblePrevisional * tasa');
    // Sin SIS no se puede separar la expectativa de vida: ya quedó el bloqueo FALTA_SIS.
    if (tasaSis != null || input.periodo < PERIODO_INICIO_SIS_CEV) {
      let tasaCev = tasaExpectativaVida(reforma.seguroSocialSisCev, tasaSis ?? 0, input.periodo);
      if (tasaCev < 0) {
        pushIssue(issues, 'SIS_SUPERA_SEGURO_SOCIAL', 'ADVERTENCIA', 'La tasa SIS supera el seguro social de la reforma. La expectativa de vida queda en cero.', 'reforma_previsional_parametro', input.periodo, 'seguro_social_sis_cev');
        tasaCev = 0;
      }
      cotizacionExpectativaVida = aplicar('EXPECTATIVA_VIDA_APLICADA', 'seguro_social_sis_cev', baseSisCev, tasaCev, input.periodo >= PERIODO_INICIO_SIS_CEV ? '(baseImponiblePrevisional + RIMA) * (seguroSocialSisCev - sis)' : 'baseImponiblePrevisional * seguroSocialSisCev');
    }
  }

  const salud = resolverSalud(input.catalogos.saludInstituciones, input.catalogos.isapres, trabajador.idSalud);
  const saludCalc = tecnicoExento
    ? SIN_SALUD
    : calcularSalud(baseImponiblePrevisional, salud, trabajador, input.parametrosPeriodo, issues, trazabilidad);
  if (saludCalc.monto > 0) {
    descuentosLegales.push({ codigo: 'SALUD', descripcion: saludCalc.descripcion, monto: saludCalc.monto, origen: saludCalc.origen });
    pushTraza(trazabilidad, 'SALUD_PARAMETRO_APLICADO', 'parametros', saludCalc.origenTabla, saludCalc.campo, saludCalc.valorEntrada, saludCalc.formula, saludCalc.monto, salud?.vigenciaInicio, salud?.vigenciaFin);
  }

  // Ley 19.728: tipo de contrato, menores de 18, pensionados y 11 años o más.
  const afcResuelta = resolverAfcTrabajador({
    catalogo: input.catalogos.afcParametros,
    periodo: input.periodo,
    tipoContrato: trabajador.tipoContrato,
    fechaIngreso: trabajador.fechaIngreso ?? null,
    fechaNacimiento: trabajador.fechaNacimiento ?? null,
    pensionado: trabajador.pensionado ?? null,
    pensionadoInvalidezParcial: trabajador.pensionadoInvalidezParcial ?? null,
    tasaEmpleadorOnceAniosMas: input.parametrosPeriodo?.afcEmpleadorIndefinidoOnceAnosMas ?? null,
  });
  const afc = afcResuelta.estado === 'falta_parametro' ? null : afcResuelta.parametro;
  if (!trabajador.tipoContrato || afcResuelta.estado === 'falta_parametro') {
    pushIssue(issues, 'FALTA_AFC', 'BLOQUEO', 'Falta tipo de contrato o tasa AFC aplicable.', 'afc_parametro', trabajador.idPersona, 'codigo_tipo_contrato');
  }
  if (afcResuelta.estado === 'no_aplica') {
    pushTraza(trazabilidad, 'AFC_NO_APLICA', 'parametros', afcResuelta.motivo === 'CONTRATO_SIN_SEGURO' ? 'afc_parametro' : 'empleados', afcResuelta.motivo === 'CONTRATO_SIN_SEGURO' ? 'aplica_seguro' : afcResuelta.motivo === 'MENOR_18' ? 'fecha_nacimiento' : 'condicion_trabajador', afcResuelta.motivo, 'Ley 19.728 art. 2: sin seguro de cesantia', 0, afc?.vigenciaInicio ?? null, afc?.vigenciaFin ?? null);
  }
  if (afcResuelta.estado === 'aplica' && afcResuelta.onceAniosOMas) {
    pushTraza(trazabilidad, 'AFC_ONCE_ANIOS_O_MAS', 'parametros', 'parametros_legales', 'AFC_EMPLEADOR_INDEFINIDO_11_ANOS_MAS', afcResuelta.tasaEmpleador, 'Ley 19.728 art. 5: 11 anios o mas, trabajador sin cotizacion', 0, afc?.vigenciaInicio ?? null, afc?.vigenciaFin ?? null);
  }
  const tasaAfc = afcResuelta.estado === 'aplica' ? normalizarTasa(afcResuelta.tasaTrabajador) : null;
  const topeAfc = resolverTopePesos(input.parametrosPeriodo, 'cesantia');
  const baseAfc = topeAfc == null ? baseImponiblePrevisional : redondear(Math.min(baseImponibleSinTope, topeAfc.valor));
  const cotizacionAfc = tasaAfc == null ? 0 : redondear(baseAfc * tasaAfc);
  if (cotizacionAfc > 0) {
    descuentosLegales.push({ codigo: 'AFC', descripcion: 'Seguro de cesantia trabajador', monto: cotizacionAfc, origen: 'afc_parametro' });
    pushTraza(trazabilidad, 'AFC_PARAMETRO_APLICADO', 'parametros', 'afc_parametro', 'tasa_trabajador', tasaAfc, 'baseAfc * tasaTrabajador', cotizacionAfc, afc?.vigenciaInicio, afc?.vigenciaFin);
  }
  // Aporte empleador al seguro de cesantía (Ley 19.728); no afecta el líquido. Con licencia médica la
  // empresa sigue aportando por esos días, sobre la renta del mes anterior (AFC). El 0,6 % del trabajador
  // por esos días lo paga quien paga el subsidio: su descuento va solo sobre la renta del mes.
  const tasaAfcEmpleador = afcResuelta.estado === 'aplica' ? normalizarTasa(afcResuelta.tasaEmpleador) : null;
  let licenciaAfc = 0;
  if (tasaAfcEmpleador != null && diasLicenciaMedica > 0) {
    const rentaConocida = input.rentasCesantiaMesAnterior?.get(trabajador.idPersona)
      ?? input.rentasImponiblesMesAnterior?.get(trabajador.idPersona)
      ?? 0;
    // Sin mes anterior manda la renta del contrato (SUSESO).
    const rentaAnterior = rentaConocida > 0 ? rentaConocida : rentaMensualContrato(input, trabajador);
    if (rentaConocida <= 0) {
      pushIssue(issues, 'AFC_LICENCIA_RENTA_CONTRATO', 'ADVERTENCIA', 'Sin renta imponible del mes anterior a la licencia: el seguro de cesantía de la empresa usa la renta del contrato por esos días.', 'nomina_liquidacion_trabajador', trabajador.idPersona, 'base_imponible');
    }
    if (rentaAnterior > 0) {
      licenciaAfc = calcularRima({
        rentaMesAnterior: rentaAnterior,
        diasLicencia: diasLicenciaMedica,
        baseImponible: baseAfc,
        tope: topeAfc?.valor ?? null,
      });
      pushTraza(trazabilidad, 'AFC_LICENCIA_APLICADA', 'motor', 'nomina_liquidacion_trabajador', 'base_imponible', `${rentaAnterior} / 30 * ${diasLicenciaMedica}`, 'min(renta mes anterior / 30 * min(dias licencia, 30), tope cesantia - baseAfc)', licenciaAfc);
    }
  }
  const cotizacionAfcEmpleador = tasaAfcEmpleador == null ? 0 : redondear((baseAfc + licenciaAfc) * tasaAfcEmpleador);
  if (cotizacionAfcEmpleador > 0) {
    pushTraza(trazabilidad, 'AFC_EMPLEADOR_PARAMETRO_APLICADO', 'parametros', 'afc_parametro', 'tasa_empleador', tasaAfcEmpleador, licenciaAfc > 0 ? '(baseAfc + renta de los dias de licencia) * tasaEmpleador' : 'baseAfc * tasaEmpleador', cotizacionAfcEmpleador, afc?.vigenciaInicio, afc?.vigenciaFin, 'Cargo empleador separado de descuentos trabajador');
  }

  // parametros_generales.sanna se guarda e ingresa en porcentaje (0.03 = 0,03 %, Ley 21.063).
  // No usa normalizarTasa: su heurística trata valores < 0,3 como fracción y lo aplicaba como 3 %.
  const tasaSanna = porcentajeAFraccion(input.parametrosPeriodo?.sanna ?? null);
  if (tasaSanna == null) {
    pushIssue(issues, 'SANNA_NO_DEFINIDO', 'ADVERTENCIA', 'SANNA no definido en parametros_generales.sanna. Queda pendiente sin afectar liquido trabajador.', 'parametros_generales', input.periodo, 'sanna');
  }
  const cotizacionSanna = tasaSanna == null ? 0 : redondear(baseImponiblePrevisional * tasaSanna);
  if (tasaSanna != null) {
    pushTraza(trazabilidad, 'SANNA_PARAMETRO_APLICADO', 'parametros', 'parametros_generales', 'sanna', tasaSanna, 'baseImponiblePrevisional * sanna', cotizacionSanna);
  }

  const ley = input.catalogos.ley16744Parametros.find((l) => l.vigente) ?? input.catalogos.ley16744Parametros[0] ?? null;
  let tasaLey = normalizarTasa(ley?.cotizacionBasicaEmpleador ?? null);
  if (!ley) {
    pushIssue(issues, 'LEY_16744_INCOMPLETA', 'ADVERTENCIA', 'No hay parámetros mutual para calcular cargo empleador.', 'ley_16744_parametros', input.periodo, 'cotizacion_basica_empleador');
    tasaLey = null;
  } else {
    const tasaAdicionalEmpresa = input.empresaLey16744
      ? normalizarTasa(input.empresaLey16744.tasaAdicionalDiferenciada)
      : null;
    if (tasaAdicionalEmpresa != null) {
      tasaLey = (tasaLey ?? 0) + tasaAdicionalEmpresa;
    }
  }
  const cotizacionLey16744 = tasaLey == null ? 0 : redondear(baseImponiblePrevisional * tasaLey);
  if (tasaLey != null) {
    pushTraza(trazabilidad, 'LEY_16744_PARAMETRO_APLICADO', 'parametros', 'ley_16744_parametros/empresa', 'cotizacion_basica_empleador+tasa_adicional_diferenciada', tasaLey, 'baseImponiblePrevisional * tasa empleador', cotizacionLey16744, ley?.vigenciaInicio, ley?.vigenciaFin, 'Cargo empleador separado de descuentos trabajador');
  }

  const haberesTributables = sumar([...haberesImponibles, ...haberesNoImponibles].filter((h) => h.tributable !== false).map((h) => h.monto));
  // Art. 84 inc. 3° DL 3.500: la salud rebaja el impuesto hasta el 7 % del tope imponible.
  const topeSaludTributario = topePrevisional == null ? null : redondear(topePrevisional.valor * TASA_SALUD_TRIBUTARIA);
  const saludTributaria = topeSaludTributario == null ? saludCalc.monto : Math.min(saludCalc.monto, topeSaludTributario);
  if (topePrevisional != null && saludTributaria < saludCalc.monto) {
    pushTraza(trazabilidad, 'SALUD_TOPE_TRIBUTARIO', 'parametros', 'parametros_generales', topePrevisional.campo, saludCalc.monto, 'min(cotizacion salud, 7% del tope imponible)', saludTributaria, input.parametrosPeriodo?.periodo ?? null, null);
  }
  const rebajaApv = aplicarApv(input, trabajador, baseImponibleSinTope, descuentosVoluntarios, issues, trazabilidad);
  const exterior = resolverCotizacionExterior([...descuentosLegales, ...descuentosVoluntarios], tecnicoExento, topePrevisional?.valor ?? null);
  if (exterior.aviso) {
    pushIssue(issues, exterior.aviso.codigo, 'ADVERTENCIA', exterior.aviso.mensaje, 'motor', trabajador.idPersona, 'descuentosVoluntarios');
  }
  if (exterior.rebaja > 0 && topePrevisional != null) {
    pushTraza(trazabilidad, 'COTIZACION_EXTERIOR_REBAJA_IMPUESTO', 'parametros', 'parametros_generales', topePrevisional.campo, topePrevisional.valor, 'min(cotización fuera de Chile, tope imponible) (Ley 18.156, art. 2)', exterior.rebaja, input.parametrosPeriodo?.periodo ?? null, null);
  }
  const descuentosLegalesTributarios = cotizacionAfp + cotizacionTrabajoPesado + saludTributaria + cotizacionAfc + rebajaApv + exterior.rebaja;
  const baseAntesDeZona = redondear(Math.max(0, haberesTributables - descuentosLegalesTributarios));
  pushTraza(trazabilidad, 'BASE_TRIBUTABLE', 'motor', 'resultado', 'haberesTributables-descuentosLegales', `${haberesTributables}-${descuentosLegalesTributarios}`, 'max(0, haberes tributables - AFP - trabajo pesado - salud - AFC - APV régimen B - cotización fuera de Chile)', baseAntesDeZona);
  const baseTributable = baseAntesDeZona - rebajarZonaExtrema(input.periodo, trabajador, baseAntesDeZona, issues, trazabilidad);

  const impuesto = calcularImpuestoUnico(baseTributable, input.catalogos.tablaImpuestoUnico);
  if (impuesto.issue) {
    issues.push(impuesto.issue);
  } else {
    pushIssue(issues, 'IMPUESTO_CALCULADO', 'INFO', 'Impuesto unico calculado con tabla_impuesto_unico vigente.', 'tabla_impuesto_unico', input.periodo, 'factor/rebaja');
  }
  if (impuesto.monto > 0) {
    descuentosLegales.push({ codigo: 'IMPUESTO_UNICO', descripcion: 'Impuesto unico preliminar', monto: impuesto.monto, origen: 'tabla_impuesto_unico' });
    if (tecnicoExento && exterior.descontado === 0) {
      pushIssue(issues, 'TECNICO_EXTRANJERO_IMPUESTO', 'ADVERTENCIA', 'El impuesto se calculó sin rebajar lo que cotiza en su país. Si la empresa se lo descuenta, agréguelo en Movimientos con un concepto de código 3146. Si lo paga por su cuenta, revise el impuesto antes de pagar.', 'empleados', trabajador.idPersona, 'tecnicoExtranjeroExento');
    }
  }
  if (impuesto.tramo) {
    pushTraza(trazabilidad, 'IMPUESTO_UNICO_TRAMO', 'parametros', 'tabla_impuesto_unico', 'desde/hasta', `${impuesto.tramo.desde}/${impuesto.tramo.hasta ?? 'sin_tope'}`, 'baseTributable dentro de tramo', impuesto.tramo.tramo, impuesto.tramo.vigenciaInicio, impuesto.tramo.vigenciaFin);
    pushTraza(trazabilidad, 'IMPUESTO_UNICO_FACTOR', 'parametros', 'tabla_impuesto_unico', 'factor', impuesto.tramo.factor, 'baseTributable * factor', redondear(baseTributable * impuesto.tramo.factor), impuesto.tramo.vigenciaInicio, impuesto.tramo.vigenciaFin);
    pushTraza(trazabilidad, 'IMPUESTO_UNICO_REBAJA', 'parametros', 'tabla_impuesto_unico', 'rebaja', impuesto.tramo.rebaja, '(baseTributable * factor) - rebaja', impuesto.monto, impuesto.tramo.vigenciaInicio, impuesto.tramo.vigenciaFin);
    pushTraza(trazabilidad, 'IMPUESTO_UNICO_RESULTADO', 'parametros', 'tabla_impuesto_unico', 'factor/rebaja', `${impuesto.tramo.factor}/${impuesto.tramo.rebaja}`, 'max(0, baseTributable * factor - rebaja)', impuesto.monto, impuesto.tramo.vigenciaInicio, impuesto.tramo.vigenciaFin);
  }

  const anticipo = descontarAnticipoNomina(
    descuentosVoluntarios,
    input.anticiposNomina?.get(trabajador.idPersona),
    trabajador.idPersona,
  );
  issues.push(...anticipo.issues);
  if (anticipo.monto > 0) {
    pushTraza(trazabilidad, 'ANTICIPO_NOMINA_DESCONTADO', 'nomina_anticipo', 'nomina_liquidacion_trabajador', 'liquido_pagar', anticipo.monto, 'suma de anticipos del mes', anticipo.monto, input.periodo, null);
  }

  const totalHaberes = sumar([...haberesImponibles, ...haberesNoImponibles].map((h) => h.monto));
  const totalDescuentos = sumar([...descuentosLegales, ...anticipo.descuentos].map((d) => d.monto));
  const liquidoAPago = redondear(totalHaberes - totalDescuentos);
  pushTraza(trazabilidad, 'LIQUIDO_PRELIMINAR', 'motor', 'resultado', 'totalHaberes-totalDescuentos', `${totalHaberes}-${totalDescuentos}`, 'totalHaberes - totalDescuentos', liquidoAPago);

  // M6: se guarda como advertencia para poder revisarlo; la base no deja validar ni cerrar así.
  if (liquidoAPago < 0) {
    pushIssue(issues, 'LIQUIDO_NEGATIVO', 'ADVERTENCIA', `Los descuentos superan los haberes: el líquido queda en ${formatearClp(liquidoAPago)}. Reduzca los descuentos y recalcule para poder cerrar la nómina.`, 'motor', trabajador.idPersona, 'liquidoAPago');
  }
  for (const aviso of avisosTopeDescuentos(anticipo.descuentos, baseImponibleSinTope)) {
    pushIssue(issues, 'TOPE_DESCUENTOS_SUPERADO', 'ADVERTENCIA', aviso, 'motor', trabajador.idPersona, 'descuentosVoluntarios');
  }

  const estado = issues.some((i) => i.severidad === 'BLOQUEO')
    ? 'con_bloqueos'
    : issues.some((i) => i.severidad === 'ADVERTENCIA')
      ? 'con_advertencias'
      : 'calculado_preliminar';

  return {
    periodo: input.periodo,
    idPersona: trabajador.idPersona,
    rut: trabajador.rut,
    nombreCompleto: trabajador.nombreCompleto,
    haberesImponibles,
    haberesNoImponibles,
    descuentosLegales,
    descuentosVoluntarios: anticipo.descuentos,
    baseImponiblePrevisional,
    baseTributable,
    gratificacionLegal,
    asignacionFamiliar,
    cotizacionAfp,
    cotizacionSalud: saludCalc.monto,
    cotizacionAfc,
    cotizacionAfcEmpleador,
    cotizacionSis,
    cotizacionSanna,
    cotizacionLey16744,
    cotizacionRentabilidadProtegida,
    cotizacionExpectativaVida,
    cotizacionCuentaIndividualEmpleador,
    cotizacionTrabajoPesadoEmpleador,
    impuestoUnico: impuesto.monto,
    totalHaberes,
    totalDescuentos,
    liquidoAPago,
    issues,
    trazabilidad,
    estado,
  };
}

/** Lo imponible de un mes completo según el contrato: sueldo, haberes fijos y gratificación. */
function rentaMensualContrato(input: MotorCalculoInput, trabajador: TrabajadorMotorCalculoSnapshot): number {
  const mesCompleto = calcularTrabajador({
    input: { ...input, entradasMensuales: [] },
    trabajador: { ...trabajador, fechaIngreso: null, fechaRetiro: null },
  });
  return sumar(mesCompleto.haberesImponibles.map((h) => h.monto));
}

const MOTIVO_SIN_SEMANA_CORRIDA: Readonly<
  Record<Exclude<ResultadoSemanaCorrida['estado'], 'calculada'>, string>
> = {
  menos_de_cinco_dias: 'trabaja menos de cinco días a la semana',
  trabaja_domingo: 'trabaja domingos y su descanso cambia cada semana',
  ausencia_sin_fecha: 'tiene un permiso o una licencia sin fecha de inicio',
  sin_dias_de_trabajo: 'no tuvo días de trabajo en el mes',
};

/** L1: agrega la semana corrida, salvo que ya venga como haber del mes. */
function aplicarSemanaCorrida(
  periodo: string,
  trabajador: TrabajadorMotorCalculoSnapshot,
  entradas: readonly EntradaMensualMotor[],
  base: number,
  haberesImponibles: LineaLiquidacionCalculada[],
  issues: MotorCalculoIssue[],
  trazabilidad: MotorCalculoTrazabilidad[],
): void {
  if (
    trabajador.semanaCorridaActiva !== true ||
    haberesImponibles.some((h) => esConceptoSemanaCorrida(h.codigo, h.descripcion))
  ) {
    return;
  }
  if (base <= 0) {
    pushIssue(issues, 'SEMANA_CORRIDA_SIN_BASE', 'ADVERTENCIA', 'Su ficha tiene semana corrida, pero este mes no tiene haberes marcados para calcularla. Si recibió comisiones, tratos o bonos individuales, márquelos en Haberes y descuentos.', 'empleados', trabajador.idPersona, 'semanaCorridaActiva');
    return;
  }
  const resultado = calcularSemanaCorrida({
    periodo,
    base,
    diasLaborables: trabajador.semanaCorridaDiasLaborables ?? [],
    fechaIngreso: trabajador.fechaIngreso,
    fechaRetiro: trabajador.fechaRetiro,
    ausencias: ausenciasJustificadas(entradas),
  });
  if (resultado.estado !== 'calculada') {
    pushIssue(issues, 'SEMANA_CORRIDA_NO_CALCULADA', 'ADVERTENCIA', `No se calculó la semana corrida: ${MOTIVO_SIN_SEMANA_CORRIDA[resultado.estado]}. Si le corresponde, agréguela como movimiento.`, 'empleados', trabajador.idPersona, 'semanaCorridaActiva');
    return;
  }
  const { monto, diasTrabajo, descansos } = resultado;
  if (monto <= 0) return;
  haberesImponibles.push({ codigo: 'SEMANA_CORRIDA', descripcion: 'Semana corrida', monto, origen: 'motor_semana_corrida', imponible: true, tributable: true });
  pushTraza(trazabilidad, 'SEMANA_CORRIDA_CALCULADA', 'motor', 'semana_corrida', 'dias_laborables', `${base} / ${diasTrabajo} * ${descansos}`, 'haberes variables / dias que debia trabajar * domingos y festivos (art. 45 CT)', monto, periodo, null);
}

/** L2: lo que baja la base del impuesto por zona extrema (DL 889). No cambia lo imponible. */
function rebajarZonaExtrema(
  periodo: string,
  trabajador: TrabajadorMotorCalculoSnapshot,
  base: number,
  issues: MotorCalculoIssue[],
  trazabilidad: MotorCalculoTrazabilidad[],
): number {
  if (trabajador.zonaExtremaActiva !== true || base <= 0) return 0;
  const porcentaje = trabajador.zonaExtremaPorcentaje ?? 0;
  const grado1A = sueldoGrado1A(periodo);
  if (porcentaje <= 0 || !grado1A) {
    const motivo = porcentaje <= 0 ? 'falta el porcentaje en su ficha' : 'el ERP no tiene el tope de ese mes';
    pushIssue(issues, 'ZONA_EXTREMA_NO_REBAJADA', 'ADVERTENCIA', `El impuesto se calculó sin la rebaja de zona extrema: ${motivo}.`, 'empleados', trabajador.idPersona, 'zonaExtremaPorcentaje');
    return 0;
  }
  if (grado1A.porConfirmar) {
    pushIssue(issues, 'ZONA_EXTREMA_TOPE_POR_CONFIRMAR', 'ADVERTENCIA', 'La rebaja de zona extrema usa el último tope conocido. Confirme si el SII publicó uno nuevo para este mes.', 'motor', trabajador.idPersona, 'zonaExtremaPorcentaje');
  }
  const rebaja = calcularRebajaZonaExtrema({ base, porcentaje, grado1A: grado1A.monto });
  pushTraza(trazabilidad, TRAZA_REBAJA_ZONA_EXTREMA, 'empleados', 'zona_extrema', 'porcentaje', porcentaje, `min(base * p / (100 + p), ${grado1A.monto} * p / 100) (DL 889, art. 13)`, rebaja, periodo, null);
  return rebaja;
}

/** M7: descuenta el APV de la ficha y devuelve lo que rebaja del impuesto (solo régimen B). */
function aplicarApv(
  input: MotorCalculoInput,
  trabajador: TrabajadorMotorCalculoSnapshot,
  remuneracion: number,
  descuentosVoluntarios: LineaLiquidacionCalculada[],
  issues: MotorCalculoIssue[],
  trazabilidad: MotorCalculoTrazabilidad[],
): number {
  const parametros = input.parametrosPeriodo;
  const apv = resolverApv(trabajador.apv, input.catalogos.apvInstituciones ?? [], parametros);
  if (apv.estado === 'no_aplica') return 0;
  if (apv.estado === 'falta_moneda') {
    pushIssue(issues, 'APV_SIN_MONEDA', 'BLOQUEO', 'Falta la moneda del APV (pesos o UF).', 'apv', trabajador.idPersona, 'idMonedaApv');
    return 0;
  }
  if (apv.estado === 'falta_uf') {
    pushIssue(issues, 'FALTA_VALOR_MONEDA', 'BLOQUEO', 'Falta el valor de la UF del período para convertir el APV.', 'parametros_generales', input.periodo, 'uf');
    return 0;
  }
  if (remuneracion <= 0) {
    pushIssue(issues, 'APV_SIN_REMUNERACION', 'INFO', 'Sin remuneración en el mes: no se descuenta el APV.', 'apv', trabajador.idPersona, 'montoApv');
    return 0;
  }

  const regimen = trabajador.apv?.regimen ?? null;
  const yaInformado = descuentosVoluntarios.filter(esLineaApv);
  let monto = redondear(apv.monto);
  if (yaInformado.length > 0) {
    monto = sumar(yaInformado.map((linea) => linea.monto));
    pushIssue(issues, 'APV_YA_INFORMADO', 'ADVERTENCIA', 'El APV ya viene en los movimientos o descuentos del mes: no se descuenta otra vez el de la ficha.', 'apv', trabajador.idPersona, 'montoApv');
  } else {
    descuentosVoluntarios.push({ codigo: 'APV', descripcion: apv.descripcion, monto, origen: ORIGEN_APV, codigoLre: apv.codigoLre });
    pushTraza(trazabilidad, 'APV_DESCONTADO', 'empleados', 'apv', 'monto', `${trabajador.apv?.valor} ${trabajador.apv?.moneda}`, apv.uf == null ? 'monto pactado' : 'monto pactado * UF', monto, parametros?.periodo ?? null, null);
  }
  if (regimen == null) {
    pushIssue(issues, 'APV_SIN_REGIMEN', 'ADVERTENCIA', 'Falta el régimen tributario del APV en la ficha: se descuenta sin rebajar el impuesto.', 'apv', trabajador.idPersona, 'regimenApv');
  }

  const rebaja = rebajaTributariaApv(monto, regimen, parametros);
  if (rebaja == null) {
    pushIssue(issues, 'APV_SIN_TOPE', 'ADVERTENCIA', 'Falta el tope mensual de APV del período: se descuenta sin rebajar el impuesto.', 'parametros_generales', input.periodo, 'tope_apv_mensual');
    return 0;
  }
  if (rebaja > 0) {
    pushTraza(trazabilidad, 'APV_REBAJA_IMPUESTO', 'parametros', 'parametros_generales', 'tope_apv_mensual', parametros?.topeApvMensual ?? parametros?.topeApvMensualUf ?? null, 'régimen B: min(APV, tope mensual)', redondear(rebaja), parametros?.periodo ?? null, null);
  }
  return redondear(rebaja);
}

/** Horas extra que vienen solo en horas. Con un monto escrito, manda el monto. */
function horasExtraSinMonto(
  entrada: EntradaMensualMotor,
  clasificada: EntradaMotorClasificada,
): number | null {
  if (!clasificada.clase.startsWith('HABER') || (entrada.monto ?? 0) > 0) return null;
  const codigoMotor = entrada.metadata?.['codigoMotor'];
  const esHorasExtra = esConceptoHorasExtra({
    codigo: clasificada.codigo,
    codigoMotor: typeof codigoMotor === 'string' ? codigoMotor : null,
  });
  return esHorasExtra ? horasInformadas(entrada) : null;
}

function validarEntradaPeriodo(input: MotorCalculoInput): MotorCalculoIssue[] {
  const issues: MotorCalculoIssue[] = [];
  if (!input.periodo?.trim()) {
    pushIssue(issues, 'PERIODO_INVALIDO', 'BLOQUEO', 'Periodo invalido para motor.', 'proceso_mensual', null, 'periodo');
  }
  if (input.preNomina.estado === 'NO_GENERABLE' || input.preNomina.codigosBloqueo.length > 0) {
    pushIssue(issues, 'PRE_NOMINA_BLOQUEADA', 'BLOQUEO', 'La pre-nomina tiene bloqueos y no puede calcularse.', 'pre_nomina', input.periodo, 'estado');
  }
  if (input.preNomina.estado === 'GENERADA_CON_ADVERTENCIAS' || input.preNomina.codigosAdvertencia.length > 0) {
    pushIssue(issues, 'PRE_NOMINA_CON_ADVERTENCIAS', 'ADVERTENCIA', 'La pre-nomina trae advertencias previas.', 'pre_nomina', input.periodo, 'estado');
  }
  for (const b of input.prevalidacion.bloqueos) {
    pushIssue(issues, `PRE_${b.codigo}`, 'BLOQUEO', b.texto, b.area, input.periodo, b.codigo);
  }
  for (const a of input.prevalidacion.advertencias) {
    pushIssue(issues, `PRE_${a.codigo}`, 'ADVERTENCIA', a.texto, a.area, input.periodo, a.codigo);
  }
  if (!input.parametrosPeriodo) {
    pushIssue(issues, 'FALTA_PARAMETROS_GENERALES', 'BLOQUEO', 'Faltan parametros legales minimos.', 'parametros_generales', input.periodo, 'periodo');
  }
  return issues;
}

/** Una exención no es retroactiva: rige desde el mes de su fecha. Sin fecha, no se limita. */
function condicionVigente(trabajador: TrabajadorMotorCalculoSnapshot, periodo: string): boolean {
  const desde = trabajador.exencionPensionDesde?.slice(0, 7);
  const hasta = trabajador.exencionPensionHasta?.slice(0, 7);
  return (!desde || desde <= periodo) && (!hasta || hasta >= periodo);
}

/** La fecha de la condición cae en el período, pasado el día 1 y después del ingreso. */
function empiezaAMitadDeMes(trabajador: TrabajadorMotorCalculoSnapshot, periodo: string): boolean {
  const desde = trabajador.exencionPensionDesde ?? '';
  return desde > `${periodo}-01` && desde.startsWith(periodo) && desde > (trabajador.fechaIngreso ?? '');
}

function validarImmJornada(
  periodo: string,
  parametros: ParametroGeneral | null,
  trabajador: TrabajadorMotorCalculoSnapshot,
  issues: MotorCalculoIssue[],
  trazabilidad: MotorCalculoTrazabilidad[],
): void {
  const minimo = resolverSueldoMinimoTrabajador(parametros, periodo, trabajador.fechaNacimiento);
  const imm = minimo?.valor ?? null;
  const sueldoBase = trabajador.sueldoBase ?? 0;
  const horas = trabajador.horasSemanales;
  if (imm == null || imm <= 0 || sueldoBase <= 0 || horas == null || horas <= 0) {
    return;
  }
  if (minimo?.campo === 'sueldoMinimoMenor18Mayor65') {
    pushTraza(trazabilidad, 'IMM_SEGUN_EDAD', 'parametros', 'parametros_generales', minimo.campo, imm, 'ingreso minimo de menores de 18 y mayores de 65', imm, parametros?.periodo ?? null, null);
  }
  const jornadaMaxima = jornadaMaximaLegalPeriodo(periodo);
  // Sin limite de jornada no hay maximo que superar ni jornada parcial: rige el IMM completo.
  const sinLimite = trabajador.sinLimiteJornada === true;
  if (!sinLimite && horas > jornadaMaxima) {
    pushIssue(issues, 'JORNADA_SUPERA_MAXIMO_LEGAL', 'BLOQUEO', 'Jornada semanal supera el maximo legal del periodo.', 'empleados', trabajador.idPersona, 'horasSemanales');
    return;
  }
  if (!sinLimite && horas <= 30) {
    const immProporcional = redondear((imm * horas) / jornadaMaxima);
    pushIssue(issues, 'IMM_PROPORCIONAL_APLICADO', 'INFO', 'Jornada parcial permite validar IMM proporcional.', 'parametros_generales', trabajador.idPersona, 'sueldoMinimo');
    pushTraza(trazabilidad, 'IMM_PROPORCIONAL_JORNADA_PARCIAL', 'parametros', 'parametros_generales', 'sueldo_minimo/horasSemanales', `${imm}/${horas}`, 'IMM * horasSemanales / jornadaMaximaPeriodo', immProporcional, parametros?.periodo ?? null, null);
    if (sueldoBase < immProporcional) {
      pushIssue(issues, 'SUELDO_BASE_BAJO_IMM_PROPORCIONAL', 'BLOQUEO', 'Sueldo base menor al IMM proporcional para jornada parcial.', 'empleados', trabajador.idPersona, 'sueldoBase');
    }
    return;
  }
  if (sueldoBase < imm) {
    pushIssue(issues, 'SUELDO_BASE_BAJO_IMM', 'BLOQUEO', 'Jornada superior a 30 horas o sin limite exige IMM completo.', 'empleados', trabajador.idPersona, 'sueldoBase');
  }
}

function jornadaMaximaLegalPeriodo(periodo: string): number {
  if (periodo >= '2028-04') return 40;
  if (periodo >= '2026-04') return 42;
  if (periodo >= '2024-04') return 44;
  return 45;
}

/**
 * Porcentaje legal de gratificacion art. 50 (25%).
 * Fallback hasta que se exponga como parametro normativo versionado en parametros_generales.
 */
const PORCENTAJE_GRATIFICACION_LEGAL_DEFECTO = 0.25;
/**
 * Factor legal del tope de gratificacion (4,75 IMM anual).
 * Se usa solo si parametros_generales.immGratificacion viene null; no se duplica en la formula.
 */
const FACTOR_GRATIFICACION_LEGAL_DEFECTO = 4.75;
/** Art. 40 bis del Codigo del Trabajo: jornada parcial es la de hasta 30 horas a la semana. */
const HORAS_MAXIMAS_JORNADA_PARCIAL = 30;

function calcularGratificacionArticulo50(
  parametros: ParametroGeneral | null,
  trabajador: TrabajadorMotorCalculoSnapshot,
  haberesImponibles: LineaLiquidacionCalculada[],
  periodo: string,
  issues: MotorCalculoIssue[],
  trazabilidad: MotorCalculoTrazabilidad[],
): number {
  // Politica de empresa: si no paga gratificacion, no se calcula art. 50 automatico.
  if (parametros?.gratificacion !== true) {
    pushIssue(issues, 'GRATIFICACION_DESACTIVADA_EMPRESA', 'INFO', 'La empresa no tiene gratificacion activa en los parametros del periodo. No se calcula gratificacion legal automatica.', 'parametros_generales', parametros?.periodo ?? null, 'gratificacion');
    return 0;
  }
  const modalidad = normalizar(trabajador.tipoGratificacion);
  // «Proporcional» dice como se reduce el tope; no convierte en art. 50 a quien tiene otra modalidad.
  if (modalidad.includes('ART_47') || modalidad === 'VOLUNTARIA') {
    const mensaje = modalidad === 'VOLUNTARIA'
      ? 'Su gratificación es voluntaria y no se calcula sola. Si la recibe este mes, agréguela como movimiento.'
      : 'Su gratificación es del artículo 47, según las utilidades del año, y no se calcula sola. Agréguela como movimiento cuando corresponda.';
    pushIssue(issues, 'GRATIFICACION_NO_AUTOMATICA', 'ADVERTENCIA', mensaje, 'empleados', trabajador.idPersona, 'tipoGratificacion');
    return 0;
  }
  const habilitada = trabajador.gratificacionProporcional === true
    || modalidad.includes('ART_50')
    || modalidad.includes('ART50')
    || modalidad.includes('25')
    || modalidad.includes('LEGAL_ARTICULO_50');
  if (!habilitada) {
    pushIssue(issues, 'GRATIFICACION_SIN_CONFIGURACION', 'ADVERTENCIA', 'Gratificacion automatica pendiente de configuracion. No se inventa monto.', 'empleados', trabajador.idPersona, 'tipoGratificacion');
    return 0;
  }
  // El sueldo minimo en pesos viene de los sueldos minimos del periodo, NO de immGratificacion (que es el factor 4,75).
  const sueldoMinimo = parametros?.sueldoMinimo18a65 ?? parametros?.sueldoMinimo ?? null;
  if (sueldoMinimo == null || sueldoMinimo <= 0) {
    pushIssue(issues, 'GRATIFICACION_SIN_CONFIGURACION', 'ADVERTENCIA', 'No hay sueldo minimo del periodo para calcular el tope de gratificacion art. 50.', 'parametros_generales', parametros?.periodo ?? null, 'sueldoMinimo18a65/sueldoMinimo');
    return 0;
  }
  // immGratificacion es el factor legal (4,75). Si falta, se usa el factor por defecto, sin literales duplicados en la formula.
  const factorGratificacion = parametros?.immGratificacion ?? FACTOR_GRATIFICACION_LEGAL_DEFECTO;
  const porcentajeGratificacion = PORCENTAJE_GRATIFICACION_LEGAL_DEFECTO;
  const base = sumar(haberesImponibles.filter((h) => !esConceptoGratificacion(h.codigo, h.descripcion)).map((h) => h.monto));
  const topeMensual = redondear((sueldoMinimo * factorGratificacion) / 12);
  const periodoParametro = parametros?.periodo ?? null;
  const campoFactor = parametros?.immGratificacion != null ? 'immGratificacion' : 'factorGratificacionDefecto';
  // Art. 40 bis B: en jornada parcial el tope puede bajar segun las horas, si esta pactado (dictamen 553 de 2021).
  let topeAplicable = topeMensual;
  const horas = trabajador.horasSemanales ?? 0;
  const jornadaMaxima = jornadaMaximaLegalPeriodo(periodo);
  if (trabajador.gratificacionProporcional === true) {
    if (horas > 0 && horas <= HORAS_MAXIMAS_JORNADA_PARCIAL && trabajador.sinLimiteJornada !== true) {
      topeAplicable = redondear((topeMensual * horas) / jornadaMaxima);
    } else {
      pushIssue(issues, 'GRATIFICACION_TOPE_JORNADA_NO_APLICADO', 'ADVERTENCIA', 'La ficha pide un tope de gratificación proporcional a la jornada, pero solo rige con jornada parcial, de hasta 30 horas a la semana. Se usó el tope completo.', 'empleados', trabajador.idPersona, 'gratificacionProporcional');
    }
  }
  const resultado = redondear(Math.min(base * porcentajeGratificacion, topeAplicable));
  pushTraza(trazabilidad, 'GRATIFICACION_ART_50_BASE', 'motor', 'resultado', 'haberesImponiblesRemuneracionales', base, 'sum(haberes imponibles sin gratificacion)', base, periodoParametro, null);
  pushTraza(trazabilidad, 'GRATIFICACION_ART_50_TOPE', 'parametros', 'parametros_generales', campoFactor, factorGratificacion, 'sueldoMinimo * factorGratificacion / 12', topeMensual, periodoParametro, null);
  if (topeAplicable !== topeMensual) {
    pushTraza(trazabilidad, 'GRATIFICACION_ART_50_TOPE_PRORRATEADO', 'motor', 'resultado', 'topeMensual/horasSemanales', `${topeMensual} * ${horas} / ${jornadaMaxima}`, 'topeMensual * horasSemanales / jornadaMaxima', topeAplicable, periodoParametro, null);
  }
  pushTraza(trazabilidad, 'GRATIFICACION_ART_50_RESULTADO', 'motor', 'resultado', 'base/tope', `${base}/${topeAplicable}`, 'min(base * porcentaje, topeAplicable)', resultado, periodoParametro, null);
  if (resultado === topeAplicable && base * porcentajeGratificacion > topeAplicable) {
    pushIssue(issues, 'GRATIFICACION_TOPE_APLICADO', 'INFO', 'Gratificacion art. 50 limitada por tope mensual (sueldo minimo * factor / 12).', 'parametros_generales', periodoParametro, 'sueldoMinimo');
  }
  return resultado;
}

function calcularAsignacionFamiliar(
  tramos: TramoCargaParametro[],
  trabajador: TrabajadorMotorCalculoSnapshot,
  issues: MotorCalculoIssue[],
  trazabilidad: MotorCalculoTrazabilidad[],
): number {
  const cargas = cargasPagadas(trabajador.cargasFamiliares, trabajador.cargasInvalidas);
  if (cargas <= 0) return 0;
  const tramo = trabajador.idTramoCarga == null
    ? null
    : tramos.find((t) => t.idTramo === trabajador.idTramoCarga) ?? null;
  if (!tramo || tramo.valor == null) {
    pushIssue(issues, 'ASIGNACION_FAMILIAR_SIN_TRAMO', 'ADVERTENCIA', 'Trabajador con cargas sin tramo_carga suficiente. No se inventa monto.', 'tramo_carga', trabajador.idPersona, 'idTramoCarga');
    return 0;
  }
  const monto = redondear(cargas * tramo.valor);
  pushTraza(trazabilidad, 'ASIGNACION_FAMILIAR_TRAMO', 'parametros', 'tramo_carga', 'valor', tramo.valor, '(cargasFamiliares + cargasInvalidas) * valor', monto, tramo.periodo, null);
  return monto;
}

export function resolverTopePesos(parametros: ParametroGeneral | null, tipo: 'afp' | 'cesantia'): { valor: number; campo: string } | null {
  if (!parametros) return null;
  if (tipo === 'afp') {
    if (parametros.topeAfp != null && parametros.topeAfp > 0) return { valor: parametros.topeAfp, campo: 'topeAfp' };
    if (parametros.topeAfpUf != null && parametros.topeAfpUf > 0 && parametros.uf != null && parametros.uf > 0) {
      return { valor: redondear(parametros.topeAfpUf * parametros.uf), campo: 'topeAfpUf*uf' };
    }
    return null;
  }
  if (parametros.topeCesantia != null && parametros.topeCesantia > 0) return { valor: parametros.topeCesantia, campo: 'topeCesantia' };
  if (parametros.topeCesantiaUf != null && parametros.topeCesantiaUf > 0 && parametros.uf != null && parametros.uf > 0) {
    return { valor: redondear(parametros.topeCesantiaUf * parametros.uf), campo: 'topeCesantiaUf*uf' };
  }
  return null;
}

function esConceptoGratificacion(codigo: string, descripcion: string): boolean {
  const v = normalizar(`${codigo} ${descripcion}`);
  return v.includes('GRATIFIC');
}

function esConceptoSemanaCorrida(codigo: string, descripcion: string): boolean {
  return /SEMANA[\s_-]*CORRIDA/.test(normalizar(`${codigo} ${descripcion}`));
}

function resolverAfp(afps: AfpParametro[], idAfp: number | null): AfpParametro | null {
  return idAfp == null ? null : afps.find((a) => a.idAfp === idAfp && a.vigente) ?? null;
}

function tasaAfpTrabajador(afp: AfpParametro | null): number | null {
  if (!afp || afp.tasaObligatoria == null || afp.comision == null) {
    return null;
  }
  return normalizarTasa(afp.tasaObligatoria)! + normalizarTasa(afp.comision)!;
}

function resolverSalud(instituciones: IsapreParametro[], isapres: IsapreParametro[], idSalud: number | null): IsapreParametro | null {
  if (idSalud == null) return null;
  return [...instituciones, ...isapres].find((s) => s.idSalud === idSalud && s.vigente) ?? null;
}

const SIN_SALUD: ReturnType<typeof calcularSalud> = {
  monto: 0, descripcion: 'Salud', origen: 'salud', origenTabla: 'salud', campo: 'id_salud', valorEntrada: null, formula: 'exento (Ley 18.156)',
};

function calcularSalud(
  base: number,
  salud: IsapreParametro | null,
  trabajador: TrabajadorMotorCalculoSnapshot,
  parametros: ParametroGeneral | null,
  issues: MotorCalculoIssue[],
  trazabilidad: MotorCalculoTrazabilidad[],
): { monto: number; descripcion: string; origen: string; origenTabla: string; campo: string; valorEntrada: number | string | null; formula: string } {
  if (!salud) {
    pushIssue(issues, 'FALTA_SALUD', 'BLOQUEO', 'Falta institucion de salud vigente del trabajador.', 'salud', trabajador.idPersona, 'idSalud');
    return { monto: 0, descripcion: 'Salud', origen: 'salud', origenTabla: 'salud', campo: 'id_salud', valorEntrada: null, formula: 'sin calculo' };
  }
  const tipo = normalizar(`${salud.tipo ?? ''} ${salud.codigo ?? ''} ${salud.nombre}`);
  const tasaLegal = normalizarTasa(parametros?.saludObligatoria ?? salud.porcentajeCotizacion ?? 0.07) ?? 0.07;
  const legal = redondear(base * tasaLegal);
  if (tipo.includes('FONASA')) {
    return { monto: legal, descripcion: 'Cotizacion salud Fonasa', origen: 'salud', origenTabla: 'salud/parametros_generales', campo: 'porcentaje_cotizacion/salud_obligatoria', valorEntrada: tasaLegal, formula: 'baseImponiblePrevisional * tasa legal salud' };
  }
  if (trabajador.valorPlanSalud == null || trabajador.valorPlanSalud <= 0) {
    pushIssue(issues, 'SALUD_PLAN_INSUFICIENTE', 'BLOQUEO', 'Isapre sin valor de plan suficiente. No se inventa cotizacion.', 'salud_plan', trabajador.idPersona, 'valorPlan');
    return { monto: 0, descripcion: 'Cotizacion salud Isapre', origen: 'salud_plan', origenTabla: 'salud_plan', campo: 'valor_referencia', valorEntrada: null, formula: 'sin calculo' };
  }
  const plan = resolverPlanSaludEnPesos(trabajador, trabajador.valorPlanSalud, parametros, issues, trazabilidad);
  if (plan == null) {
    return { monto: 0, descripcion: 'Cotizacion salud Isapre', origen: 'salud_plan', origenTabla: 'salud_plan', campo: 'valor_referencia', valorEntrada: trabajador.valorPlanSalud, formula: 'sin cálculo' };
  }
  return { monto: Math.max(legal, plan), descripcion: 'Cotizacion salud Isapre', origen: 'salud_plan', origenTabla: 'salud_plan', campo: 'valor_referencia', valorEntrada: trabajador.valorPlanSalud, formula: 'max(7% legal, plan pactado)' };
}

/**
 * Cotización pactada en pesos: plan más GES (siempre en UF), con la UF del período. `null`, con
 * bloqueo, si falta la moneda del plan o la UF.
 */
function resolverPlanSaludEnPesos(
  trabajador: TrabajadorMotorCalculoSnapshot,
  valorPlan: number,
  parametros: ParametroGeneral | null,
  issues: MotorCalculoIssue[],
  trazabilidad: MotorCalculoTrazabilidad[],
): number | null {
  const moneda = trabajador.monedaPlanSalud;
  if (moneda !== 'CLP' && moneda !== 'UF') {
    pushIssue(issues, 'SALUD_PLAN_SIN_MONEDA', 'BLOQUEO', 'Falta la moneda del plan de isapre (pesos o UF).', 'salud_plan', trabajador.idPersona, 'idMonedaPlan');
    return null;
  }
  const ges = Math.max(0, trabajador.adicionalGesUf ?? 0);
  const enPesos = moneda === 'CLP' ? valorPlan : 0;
  const enUf = (moneda === 'UF' ? valorPlan : 0) + ges;
  if (enUf === 0) return redondear(enPesos);

  const uf = parametros?.uf ?? null;
  if (uf == null || !Number.isFinite(uf) || uf <= 0) {
    pushIssue(issues, 'FALTA_VALOR_MONEDA', 'BLOQUEO', 'Falta el valor de la UF del período para convertir el plan de isapre.', 'parametros_generales', parametros?.periodo ?? null, 'uf');
    return null;
  }
  const pactada = redondear(enPesos + enUf * uf);
  pushTraza(trazabilidad, 'SALUD_PLAN_CONVERTIDO_UF', 'parametros', 'parametros_generales', 'uf', uf, `plan ${valorPlan} ${moneda} + GES ${ges} UF`, pactada, parametros?.periodo ?? null, null);
  return pactada;
}

function calcularImpuestoUnico(base: number, tabla: TablaImpuestoUnicoParametro[]): {
  monto: number;
  tramo: TablaImpuestoUnicoParametro | null;
  issue?: MotorCalculoIssue;
} {
  if (tabla.length === 0) {
    return {
      monto: 0,
      tramo: null,
      issue: {
        codigo: 'IMPUESTO_TABLA_NO_DISPONIBLE',
        severidad: 'ADVERTENCIA',
        mensaje: 'Impuesto unico no calculado porque falta tabla_impuesto_unico vigente.',
        origen: 'tabla_impuesto_unico',
        campo: 'factor/rebaja',
      },
    };
  }
  const tramo = tabla.find((t) => base >= t.desde && (t.hasta == null || t.hasta === 0 || base <= t.hasta)) ?? null;
  if (!tramo) {
    return {
      monto: 0,
      tramo: null,
      issue: {
        codigo: 'IMPUESTO_TRAMO_NO_ENCONTRADO',
        severidad: 'ADVERTENCIA',
        mensaje: 'No se encontro tramo aplicable de impuesto unico para la base tributable.',
        origen: 'tabla_impuesto_unico',
        campo: 'desde/hasta',
      },
    };
  }
  return { monto: redondear(Math.max(0, base * tramo.factor - tramo.rebaja)), tramo };
}

interface MontoAsignacionResuelto {
  monto: number;
  /** Moneda convertida (UF o UTM) y su valor del período, para la traza. */
  moneda?: 'UF' | 'UTM';
  valorMoneda?: number;
  /** Moneda cuyo valor del período falta: no se puede convertir. */
  falta?: 'UF' | 'UTM';
}

/** CONC-02: pesos, % del sueldo base, o UF/UTM convertidas con el valor del período. */
function resolverMontoAsignacion(
  a: { monto: number | null; porcentaje: number | null; tipoValor: string | null; valorMoneda?: number | null },
  base: number,
  parametros: ParametroGeneral | null,
): MontoAsignacionResuelto {
  const tipo = normalizar(a.tipoValor);
  if (tipo === 'PORCENTAJE') {
    return { monto: redondear(base * (normalizarTasa(a.porcentaje) ?? 0)) };
  }
  if (tipo === 'UF' || tipo === 'UTM') {
    const valor = tipo === 'UF' ? parametros?.uf ?? null : parametros?.utm ?? null;
    if (valor == null || !Number.isFinite(valor) || valor <= 0) return { monto: 0, falta: tipo };
    return { monto: redondear((a.valorMoneda ?? 0) * valor), moneda: tipo, valorMoneda: valor };
  }
  return { monto: redondear(a.monto ?? 0) };
}

/** Normaliza tasa desde catálogo (% legible o decimal). Exportado para pruebas unitarias. */
export function normalizarTasaNomina(v: number | null): number | null {
  if (v == null || !Number.isFinite(v)) return null;
  // Catálogos mezclan formatos: 0.07 = 7%, 7 = 7%, 0.6 = 0,6%, 1.5 = 1,5%.
  // Valores >= 0.3 se interpretan como porcentaje (÷100) salvo que ya sean >1.
  const abs = Math.abs(v);
  return abs > 1 || abs >= 0.3 ? v / 100 : v;
}

function normalizarTasa(v: number | null): number | null {
  return normalizarTasaNomina(v);
}

/** Para parámetros cuya unidad es siempre porcentaje (p. ej. 0.03 = 0,03 %). */
function porcentajeAFraccion(v: number | null): number | null {
  return v == null || !Number.isFinite(v) ? null : v / 100;
}

function sumar(values: number[]): number {
  return redondear(values.reduce((acc, v) => acc + (Number.isFinite(v) ? v : 0), 0));
}

/**
 * Cada monto queda en pesos enteros: el peso no tiene centavos y así el pago, Previred y el
 * Libro, que solo aceptan enteros, suman lo mismo que la liquidación. El margen corrige la
 * imprecisión de los decimales (un ,5 exacto que queda en ,4999999).
 */
function redondear(v: number): number {
  return Math.round(v + 1e-6);
}

function normalizar(v: string | null | undefined): string {
  return (v ?? '').trim().toUpperCase();
}

function pushIssue(
  dest: MotorCalculoIssue[],
  codigo: string,
  severidad: MotorCalculoSeveridad,
  mensaje: string,
  origen: string,
  entidadId?: number | string | null,
  campo?: string | null,
): void {
  dest.push({ codigo, severidad, mensaje, origen, entidadId, campo });
}

function pushTraza(
  dest: MotorCalculoTrazabilidad[],
  codigo: string,
  origen: string,
  tabla: string,
  campo: string,
  valorEntrada: number | string | null,
  formula: string,
  valorResultado: number | string | null,
  vigenciaInicio?: string | null,
  vigenciaFin?: string | null,
  observacion?: string | null,
): void {
  dest.push({ codigo, origen, tabla, campo, valorEntrada, formula, valorResultado, vigenciaInicio, vigenciaFin, observacion });
}
