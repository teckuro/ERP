import type { ShellBreadcrumbItem } from './shell-page-context.service';

export type ShellRouteContextEntry = {
  /** Prefijo de URL (sin query); la coincidencia es la entrada más específica. */
  match: string;
  breadcrumbs: ShellBreadcrumbItem[];
};

/** Breadcrumbs por defecto cuando la ruta no registra contexto explícito. */
export const SHELL_ROUTE_CONTEXT_ENTRIES: readonly ShellRouteContextEntry[] = [
  { match: '/', breadcrumbs: [{ label: 'Resumen' }] },
  { match: '/empleados/nuevo', breadcrumbs: [{ label: 'Empleados', path: '/empleados' }, { label: 'Nuevo empleado' }] },
  { match: '/empleados', breadcrumbs: [{ label: 'Empleados' }] },
  {
    match: '/remuneraciones/nominas',
    breadcrumbs: [
      { label: 'Remuneraciones', path: '/remuneraciones/nominas' },
      { label: 'Nóminas' },
    ],
  },
  {
    match: '/remuneraciones/novedades-mensuales',
    breadcrumbs: [
      { label: 'Remuneraciones', path: '/remuneraciones/nominas' },
      { label: 'Movimientos' },
    ],
  },
  {
    match: '/remuneraciones/haberes-descuentos',
    breadcrumbs: [
      { label: 'Remuneraciones', path: '/remuneraciones/nominas' },
      { label: 'Movimientos fijos' },
    ],
  },
  {
    match: '/remuneraciones/conceptos',
    breadcrumbs: [{ label: 'Configuración' }, { label: 'Conceptos' }],
  },
  {
    match: '/remuneraciones/liquidaciones',
    breadcrumbs: [
      { label: 'Remuneraciones', path: '/remuneraciones/nominas' },
      { label: 'Liquidaciones' },
    ],
  },
  {
    match: '/remuneraciones/declaraciones',
    breadcrumbs: [
      { label: 'Remuneraciones', path: '/remuneraciones/nominas' },
      { label: 'Declaraciones' },
    ],
  },
  {
    match: '/remuneraciones/previred',
    breadcrumbs: [
      { label: 'Remuneraciones', path: '/remuneraciones/nominas' },
      { label: 'Previred' },
    ],
  },
  {
    match: '/remuneraciones/lre',
    breadcrumbs: [
      { label: 'Remuneraciones', path: '/remuneraciones/nominas' },
      { label: 'Libro de remuneraciones' },
    ],
  },
  {
    match: '/remuneraciones/movimientos-variables',
    breadcrumbs: [
      { label: 'Remuneraciones', path: '/remuneraciones/nominas' },
      { label: 'Movimientos' },
    ],
  },
  { match: '/parametros', breadcrumbs: [{ label: 'Parámetros' }] },
  {
    match: '/empresas',
    breadcrumbs: [{ label: 'Configuración' }, { label: 'Empresas' }],
  },
  { match: '/vacaciones', breadcrumbs: [{ label: 'Personas' }, { label: 'Vacaciones' }] },
  { match: '/finiquitos', breadcrumbs: [{ label: 'Personas' }, { label: 'Finiquitos' }] },
  { match: '/pagos', breadcrumbs: [{ label: 'Proceso del mes' }, { label: 'Pagos' }] },
  { match: '/licencias-medicas', breadcrumbs: [{ label: 'Licencias médicas' }] },
  { match: '/administracion', breadcrumbs: [{ label: 'Configuración' }, { label: 'Administrador' }] },
  { match: '/reportes', breadcrumbs: [{ label: 'Inicio' }, { label: 'Reportes' }] },
  { match: '/vencimientos', breadcrumbs: [{ label: 'Inicio' }, { label: 'Vencimientos' }] },
  { match: '/preguntor', breadcrumbs: [{ label: 'Preguntor' }] },
];

export function resolveShellRouteBreadcrumbs(url: string): ShellBreadcrumbItem[] {
  const path = url.split('?')[0]?.split('#')[0] ?? '/';
  const normalized = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;

  if (normalized.startsWith('/empleados/') && normalized !== '/empleados/nuevo') {
    // La ficha es un panel sobre el listado.
    return [{ label: 'Empleados' }];
  }

  if (normalized.startsWith('/empresas/')) {
    return [{ label: 'Empresas', path: '/empresas' }, { label: 'Ficha empresa' }];
  }

  if (/^\/remuneraciones\/nominas\/[^/]+$/.test(normalized)) {
    return [
      { label: 'Remuneraciones', path: '/remuneraciones/nominas' },
      { label: 'Nóminas', path: '/remuneraciones/nominas' },
      { label: 'Nómina' },
    ];
  }

  const sorted = [...SHELL_ROUTE_CONTEXT_ENTRIES].sort((a, b) => b.match.length - a.match.length);
  for (const entry of sorted) {
    if (entry.match === '/') {
      if (normalized === '/') {
        return [...entry.breadcrumbs];
      }
      continue;
    }
    if (normalized === entry.match || normalized.startsWith(`${entry.match}/`)) {
      return [...entry.breadcrumbs];
    }
  }

  return [];
}
