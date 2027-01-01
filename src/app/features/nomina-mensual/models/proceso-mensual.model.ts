import type { MovimientoVariableEstado } from '../../movimientos-variables/models/movimiento-variable.model';
import type { HaberDescuentoAsignacionPrevalidacionMensualFila } from '../../haberes-descuentos/models/haber-descuento-asignacion.model';
import type {
  EmpleadoEstadoFicha,
  EmpleadoFichaDetalle,
  EmpleadoListado,
} from '../../empleados/models/empleado-listado.model';
import type {
  EntradaMensualEstado,
  EntradaMensualOrigen,
  EntradaMensualPeriodo,
  EntradaMensualTipo,
  ResumenEntradasMensualesPeriodo,
} from '../entradas/models/entrada-mensual-periodo.model';
import type {
  AfcParametro,
  AfpParametro,
  IsapreParametro,
  Ley16744Parametro,
  ParametroGeneral,
  ParametrosGeneralesCatalogos,
  TablaImpuestoUnicoParametro,
} from '../../parametros-generales/models/parametro-general.model';

/** Resultado global de la prevalidacion (sin motor ni liquidaciones). */
import {
  resolverMonedaPlanSalud,
  type MonedaCatalogo,
  type MonedaPlanSalud,
} from '../rules/moneda-plan-salud.rules';
import {
  normalizarRegimenApv,
  normalizarTipoTrabajoPesado,
  type RegimenApv,
  type TipoTrabajoPesado,
} from '../../empleados/models/empleado.model';

export type ProcesoMensualEstado =
  | 'SIN_EVALUAR'
  | 'LISTO_PARA_CALCULO'
  | 'CON_ADVERTENCIAS'
  | 'BLOQUEADO';

export type ProcesoMensualArea =
  | 'PARAMETROS'
  | 'TRABAJADORES'
  | 'CONCEPTOS'
  | 'HABERES_RECURRENTES'
  | 'ENTRADAS_MENSUALES'
  | 'MOVIMIENTOS_VARIABLES'
  | 'PROCESO';

export type ProcesoMensualSeveridad = 'BLOQUEO' | 'ADVERTENCIA' | 'INFO';

export interface ProcesoMensualMensaje {
  codigo: string;
  area: ProcesoMensualArea;
  severidad: ProcesoMensualSeveridad;
  texto: string;
}

export type ProcesoMensualItemEstado =
  | 'LISTO'
  | 'CON_PROBLEMAS'
  | 'PENDIENTE_INTEGRACION'
  | 'NO_EVALUADO';

export interface ProcesoMensualItem {
  area: ProcesoMensualArea;
  etiqueta: string;
  estado: ProcesoMensualItemEstado;
  detalle?: string;
}

export type ClasificacionParametroGrupo =
  | 'OK'
  | 'FALTANTE'
  | 'PARCIAL'
  | 'PENDIENTE_INTEGRACION'
  | 'NO_APLICA_AUN';

export interface ProcesoMensualGrupoParametro {
  id: string;
  clasificacion: ClasificacionParametroGrupo;
  detalle?: string;
}

export interface ProcesoMensualRecurrentesConteo {
  lectura: 'ok' | 'error';
  error?: string;
  aplicables: number;
  invalidas: number;
  cerradas: number;
  fueraDelMes: number;
}

export interface ProcesoMensualResumen {
  periodo: string;
  hayBloqueos: boolean;
  hayAdvertencias: boolean;
  totalEntradasMensuales?: number;
  resumenEntradasMensuales?: ResumenEntradasMensualesPeriodo;
  conteoEntradasPorEstado?: Partial<Record<EntradaMensualEstado, number>>;
  /** Alias legacy de transicion para la UI existente. */
  conteoMovimientosPorEstado: Partial<Record<MovimientoVariableEstado, number>>;
  trabajadoresActivosAptos: number;
  trabajadoresActivosNoAptos: number;
  parametrosOperativos: boolean;
  parametrosGrupos: ProcesoMensualGrupoParametro[];
  recurrentesAplicablesAlPeriodo: number;
  recurrentesInvalidas: number;
  recurrentesCerradas: number;
  recurrentesFueraDelMes: number;
}

