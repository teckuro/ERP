import { EmpleadoCatalogOption, EmpleadoFormCatalogos } from '../models/empleado-catalogos.model';
import { EmpleadoFormGroup } from '../models/empleado-form.model';
import {
  EmpleadoSexo,
  TipoContrato,
  TipoEstadoCivil,
  TipoGratificacion,
  TipoRegimenPrevisional,
} from '../models/empleado.model';
import { CrearEmpleadoPayload } from '../models/empleado-payload.model';
import {
  CONDICIONES_TRABAJADOR_UI,
  CondicionTrabajadorPayload,
} from '../models/empleado-perfil-laboral.model';
import { cargasPorTipo, indefinidoDesde } from '../rules/contrato-previred.rules';
import { requiereSaludEnFicha } from '../rules/sin-prevision.rules';
import { normalizeText } from '../utils/empleado-form.helpers';

function pickFirstCatalogId(options: EmpleadoCatalogOption[], label: string): number {
  const v = options[0]?.value;
  if (typeof v !== 'number' || Number.isNaN(v)) {
    throw new Error(`El catálogo de ${label} no está disponible.`);
  }
  return v;
}

function resolveTipoPrevisionFromRaw(
  tipoRaw: TipoRegimenPrevisional | null,
): TipoRegimenPrevisional {
  return tipoRaw === 'AFP' || tipoRaw === 'IPS' || tipoRaw === 'NINGUNA' ? tipoRaw : 'NINGUNA';
}

type EmpleadoFormRawValue = ReturnType<EmpleadoFormGroup['getRawValue']>;

interface ResolveEmpleadoCatalogFallbacksOptions {
  /** Borrador: permite número de cuenta técnico si falta. Finalize honorarios: exige datos reales. */
  allowPlaceholderCuenta?: boolean;
  requireBancoEnFinalize?: boolean;
}

interface EmpleadoCatalogFallbacksResolved {
  today: string;
  fechaIngreso: string;
  fechaContrato: string;
  tipoContrato: TipoContrato;
  idTipoTrabajador: number;
  idTipoJornada: number;
  idPais: number;
  idComuna: number;
  tipoPrevision: TipoRegimenPrevisional;
  idRegimenPrevisional: number | null;
  idBanco: number;
  idTipoCuentaBancaria: number;
  numeroCuenta: string;
}

function resolveEmpleadoCatalogFallbacks(
  rawValue: EmpleadoFormRawValue,
  catalogos: EmpleadoFormCatalogos,
  options: ResolveEmpleadoCatalogFallbacksOptions = {},
): EmpleadoCatalogFallbacksResolved {
  const today = new Date().toISOString().slice(0, 10);
  const tipoPrevision = resolveTipoPrevisionFromRaw(rawValue.previsionSalud.tipoRegimenPrevisional);
  const fechaIngreso = rawValue.contrato.fechaIngreso?.trim()
    ? rawValue.contrato.fechaIngreso
    : today;
  const fechaContrato = rawValue.contrato.fechaContrato?.trim()
    ? rawValue.contrato.fechaContrato
    : fechaIngreso;

  const idTipoTrabajador =
    rawValue.contrato.idTipoTrabajador && rawValue.contrato.idTipoTrabajador > 0
      ? rawValue.contrato.idTipoTrabajador
      : pickFirstCatalogId(catalogos.tiposTrabajador, 'tipo de trabajador');
  const idTipoJornada =
    rawValue.contrato.idTipoJornada && rawValue.contrato.idTipoJornada > 0
      ? rawValue.contrato.idTipoJornada
      : pickFirstCatalogId(catalogos.tiposJornada, 'tipo de jornada');
  const idPais =
    rawValue.datosPersonales.idPais && rawValue.datosPersonales.idPais > 0
      ? rawValue.datosPersonales.idPais
      : pickFirstCatalogId(catalogos.paises, 'pais');
  const idComuna =
    rawValue.contacto.idComuna && rawValue.contacto.idComuna > 0
      ? rawValue.contacto.idComuna
      : pickFirstCatalogId(catalogos.comunas, 'comuna');

  const idRegimenPrevisional =
    tipoPrevision === 'NINGUNA'
      ? null
      : resolveRegimenPrevisionalId(tipoPrevision, catalogos.regimenesPrevisionales);

  let idBanco: number;
  let idTipoCuentaBancaria: number;
  let numeroCuenta: string;

  if (options.requireBancoEnFinalize) {
    idBanco = requireSelection(rawValue.bancario.idBanco, 'el banco de pago');
    idTipoCuentaBancaria = requireSelection(
      rawValue.bancario.idTipoCuentaBancaria,
      'el tipo de cuenta bancaria',
    );
    numeroCuenta = requireText(rawValue.bancario.numeroCuenta, 'el número de cuenta bancaria');
  } else {
    idBanco =
      rawValue.bancario.idBanco && rawValue.bancario.idBanco > 0
        ? rawValue.bancario.idBanco
        : pickFirstCatalogId(catalogos.bancos, 'banco');
    idTipoCuentaBancaria =
      rawValue.bancario.idTipoCuentaBancaria && rawValue.bancario.idTipoCuentaBancaria > 0
        ? rawValue.bancario.idTipoCuentaBancaria
        : pickFirstCatalogId(catalogos.tiposCuentaBancaria, 'tipo de cuenta');
    const numeroCuentaRaw = rawValue.bancario.numeroCuenta.trim();
    numeroCuenta =
      numeroCuentaRaw.length > 0
        ? numeroCuentaRaw
        : options.allowPlaceholderCuenta
          ? `DRAFT-${String(Date.now() % 1_000_000_000_000).padStart(12, '0')}`
          : '';
  }

  return {
    today,
    fechaIngreso,
    fechaContrato,
    tipoContrato: rawValue.contrato.tipoContrato ?? 'INDEFINIDO',
    idTipoTrabajador,
    idTipoJornada,
    idPais,
    idComuna,
    tipoPrevision,
    idRegimenPrevisional,
    idBanco,
    idTipoCuentaBancaria,
    numeroCuenta,
  };
}

