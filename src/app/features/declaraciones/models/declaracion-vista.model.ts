import type { SeccionCorregibleFicha } from '../../empleados/rules/enlace-completar-ficha.rules';

/** Declaraciones de cada mes. */
export type TipoDeclaracion = 'previred' | 'lre';

/** Pestañas de la pantalla: las del mes y la declaración jurada, que es del año. */
export type PestanaDeclaraciones = TipoDeclaracion | 'dj1887';

export type EstadoDeclaracionFila = 'corregir' | 'revisar' | 'listo';

/** Lo que impide declarar a una persona y dónde se arregla. */
export type CorreccionDeclaracion = { titulo: string; detalle: string } & (
  | { tipo: 'comuna' }
  | { tipo: 'codigo'; idConcepto: number; concepto: string; descuento: boolean }
  | { tipo: 'ficha'; seccion: SeccionCorregibleFicha }
  /** No se arregla desde aquí: el texto dice qué hacer. */
  | { tipo: 'aviso' }
);

/** Una persona en una declaración. Las columnas que no usa una de las dos van en 0 o vacías. */
export interface DeclaracionFila {
  id: number;
  idPersona: number | null;
  nombre: string;
  rut: string;
  departamento: string;
  estado: EstadoDeclaracionFila;
  estadoTexto: string;
  ordenEstado: number;
  correcciones: readonly CorreccionDeclaracion[];
  dias: number | null;
  haberes: number;
  descuentos: number;
  liquido: number;
  afp: string;
  salud: string;
  imponible: number;
  pagar: number;
  busqueda: string;
}

export interface ParDeclaracion {
  nombre: string;
  nota?: string;
  valor: string;
  total?: boolean;
}

export interface BloqueDeclaracion {
  titulo: string;
  pares: readonly ParDeclaracion[];
}