export interface TrabajadorPendienteRevisionPeriodo {
  idPersona: number;
  nombre: string;
  rut: string;
  motivo: string;
  /** Detalle RRHH (1–2 frases) para modal y revisión por trabajador. */
  detalleCorreccion?: string;
  estadoFicha: EmpleadoEstadoFicha;
  aptoParaRemuneraciones: boolean;
  aptoFicha?: boolean;
  listoParaNomina?: boolean;
  bloqueanteParaNomina?: boolean;
  motivoBloqueoNomina?: string;
}

export interface ProcesoMensualPrevalidacion {
  periodo: string;
  estado: ProcesoMensualEstado;
  resumen: ProcesoMensualResumen;
  bloqueos: ProcesoMensualMensaje[];
  advertencias: ProcesoMensualMensaje[];
  /** Avisos informativos (no cambian LISTO vs CON_ADVERTENCIAS). */
  informaciones: ProcesoMensualMensaje[];
  items: ProcesoMensualItem[];
  entradasMensuales?: EntradaMensualPeriodo[];
  trabajadoresPendientesRevision: TrabajadorPendienteRevisionPeriodo[];
  /** Moneda del contrato por idPersona (CLP, UF, …). */
  monedaContratoPorPersona?: Record<string, string | null>;
}

export type ProcesoMensualPreNominaEstado =
  | 'NO_GENERABLE'
  | 'GENERADA'
  | 'GENERADA_CON_ADVERTENCIAS';

export type BaseNominaTrabajadorEstado = 'listo' | 'con_observaciones' | 'bloqueado' | 'excluido';

export type BaseNominaParametrosEstado = 'listos' | 'con_observaciones' | 'por_revisar' | 'sin_evaluar';

export interface BaseNominaTrabajadorResumen {
  idPersona: number;
  trabajadorLabel: string;
  rutLabel: string;
  contratoLabel: string;
  estado: BaseNominaTrabajadorEstado;
  aptoFicha?: boolean;
  listoParaNomina?: boolean;
  bloqueadoParaNomina?: boolean;
  motivoBloqueoNomina?: string;
  asignacionesRecurrentes: number;
  movimientosDelMes: number;
  observacion: string;
}

export interface BaseNominaTrazabilidad {
  trabajadores: BaseNominaTrabajadorResumen[];
  trabajadoresConsiderados: number;
  listosParaCalculo: number;
  conObservaciones: number;
  bloqueados: number;
  excluidos: number;
  asignacionesRecurrentesIncluidas: number;
  movimientosDelMesIncluidos: number;
  parametrosEstado: BaseNominaParametrosEstado;
  observacionParametros: string;
}

export interface ProcesoMensualPreNominaPeriodo {
  periodo: string;
  estado: ProcesoMensualPreNominaEstado;
  generadoEn: string;
  trabajadoresIncluidos: number;
  recurrentesIncluidos: number;
  entradasMensualesAptas?: number;
  entradasMensualesPendientesRevision?: number;
  entradasMensualesBloqueantes?: number;
  /** Alias legacy de transicion para la UI existente. */
  movimientosVariablesValidados: number;
  movimientosVariablesBorrador: number;
  parametrosOperativos: boolean;
  codigosBloqueo: string[];
  codigosAdvertencia: string[];
  origenPrevalidacion: ProcesoMensualEstado;
  trazabilidad?: BaseNominaTrazabilidad;
}

export type MotorCalculoSeveridad = 'BLOQUEO' | 'ADVERTENCIA' | 'INFO';
export type MotorCalculoEstadoTrabajador = 'calculado_preliminar' | 'con_advertencias' | 'con_bloqueos';
export type MotorCalculoEstadoPeriodo = 'sin_calculo' | 'calculado_preliminar' | 'con_bloqueos';

export interface MotorCalculoIssue {
  codigo: string;
  severidad: MotorCalculoSeveridad;
  mensaje: string;
  origen: string;
  entidadId?: number | string | null;
  campo?: string | null;
}

export interface MotorCalculoTrazabilidad {
  codigo: string;
  origen: string;
  tabla: string;
  campo: string;
  valorEntrada: number | string | null;
  formula: string;
  valorResultado: number | string | null;
  vigenciaInicio?: string | null;
  vigenciaFin?: string | null;
  observacion?: string | null;
}

