/** Devuelve el foco al botón del encabezado que abre el panel de contexto. */
export function enfocarBotonPanel(): void {
  document.querySelector<HTMLElement>('[aria-controls="erp-shell-panel"]')?.focus();
}
