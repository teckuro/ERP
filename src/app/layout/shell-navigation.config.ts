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
  /** Si es `true`, el grupo se pliega/despliega con su encabezado. */
  collapsible?: boolean;
  /** El grupo de entrada no necesita encabezado: queda solo para lectores de pantalla. */
  sinEncabezado?: boolean;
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
 * trabaja · Personas · Configuración. Recurrentes vive como pestaña dentro de Movimientos.
 */
export const SHELL_NAV_SECTIONS: ShellNavSection[] = [
  {
    label: 'Inicio',
    sinEncabezado: true,
    items: [
      { path: '/', label: 'Resumen', icon: 'layout-dashboard', exact: true },
      { path: '/vencimientos', label: 'Vencimientos', icon: 'calendar-clock' },
      { path: '/reportes', label: 'Reportes', icon: 'bar-chart-3', modulo: 'reportes' },
    ],
  },
  {
    label: 'Proceso del mes',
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
      { path: '/pagos', label: 'Pagos', icon: 'landmark', modulo: 'liquidaciones' },
      {
        // H4: Libro de remuneraciones y Previred, en pestañas.
        path: '/remuneraciones/declaraciones',
        label: 'Declaraciones',
        icon: 'file-text',
        modulo: 'liquidaciones',
      },
    ],
  },
  {
    label: 'Personas',
    collapsible: true,
    items: [
      { path: '/empleados', label: 'Empleados', icon: 'users', modulo: 'empleados' },
      { path: '/vacaciones', label: 'Vacaciones', icon: 'tree-palm', modulo: 'empleados' },
      { path: '/licencias-medicas', label: 'Licencias médicas', icon: 'heart-pulse', modulo: 'licencias' },
      { path: '/finiquitos', label: 'Finiquitos', icon: 'file-signature', modulo: 'empleados' },
    ],
  },
  {
    label: 'Configuración',
    collapsible: true,
    items: [
      { path: '/remuneraciones/conceptos', label: 'Conceptos', icon: 'tags', exact: true, modulo: 'conceptos' },
      { path: '/empresas', label: 'Empresas', icon: 'building-2', modulo: 'empresas' },
      // Solo `admin_sistema`: los ajustes finos no pueden habilitar este módulo.
      { path: '/administracion', label: 'Administrador', icon: 'user-check', modulo: 'administracion' },
    ],
  },
];
