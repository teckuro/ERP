import type { ConceptoMantenimientoFila } from './haber-descuento-asignacion.model';

export type GrupoConcepto = 'haber' | 'descuento' | 'aporte';
export type EstadoConcepto = 'falta' | 'activo' | 'inactivo';

/** Un concepto listo para mostrar. */
export interface ConceptoVista {
  id: number;
  concepto: ConceptoMantenimientoFila;
  grupo: GrupoConcepto;
  nombre: string;
  codigoLibro: string;
  nombreLibro: string;
  imponible: boolean;
  tributable: boolean;
  segunDias: boolean;
  semanaCorrida: boolean;
  horaExtra: boolean;
  registro: string;
  origen: 'Sistema' | 'Empresa';
  estado: EstadoConcepto;
  estadoTexto: string;
  /** Está desactivado o vencido. Uno que aún no empieza ya está activo. */
  sePuedeActivar: boolean;
  /** Lo que falta completar va primero. */
  ordenEstado: number;
  /** Qué hace en la liquidación, en una línea. */
  resumen: string;
  busqueda: string;
}

export interface FormularioConcepto {
  grupo: GrupoConcepto;
  nombre: string;
  idCatalogoLre: number | null;
  imponible: boolean;
  tributable: boolean;
  segunDias: boolean;
  semanaCorrida: boolean;
  horaExtra: boolean;
  desde: string;
  hasta: string;
  orden: string;
}