/** Finalizar alta en modalidad honorarios: paridad con borrador en campos no aplicables. */
function mapEmpleadoFormToPayloadHonorarios(
  form: EmpleadoFormGroup,
  catalogos: EmpleadoFormCatalogos,
): CrearEmpleadoPayload {
  const rawValue = form.getRawValue();
  const fb = resolveEmpleadoCatalogFallbacks(rawValue, catalogos, {
    requireBancoEnFinalize: true,
  });

  return {
    origenCreacion: 'avanzado',
    rut: rawValue.datosPersonales.rut,
    nombres: rawValue.datosPersonales.nombres,
    apellidoPaterno: rawValue.datosPersonales.apellidoPaterno,
    apellidoMaterno: rawValue.datosPersonales.apellidoMaterno,
    fechaNacimiento: rawValue.datosPersonales.fechaNacimiento,
    sexo: requireSexo(rawValue.datosPersonales.sexo),
    estadoCivil: requireEstadoCivil(rawValue.datosPersonales.estadoCivil),
    pasaporte: rawValue.datosPersonales.pasaporte.trim() || null,
    idPais: requireSelection(rawValue.datosPersonales.idPais, 'el país'),
    email: rawValue.contacto.email,
    telefono: rawValue.contacto.telefono,
    direccion: rawValue.contacto.direccion,
    numeroDireccion: rawValue.contacto.numeroDireccion.trim() || null,
    departamentoDireccion: rawValue.contacto.departamentoDireccion.trim() || null,
    observacionesDireccion: rawValue.contacto.observacionesDireccion.trim() || null,
    idComuna: fb.idComuna,
    idSucursal: rawValue.contrato.idSucursal,
    idDepartamentoEmpresa: rawValue.contrato.idDepartamentoEmpresa,
    idCentroCosto: rawValue.contrato.idCentroCosto,
    relacionLaboral: 'HONORARIOS',
    cargo: requireText(rawValue.contrato.cargo, 'el servicio o función del prestador'),
    fechaContrato: fb.fechaContrato,
    tipoContrato: fb.tipoContrato,
    idTipoTrabajador: fb.idTipoTrabajador,
    idTipoJornada: fb.idTipoJornada,
    seguroCesantia: false,
    excluidoLimiteJornada: false,
    causalExclusionJornada: null,
    justificacionExclusionJornada: null,
    tipoTrabajoPesado: null,
    casaParticularModalidad: null,
    casaParticularLabores: null,
    casaParticularDomicilioEspecifico: null,
    casaParticularAsistenciaCuidado: false,
    casaParticularRegistroDtEstado: null,
    casaParticularRegistroDtFecha: null,
    casaParticularRegistroDtFolio: null,
    fechaIngreso: fb.fechaIngreso,
    fechaTermino: null,
    indefinidoDesde: null,
    causalTerminoLre: null,
    sueldoBase: requireNumber(rawValue.contrato.sueldoBase, 'el monto bruto de honorarios'),
    idMoneda: requireSelection(rawValue.contrato.idMoneda, 'la moneda del monto bruto de honorarios'),
    sueldoVariable: false,
    horasSemanales: 0,
    cargas: 0,
    cargasMaternales: 0,
    cargasInvalidas: 0,
    diasSemanales: 0,
    distribucionJornada: null,
    tiempoColacionMinutos: null,
    tipoGratificacion: rawValue.contrato.tipoGratificacion ?? 'LEGAL_ART_50',
    gratificacionProporcional: false,
    semanaCorridaActiva: false,
    semanaCorridaDiasLaborables: [],
    zonaExtremaActiva: false,
    zonaExtremaTerritorio: null,
    zonaExtremaPorcentaje: null,
    estado: 'activo',
    idTramoCarga: null,
    condicionesTrabajador: [],
    tipoPrevision: fb.tipoPrevision,
    idRegimenPrevisional: fb.idRegimenPrevisional,
    idAfp: null,
    idMonedaCuenta2: null,
    valorCuenta2: null,
    idEntidadPrevisionalIps: null,
    idExCajaPrevisional: null,
    idRegimenExCaja: null,
    nombreExCaja: null,
    regimenExCaja: null,
    tasaExCaja: null,
    idSalud: null,
    tipoSalud: null,
    idMonedaPlan: null,
    valorPlan: null,
    adicionalAugeGes: null,
    tieneApv: false,
    idInstitucionApv: null,
    idMonedaApv: null,
    montoApv: null,
    idFormaPagoApv: null,
    regimenApv: null,
    depositoConvenidoApvi: null,
    idBanco: fb.idBanco,
    idTipoCuentaBancaria: fb.idTipoCuentaBancaria,
    numeroCuenta: fb.numeroCuenta,
  };
}

