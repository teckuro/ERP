import { InjectionToken } from '@angular/core';
import type { LucideIconData } from 'lucide-angular';

export type GrupoNotificacion = 'vencida' | 'hoy' | 'proxima';

/** Una tarea con plazo de la empresa. Desaparece sola cuando queda hecha. */
export interface ShellNotificacion {
  id: string;
  /** Módulo o asunto. Ej.: «Declaración». */
  tipo: string;
  icono: LucideIconData;
  titulo: string;
  detalle: string;
  /** `aaaa-mm-dd` */
  fecha: string;
  /** «Hace 6 días», «Hoy», «En 3 días». */
  plazo: string;
  grupo: GrupoNotificacion;
  ruta: string;
  queryParams: Record<string, string>;
}

export interface CargaNotificaciones {
  /** De la fecha más antigua a la más lejana. */
  notificaciones: readonly ShellNotificacion[];
  /** Qué no se pudo leer, dicho para la persona; vacío si se leyó todo. */
  avisoFallos: string;
}

export interface FuenteNotificaciones {
  /** `desdeCero`: la persona la abrió para mirar ahora, no sirve una lectura guardada. */
  cargar(desdeCero?: boolean): Promise<CargaNotificaciones>;
}

/**
 * De dónde salen las notificaciones. Se importa aparte: lee varios módulos que la
 * carga inicial no necesita.
 */
export const FUENTE_NOTIFICACIONES = new InjectionToken<FuenteNotificaciones>(
  'FUENTE_NOTIFICACIONES',
);

/** Cuántas se muestran por grupo; el resto se ve en Vencimientos. */
export const MAXIMO_POR_GRUPO = 5;

const TITULO_GRUPO: Readonly<Record<GrupoNotificacion, string>> = {
  hoy: 'Vencen hoy',
  proxima: 'Próximos días',
  vencida: 'Vencidas',
};

export interface VistaGrupoNotificaciones {
  id: GrupoNotificacion;
  titulo: string;
  total: number;
  visibles: readonly ShellNotificacion[];
  ocultas: number;
}

/**
 * Grupos con algo que mostrar: primero lo que aún se puede hacer a tiempo. En «Vencidas» va
 * primero lo más reciente, para que lo antiguo no lo tape.
 */
export function agruparNotificaciones(
  notificaciones: readonly ShellNotificacion[],
): VistaGrupoNotificaciones[] {
  return (Object.keys(TITULO_GRUPO) as GrupoNotificacion[]).flatMap((id) => {
    const todas = notificaciones.filter((n) => n.grupo === id);
    if (id === 'vencida') todas.sort((a, b) => b.fecha.localeCompare(a.fecha));
    if (!todas.length) return [];
    const visibles = todas.slice(0, MAXIMO_POR_GRUPO);
    return {
      id,
      titulo: TITULO_GRUPO[id],
      total: todas.length,
      visibles,
      ocultas: todas.length - visibles.length,
    };
  });
}

/** Número de la campana: «9+» desde diez; vacío si no hay. */
export function textoContador(cantidad: number): string {
  if (cantidad <= 0) return '';
  return cantidad > 9 ? '9+' : String(cantidad);
}
