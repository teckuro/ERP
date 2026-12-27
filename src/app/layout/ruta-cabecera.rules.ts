import { SHELL_NAV_SECTIONS } from './shell-navigation.config';
import type { ShellBreadcrumbItem } from './shell-page-context.service';

/** Nivel genérico que registran las pantallas del proceso; el menú no lo usa como nombre. */
const NIVEL_GENERICO: ShellBreadcrumbItem = {
  label: 'Remuneraciones',
  path: '/remuneraciones/nominas',
};

export interface RutaCabecera {
  /** Niveles anteriores a la pantalla actual, del más general al más cercano. */
  anteriores: ShellBreadcrumbItem[];
  /** Pantalla actual: último nivel de la ruta (null si no hay ninguno). */
  actual: string | null;
}

/**
 * Ruta de la cabecera en una sola línea: «Proceso del mes / Nóminas / Nómina Junio 2026».
 *
 * - El primer nivel es el grupo del menú donde está la pantalla, en vez del genérico
 *   «Remuneraciones». Si ese nivel lleva a otra parte (p. ej. de vuelta a la nómina de
 *   origen), se conserva.
 * - El título de la página es el último nivel; si la ruta ya termina en él, no se repite.
 */
export function construirRutaCabecera(
  migas: readonly ShellBreadcrumbItem[],
  titulo: string | undefined,
): RutaCabecera {
  const niveles = conGrupoDelMenu(migas);
  const ultimo = niveles.at(-1);
  if (!titulo) {
    return { anteriores: niveles.slice(0, -1), actual: ultimo?.label ?? null };
  }
  return {
    anteriores: ultimo?.label === titulo ? niveles.slice(0, -1) : niveles,
    actual: titulo,
  };
}

/**
 * Nivel anterior que se conserva cuando falta espacio: el más cercano con enlace, para que
 * siempre se pueda volver. Si ninguno tiene enlace, el inmediatamente anterior.
 */
export function indiceNivelParaVolver(anteriores: readonly ShellBreadcrumbItem[]): number {
  for (let i = anteriores.length - 1; i >= 0; i--) {
    if (anteriores[i].path) {
      return i;
    }
  }
  return anteriores.length - 1;
}

function conGrupoDelMenu(migas: readonly ShellBreadcrumbItem[]): ShellBreadcrumbItem[] {
  const [primera, ...resto] = migas;
  const empiezaGenerica =
    primera?.label === NIVEL_GENERICO.label && primera.path === NIVEL_GENERICO.path;
  const niveles = empiezaGenerica ? resto : [...migas];
  const grupo = SHELL_NAV_SECTIONS.find((seccion) =>
    seccion.items.some((item) => item.path !== '/' && item.label === niveles[0]?.label),
  );
  return grupo ? [{ label: grupo.label }, ...niveles] : [...migas];
}
