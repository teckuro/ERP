import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { provideErpPermisosStub } from '../core/auth/testing/erp-permisos.stub';
import { LayoutShellComponent } from './layout-shell.component';
import { ShellNavUiService } from './shell-nav-ui.service';

describe('LayoutShellComponent: Escape', () => {
  let shell: LayoutShellComponent;
  let navUi: ShellNavUiService;

  beforeEach(() => {
    // Pantalla angosta: el panel de contexto funciona como drawer.
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideErpPermisosStub()] });
    navUi = TestBed.inject(ShellNavUiService);
    shell = TestBed.runInInjectionContext(() => new LayoutShellComponent());
    navUi.toggleContextPanel();
  });

  afterEach(() => {
    document.querySelectorAll('dialog').forEach((dialogo) => dialogo.remove());
    vi.unstubAllGlobals();
  });

  it('cierra el drawer de contexto', () => {
    expect(navUi.contextDrawerOpen()).toBe(true);
    shell.onEscape();
    expect(navUi.contextDrawerOpen()).toBe(false);
  });

  it('con un modal abierto no cierra el drawer que está debajo', () => {
    const dialogo = document.createElement('dialog');
    dialogo.setAttribute('open', '');
    document.body.append(dialogo);

    shell.onEscape();

    expect(navUi.contextDrawerOpen()).toBe(true);
  });
});