export function mapEmpleadoFormToPayload(
  form: EmpleadoFormGroup,
  catalogos: EmpleadoFormCatalogos,
): CrearEmpleadoPayload {
  const rawValue = form.getRawValue();
  if (rawValue.contrato.relacionLaboral === 'HONORARIOS') {
    return mapEmpleadoFormToPayloadHonorarios(form, catalogos);
  }

  const tipoPrevision = requireTipoRegimenPrevisional(
    rawValue.previsionSalud.tipoRegimenPrevisional,
  );
  const tieneCuenta2 =
    tipoPrevision === 'AFP' &&
    (rawValue.previsionSalud.idMonedaCuenta2 !== null ||
      rawValue.previsionSalud.valorCuenta2 !== null);
  const requiereSalud = requiereSaludEnFicha(
    tipoPrevision,
    rawValue.perfilLaboral.tecnicoExtranjeroExento,
  );
  const tipoSalud = requiereSalud
    ? resolveTipoSalud(rawValue.previsionSalud.idSalud, catalogos)
    : null;
  const esFonasa = tipoSalud === 'FONASA';
  const tieneApvi = tipoPrevision === 'AFP' && rawValue.previsionSalud.tieneApv;

  return {
    origenCreacion: 'avanzado',
    rut: rawValue.datosPersonales.rut,
    nombres: rawValue.datosPersonales.nombres,
    apellidoPaterno: rawValue.datosPersonales.apellidoPaterno,
    apellidoMaterno: rawValue.datosPersonales.apellidoMaterno,
    fechaNacimiento: rawValue.datosPersonales.fechaNacimiento,
    sexo: requireSexo(rawValue.datosPersonales.sexo),
    estadoCivil: requireEstadoCivil(rawValue.datosPersonales.estadoCivil),
    pasaporte: rawValue.datosPersonales.pasaporte.trim() || null,
    idPais: requireSelection(rawValue.datosPersonales.idPais, 'el país'),
    email: rawValue.contacto.email,
    telefono: rawValue.contacto.telefono,
    direccion: rawValue.contacto.direccion,
    numeroDireccion: rawValue.contacto.numeroDireccion.trim() || null,
    departamentoDireccion: rawValue.contacto.departamentoDireccion.trim() || null,
    observacionesDireccion: rawValue.contacto.observacionesDireccion.trim() || null,
    idComuna: requireSelection(rawValue.contacto.idComuna, 'la comuna'),
    idSucursal: rawValue.contrato.idSucursal,
    idDepartamentoEmpresa: rawValue.contrato.idDepartamentoEmpresa,
    idCentroCosto: rawValue.contrato.idCentroCosto,
    relacionLaboral: rawValue.contrato.relacionLaboral,
    cargo: rawValue.contrato.cargo,
    fechaContrato: rawValue.contrato.fechaContrato,
    tipoContrato: requireTipoContrato(rawValue.contrato.tipoContrato),
    idTipoTrabajador: requireSelection(rawValue.contrato.idTipoTrabajador, 'el tipo de trabajador'),
    idTipoJornada: requireSelection(rawValue.contrato.idTipoJornada, 'el tipo de jornada'),
    seguroCesantia: rawValue.contrato.seguroCesantia,
    excluidoLimiteJornada: rawValue.contrato.excluidoLimiteJornada,
    causalExclusionJornada: rawValue.contrato.excluidoLimiteJornada
      ? rawValue.contrato.causalExclusionJornada
      : null,
    justificacionExclusionJornada: rawValue.contrato.excluidoLimiteJornada
      ? rawValue.contrato.justificacionExclusionJornada.trim() || null
      : null,
    tipoTrabajoPesado: rawValue.contrato.tipoTrabajoPesado,
    casaParticularModalidad: rawValue.contrato.tipoContrato === 'CASA_PARTICULAR'
      ? rawValue.contrato.casaParticularModalidad
      : null,
    casaParticularLabores: rawValue.contrato.tipoContrato === 'CASA_PARTICULAR'
      ? rawValue.contrato.casaParticularLabores.trim() || null
      : null,
    casaParticularDomicilioEspecifico: rawValue.contrato.tipoContrato === 'CASA_PARTICULAR'
      ? rawValue.contrato.casaParticularDomicilioEspecifico.trim() || null
      : null,
    casaParticularAsistenciaCuidado: rawValue.contrato.tipoContrato === 'CASA_PARTICULAR'
      ? rawValue.contrato.casaParticularAsistenciaCuidado
      : false,
    casaParticularRegistroDtEstado: rawValue.contrato.tipoContrato === 'CASA_PARTICULAR'
      ? rawValue.contrato.casaParticularRegistroDtEstado
      : null,
    casaParticularRegistroDtFecha:
      rawValue.contrato.tipoContrato === 'CASA_PARTICULAR' &&
      rawValue.contrato.casaParticularRegistroDtEstado === 'REGISTRADO'
        ? rawValue.contrato.casaParticularRegistroDtFecha || null
        : null,
    casaParticularRegistroDtFolio:
      rawValue.contrato.tipoContrato === 'CASA_PARTICULAR' &&
      rawValue.contrato.casaParticularRegistroDtEstado === 'REGISTRADO'
        ? rawValue.contrato.casaParticularRegistroDtFolio.trim() || null
        : null,
    fechaIngreso: rawValue.contrato.fechaIngreso,
    fechaTermino: rawValue.contrato.fechaTermino || null,
    indefinidoDesde: indefinidoDesde(rawValue.contrato),
    causalTerminoLre: rawValue.contrato.fechaTermino ? rawValue.contrato.causalTerminoLre : null,
    sueldoBase: rawValue.contrato.sueldoBase ?? 0,
    idMoneda: rawValue.contrato.idMoneda,
    sueldoVariable: rawValue.contrato.sueldoVariable,
    horasSemanales: rawValue.contrato.horasSemanales ?? 0,
    cargas: rawValue.contrato.cargas ?? 0,
    ...cargasPorTipo(rawValue.contrato),
    diasSemanales: rawValue.contrato.diasSemanales ?? 0,
    distribucionJornada: rawValue.contrato.distribucionJornada.trim() || null,
    tiempoColacionMinutos: rawValue.contrato.tiempoColacionMinutos,
    tipoGratificacion: requireTipoGratificacion(rawValue.contrato.tipoGratificacion),
    gratificacionProporcional: rawValue.contrato.gratificacionProporcional,
    semanaCorridaActiva: rawValue.contrato.semanaCorridaActiva,
    semanaCorridaDiasLaborables: rawValue.contrato.semanaCorridaActiva
      ? requireNonEmptyArray(
          rawValue.contrato.semanaCorridaDiasLaborables,
          'al menos un dia laborable',
        )
      : [],
    zonaExtremaActiva: rawValue.contrato.zonaExtremaActiva,
    zonaExtremaTerritorio: rawValue.contrato.zonaExtremaActiva
      ? requireText(rawValue.contrato.zonaExtremaTerritorio, 'el territorio de zona extrema')
      : null,
    zonaExtremaPorcentaje: rawValue.contrato.zonaExtremaActiva
      ? requireNumber(rawValue.contrato.zonaExtremaPorcentaje, 'el porcentaje de zona extrema')
      : null,
    estado: 'activo',
    idTramoCarga: rawValue.contrato.idTramoCarga,
    condicionesTrabajador: mapCondicionesTrabajadorFromFormValue(rawValue),
    tipoPrevision,
    idRegimenPrevisional: resolveRegimenPrevisionalId(
      tipoPrevision,
      catalogos.regimenesPrevisionales,
    ),
    idAfp:
      tipoPrevision === 'AFP' ? requireSelection(rawValue.previsionSalud.idAfp, 'la AFP') : null,
    idMonedaCuenta2: tieneCuenta2
      ? requireSelection(rawValue.previsionSalud.idMonedaCuenta2, 'la moneda de Cuenta 2')
      : null,
    valorCuenta2: tieneCuenta2
      ? requireNumber(rawValue.previsionSalud.valorCuenta2, 'el valor de Cuenta 2')
      : null,
    idEntidadPrevisionalIps:
      tipoPrevision === 'IPS'
        ? requireSelection(
            rawValue.previsionSalud.idEntidadPrevisionalIps,
            'la entidad previsional IPS',
          )
        : null,
    idExCajaPrevisional:
      tipoPrevision === 'IPS'
        ? requireSelection(rawValue.previsionSalud.idExCajaPrevisional, 'la Ex-Caja')
        : null,
    idRegimenExCaja:
      tipoPrevision === 'IPS'
        ? requireSelection(rawValue.previsionSalud.idRegimenExCaja, 'el régimen Ex-Caja')
        : null,
    nombreExCaja:
      tipoPrevision === 'IPS'
        ? requireText(rawValue.previsionSalud.nombreExCaja, 'el nombre Ex-Caja')
        : null,
    regimenExCaja:
      tipoPrevision === 'IPS'
        ? requireText(rawValue.previsionSalud.regimenExCaja, 'el régimen Ex-Caja')
        : null,
    tasaExCaja:
      tipoPrevision === 'IPS'
        ? requireNumber(rawValue.previsionSalud.tasaExCaja, 'la tasa Ex-Caja')
        : null,
    idSalud: requiereSalud
      ? requireSelection(rawValue.previsionSalud.idSalud, 'la institución de salud')
      : null,
    tipoSalud,
    idMonedaPlan: requiereSalud
      ? requireSelection(rawValue.previsionSalud.idMonedaPlan, 'la moneda del plan de salud')
      : null,
    valorPlan: requiereSalud
      ? esFonasa
        ? 0
        : requireNumber(rawValue.previsionSalud.valorPlan, 'el valor del plan de salud')
      : null,
    adicionalAugeGes: requiereSalud && !esFonasa
      ? requireNumber(rawValue.previsionSalud.adicionalAugeGes, 'el adicional plan Auge')
      : requiereSalud
        ? 0
        : null,
    tieneApv: tieneApvi,
    idInstitucionApv: tieneApvi
      ? requireSelection(rawValue.previsionSalud.idInstitucionApv, 'la institución APVI')
      : null,
    idMonedaApv: tieneApvi
      ? requireSelection(rawValue.previsionSalud.idMonedaApv, 'la moneda APVI')
      : null,
    montoApv: tieneApvi ? requireNumber(rawValue.previsionSalud.montoApv, 'el valor APVI') : null,
    idFormaPagoApv: tieneApvi
      ? requireSelection(rawValue.previsionSalud.idFormaPagoApv, 'la forma de pago APVI')
      : null,
    regimenApv: tieneApvi ? rawValue.previsionSalud.regimenApv : null,
    depositoConvenidoApvi: tieneApvi
      ? requireNumber(rawValue.previsionSalud.depositoConvenidoApvi, 'el depósito convenido APVI')
      : null,
    idBanco: requireSelection(rawValue.bancario.idBanco, 'el banco'),
    idTipoCuentaBancaria: requireSelection(
      rawValue.bancario.idTipoCuentaBancaria,
      'el tipo de cuenta bancaria',
    ),
    numeroCuenta: rawValue.bancario.numeroCuenta,
  };
}

