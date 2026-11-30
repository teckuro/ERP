import { Injectable, signal } from '@angular/core';

import { SHELL_CONTEXT_PANEL_BREAKPOINT_PX } from './shell-navigation.config';

const STORAGE_NAV_COLAPSADA = 'erp.shell.navColapsada';
const STORAGE_PANEL_VISIBLE = 'erp.shell.panelContextoVisible';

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

function esPantallaAncha(): boolean {
  return globalThis.matchMedia?.(`(min-width: ${SHELL_CONTEXT_PANEL_BREAKPOINT_PX}px)`).matches ?? true;
}

/**
 * Estado UI del shell:
 * - drawer del menú lateral en viewport ≤1024px;
 * - menú lateral colapsado a íconos (escritorio, persistido);
 * - panel de contexto derecho: fijo en pantallas anchas (persistido) o
 *   drawer en pantallas angostas (no persistido, parte cerrado).
 */
@Injectable({ providedIn: 'root' })
export class ShellNavUiService {
  private readonly open = signal(false);
  private readonly colapsada = signal(leerPreferencia(STORAGE_NAV_COLAPSADA, false));
  private readonly panelVisible = signal(leerPreferencia(STORAGE_PANEL_VISIBLE, true));
  private readonly panelDrawerAbierto = signal(false);

  readonly mobileNavOpen = this.open.asReadonly();
  readonly navCollapsed = this.colapsada.asReadonly();
  /** Panel derecho visible en pantallas anchas (≥ breakpoint). */
  readonly contextPanelVisible = this.panelVisible.asReadonly();
  /** Panel derecho abierto como drawer en pantallas angostas. */
  readonly contextDrawerOpen = this.panelDrawerAbierto.asReadonly();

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

  /** ¿El panel derecho se ve ahora, según el ancho de pantalla? */
  isContextPanelShown(): boolean {
    return esPantallaAncha() ? this.panelVisible() : this.panelDrawerAbierto();
  }

  toggleContextPanel(): void {
    if (esPantallaAncha()) {
      const siguiente = !this.panelVisible();
      this.panelVisible.set(siguiente);
      guardarPreferencia(STORAGE_PANEL_VISIBLE, siguiente);
      return;
    }
    this.panelDrawerAbierto.update((value) => !value);
  }

  closeContextDrawer(): void {
    this.panelDrawerAbierto.set(false);
  }
}