export interface LineaLiquidacionCalculada {
  codigo: string;
  descripcion: string;
  monto: number;
  origen: string;
  imponible?: boolean;
  tributable?: boolean;
  codigoMotor?: string | null;
  codigoLre?: string | null;
  idConcepto?: number | null;
}

export interface ApvTrabajadorSnapshot {
  idInstitucion: number | null;
  /** En la moneda pactada. */
  valor: number;
  moneda: MonedaPlanSalud | null;
  regimen: RegimenApv | null;
}

export interface TrabajadorMotorCalculoSnapshot {
  idPersona: number;
  idContrato: number | null;
  rut: string;
  nombreCompleto: string;
  estado: EmpleadoListado['estado'];
  aptoParaRemuneraciones: boolean;
  sueldoBase: number | null;
  tipoContrato: string | null;
  idAfp: number | null;
  idSalud: number | null;
  valorPlanSalud: number | null;
  /** Moneda del plan de isapre. Sin ella el cálculo se detiene: no se suponen pesos. */
  monedaPlanSalud: MonedaPlanSalud | null;
  /** Precio GES del grupo familiar, siempre en UF. Se suma al plan. */
  adicionalGesUf: number | null;
  horasSemanales: number | null;
  cargasFamiliares: number | null;
  /** Cuántas de `cargasFamiliares` son inválidas: se pagan doble. */
  cargasInvalidas?: number | null;
  idTramoCarga: number | null;
  tipoGratificacion: string | null;
  gratificacionProporcional: boolean | null;
  semanaCorridaActiva?: boolean | null;
  /** Días de la semana que trabaja: 1 es lunes y 7, domingo. */
  semanaCorridaDiasLaborables?: readonly number[] | null;
  zonaExtremaActiva?: boolean | null;
  /** Porcentaje de zona, ya aumentado en 40 % (Ley 19.354). */
  zonaExtremaPorcentaje?: number | null;
  /** Fecha de ingreso del contrato ('YYYY-MM-DD'); acota dias trabajados del periodo. */
  fechaIngreso?: string | null;
  /** Fecha de retiro/termino del contrato ('YYYY-MM-DD'); acota dias trabajados del periodo. */
  fechaRetiro?: string | null;
  /** Fecha de nacimiento ('YYYY-MM-DD'): menores de 18 sin seguro de cesantía. */
  fechaNacimiento?: string | null;
  /** Condición de pensionado (excluye del seguro de cesantía, salvo invalidez parcial). */
  pensionado?: boolean | null;
  pensionadoInvalidezParcial?: boolean | null;
  sexo?: string | null;
  /** Condiciones con respaldo en la ficha. */
  exentoCotizacionPension?: boolean | null;
  exencionPensionConRespaldo?: boolean | null;
  exencionPensionDesde?: string | null;
  exencionPensionHasta?: string | null;
  tecnicoExtranjeroExento?: boolean | null;
  /** Art. 22 inc. 2° del Código del Trabajo o casa particular puertas adentro. */
  sinLimiteJornada?: boolean | null;
  /** Calificación del puesto (Ley 19.404): suma cotización del trabajador y de la empresa. */
  tipoTrabajoPesado?: TipoTrabajoPesado | null;
  /** Ahorro previsional voluntario de la ficha; null si no tiene. */
  apv?: ApvTrabajadorSnapshot | null;
}

export interface EmpresaLey16744CalculoSnapshot {
  idEmpresa: number | null;
  idOrganismoAdministradorLey16744: number | null;
  tasaAdicionalDiferenciada: number | null;
  vigenciaInicio: string | null;
  vigenciaFin: string | null;
}

export interface EntradaMensualMotor {
  idEntrada: string | number;
  origen: EntradaMensualOrigen;
  origenId: string | number | null;
  periodo: string;
  idPersona: number;
  idContrato: number | null;
  idConcepto: number;
  tipoEntrada: EntradaMensualTipo;
  categoria: string | null;
  tipoMovimiento: string | null;
  cantidad: number | null;
  unidad: string | null;
  monto: number | null;
  moneda: string | null;
  estado: EntradaMensualEstado;
  afectaBase: boolean | null;
  /** Imponibilidad del haber/descuento segun snapshot del concepto; null = sin dato, el motor aplica su fallback. */
  imponible?: boolean | null;
  /** Tributabilidad del haber/descuento segun snapshot del concepto; null = sin dato, el motor aplica su fallback. */
  tributable?: boolean | null;
  metadata: Record<string, unknown>;
}

