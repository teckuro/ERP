type Enlace = Pick<HTMLAnchorElement, 'href' | 'target' | 'origin' | 'pathname' | 'download'>;

/** El enlace llevaría esta misma pestaña del navegador a otro módulo del ERP. */
export function saleDeEmpleados(enlace: Enlace, origen: string): boolean {
  if (!enlace.href || enlace.target || enlace.download || enlace.origin !== origen) return false;
  return enlace.pathname !== '/empleados' && !enlace.pathname.startsWith('/empleados/');
}
