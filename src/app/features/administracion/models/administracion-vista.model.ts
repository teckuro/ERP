import type { ModuloPermiso } from '../../../core/auth/erp-permisos-modulos.rules';
import type { FilaCambio } from '../presenters/cambios-plantilla.presenter';
import type { PerfilAcceso, RolBasePerfil, UsuarioErp } from './administracion.model';

export type VistaAdministracion = 'usuarios' | 'perfiles' | 'formato' | 'plantillas' | 'historial';

export interface DatoVista {
  nombre: string;
  valor: string;
}

/** `pendiente`: tiene acceso, pero no ha entrado o sigue con la contraseña temporal. */
export type EstadoUsuario = 'pendiente' | 'activo' | 'sinAcceso';

export interface UsuarioVista {
  id: string;
  usuario: UsuarioErp;
  nombre: string;
  correo: string;
  perfil: string;
  estado: EstadoUsuario;
  estadoTexto: string;
  /** Para ordenar por lo que pide atención, no por el texto. */
  ordenEstado: number;
  ultimoIngreso: string;
  ultimoIngresoTexto: string;
  /** Es la persona que está mirando la pantalla. */
  propio: boolean;
  busqueda: string;
}

/** Lo que un perfil puede hacer en una pantalla. */
export type AccesoModulo = 'sin' | 'ver' | 'editar';

export interface PerfilVista {
  id: number;
  perfil: PerfilAcceso;
  nombre: string;
  descripcion: string;
  /** `null`: no se pudo cargar a los usuarios. */
  usan: number | null;
  usanTexto: string;
  editar: number;
  ver: number;
  sin: number;
}

export interface FormularioPerfil {
  nombre: string;
  descripcion: string;
  rolBase: RolBasePerfil;
  accesos: Record<ModuloPermiso, AccesoModulo>;
}

export type EstadoCambio = 'listo' | 'fallido' | 'incierto';

export interface CambioVista {
  id: string;
  /** Día local `aaaa-mm-dd`, para filtrar. */
  dia: string;
  fecha: string;
  fechaTexto: string;
  titulo: string;
  /** Persona, usuario, perfil, concepto, período o empresa. */
  sobre: string;
  pantalla: string;
  quien: string;
  estado: EstadoCambio;
  estadoTexto: string;
  datos: DatoVista[];
  /** Qué cambió en cada cláusula de una plantilla de contrato. */
  clausulas?: readonly FilaCambio[];
  busqueda: string;
}