export interface MotorCalculoInput {
  periodo: string;
  preNomina: ProcesoMensualPreNominaPeriodo;
  prevalidacion: ProcesoMensualPrevalidacion;
  parametrosPeriodo: ParametroGeneral | null;
  catalogos: ParametrosGeneralesCatalogos;
  trabajadores: TrabajadorMotorCalculoSnapshot[];
  recurrentes: HaberDescuentoAsignacionPrevalidacionMensualFila[];
  entradasMensuales: EntradaMensualMotor[];
  empresaLey16744: EmpresaLey16744CalculoSnapshot | null;
  /** Renta imponible del último mes sin licencia, por idPersona (base de la RIMA). */
  rentasImponiblesMesAnterior?: ReadonlyMap<number, number>;
  /** La misma renta sin rebajarla al tope AFP: el tope del seguro de cesantía es más alto. */
  rentasCesantiaMesAnterior?: ReadonlyMap<number, number>;
  /**
   * CONC-02: método de descuento de ausencias de la empresa. Sin valor se usa BASE_30
   * (criterio histórico), de modo que un cálculo anterior se reproduce igual.
   */
  metodoDescuentoAusencias?: 'BASE_30' | 'DIAS_MES';
  /** ANT-01: anticipos del mes entregados con nóminas de anticipo, por idPersona. */
  anticiposNomina?: ReadonlyMap<number, AnticipoNominaTrabajador>;
}

export interface AnticipoNominaTrabajador {
  /** Lo que se descuenta: la liquidación del anticipo o lo ya pagado, lo que sea mayor. */
  monto: number;
  /** Parte de `monto` sin pago registrado. */
  sinPago: number;
  /** Anticipo calculado que aún no tiene liquidaciones: no se descuenta. */
  porCerrar: number;
}

export interface LiquidacionCalculada {
  periodo: string;
  idPersona: number;
  rut: string;
  nombreCompleto: string;
  haberesImponibles: LineaLiquidacionCalculada[];
  haberesNoImponibles: LineaLiquidacionCalculada[];
  descuentosLegales: LineaLiquidacionCalculada[];
  descuentosVoluntarios: LineaLiquidacionCalculada[];
  baseImponiblePrevisional: number;
  baseTributable: number;
  gratificacionLegal: number;
  asignacionFamiliar: number;
  cotizacionAfp: number;
  cotizacionSalud: number;
  cotizacionAfc: number;
  /** Aporte empleador al seguro de cesantía (Ley 19.728): cargo empleador, no descuenta al trabajador. */
  cotizacionAfcEmpleador: number;
  cotizacionSis: number;
  cotizacionSanna: number;
  cotizacionLey16744: number;
  /** Aportes del empleador de la reforma previsional (Ley 21.735): no afectan el líquido. */
  cotizacionRentabilidadProtegida?: number;
  cotizacionExpectativaVida?: number;
  cotizacionCuentaIndividualEmpleador?: number;
  /** Ley 19.404: parte de la empresa por trabajo pesado; la del trabajador va en sus descuentos. */
  cotizacionTrabajoPesadoEmpleador?: number;
  impuestoUnico: number;
  totalHaberes: number;
  totalDescuentos: number;
  liquidoAPago: number;
  issues: MotorCalculoIssue[];
  trazabilidad: MotorCalculoTrazabilidad[];
  estado: MotorCalculoEstadoTrabajador;
}

export interface MotorCalculoResumenPeriodo {
  totalTrabajadoresCalculados: number;
  totalBloqueados: number;
  totalConAdvertencias: number;
  totalHaberes: number;
  totalDescuentos: number;
  totalLiquidoPreliminar: number;
}

export interface MotorCalculoPeriodoResultado {
  periodo: string;
  estado: MotorCalculoEstadoPeriodo;
  generadoEn: string;
  resumen: MotorCalculoResumenPeriodo;
  liquidaciones: LiquidacionCalculada[];
  issues: MotorCalculoIssue[];
}

