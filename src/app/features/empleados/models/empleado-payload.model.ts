import { EmpleadoEstado } from './empleado-listado.model';
import { CondicionTrabajadorPayload } from './empleado-perfil-laboral.model';
import {
  CasaParticularModalidad,
  CasaParticularRegistroDtEstado,
  CausalExclusionJornada,
  EmpleadoSexo,
  TipoContrato,
  TipoEstadoCivil,
  TipoGratificacion,
  TipoRegimenPrevisional,
  RegimenApv,
  RelacionLaboral,
  TipoTrabajoPesado,
} from './empleado.model';

export interface CrearEmpleadoPayload {
  origenCreacion: 'basico' | 'avanzado';
  rut: string;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string;
  fechaNacimiento: string;
  sexo: EmpleadoSexo;
  estadoCivil: TipoEstadoCivil;
  pasaporte: string | null;
  cargas: number;
  /** Incluidas en `cargas`. */
  cargasMaternales: number;
  cargasInvalidas: number;
  email: string;
  telefono: string;
  direccion: string;
  numeroDireccion: string | null;
  departamentoDireccion: string | null;
  observacionesDireccion: string | null;
  idComuna: number | null;
  idPais: number;
  idSucursal: number | null;
  idDepartamentoEmpresa: number | null;
  idCentroCosto: number | null;
  relacionLaboral: RelacionLaboral;
  cargo: string;
  fechaContrato: string;
  tipoContrato: TipoContrato;
  idTipoTrabajador: number;
  idTipoJornada: number;
  seguroCesantia: boolean;
  excluidoLimiteJornada: boolean;
  causalExclusionJornada: CausalExclusionJornada | null;
  justificacionExclusionJornada: string | null;
  /** Ley 19.404: puesto calificado como trabajo pesado. */
  tipoTrabajoPesado: TipoTrabajoPesado | null;
  casaParticularModalidad: CasaParticularModalidad | null;
  casaParticularLabores: string | null;
  casaParticularDomicilioEspecifico: string | null;
  casaParticularAsistenciaCuidado: boolean;
  casaParticularRegistroDtEstado: CasaParticularRegistroDtEstado | null;
  casaParticularRegistroDtFecha: string | null;
  casaParticularRegistroDtFolio: string | null;
  fechaIngreso: string;
  fechaTermino: string | null;
  /** Solo si el contrato indefinido partió con plazo fijo u obra. */
  indefinidoDesde: string | null;
  /** Código LRE 1104 (Tabla N°1 de la DT). Solo aplica si hay fecha de término. */
  causalTerminoLre: number | null;
  sueldoBase: number;
  idMoneda: number | null;
  sueldoVariable: boolean;
  horasSemanales: number;
  diasSemanales: number;
  distribucionJornada: string | null;
  tiempoColacionMinutos: number | null;
  tipoGratificacion: TipoGratificacion;
  gratificacionProporcional: boolean;
  semanaCorridaActiva: boolean;
  semanaCorridaDiasLaborables: number[];
  zonaExtremaActiva: boolean;
  zonaExtremaTerritorio: string | null;
  zonaExtremaPorcentaje: number | null;
  estado: EmpleadoEstado;
  idTramoCarga: number | null;
  condicionesTrabajador: CondicionTrabajadorPayload[];
  tipoPrevision: TipoRegimenPrevisional;
  idRegimenPrevisional: number | null;
  idAfp: number | null;
  idMonedaCuenta2: number | null;
  valorCuenta2: number | null;
  idEntidadPrevisionalIps: number | null;
  idExCajaPrevisional: number | null;
  idRegimenExCaja: number | null;
  nombreExCaja: string | null;
  regimenExCaja: string | null;
  tasaExCaja: number | null;
  idSalud: number | null;
  tipoSalud: 'FONASA' | 'ISAPRE' | string | null;
  idMonedaPlan: number | null;
  valorPlan: number | null;
  adicionalAugeGes: number | null;
  tieneApv: boolean;
  idInstitucionApv: number | null;
  idMonedaApv: number | null;
  montoApv: number | null;
  idFormaPagoApv: number | null;
  regimenApv: RegimenApv | null;
  depositoConvenidoApvi: number | null;
  idBanco: number;
  idTipoCuentaBancaria: number;
  numeroCuenta: string;
}
