import type { EmpleadoFormCatalogos } from '../models/empleado-catalogos.model';
import type { EmpleadoFormGroup } from '../models/empleado-form.model';
import type { EmpleadoFichaDetalle } from '../models/empleado-listado.model';
import type { CrearEmpleadoPayload } from '../models/empleado-payload.model';
import type { TipoRegimenPrevisional } from '../models/empleado.model';
import { cargasPorTipo, indefinidoDesde } from '../rules/contrato-previred.rules';
import { requiereSaludEnFicha } from '../rules/sin-prevision.rules';
import { mapCondicionesTrabajadorFromFormValue } from './empleado-form.mapper';

export type FichaEmpleadoRaw = ReturnType<EmpleadoFormGroup['getRawValue']>;

export type CatalogosFichaPayload = Pick<
  EmpleadoFormCatalogos,
  'entidadesSalud' | 'monedas' | 'regimenesPrevisionales'
>;

/**
 * Payload con los datos **guardados** de la ficha, para evaluar su completitud (REQ-020).
 * No usa el formulario: sus valores por defecto y ediciones sin guardar no son datos de la ficha.
 * «En proceso» se evalúa como activo: el estado no es un dato que falte.
 */
export function mapFichaGuardadaToPayload(
  ficha: EmpleadoFichaDetalle,
  catalogos: CatalogosFichaPayload,
): CrearEmpleadoPayload {
  const raw = ficha.valoresGuardados as unknown as FichaEmpleadoRaw;

  return {
    ...mapFichaRawToPayload(raw, catalogos),
    // Al guardar se completan con un valor por defecto; aquí, si faltan, faltan.
    fechaContrato: raw.contrato.fechaContrato,
    fechaIngreso: raw.contrato.fechaIngreso,
    tipoContrato: raw.contrato.tipoContrato as CrearEmpleadoPayload['tipoContrato'],
    estado: ficha.estado === 'en_proceso' ? 'activo' : ficha.estado,
  };
}