export type NominaCalculoSnapshotEstado =
  | 'borrador'
  | 'preliminar'
  | 'recalculado'
  | 'observado'
  | 'listo_para_revision'
  | 'aprobado_para_liquidacion'
  | 'anulado';

export type NominaCalculoSnapshotOrigen = 'preliminar' | 'manual' | 'recalculo';
export type NominaCalculoConceptoTipo = 'haber' | 'descuento' | 'cotizacion' | 'impuesto';
export type EstadoAprobacionOperativaPersistida = 'aprobado_operativamente';
export type NominaCierreOperativoEstado = 'cerrado_operativamente';

export interface AprobacionOperativaPersistida {
  estado: EstadoAprobacionOperativaPersistida;
  fecha: string;
  usuarioId: string | null;
  usuarioLabel: string | null;
  advertencias: string[];
  metadata: Record<string, unknown>;
}

export interface AprobarResultadoPreliminarOperativamenteParams {
  idCalculoPeriodo: number;
  periodo: string;
  advertencias: string[];
}

export interface NominaCierreOperativo {
  estado: NominaCierreOperativoEstado;
  fecha: string;
  usuarioId: string | null;
  usuarioLabel: string;
  observacion: string | null;
  metadata: Record<string, unknown>;
}

export interface CerrarNominaOperativamenteParams {
  idCalculoPeriodo: number;
  periodo: string;
  observacion?: string | null;
}

export interface ReabrirNominaOperativamenteParams {
  idCalculoPeriodo: number;
  periodo: string;
  observacion?: string | null;
  forzar?: boolean;
  metadata?: Record<string, unknown>;
}

/** Parametro congelado del periodo (snapshot auditable de lo usado por el motor). */
export interface NominaCalculoParametroSnapshot {
  idCalculoParametro?: number;
  idCalculoPeriodo?: number;
  grupo: string;
  clave: string;
  valor: string | null;
  valorNumerico: number | null;
  vigencia: string | null;
  origen: string;
}

export interface NominaCalculoConceptoSnapshot {
  idCalculoConcepto?: number;
  idCalculoTrabajador?: number;
  idConcepto: number | null;
  tipo: NominaCalculoConceptoTipo;
  nombreConceptoSnapshot: string;
  codigoLreSnapshot: string | null;
  monto: number;
  imponible: boolean;
  tributable: boolean;
  afectaLiquido: boolean;
  origen: string;
  trazabilidadJson: Record<string, unknown> | null;
}

export interface NominaCalculoIssueSnapshot {
  idIssue?: number;
  idCalculoPeriodo?: number;
  idCalculoTrabajador?: number | null;
  codigo: string;
  severidad: MotorCalculoSeveridad;
  origen: string;
  mensaje: string;
  campo: string | null;
  entidadId: number | string | null;
}

export interface NominaCalculoTrazabilidadSnapshot {
  idTrazabilidad?: number;
  idCalculoPeriodo?: number;
  idCalculoTrabajador?: number | null;
  codigo: string;
  origen: string;
  tablaFuente: string;
  campoFuente: string;
  vigenciaInicio: string | null;
  vigenciaFin: string | null;
  valorEntrada: number | string | Record<string, unknown> | unknown[] | null;
  formula: string;
  valorResultado: number | string | Record<string, unknown> | unknown[] | null;
  observacion: string | null;
}

export interface NominaCalculoTrabajadorSnapshot {
  idCalculoTrabajador?: number;
  idCalculoPeriodo?: number;
  idPersona: number;
  rut: string;
  nombreCompletoSnapshot: string;
  estado: MotorCalculoEstadoTrabajador;
  sueldoBase: number;
  baseImponiblePrevisional: number;
  baseTributable: number;
  totalHaberesImponibles: number;
  totalHaberesNoImponibles: number;
  totalDescuentosLegales: number;
  totalDescuentosVoluntarios: number;
  impuestoUnico: number;
  liquidoPreliminar: number;
  cotizacionAfp: number;
  cotizacionSalud: number;
  cotizacionAfc: number;
  cotizacionSis: number;
  cotizacionSanna: number;
  cotizacionLey16744Empleador: number;
  conceptos: NominaCalculoConceptoSnapshot[];
  issues: NominaCalculoIssueSnapshot[];
  trazabilidad: NominaCalculoTrazabilidadSnapshot[];
}

