import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { loadRuntimeConfig } from '../config/runtime-config';
import { AuthService, ErrorIngreso } from '../core/auth/auth.service';
import { LoginPage } from './login.page';

@Component({ template: '' })
class PaginaVacia {}

const auth = {
  getSession: vi.fn(),
  login: vi.fn(),
};

let router: Router;
let harness: RouterTestingHarness;
let page: LoginPage;

async function abrir(url = '/login', state?: Record<string, unknown>): Promise<void> {
  TestBed.configureTestingModule({
    providers: [
      { provide: AuthService, useValue: auth },
      provideRouter([
        { path: 'login', component: LoginPage },
        { path: '**', component: PaginaVacia },
      ]),
    ],
  });
  router = TestBed.inject(Router);
  harness = await RouterTestingHarness.create();
  await router.navigateByUrl(url, { state });
  await refrescar();
  page = harness.routeDebugElement?.componentInstance as LoginPage;
}

async function refrescar(): Promise<void> {
  await harness.fixture.whenStable();
  (harness.fixture as ComponentFixture<unknown>).detectChanges();
}

async function usarAmbiente(ambiente: 'dev' | 'prod'): Promise<void> {
  const configuracion = {
    supabaseUrl: 'https://ficticio.supabase.co',
    supabaseAnonKey: 'sb_publishable_ficticia',
    ambiente,
  };
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(configuracion)));
  await loadRuntimeConfig();
}

const raiz = () => harness.routeNativeElement as HTMLElement;
const texto = () => raiz().textContent ?? '';
const campo = (id: string) => raiz().querySelector<HTMLInputElement>(`#${id}`)!;

async function enviar(email: string, password: string): Promise<void> {
  page.form.setValue({ email, password });
  raiz().querySelector('form')!.dispatchEvent(new Event('submit'));
  await refrescar();
}

describe('LoginPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    auth.getSession.mockReset().mockResolvedValue(null);
    auth.login.mockReset().mockResolvedValue(undefined);
  });

  it('muestra el formulario y los plazos del mes', async () => {
    await abrir();
    expect(raiz().querySelector('h1')?.textContent).toBe('Ingresar');
    expect(campo('login-email').autocomplete).toBe('username');
    expect(campo('login-password').type).toBe('password');
    expect(texto()).toContain('Declarar en Previred');
  });

  it('valida al enviar, no al salir del campo', async () => {
    await abrir();
    campo('login-email').dispatchEvent(new Event('blur'));
    await refrescar();
    expect(raiz().querySelector('[role="alert"]')).toBeNull();

    await enviar('correo-malo', '');
    expect(auth.login).not.toHaveBeenCalled();
    expect(texto()).toContain('Escriba un correo válido.');
    expect(texto()).toContain('Escriba su contraseña.');
    expect(campo('login-email').getAttribute('aria-invalid')).toBe('true');
  });

  it('muestra el motivo del rechazo y nunca un error técnico', async () => {
    await abrir();
    auth.login.mockRejectedValueOnce(new ErrorIngreso('Espere 45 segundos.'));
    await enviar('rrhh@empresa.cl', 'secret');
    expect(texto()).toContain('Espere 45 segundos.');

    auth.login.mockRejectedValueOnce(new Error('raw auth error'));
    await enviar('rrhh@empresa.cl', 'secret');
    expect(texto()).toContain('No pudimos ingresar.');
    expect(texto()).not.toContain('raw auth error');
    expect(campo('login-email').value).toBe('rrhh@empresa.cl');
  });

  it('entra a la página que se pedía y rechaza direcciones externas', async () => {
    await abrir('/login?returnUrl=%2Fempleados');
    await enviar('rrhh@empresa.cl', 'secret');
    expect(auth.login).toHaveBeenCalledWith('rrhh@empresa.cl', 'secret');
    expect(router.url).toBe('/empleados');

    await router.navigateByUrl('/login?returnUrl=%2F%2Fotro.test');
    await refrescar();
    page = harness.routeDebugElement?.componentInstance as LoginPage;
    await enviar('rrhh@empresa.cl', 'secret');
    expect(router.url).toBe('/');
  });

  it('con la sesión abierta pasa de largo', async () => {
    auth.getSession.mockResolvedValue({ user: { id: 'u1' } });
    await abrir();
    expect(router.url).toBe('/');
  });

  it('muestra la contraseña al marcar la casilla', async () => {
    await abrir();
    raiz().querySelector<HTMLInputElement>('.mostrar input')!.click();
    await refrescar();
    expect(campo('login-password').type).toBe('text');
  });

  it('lleva el correo escrito a la recuperación sin ponerlo en la dirección', async () => {
    await abrir();
    const correo = campo('login-email');
    correo.value = 'rrhh@empresa.cl';
    correo.dispatchEvent(new Event('input'));
    await refrescar();
    const navegar = vi.spyOn(router, 'navigateByUrl');
    raiz().querySelector<HTMLAnchorElement>('a[href="/recuperar-contrasena"]')!.click();
    expect(navegar.mock.calls[0][1]?.state).toEqual({ correo: 'rrhh@empresa.cl' });
    await refrescar();
    expect(router.url).toBe('/recuperar-contrasena');
  });

  it('confirma la contraseña recién guardada', async () => {
    await abrir('/login', { contrasenaGuardada: true });
    expect(texto()).toContain('Contraseña guardada. Ya puede ingresar con ella.');
  });

  it('ofrece la cuenta demo solo con la base de pruebas', async () => {
    await usarAmbiente('prod');
    await abrir();
    expect(texto()).not.toContain('Entrar como demo');

    await router.navigateByUrl('/otra');
    await usarAmbiente('dev');
    await router.navigateByUrl('/login');
    await refrescar();
    expect(texto()).toContain('Entrar como demo');
  });
});