export function mapEmpleadoFormToPayloadBasico(form: EmpleadoFormGroup): CrearEmpleadoPayload {
  const rawValue = form.getRawValue();
  const today = new Date().toISOString().slice(0, 10);

  return {
    origenCreacion: 'basico',
    rut: rawValue.datosPersonales.rut,
    nombres: rawValue.datosPersonales.nombres,
    apellidoPaterno: rawValue.datosPersonales.apellidoPaterno,
    apellidoMaterno: rawValue.datosPersonales.apellidoMaterno,
    fechaNacimiento: rawValue.datosPersonales.fechaNacimiento,
    sexo: requireSexo(rawValue.datosPersonales.sexo),
    estadoCivil: requireEstadoCivil(rawValue.datosPersonales.estadoCivil),
    pasaporte: rawValue.datosPersonales.pasaporte.trim() || null,
    cargas: 0,
    cargasMaternales: 0,
    cargasInvalidas: 0,
    email: rawValue.contacto.email,
    telefono: rawValue.contacto.telefono,
    direccion: rawValue.contacto.direccion,
    numeroDireccion: rawValue.contacto.numeroDireccion.trim() || null,
    departamentoDireccion: rawValue.contacto.departamentoDireccion.trim() || null,
    observacionesDireccion: rawValue.contacto.observacionesDireccion.trim() || null,
    idComuna: rawValue.contacto.idComuna,
    idPais: requireSelection(rawValue.datosPersonales.idPais, 'el país'),
    idSucursal: null,
    idDepartamentoEmpresa: null,
    idCentroCosto: null,
    relacionLaboral: 'CONTRATO',
    cargo: 'Sin cargo',
    fechaContrato: today,
    tipoContrato: 'INDEFINIDO',
    idTipoTrabajador: 0,
    idTipoJornada: 0,
    seguroCesantia: false,
    excluidoLimiteJornada: false,
    causalExclusionJornada: null,
    justificacionExclusionJornada: null,
    tipoTrabajoPesado: null,
    casaParticularModalidad: null,
    casaParticularLabores: null,
    casaParticularDomicilioEspecifico: null,
    casaParticularAsistenciaCuidado: false,
    casaParticularRegistroDtEstado: null,
    casaParticularRegistroDtFecha: null,
    casaParticularRegistroDtFolio: null,
    fechaIngreso: today,
    fechaTermino: null,
    indefinidoDesde: null,
    causalTerminoLre: null,
    sueldoBase: 0,
    idMoneda: null,
    sueldoVariable: false,
    horasSemanales: 0,
    diasSemanales: 0,
    distribucionJornada: null,
    tiempoColacionMinutos: null,
    tipoGratificacion: 'LEGAL_ART_50',
    gratificacionProporcional: false,
    semanaCorridaActiva: false,
    semanaCorridaDiasLaborables: [],
    zonaExtremaActiva: false,
    zonaExtremaTerritorio: null,
    zonaExtremaPorcentaje: null,
    estado: 'en_proceso',
    idTramoCarga: null,
    condicionesTrabajador: [],
    tipoPrevision: 'NINGUNA',
    idRegimenPrevisional: null,
    idAfp: null,
    idMonedaCuenta2: null,
    valorCuenta2: null,
    idEntidadPrevisionalIps: null,
    idExCajaPrevisional: null,
    idRegimenExCaja: null,
    nombreExCaja: null,
    regimenExCaja: null,
    tasaExCaja: null,
    idSalud: null,
    tipoSalud: null,
    idMonedaPlan: null,
    valorPlan: null,
    adicionalAugeGes: null,
    tieneApv: false,
    idInstitucionApv: null,
    idMonedaApv: null,
    montoApv: null,
    idFormaPagoApv: null,
    regimenApv: null,
    depositoConvenidoApvi: null,
    idBanco: 0,
    idTipoCuentaBancaria: 0,
    numeroCuenta: '',
  };
}

