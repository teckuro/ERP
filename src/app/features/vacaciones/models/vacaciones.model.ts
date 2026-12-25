import type { EstadoSolicitud } from '../rules/revision-solicitud.rules';

/** Lo que la empresa anotó sobre las vacaciones de un contrato (`vacacion_contrato`). */
export interface DatosContratoVacaciones {
  cuentaDesde: string | null;
  diasAnuales: 15 | 20;
  saldoInicialFecha: string | null;
  saldoInicialDias: number | null;
  mesesOtrosEmpleadores: number;
  mesesMismaEmpresa: number;
  acreditadoEl: string | null;
}

/** Área de quien no tiene centro de costo: no agrupa a nadie. */
export const SIN_CENTRO_DE_COSTO = 'Sin centro de costo';

export interface PersonaVacaciones {
  idContrato: number;
  nombre: string;
  rut: string;
  area: string;
  idSucursal: number | null;
  fechaInicio: string;
  fechaTermino: string | null;
  datos: DatosContratoVacaciones;
}

export interface SolicitudVacaciones {
  id: number;
  idContrato: number;
  desde: string;
  hasta: string;
  diasHabiles: number;
  diasAnticipo: number;
  acuerdoAnticipo: boolean;
  estado: EstadoSolicitud;
  comentario: string;
  motivo: string;
  solicitadaEl: string;
  comprobanteFirmadoEl: string | null;
  /** Hábiles que descuentan saldo: los suspendidos por otra ausencia vuelven. */
  diasEfectivos: number;
}

export interface FeriadoEmpresa {
  id: number;
  fecha: string;
  nombre: string;
  /** `null`: toda la empresa. */
  idSucursal: number | null;
}

export interface SucursalVacaciones {
  id: number;
  nombre: string;
}

export interface DatosVacaciones {
  personas: PersonaVacaciones[];
  solicitudes: SolicitudVacaciones[];
  feriados: FeriadoEmpresa[];
  sucursales: SucursalVacaciones[];
}

export interface RevisionServidor {
  idContrato: number;
  otraAusencia: boolean;
}

export interface RegistroVacaciones {
  idsContrato: number[];
  desde: string;
  hasta: string;
  comentario: string;
  aprobar: boolean;
  cierreColectivo: boolean;
  /** id de contrato → días anticipados. */
  anticipos: Record<number, number>;
  acuerdoAnticipo: boolean;
}

export interface ResultadoRegistro {
  idContrato: number;
  error: string | null;
}

export interface RespuestaSolicitud {
  idSolicitud: number;
  aprobar: boolean;
  motivo?: string;
  diasAnticipo?: number;
  acuerdoAnticipo?: boolean;
}

export type CambioDatos = DatosContratoVacaciones & { idContrato: number };

export type NuevoFeriado = Omit<FeriadoEmpresa, 'id'>;
