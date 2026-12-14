import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { provideErpPermisosStub } from '../core/auth/testing/erp-permisos.stub';
import { LayoutShellComponent } from './layout-shell.component';
import { ShellNavUiService } from './shell-nav-ui.service';
import { ShellPageContextService } from './shell-page-context.service';

@Component({ standalone: true, template: '' })
class PaginaVacia {}

describe('LayoutShellComponent: panel de contexto', () => {
  let shell: LayoutShellComponent;
  let navUi: ShellNavUiService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: '', pathMatch: 'full', component: PaginaVacia }, { path: 'empleados', component: PaginaVacia }]), provideErpPermisosStub()] });
    navUi = TestBed.inject(ShellNavUiService);
    shell = TestBed.runInInjectionContext(() => new LayoutShellComponent());
    navUi.toggleContextPanel();
  });

  afterEach(() => {
    document.querySelectorAll('dialog').forEach((dialogo) => dialogo.remove());
  });

  it('cierra el panel de contexto', () => {
    expect(navUi.contextPanelOpen()).toBe(true);
    shell.onEscape();
    expect(navUi.contextPanelOpen()).toBe(false);
  });

  it('con un modal abierto no cierra el panel que está debajo', () => {
    const dialogo = document.createElement('dialog');
    dialogo.setAttribute('open', '');
    document.body.append(dialogo);

    shell.onEscape();

    expect(navUi.contextPanelOpen()).toBe(true);
  });

  it('se cierra al cambiar de pantalla, no al cambiar la query', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/empleados');
    expect(navUi.contextPanelOpen()).toBe(false);

    navUi.toggleContextPanel();
    await router.navigateByUrl('/empleados?filtro=activos');
    expect(navUi.contextPanelOpen()).toBe(true);
  });

  it('la pantalla conserva su cabecera al cambiar la query y la suelta al cambiar de pantalla', async () => {
    const router = TestBed.inject(Router);
    const cabecera = TestBed.inject(ShellPageContextService);
    await router.navigateByUrl('/empleados');
    const dueno = cabecera.claimOwnership();
    cabecera.setContextWithToken(dueno, { breadcrumbs: [], pageTitle: 'Crear empleado' });

    await router.navigateByUrl('/empleados?idPersona=10');
    expect(cabecera.pageTitle()).toBe('Crear empleado');

    await router.navigateByUrl('/');
    expect(cabecera.pageTitle()).toBeUndefined();
  });
});
