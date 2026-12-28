import type { CompletitudFicha } from '../rules/empleado-completitud-ficha.rules';

export type EmpleadoEstado =
  | 'borrador'
  | 'en_proceso'
  | 'activo'
  | 'suspendido'
  | 'inactivo'
  | 'desvinculado'
  | 'bloqueado';

/** Estados que se pueden asignar desde la grilla. «Borrador» solo lo pone el alta. */
export type EstadoMasivoEmpleado = Exclude<EmpleadoEstado, 'borrador'>;

/** Estados que dejan a la persona fuera de la nómina. */
export type EstadoFueraDeNomina = Exclude<EstadoMasivoEmpleado, 'activo'>;

export type EmpleadoEstadoFicha = 'BORRADOR' | 'INCOMPLETO' | 'VALIDO';
export type EmpleadoHistorialOperacion = 'INSERT' | 'UPDATE' | 'DELETE' | string;

/** Un dato que falta en la ficha. El `id` es el mismo para todas las personas a las que les falta. */
export interface PendienteListado {
  id: string;
  /** «Falta la AFP». */
  texto: string;
}

/** Datos de la ficha que el listado muestra o filtra. Solo los trae `listarConCompletitud`. */
export interface DatosFichaListado {
  /** «Indefinido», «Plazo fijo», «Honorarios». */
  tipoContrato?: string;
  /** «42 horas en 5 días». */
  jornada?: string;
  regimenPrevisional?: string;
  salud?: string;
  /** Lo obligatorio que falta para la nómina. En un alta sin terminar no se evalúa. */
  pendientes?: readonly PendienteListado[];
}

export const SIN_DEPARTAMENTO = 'Sin departamento';

export interface EmpleadoListado extends DatosFichaListado {
  id: number;
  idContrato: number | null;
  rut: string;
  nombre: string;
  /** Por separado, como están guardados. Faltan si la persona no tiene apellidos o nombres. */
  apellidos?: string;
  nombres?: string;
  /** Para ordenar por apellido: paterno, materno y nombres. */
  ordenNombre?: string;
  cargo: string;
  /**
   * Nombre del CENTRO DE COSTO, pese a su nombre: así lo usan Liquidaciones y Reportes.
   * El departamento de la ficha es `departamentoEmpresa`.
   */
  departamento: string;
  /** Departamento del contrato, o «Sin departamento». Los insumos de nómina no lo traen. */
  departamentoEmpresa?: string;
  fechaIngreso: string;
  /** `aaaa-mm-dd`, para ordenar y filtrar: `fechaIngreso` es solo el texto a la vista. */
  fechaIngresoIso?: string | null;
  sueldoBase: number;
  /** Código de moneda del contrato (CLP, UF, …). */
  monedaContrato: string | null;
  estado: EmpleadoEstado;
  estadoFicha: EmpleadoEstadoFicha;
  aptoParaRemuneraciones: boolean;
  /** Solo creación avanzada con borrador guardado; null si no aplica (p. ej. alta básica). */
  pasoAltaAvanzada: number | null;
  /** Solo si la pantalla evaluó los datos de la ficha (`listarConCompletitud`). */
  completitud?: CompletitudFicha;
}

/** Una nómina cuya dotación incluye a la persona (período `aaaa-mm` y estado de `nomina_periodo`). */
export interface NominaDePersona {
  periodo: string;
  estado: string;
}

export interface ValoresFichaEmpleado {
  datosPersonales: Record<string, unknown>;
  contacto: Record<string, unknown>;
  contrato: Record<string, unknown>;
  perfilLaboral: Record<string, unknown>;
  previsionSalud: Record<string, unknown>;
  bancario: Record<string, unknown>;
}

export interface EmpleadoFichaDetalle extends EmpleadoListado {
  historial: EmpleadoHistorialCambio[];
  /** El historial no se pudo leer: no es lo mismo que no tener cambios. */
  historialConError?: boolean;
  /** Para el formulario: los datos vacíos traen un valor por defecto. */
  formValue: ValoresFichaEmpleado;
  /** Para evaluar la ficha: los datos vacíos siguen vacíos (REQ-020). */
  valoresGuardados: ValoresFichaEmpleado;
  /** Parte del costo que lleva el centro de costo del contrato. */
  porcentajeCentroCosto?: number | null;
}

export interface EmpleadoHistorialCambio {
  id: number;
  idPersona: number;
  idContrato: number | null;
  seccion: string;
  evento: string;
  tablaOrigen: string;
  idRegistro: number | null;
  operacion: EmpleadoHistorialOperacion;
  camposModificados: string[];
  usuario: string;
  fecha: string;
  detalle: string;
}
