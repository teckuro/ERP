import type { PermisosFinosPerfil } from '../../../core/auth/erp-permisos-modulos.rules';
import type { RolRemuneracionesLogico } from '../../../core/auth/erp-rol-remuneraciones.models';

export type RolBasePerfil = Exclude<RolRemuneracionesLogico, 'sin_acceso' | 'sin_sesion'>;

export interface PerfilAcceso {
  idPerfil: number;
  idEmpresa: number;
  nombre: string;
  descripcion: string | null;
  rolBase: RolBasePerfil;
  permisos: PermisosFinosPerfil;
  activo: boolean;
  fechaCreacion: string;
}

export interface GuardarPerfilAccesoInput {
  idPerfil?: number | null;
  nombre?: string;
  descripcion?: string | null;
  rolBase?: RolBasePerfil;
  permisos?: PermisosFinosPerfil;
  activo?: boolean;
}

export interface UsuarioErp {
  id: string;
  email: string | null;
  nombre: string | null;
  rol: string | null;
  idPerfil: number | null;
  desactivado: boolean;
  /** Aún no reemplaza la contraseña temporal: entra, pero no ve datos. */
  debeCambiarPassword: boolean;
  ultimoAcceso: string | null;
  creadoEn: string | null;
}

export interface CrearUsuarioInput {
  email: string;
  password: string;
  nombre: string;
  idPerfil: number;
}

/** Cambios sobre un usuario existente: solo viaja lo que cambió. */
export interface EditarUsuarioInput {
  userId: string;
  nombre?: string;
  idPerfil?: number;
}

/** Registro de un cambio sobre usuarios o perfiles (SEC-13). Solo trae ids internos. */
export interface CambioAdministracion {
  id: number;
  fecha: string;
  accion: string;
  idActor: string | null;
  idUsuario: string | null;
  idPerfil: number | null;
  detalle: Record<string, unknown>;
  resultado: string;
}

/** Cambio en una ficha, concepto, parámetro o empresa, o paso de una nómina (HIST-01). */
export interface CambioRegistro {
  id: string;
  fecha: string;
  idActor: string | null;
  pantalla: string;
  tabla: string;
  accion: string;
  /** Persona, concepto, período o empresa. */
  sobre: string | null;
  antes: Record<string, unknown>;
  despues: Record<string, unknown>;
}

export interface HistorialCambios {
  administracion: CambioAdministracion[];
  registro: CambioRegistro[];
}

export interface ConfigDocumentoLiquidacion {
  logoUrl: string | null;
  mostrarRut: boolean;
  mostrarDireccion: boolean;
  mostrarRepresentante: boolean;
  textoPie: string | null;
  nombreFirmaEmpleador: string | null;
}

export const CONFIG_DOCUMENTO_DEFECTO: ConfigDocumentoLiquidacion = {
  logoUrl: null,
  mostrarRut: true,
  mostrarDireccion: true,
  mostrarRepresentante: false,
  textoPie: null,
  nombreFirmaEmpleador: null,
};
