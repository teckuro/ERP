import type { PlanEmpresa } from '../../../core/plan-empresa/plan-empresa.rules';

/** Datos que conviene tener completos. Los tres primeros se necesitan para declarar. */
export type FaltanteEmpresa =
  | 'comuna'
  | 'mutual'
  | 'tasa'
  | 'direccion'
  | 'giro'
  | 'representante'
  | 'rutRepresentante';

export interface EmpresaListadoFila {
  idEmpresa: number;
  rutFormateado: string;
  razonSocial: string;
  nombreFantasia: string | null;
  comuna: string | null;
  mutual: Pick<OrganismoMutualCatalogo, 'codigo' | 'nombre'> | null;
  metodoDescuentoAusencias: MetodoDescuentoAusenciasEmpresa;
  plan: PlanEmpresa | null;
  /** Vacío: datos completos. */
  faltan: FaltanteEmpresa[];
}

export interface EmpresaDetalle {
  idEmpresa: number;
  rut: string;
  dv: string;
  razonSocial: string;
  nombreFantasia: string | null;
  giro: string | null;
  actividadEconomica: string | null;
  representanteLegalNombre: string | null;
  representanteLegalRut: string | null;
  representanteLegalDv: string | null;
  representanteLegalEmail: string | null;
  representanteLegalTelefono: string | null;
  emailContacto: string | null;
  telefonoContacto: string | null;
  direccionLinea1: string | null;
  direccionLinea2: string | null;
  comuna: string | null;
  ciudad: string | null;
  region: string | null;
  codigoPostal: string | null;
  aplicaMutual: boolean;
  idOrganismoMutual: number | null;
  tasaAdicionalDiferenciada: number | null;
  fuenteResolucionOCertificado: string | null;
  vigenciaInicio: string | null;
  vigenciaFin: string | null;
  /** CONC-02: prorrateo del sueldo por ausencias sobre 30 días o sobre los días del mes. */
  metodoDescuentoAusencias: MetodoDescuentoAusenciasEmpresa;
  /** `null`: sin plan, usa todo (PLAN-01). */
  plan: PlanEmpresa | null;
}

export type MetodoDescuentoAusenciasEmpresa = 'BASE_30' | 'DIAS_MES';

/** Datos de la empresa que se confirman mes a mes en Parámetros. */
export interface ReglasCalculoEmpresa {
  idMutual: number;
  /** Porcentaje que se suma a la cotización básica de la Ley 16.744. */
  tasaAdicional: number;
  ausencias: MetodoDescuentoAusenciasEmpresa;
}

export type EmpresaFormPayload = Omit<EmpresaDetalle, 'idEmpresa'>;

export interface OrganismoMutualCatalogo {
  idOrganismoMutual: number;
  codigo: string;
  nombre: string;
  tipo: string;
  vigente: boolean;
}

export interface EmpresaFormValidation {
  valido: boolean;
  errores: string[];
  erroresCampo: Partial<Record<keyof EmpresaFormPayload | 'rutCompleto' | 'rutRepresentante', string>>;
}