/** Valores de la ficha (formulario o base) → payload de guardado y evaluación. */
export function mapFichaRawToPayload(
  raw: FichaEmpleadoRaw,
  catalogos: CatalogosFichaPayload,
): CrearEmpleadoPayload {
  const tipoPrevision = raw.previsionSalud.tipoRegimenPrevisional ?? 'NINGUNA';
  const requiereSalud = requiereSaludEnFicha(
    tipoPrevision,
    raw.perfilLaboral.tecnicoExtranjeroExento,
  );
  const tipoSalud = requiereSalud
    ? resolverTipoSalud(raw.previsionSalud.idSalud, catalogos)
    : null;
  const esFonasa = tipoSalud === 'FONASA';
  const tieneCuenta2 =
    tipoPrevision === 'AFP' &&
    (raw.previsionSalud.idMonedaCuenta2 !== null || raw.previsionSalud.valorCuenta2 !== null);
  const tieneApvi = tipoPrevision === 'AFP' && raw.previsionSalud.tieneApv;

  return {
    origenCreacion: 'avanzado',
    rut: raw.datosPersonales.rut,
    nombres: raw.datosPersonales.nombres,
    apellidoPaterno: raw.datosPersonales.apellidoPaterno,
    apellidoMaterno: raw.datosPersonales.apellidoMaterno,
    fechaNacimiento: raw.datosPersonales.fechaNacimiento,
    sexo: raw.datosPersonales.sexo!,
    estadoCivil: raw.datosPersonales.estadoCivil!,
    pasaporte: raw.datosPersonales.pasaporte.trim() || null,
    idPais: raw.datosPersonales.idPais ?? 0,
    email: raw.contacto.email,
    telefono: raw.contacto.telefono,
    direccion: raw.contacto.direccion,
    numeroDireccion: raw.contacto.numeroDireccion.trim() || null,
    departamentoDireccion: raw.contacto.departamentoDireccion.trim() || null,
    observacionesDireccion: raw.contacto.observacionesDireccion.trim() || null,
    idComuna: raw.contacto.idComuna,
    idSucursal: raw.contrato.idSucursal,
    idDepartamentoEmpresa: raw.contrato.idDepartamentoEmpresa,
    idCentroCosto: raw.contrato.idCentroCosto,
    relacionLaboral: raw.contrato.relacionLaboral,
    cargo: raw.contrato.cargo,
    fechaContrato: raw.contrato.fechaContrato || raw.contrato.fechaIngreso,
    tipoContrato: raw.contrato.tipoContrato ?? 'INDEFINIDO',
    idTipoTrabajador: raw.contrato.idTipoTrabajador ?? 0,
    idTipoJornada: raw.contrato.idTipoJornada ?? 0,
    seguroCesantia: raw.contrato.seguroCesantia,
    excluidoLimiteJornada: raw.contrato.excluidoLimiteJornada,
    causalExclusionJornada: raw.contrato.excluidoLimiteJornada
      ? raw.contrato.causalExclusionJornada
      : null,
    justificacionExclusionJornada: raw.contrato.excluidoLimiteJornada
      ? raw.contrato.justificacionExclusionJornada.trim() || null
      : null,
    tipoTrabajoPesado:
      raw.contrato.relacionLaboral === 'HONORARIOS' ? null : raw.contrato.tipoTrabajoPesado,
    casaParticularModalidad: raw.contrato.tipoContrato === 'CASA_PARTICULAR'
      ? raw.contrato.casaParticularModalidad
      : null,
    casaParticularLabores: raw.contrato.tipoContrato === 'CASA_PARTICULAR'
      ? raw.contrato.casaParticularLabores.trim() || null
      : null,
    casaParticularDomicilioEspecifico: raw.contrato.tipoContrato === 'CASA_PARTICULAR'
      ? raw.contrato.casaParticularDomicilioEspecifico.trim() || null
      : null,
    casaParticularAsistenciaCuidado: raw.contrato.tipoContrato === 'CASA_PARTICULAR'
      ? raw.contrato.casaParticularAsistenciaCuidado
      : false,
    casaParticularRegistroDtEstado: raw.contrato.tipoContrato === 'CASA_PARTICULAR'
      ? raw.contrato.casaParticularRegistroDtEstado
      : null,
    casaParticularRegistroDtFecha:
      raw.contrato.tipoContrato === 'CASA_PARTICULAR' &&
      raw.contrato.casaParticularRegistroDtEstado === 'REGISTRADO'
        ? raw.contrato.casaParticularRegistroDtFecha || null
        : null,
    casaParticularRegistroDtFolio:
      raw.contrato.tipoContrato === 'CASA_PARTICULAR' &&
      raw.contrato.casaParticularRegistroDtEstado === 'REGISTRADO'
        ? raw.contrato.casaParticularRegistroDtFolio.trim() || null
        : null,
    fechaIngreso: raw.contrato.fechaIngreso || new Date().toISOString().slice(0, 10),
    fechaTermino: raw.contrato.fechaTermino || null,
    indefinidoDesde: indefinidoDesde(raw.contrato),
    causalTerminoLre: raw.contrato.fechaTermino ? (raw.contrato.causalTerminoLre ?? null) : null,
    sueldoBase: raw.contrato.sueldoBase ?? 0,
    idMoneda: raw.contrato.idMoneda,
    sueldoVariable: raw.contrato.sueldoVariable,
    horasSemanales: raw.contrato.horasSemanales ?? 0,
    cargas: raw.contrato.cargas ?? 0,
    ...cargasPorTipo(raw.contrato),
    diasSemanales: raw.contrato.diasSemanales ?? 0,
    distribucionJornada: raw.contrato.distribucionJornada.trim() || null,
    tiempoColacionMinutos: raw.contrato.tiempoColacionMinutos,
    tipoGratificacion: raw.contrato.tipoGratificacion ?? 'LEGAL_ART_50',
    gratificacionProporcional: raw.contrato.gratificacionProporcional,
    semanaCorridaActiva: raw.contrato.semanaCorridaActiva,
    semanaCorridaDiasLaborables: raw.contrato.semanaCorridaActiva
      ? raw.contrato.semanaCorridaDiasLaborables
      : [],
    zonaExtremaActiva: raw.contrato.zonaExtremaActiva,
    zonaExtremaTerritorio: raw.contrato.zonaExtremaActiva
      ? raw.contrato.zonaExtremaTerritorio
      : null,
    zonaExtremaPorcentaje: raw.contrato.zonaExtremaActiva
      ? raw.contrato.zonaExtremaPorcentaje
      : null,
    estado: raw.contrato.estado,
    idTramoCarga: raw.contrato.idTramoCarga,
    condicionesTrabajador: mapCondicionesTrabajadorFromFormValue(raw),
    tipoPrevision,
    idRegimenPrevisional: resolverIdRegimenPrevisional(tipoPrevision, catalogos),
    idAfp: tipoPrevision === 'AFP' ? raw.previsionSalud.idAfp : null,
    idMonedaCuenta2: tieneCuenta2 ? raw.previsionSalud.idMonedaCuenta2 : null,
    valorCuenta2: tieneCuenta2 ? raw.previsionSalud.valorCuenta2 : null,
    idEntidadPrevisionalIps:
      tipoPrevision === 'IPS' ? raw.previsionSalud.idEntidadPrevisionalIps : null,
    idExCajaPrevisional: tipoPrevision === 'IPS' ? raw.previsionSalud.idExCajaPrevisional : null,
    idRegimenExCaja: tipoPrevision === 'IPS' ? raw.previsionSalud.idRegimenExCaja : null,
    nombreExCaja: tipoPrevision === 'IPS' ? raw.previsionSalud.nombreExCaja : null,
    regimenExCaja: tipoPrevision === 'IPS' ? raw.previsionSalud.regimenExCaja : null,
    tasaExCaja: tipoPrevision === 'IPS' ? raw.previsionSalud.tasaExCaja : null,
    idSalud: requiereSalud ? raw.previsionSalud.idSalud : null,
    tipoSalud,
    // El plan Fonasa siempre es en pesos: el formulario lo asume igual.
    idMonedaPlan: requiereSalud
      ? (raw.previsionSalud.idMonedaPlan ?? (esFonasa ? resolverIdMonedaPesos(catalogos) : null))
      : null,
    valorPlan: requiereSalud ? (esFonasa ? 0 : raw.previsionSalud.valorPlan) : null,
    adicionalAugeGes: requiereSalud
      ? esFonasa
        ? 0
        : raw.previsionSalud.adicionalAugeGes
      : null,
    tieneApv: tieneApvi,
    idInstitucionApv: tieneApvi ? raw.previsionSalud.idInstitucionApv : null,
    idMonedaApv: tieneApvi ? raw.previsionSalud.idMonedaApv : null,
    montoApv: tieneApvi ? raw.previsionSalud.montoApv : null,
    idFormaPagoApv: tieneApvi ? raw.previsionSalud.idFormaPagoApv : null,
    regimenApv: tieneApvi ? raw.previsionSalud.regimenApv : null,
    depositoConvenidoApvi: tieneApvi ? raw.previsionSalud.depositoConvenidoApvi : null,
    idBanco: raw.bancario.idBanco ?? 0,
    idTipoCuentaBancaria: raw.bancario.idTipoCuentaBancaria ?? 0,
    numeroCuenta: raw.bancario.numeroCuenta,
  };
}

function resolverIdRegimenPrevisional(
  tipo: TipoRegimenPrevisional,
  catalogos: CatalogosFichaPayload,
): number | null {
  if (tipo === 'NINGUNA') {
    return null;
  }

  return (
    catalogos.regimenesPrevisionales.find((option) => option.label.toUpperCase() === tipo)?.value ??
    null
  );
}

function resolverTipoSalud(
  idSalud: number | null,
  catalogos: CatalogosFichaPayload,
): 'FONASA' | 'ISAPRE' | string | null {
  const option = catalogos.entidadesSalud.find((item) => item.value === idSalud);
  const normalized = normalizar(`${option?.tipo ?? ''} ${option?.label ?? ''}`);

  if (normalized.includes('fonasa')) {
    return 'FONASA';
  }

  if (normalized.includes('isapre')) {
    return 'ISAPRE';
  }

  return option?.tipo ?? null;
}

function resolverIdMonedaPesos(catalogos: CatalogosFichaPayload): number | null {
  return (
    catalogos.monedas.find((moneda) => {
      const normalized = normalizar(`${moneda.codigo ?? ''} ${moneda.label}`);
      return normalized.includes('clp') || normalized.includes('peso');
    })?.value ?? null
  );
}

function normalizar(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim();
}