export interface BorradorPersistContext {
  entradasMensuales: EntradaMensualPeriodo[];
  resumenPrevalidacion: ProcesoMensualResumen | null;
  prevalidacionEstado: ProcesoMensualPrevalidacion['estado'] | null;
  trabajadoresPendientesRevision?: TrabajadorPendienteRevisionPeriodo[];
  bloqueos?: ProcesoMensualMensaje[];
  advertencias?: ProcesoMensualMensaje[];
}

export interface NominaCalculoPeriodoSnapshot {
  idCalculoPeriodo?: number;
  nominaPeriodoId?: string | null;
  periodo: string;
  idEmpresa: number | null;
  estado: NominaCalculoSnapshotEstado;
  fechaGeneracion: string;
  usuarioGenerador: string | null;
  totalTrabajadores: number;
  totalHaberes: number;
  totalDescuentos: number;
  totalLiquido: number;
  totalBloqueados: number;
  totalAdvertencias: number;
  versionMotor: string;
  hashSnapshot: string | null;
  /** Huella de los parametros congelados usados por el motor. */
  hashParametros?: string | null;
  /** Huella de las entradas mensuales usadas por el motor. */
  hashEntradas?: string | null;
  origen: NominaCalculoSnapshotOrigen;
  activo: boolean;
  reemplazadoPor: number | null;
  aprobacionOperativa: AprobacionOperativaPersistida | null;
  cierreOperativo: NominaCierreOperativo | null;
  reaperturaOperativa?: NominaReaperturaOperativa | null;
  anulacion?: NominaAnulacionOperativa | null;
  trabajadores: NominaCalculoTrabajadorSnapshot[];
  issues: NominaCalculoIssueSnapshot[];
  trazabilidad: NominaCalculoTrazabilidadSnapshot[];
  /** Parametros congelados del periodo (auditoria de lo usado por el motor). */
  parametros?: NominaCalculoParametroSnapshot[];
  /** Contexto rehidratable guardado en metadata del período (borrador). */
  borradorPersist?: BorradorPersistContext | null;
  /** Metadata cruda de cierre_operativo_metadata (p. ej. base de parámetros V2). */
  metadataOperativa?: Record<string, unknown> | null;
}

export interface NominaReaperturaOperativa {
  fecha: string;
  usuarioId: string | null;
  usuarioLabel: string | null;
  observacion: string | null;
  metadata: Record<string, unknown> | null;
}

export interface NominaAnulacionOperativa {
  fecha: string;
  usuarioId: string | null;
  usuarioLabel: string | null;
  observacion: string | null;
}

export interface GuardarSnapshotPreliminarResult {
  ok: boolean;
  snapshot: NominaCalculoPeriodoSnapshot | null;
  reemplazoSnapshotAnterior: boolean;
  hashSnapshot: string | null;
  issues: MotorCalculoIssue[];
}

export interface NominaSnapshotCompletoResumen {
  totalConceptos: number;
  totalObservaciones: number;
  totalTrazas: number;
  totalTrabajadoresSinDetalle: number;
  esActivoVigente: boolean;
  fueReemplazado: boolean;
}

export interface NominaSnapshotCompletoView {
  cabecera: NominaCalculoPeriodoSnapshot;
  trabajadores: NominaCalculoTrabajadorSnapshot[];
  conceptos: NominaCalculoConceptoSnapshot[];
  observaciones: NominaCalculoIssueSnapshot[];
  trazabilidad: NominaCalculoTrazabilidadSnapshot[];
  aprobacionOperativa: AprobacionOperativaPersistida | null;
  cierreOperativo: NominaCierreOperativo | null;
  resumen: NominaSnapshotCompletoResumen;
}

export type MotorCatalogosLegales = {
  afp: AfpParametro[];
  salud: IsapreParametro[];
  afc: AfcParametro[];
  ley16744: Ley16744Parametro[];
  impuestoUnico: TablaImpuestoUnicoParametro[];
};