/**
 * Payload para guardar borrador de creación avanzada: tolera campos incompletos usando
 * defaults de catálogo solo donde la persistencia lo exige (no reemplaza validación final Paso 9).
 */
export function mapEmpleadoFormToPayloadBorrador(
  form: EmpleadoFormGroup,
  catalogos: EmpleadoFormCatalogos,
): CrearEmpleadoPayload {
  const rawValue = form.getRawValue();
  const fb = resolveEmpleadoCatalogFallbacks(rawValue, catalogos, {
    allowPlaceholderCuenta: true,
  });

  const tipoPrevision = fb.tipoPrevision;
  const idRegimenPrevisional = fb.idRegimenPrevisional;

  const tieneCuenta2 =
    tipoPrevision === 'AFP' &&
    (rawValue.previsionSalud.idMonedaCuenta2 !== null ||
      rawValue.previsionSalud.valorCuenta2 !== null);
  const requiereSalud = requiereSaludEnFicha(
    tipoPrevision,
    rawValue.perfilLaboral.tecnicoExtranjeroExento,
  );
  const tipoSalud = requiereSalud
    ? resolveTipoSalud(rawValue.previsionSalud.idSalud, catalogos)
    : null;
  const esFonasa = tipoSalud === 'FONASA';
  const tieneApvi = tipoPrevision === 'AFP' && rawValue.previsionSalud.tieneApv === true;

  return {
    origenCreacion: 'avanzado',
    rut: rawValue.datosPersonales.rut,
    nombres: rawValue.datosPersonales.nombres,
    apellidoPaterno: rawValue.datosPersonales.apellidoPaterno,
    apellidoMaterno: rawValue.datosPersonales.apellidoMaterno,
    fechaNacimiento: rawValue.datosPersonales.fechaNacimiento,
    sexo: requireSexo(rawValue.datosPersonales.sexo),
    estadoCivil: requireEstadoCivil(rawValue.datosPersonales.estadoCivil),
    pasaporte: rawValue.datosPersonales.pasaporte.trim() || null,
    idPais: fb.idPais,
    email: rawValue.contacto.email,
    telefono: rawValue.contacto.telefono,
    direccion: (rawValue.contacto.direccion || '—').trim() || '—',
    numeroDireccion: rawValue.contacto.numeroDireccion.trim() || null,
    departamentoDireccion: rawValue.contacto.departamentoDireccion.trim() || null,
    observacionesDireccion: rawValue.contacto.observacionesDireccion.trim() || null,
    idComuna: fb.idComuna,
    idSucursal: rawValue.contrato.idSucursal,
    idDepartamentoEmpresa: rawValue.contrato.idDepartamentoEmpresa,
    idCentroCosto: rawValue.contrato.idCentroCosto,
    relacionLaboral: rawValue.contrato.relacionLaboral,
    cargo: (rawValue.contrato.cargo || 'Sin cargo').trim() || 'Sin cargo',
    fechaContrato: fb.fechaContrato,
    tipoContrato: fb.tipoContrato,
    idTipoTrabajador: fb.idTipoTrabajador,
    idTipoJornada: fb.idTipoJornada,
    seguroCesantia: rawValue.contrato.seguroCesantia,
    excluidoLimiteJornada: rawValue.contrato.excluidoLimiteJornada,
    causalExclusionJornada: rawValue.contrato.excluidoLimiteJornada
      ? rawValue.contrato.causalExclusionJornada
      : null,
    justificacionExclusionJornada: rawValue.contrato.excluidoLimiteJornada
      ? rawValue.contrato.justificacionExclusionJornada.trim() || null
      : null,
    tipoTrabajoPesado: rawValue.contrato.tipoTrabajoPesado,
    casaParticularModalidad: rawValue.contrato.tipoContrato === 'CASA_PARTICULAR'
      ? rawValue.contrato.casaParticularModalidad
      : null,
    casaParticularLabores: rawValue.contrato.tipoContrato === 'CASA_PARTICULAR'
      ? rawValue.contrato.casaParticularLabores.trim() || null
      : null,
    casaParticularDomicilioEspecifico: rawValue.contrato.tipoContrato === 'CASA_PARTICULAR'
      ? rawValue.contrato.casaParticularDomicilioEspecifico.trim() || null
      : null,
    casaParticularAsistenciaCuidado: rawValue.contrato.tipoContrato === 'CASA_PARTICULAR'
      ? rawValue.contrato.casaParticularAsistenciaCuidado
      : false,
    casaParticularRegistroDtEstado: rawValue.contrato.tipoContrato === 'CASA_PARTICULAR'
      ? rawValue.contrato.casaParticularRegistroDtEstado
      : null,
    casaParticularRegistroDtFecha:
      rawValue.contrato.tipoContrato === 'CASA_PARTICULAR' &&
      rawValue.contrato.casaParticularRegistroDtEstado === 'REGISTRADO'
        ? rawValue.contrato.casaParticularRegistroDtFecha || null
        : null,
    casaParticularRegistroDtFolio:
      rawValue.contrato.tipoContrato === 'CASA_PARTICULAR' &&
      rawValue.contrato.casaParticularRegistroDtEstado === 'REGISTRADO'
        ? rawValue.contrato.casaParticularRegistroDtFolio.trim() || null
        : null,
    fechaIngreso: fb.fechaIngreso,
    fechaTermino: rawValue.contrato.fechaTermino || null,
    indefinidoDesde: indefinidoDesde(rawValue.contrato),
    causalTerminoLre: rawValue.contrato.fechaTermino ? rawValue.contrato.causalTerminoLre : null,
    sueldoBase: rawValue.contrato.sueldoBase ?? 0,
    idMoneda: rawValue.contrato.idMoneda,
    sueldoVariable: rawValue.contrato.sueldoVariable,
    horasSemanales: rawValue.contrato.horasSemanales ?? 0,
    diasSemanales: rawValue.contrato.diasSemanales ?? 0,
    distribucionJornada: rawValue.contrato.distribucionJornada.trim() || null,
    tiempoColacionMinutos: rawValue.contrato.tiempoColacionMinutos,
    tipoGratificacion: rawValue.contrato.tipoGratificacion ?? 'LEGAL_ART_50',
    gratificacionProporcional: rawValue.contrato.gratificacionProporcional,
    semanaCorridaActiva: rawValue.contrato.semanaCorridaActiva,
    semanaCorridaDiasLaborables: rawValue.contrato.semanaCorridaActiva
      ? rawValue.contrato.semanaCorridaDiasLaborables ?? []
      : [],
    zonaExtremaActiva: rawValue.contrato.zonaExtremaActiva,
    zonaExtremaTerritorio: rawValue.contrato.zonaExtremaActiva
      ? rawValue.contrato.zonaExtremaTerritorio.trim() || null
      : null,
    zonaExtremaPorcentaje: rawValue.contrato.zonaExtremaActiva
      ? rawValue.contrato.zonaExtremaPorcentaje
      : null,
    estado: 'borrador',
    idTramoCarga: rawValue.contrato.idTramoCarga,
    condicionesTrabajador: mapCondicionesTrabajadorFromFormValue(rawValue),
    cargas: rawValue.contrato.cargas ?? 0,
    ...cargasPorTipo(rawValue.contrato),
    tipoPrevision,
    idRegimenPrevisional,
    idAfp: tipoPrevision === 'AFP' ? rawValue.previsionSalud.idAfp : null,
    idMonedaCuenta2: tieneCuenta2 ? rawValue.previsionSalud.idMonedaCuenta2 : null,
    valorCuenta2: tieneCuenta2 ? rawValue.previsionSalud.valorCuenta2 : null,
    idEntidadPrevisionalIps:
      tipoPrevision === 'IPS' ? rawValue.previsionSalud.idEntidadPrevisionalIps : null,
    idExCajaPrevisional: tipoPrevision === 'IPS' ? rawValue.previsionSalud.idExCajaPrevisional : null,
    idRegimenExCaja: tipoPrevision === 'IPS' ? rawValue.previsionSalud.idRegimenExCaja : null,
    nombreExCaja: tipoPrevision === 'IPS' ? rawValue.previsionSalud.nombreExCaja || null : null,
    regimenExCaja: tipoPrevision === 'IPS' ? rawValue.previsionSalud.regimenExCaja || null : null,
    tasaExCaja: tipoPrevision === 'IPS' ? rawValue.previsionSalud.tasaExCaja : null,
    idSalud: requiereSalud ? rawValue.previsionSalud.idSalud : null,
    tipoSalud,
    idMonedaPlan: requiereSalud ? rawValue.previsionSalud.idMonedaPlan : null,
    valorPlan: requiereSalud ? (esFonasa ? 0 : rawValue.previsionSalud.valorPlan) : null,
    adicionalAugeGes: requiereSalud ? (esFonasa ? 0 : rawValue.previsionSalud.adicionalAugeGes) : null,
    tieneApv: tieneApvi,
    idInstitucionApv: tieneApvi ? rawValue.previsionSalud.idInstitucionApv : null,
    idMonedaApv: tieneApvi ? rawValue.previsionSalud.idMonedaApv : null,
    montoApv: tieneApvi ? rawValue.previsionSalud.montoApv : null,
    idFormaPagoApv: tieneApvi ? rawValue.previsionSalud.idFormaPagoApv : null,
    regimenApv: tieneApvi ? rawValue.previsionSalud.regimenApv : null,
    depositoConvenidoApvi: tieneApvi ? rawValue.previsionSalud.depositoConvenidoApvi : null,
    idBanco: fb.idBanco,
    idTipoCuentaBancaria: fb.idTipoCuentaBancaria,
    numeroCuenta: fb.numeroCuenta,
  };
}


