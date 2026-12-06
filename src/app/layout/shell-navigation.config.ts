import type { ModuloPermiso } from '../core/auth/erp-permisos-modulos.rules';

export type ShellNavItem = {
  path: string;
  label: string;
  icon: string;
  exact?: boolean;
  badgeKey?: 'periodoMes' | 'movimientosPendientes';
  /** Si se define, el ítem solo se muestra cuando el perfil permite `ver` (ADMIN-01 / SEC-04). */
  modulo?: ModuloPermiso;
};

export type ShellNavSection = {
  label: string;
  /** Ícono lucide del encabezado del grupo (nombre registrado en app.config). */
  icon?: string;
  /** Si es `true`, el grupo se pliega/despliega con su encabezado. */
  collapsible?: boolean;
  /** Estado inicial del grupo plegable (por defecto abierto). */
  defaultOpen?: boolean;
  items: ShellNavItem[];
};

/** Ancho del sidebar expandido; el header y el main usan el mismo valor para alinear. */
export const SHELL_NAV_WIDTH_PX = 248;

/** Ancho del sidebar colapsado (solo íconos). */
export const SHELL_NAV_COLLAPSED_WIDTH_PX = 64;

/** Ancho del panel de contexto derecho. */
export const SHELL_CONTEXT_PANEL_WIDTH_PX = 320;

/** Desde este ancho el panel derecho es una tarjeta flotante; por debajo, un drawer con fondo. */
export const SHELL_CONTEXT_PANEL_BREAKPOINT_PX = 1280;

/** Altura de la franja superior (marca sidebar + header). */
export const SHELL_HEADER_HEIGHT_PX = 52;

/** Padding horizontal compartido en marca sidebar y barra del header. */
export const SHELL_STRIP_PADDING_X_PX = 16;

/**
 * Menú por ciclo mensual (F1): Inicio · Proceso del mes, en el orden en que se
 * trabaja · Personas · Configuración. Reportes queda oculto (la ruta existe) y
 * Recurrentes vive como pestaña dentro de Movimientos.
 */
export const SHELL_NAV_SECTIONS: ShellNavSection[] = [
  {
    label: 'Inicio',
    icon: 'home',
    collapsible: true,
    items: [{ path: '/', label: 'Resumen', icon: 'layout-dashboard', exact: true }],
  },
  {
    label: 'Proceso del mes',
    icon: 'calendar-check',
    collapsible: true,
    items: [
      { path: '/parametros', label: 'Parámetros', icon: 'settings', modulo: 'parametros' },
      {
        path: '/remuneraciones/novedades-mensuales',
        label: 'Movimientos',
        icon: 'calendar-plus',
        modulo: 'movimientos',
      },
      { path: '/remuneraciones/nominas', label: 'Nóminas', icon: 'clipboard-list', modulo: 'nominas' },
      {
        path: '/remuneraciones/liquidaciones',
        label: 'Liquidaciones',
        icon: 'file-check-2',
        modulo: 'liquidaciones',
      },
      {
        path: '/remuneraciones/lre',
        label: 'Libro de remuneraciones',
        icon: 'file-text',
        modulo: 'liquidaciones',
      },
      { path: '/remuneraciones/previred', label: 'Previred', icon: 'landmark', modulo: 'liquidaciones' },
    ],
  },
  {
    label: 'Personas',
    icon: 'users',
    collapsible: true,
    items: [
      { path: '/empleados', label: 'Empleados', icon: 'users', modulo: 'empleados' },
      { path: '/licencias-medicas', label: 'Licencias médicas', icon: 'heart-pulse', modulo: 'licencias' },
    ],
  },
  {
    label: 'Configuración',
    icon: 'sliders-horizontal',
    collapsible: true,
    items: [
      { path: '/remuneraciones/conceptos', label: 'Conceptos', icon: 'tags', exact: true, modulo: 'conceptos' },
      { path: '/empresas', label: 'Empresas', icon: 'building-2', modulo: 'empresas' },
      // Solo `admin_sistema`: los ajustes finos no pueden habilitar este módulo.
      { path: '/administracion', label: 'Administrador', icon: 'user-check', modulo: 'administracion' },
    ],
  },
];
