import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { provideErpPermisosStub } from '../core/auth/testing/erp-permisos.stub';
import { LayoutShellComponent } from './layout-shell.component';
import { ShellNavUiService } from './shell-nav-ui.service';
import { ShellPageContextService } from './shell-page-context.service';

@Component({ standalone: true, template: '' })
class PaginaVacia {}

describe('LayoutShellComponent', () => {
  let shell: LayoutShellComponent;
  let navUi: ShellNavUiService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: '', pathMatch: 'full', component: PaginaVacia }, { path: 'empleados', component: PaginaVacia }, { path: 'bloqueada', component: PaginaVacia, canActivate: [() => false] }]), provideErpPermisosStub()] });
    navUi = TestBed.inject(ShellNavUiService);
    shell = TestBed.runInInjectionContext(() => new LayoutShellComponent());
  });

  afterEach(() => {
    document.querySelectorAll('dialog').forEach((dialogo) => dialogo.remove());
  });

  it('Escape cierra el menú desplegado', () => {
    navUi.openNav();
    shell.onEscape();
    expect(navUi.mobileNavOpen()).toBe(false);
  });

  it('con un modal abierto, Escape no cierra el menú que está debajo', () => {
    navUi.openNav();
    const dialogo = document.createElement('dialog');
    dialogo.setAttribute('open', '');
    document.body.append(dialogo);

    shell.onEscape();

    expect(navUi.mobileNavOpen()).toBe(true);
  });

  it('si no se sale de la pantalla, el menú se cierra igual', async () => {
    navUi.openNav();
    await TestBed.inject(Router).navigateByUrl('/bloqueada');
    expect(navUi.mobileNavOpen()).toBe(false);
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