export function mapCondicionesTrabajadorFromFormValue(
  rawValue: ReturnType<EmpleadoFormGroup['getRawValue']>,
): CondicionTrabajadorPayload[] {
  const perfil = rawValue.perfilLaboral;
  const vigenciaInicio = perfil.vigenciaInicio || rawValue.contrato.fechaIngreso || new Date().toISOString().slice(0, 10);
  const vigenciaFin = perfil.vigenciaFin.trim() || null;
  const observacion = perfil.observacion.trim() || null;

  return CONDICIONES_TRABAJADOR_UI
    .filter((condition) => perfil[condition.controlName])
    .map((condition) => ({
      codigo: condition.codigo,
      vigenciaInicio,
      vigenciaFin,
      respaldoRegistrado: perfil.respaldoRegistrado,
      observacion,
    }));
}

function resolveRegimenPrevisionalId(
  tipo: TipoRegimenPrevisional,
  regimenesPrevisionales: EmpleadoCatalogOption[],
): number | null {
  if (tipo === 'NINGUNA') {
    return null;
  }

  const regimen = regimenesPrevisionales.find(
    (option) => normalizeText(option.label) === normalizeText(tipo),
  );

  if (!regimen) {
    throw new Error(`No se encontró el catálogo para el régimen ${tipo}.`);
  }

  return regimen.value;
}

