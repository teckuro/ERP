import type { EstadoNomina } from '../../nomina-mensual/models/nomina-periodo.models';
import type { Database } from '../../../core/models/database.types';

export type TipoVencimiento =
  'Declaración' | 'Nómina' | 'Contrato' | 'Vacaciones' | 'Licencia' | 'Finiquito' | 'Recordatorio';

export type EstadoVencimiento = 'vencido' | 'hoy' | 'proximo' | 'a-tiempo' | 'listo';

/** Lo que la empresa cumple todos los meses. */
export type ObligacionMensual = 'sueldos' | 'previred' | 'libro';

export interface Vencimiento {
  id: string;
  /** `aaaa-mm-dd` */
  fecha: string;
  titulo: string;
  detalle: string;
  tipo: TipoVencimiento;
  listo: boolean;
  ruta: string;
  queryParams: Record<string, string>;
  estado: EstadoVencimiento;
  /** De quién es. El título termina con este nombre. */
  persona?: string;
  /** Solo en lo que se repite cada mes, con el mes que se paga o declara (`aaaa-mm`). */
  mensual?: { obligacion: ObligacionMensual; periodo: string };
  /** Solo en los recordatorios propios, que se resuelven aquí mismo. */
  idRecordatorio?: number;
}

/** Qué puede ver el perfil; sin «Ver», la fuente no se pide. */
export interface AccesoVencimientos {
  nomina: boolean;
  empleados: boolean;
  licencias: boolean;
}

export type TipoContrato = Database['public']['Enums']['tipo_contrato_enum'];

/** Previred y Libro de un mes con nómina legal. */
export interface DeclaracionMes {
  /** `aaaa-mm` */
  periodo: string;
  /** Nómina del mes; `null` si Declaraciones no puede abrirla (reabierta). */
  idNomina: string | null;
  sinLiquidaciones: boolean;
  previredEnviado: boolean;
  libroEnviado: boolean;
}

/** Sueldos de un mes; `nomina` es `null` si todavía no se crea. */
export interface SueldosMes {
  periodo: string;
  nomina: { id: string; estado: EstadoNomina; fechaPago: string | null } | null;
  pagados: boolean;
}

export interface ContratoConTermino {
  idContrato: number;
  idPersona: number;
  nombre: string;
  fechaTermino: string | null;
  tipo: TipoContrato | null;
}

export interface VacacionesPendientes {
  idContrato: number;
  nombre: string;
  sobreMaximo: boolean;
  dias: number;
  ultimoAniversario: string;
  proximoAniversario: string;
}

export interface FiniquitoDeContrato {
  idContrato: number;
  nombre: string;
  plazoPago: string;
  pagado: boolean;
}

/** Persona que ingresó hace poco y no tiene contrato en el ERP: ni emitido ni como documento. */
export interface ContratoPorCrear {
  idContrato: number;
  idPersona: number;
  nombre: string;
  tipo: TipoContrato | null;
  fechaInicio: string;
  fechaTermino: string | null;
}

/** Contrato emitido al que le falta la copia firmada o el registro en la DT. */
export interface ContratoPorFirmar {
  id: number;
  numero: number;
  idContrato: number;
  idPersona: number;
  nombre: string;
  firmarHasta: string;
  firmado: boolean;
  /** Fecha del contrato. */
  fecha: string;
}

/** Anexo emitido al que le falta la copia firmada o el registro en la DT. */
export interface AnexoPorFirmar {
  id: number;
  numero: number;
  idContrato: number;
  idPersona: number;
  nombre: string;
  /** Desde cuándo vale el cambio: conviene que ya esté firmado. */
  rige: string;
  firmado: boolean;
  /** Fecha del anexo. */
  fecha: string;
}

export interface LicenciaPorTramitar {
  idLicencia: number;
  nombre: string | null;
  /** Fecha en Santiago en que se recibió. */
  recibidaEl: string;
}

export interface Recordatorio {
  id: number;
  titulo: string;
  /** `aaaa-mm-dd` */
  fecha: string;
  detalle: string | null;
  listo: boolean;
}

export interface NuevoRecordatorio {
  titulo: string;
  fecha: string;
  detalle: string;
}

export interface EntradaVencimientos {
  hoy: string;
  declaraciones: readonly DeclaracionMes[];
  sueldos: readonly SueldosMes[];
  contratos: readonly ContratoConTermino[];
  vacaciones: readonly VacacionesPendientes[];
  licencias: readonly LicenciaPorTramitar[];
  porFirmar?: readonly ContratoPorFirmar[];
  anexos?: readonly AnexoPorFirmar[];
  porCrear?: readonly ContratoPorCrear[];
  finiquitos?: readonly FiniquitoDeContrato[];
  recordatorios?: readonly Recordatorio[];
}
