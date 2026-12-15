import { afterEach, describe, expect, it, vi } from 'vitest';

import { SHELL_CONSULTA_ESTRECHO, ShellNavUiService } from './shell-nav-ui.service';

/** matchMedia falso: permite fijar el ancho y simular un cambio de tamaño. */
function simularViewport(estrecho: boolean) {
  let oyente: ((e: { matches: boolean }) => void) | null = null;
  const consulta = vi.fn((q: string) => ({
    matches: q === SHELL_CONSULTA_ESTRECHO && estrecho,
    addEventListener: (_: string, fn: (e: { matches: boolean }) => void) => (oyente = fn),
  }));
  vi.stubGlobal('matchMedia', consulta);
  return { cambiar: (matches: boolean) => oyente?.({ matches }) };
}

describe('ShellNavUiService', () => {
  it('abre, cierra y alterna el menú móvil', () => {
    const nav = new ShellNavUiService();
    expect(nav.mobileNavOpen()).toBe(false);

    nav.openNav();
    expect(nav.mobileNavOpen()).toBe(true);

    nav.closeNav();
    expect(nav.mobileNavOpen()).toBe(false);

    nav.toggleNav();
    expect(nav.mobileNavOpen()).toBe(true);

    nav.toggleNav();
    expect(nav.mobileNavOpen()).toBe(false);
  });

  describe('botón del borde del menú', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
      localStorage.clear();
    });

    it('en escritorio alterna el modo solo íconos y no abre el menú desplegado', () => {
      simularViewport(false);
      const nav = new ShellNavUiService();
      expect(nav.viewportEstrecho()).toBe(false);

      nav.alternarMenuLateral();
      expect(nav.navCollapsed()).toBe(true);
      expect(nav.mobileNavOpen()).toBe(false);
    });

    it('en viewport estrecho despliega y repliega sin tocar la preferencia de escritorio', () => {
      simularViewport(true);
      const nav = new ShellNavUiService();
      expect(nav.viewportEstrecho()).toBe(true);

      nav.alternarMenuLateral();
      expect(nav.mobileNavOpen()).toBe(true);
      expect(nav.navCollapsed()).toBe(false);

      nav.alternarMenuLateral();
      expect(nav.mobileNavOpen()).toBe(false);
      expect(localStorage.getItem('erp.shell.navColapsada')).toBeNull();
    });

    it('al pasar a escritorio cierra el menú desplegado', () => {
      const viewport = simularViewport(true);
      const nav = new ShellNavUiService();
      nav.alternarMenuLateral();
      expect(nav.mobileNavOpen()).toBe(true);

      viewport.cambiar(false);
      expect(nav.viewportEstrecho()).toBe(false);
      expect(nav.mobileNavOpen()).toBe(false);
    });

    it('sin matchMedia (pruebas o navegador antiguo) se comporta como escritorio', () => {
      vi.stubGlobal('matchMedia', undefined);
      const nav = new ShellNavUiService();
      expect(nav.viewportEstrecho()).toBe(false);
    });
  });
});