export function trabajadorSnapshotDesdeFicha(
  ficha: EmpleadoFichaDetalle,
  monedas: readonly MonedaCatalogo[],
): TrabajadorMotorCalculoSnapshot {
  const contrato = ficha.formValue.contrato;
  const previsionSalud = ficha.formValue.previsionSalud;
  const perfilLaboral = ficha.formValue.perfilLaboral as Record<string, unknown> | undefined;
  const asNumber = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const asString = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
  return {
    idPersona: ficha.id,
    idContrato: ficha.idContrato,
    rut: ficha.rut,
    nombreCompleto: ficha.nombre,
    estado: ficha.estado,
    aptoParaRemuneraciones: ficha.aptoParaRemuneraciones,
    sueldoBase: asNumber(contrato['sueldoBase']) ?? ficha.sueldoBase ?? null,
    tipoContrato: asString(contrato['tipoContrato']),
    idAfp: asNumber(previsionSalud['idAfp']),
    idSalud: asNumber(previsionSalud['idSalud']),
    valorPlanSalud: asNumber(previsionSalud['valorPlan']),
    monedaPlanSalud: resolverMonedaPlanSalud(asNumber(previsionSalud['idMonedaPlan']), monedas),
    adicionalGesUf: asNumber(previsionSalud['adicionalAugeGes']),
    horasSemanales: asNumber(contrato['horasSemanales']) ?? asNumber(contrato['jornadaSemanal']),
    cargasFamiliares: asNumber(contrato['cargasFamiliares']) ?? asNumber(contrato['cargas']),
    cargasInvalidas: asNumber(contrato['cargasInvalidas']),
    idTramoCarga: asNumber(contrato['idTramoCarga']),
    tipoGratificacion: asString(contrato['tipoGratificacion']),
    gratificacionProporcional:
      typeof contrato['gratificacionProporcional'] === 'boolean'
        ? contrato['gratificacionProporcional']
        : null,
    semanaCorridaActiva: contrato['semanaCorridaActiva'] === true,
    semanaCorridaDiasLaborables: Array.isArray(contrato['semanaCorridaDiasLaborables'])
      ? contrato['semanaCorridaDiasLaborables'].map(Number)
      : [],
    zonaExtremaActiva: contrato['zonaExtremaActiva'] === true,
    zonaExtremaPorcentaje: asNumber(contrato['zonaExtremaPorcentaje']),
    fechaIngreso: asString(contrato['fechaIngreso']) ?? asString(ficha.fechaIngreso),
    fechaRetiro: asString(contrato['fechaTermino']) ?? asString(contrato['fechaRetiro']),
    fechaNacimiento: asString(ficha.formValue.datosPersonales?.['fechaNacimiento']),
    pensionado:
      perfilLaboral?.['pensionado'] === true || perfilLaboral?.['pensionadoInvalidezTotal'] === true,
    pensionadoInvalidezParcial: perfilLaboral?.['pensionadoInvalidezParcial'] === true,
    sexo: asString(ficha.formValue.datosPersonales?.['sexo']),
    exentoCotizacionPension: perfilLaboral?.['exentoCotizacionPension'] === true,
    exencionPensionConRespaldo: perfilLaboral?.['respaldoRegistrado'] === true,
    exencionPensionDesde: asString(perfilLaboral?.['vigenciaInicio']),
    exencionPensionHasta: asString(perfilLaboral?.['vigenciaFin']),
    tecnicoExtranjeroExento: perfilLaboral?.['tecnicoExtranjeroExento'] === true,
    sinLimiteJornada:
      contrato['excluidoLimiteJornada'] === true ||
      (contrato['tipoContrato'] === 'CASA_PARTICULAR' &&
        contrato['casaParticularModalidad'] === 'PUERTAS_ADENTRO'),
    tipoTrabajoPesado: normalizarTipoTrabajoPesado(contrato['tipoTrabajoPesado']),
    apv:
      previsionSalud['tieneApv'] === true
        ? {
            idInstitucion: asNumber(previsionSalud['idInstitucionApv']),
            valor: asNumber(previsionSalud['montoApv']) ?? 0,
            moneda: resolverMonedaPlanSalud(asNumber(previsionSalud['idMonedaApv']), monedas),
            regimen: normalizarRegimenApv(previsionSalud['regimenApv']),
          }
        : null,
  };
}