function resolveTipoSalud(
  idSalud: number | null,
  catalogos: EmpleadoFormCatalogos,
): 'FONASA' | 'ISAPRE' | string | null {
  const option = catalogos.entidadesSalud.find((item) => item.value === idSalud);
  const raw = `${option?.tipo ?? ''} ${option?.label ?? ''}`;
  const normalized = normalizeText(raw);

  if (normalized.includes('fonasa')) {
    return 'FONASA';
  }

  if (normalized.includes('isapre')) {
    return 'ISAPRE';
  }

  return option?.tipo ?? null;
}

function requireSexo(value: EmpleadoSexo | null): EmpleadoSexo {
  if (value === null) {
    throw new Error('Debe seleccionar el sexo.');
  }

  return value;
}

function requireEstadoCivil(value: TipoEstadoCivil | null): TipoEstadoCivil {
  if (value === null) {
    throw new Error('Debe seleccionar el estado civil.');
  }

  return value;
}

function requireTipoContrato(value: TipoContrato | null): TipoContrato {
  if (value === null) {
    throw new Error('Debe seleccionar el tipo de contrato.');
  }

  return value;
}

function requireTipoGratificacion(value: TipoGratificacion | null): TipoGratificacion {
  if (value === null) {
    throw new Error('Debe seleccionar el tipo de gratificación.');
  }

  return value;
}

function requireSelection(value: number | null, label: string): number {
  if (value === null) {
    throw new Error(`Debe seleccionar ${label}.`);
  }

  return value;
}

function requireTipoRegimenPrevisional(
  value: TipoRegimenPrevisional | null,
): TipoRegimenPrevisional {
  if (value === null) {
    throw new Error('Debe seleccionar el tipo de régimen previsional.');
  }

  return value;
}

function requireText(value: string, label: string): string {
  const normalized = value.trim();

  if (!normalized) {
    throw new Error(`Debe ingresar ${label}.`);
  }

  return normalized;
}

function requireNumber(value: number | null, label: string): number {
  if (value === null || Number.isNaN(value)) {
    throw new Error(`Debe ingresar ${label}.`);
  }

  return value;
}

function requireNonEmptyArray(value: number[], label: string): number[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(`Debe seleccionar ${label}.`);
  }

  return value;
}
