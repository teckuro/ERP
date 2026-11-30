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

/**
 * Estado UI del shell:
 * - drawer del menú lateral en viewport ≤1024px;
 * - menú lateral colapsado a íconos (escritorio, persistido);
 * - panel de contexto derecho: flota sobre el contenido (no lo mueve) y parte cerrado.
 */
@Injectable({ providedIn: 'root' })
export class ShellNavUiService {
  private readonly open = signal(false);
  private readonly colapsada = signal(leerPreferencia(STORAGE_NAV_COLAPSADA, false));
  private readonly panelAbierto = signal(false);

  readonly mobileNavOpen = this.open.asReadonly();
  readonly navCollapsed = this.colapsada.asReadonly();
  readonly contextPanelOpen = this.panelAbierto.asReadonly();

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
