import { Injectable, signal } from '@angular/core';

const STORAGE_NAV_COLAPSADA = 'erp.shell.navColapsada';

function leerPreferencia(clave: string, porDefecto: boolean): boolean {
  try {
    const valor = globalThis.localStorage?.getItem(clave);
    return valor === null || valor === undefined ? porDefecto : valor === '1';
  } catch {
    return porDefecto;
  }
}

function guardarPreferencia(clave: string, valor: boolean): void {
  try {
    globalThis.localStorage?.setItem(clave, valor ? '1' : '0');
  } catch {
    // Sin almacenamiento (modo privado / tests): la preferencia vive solo en memoria.
  }
}

/** Mismo corte que las media queries del shell (sidebar, header y layout). */
export const SHELL_CONSULTA_ESTRECHO = '(max-width: 1024px)';

/**
 * Estado UI del shell:
 * - viewport ≤1024px: el menú queda como franja de íconos y se despliega encima del contenido;
 * - menú lateral colapsado a íconos (escritorio, persistido);
 * - panel de contexto derecho: flota sobre el contenido (no lo mueve) y parte cerrado.
 */
@Injectable({ providedIn: 'root' })
export class ShellNavUiService {
  private readonly open = signal(false);
  private readonly colapsada = signal(leerPreferencia(STORAGE_NAV_COLAPSADA, false));
  private readonly panelAbierto = signal(false);
  private readonly estrecho = signal(false);

  readonly mobileNavOpen = this.open.asReadonly();
  readonly navCollapsed = this.colapsada.asReadonly();
  readonly contextPanelOpen = this.panelAbierto.asReadonly();
  readonly viewportEstrecho = this.estrecho.asReadonly();

  constructor() {
    const consulta = globalThis.matchMedia?.(SHELL_CONSULTA_ESTRECHO);
    if (!consulta) return;
    this.estrecho.set(consulta.matches);
    consulta.addEventListener?.('change', (evento) => {
      this.estrecho.set(evento.matches);
      // En escritorio el menú desplegado no tiene sentido: se vuelve a la preferencia guardada.
      if (!evento.matches) this.open.set(false);
    });
  }

  /**
   * Botón del borde del menú: en escritorio alterna el modo solo íconos (persistido);
   * en viewport estrecho despliega o repliega el menú sobre el contenido.
   */
  alternarMenuLateral(): void {
    if (this.estrecho()) {
      this.toggleNav();
    } else {
      this.toggleNavCollapsed();
    }
  }

  openNav(): void {
    this.open.set(true);
  }

  closeNav(): void {
    this.open.set(false);
  }

  toggleNav(): void {
    this.open.update((value) => !value);
  }

  toggleNavCollapsed(): void {
    const siguiente = !this.colapsada();
    this.colapsada.set(siguiente);
    guardarPreferencia(STORAGE_NAV_COLAPSADA, siguiente);
  }

  toggleContextPanel(): void {
    this.panelAbierto.update((value) => !value);
  }

  closeContextPanel(): void {
    this.panelAbierto.set(false);
  }
}
