import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { loadRuntimeConfig } from '../config/runtime-config';
import { AuthService, ErrorIngreso } from '../core/auth/auth.service';
import { LoginPage } from './login.page';

@Component({ template: '' })
class PaginaVacia {}

const auth = {
  getSession: vi.fn(),
  login: vi.fn(),
  intentosRestantes: vi.fn(),
  loginCooldownRemainingSec: vi.fn(),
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

const boton = () => raiz().querySelector<HTMLButtonElement>('button[type="submit"]')!;
const noCoincide = () => new ErrorIngreso('No coinciden.', 'no-coincide');

describe('LoginPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    auth.getSession.mockReset().mockResolvedValue(null);
    auth.login.mockReset().mockResolvedValue(undefined);
    auth.intentosRestantes.mockReset().mockReturnValue(5);
    auth.loginCooldownRemainingSec.mockReset().mockReturnValue(0);
    localStorage.clear();
    // Sin animación de salida, el ingreso navega de inmediato.
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  // La configuración es del módulo: sin esto queda «dev» para los specs que siguen.
  afterAll(async () => {
    await usarAmbiente('prod');
    vi.restoreAllMocks();
  });

  it('muestra el formulario y los plazos del mes', async () => {
    await abrir();
    expect(raiz().querySelector('h1')?.textContent?.trim()).toBe('Ingresar');
    expect(campo('login-email').autocomplete).toBe('username');
    expect(campo('login-password').type).toBe('password');
    expect(texto()).toContain('Declarar en Previred');
  });

  it('valida al enviar, no al salir del campo', async () => {
    await abrir();
    campo('login-email').dispatchEvent(new Event('blur'));
    await refrescar();
    expect(raiz().querySelector('[role="alert"]')).toBeNull();

    await enviar('', '');
    expect(texto()).toContain('Escriba su correo.');
    expect(document.activeElement).toBe(campo('login-email'));

    await enviar('rrhh@empresa', '');
    expect(texto()).toContain('El correo está incompleto.');
    expect(campo('login-email').getAttribute('aria-invalid')).toBe('true');

    await enviar('rrhh@empresa.cl', '');
    expect(texto()).not.toContain('El correo está incompleto.');
    expect(texto()).toContain('Escriba su contraseña.');
    expect(document.activeElement).toBe(campo('login-password'));
    expect(auth.login).not.toHaveBeenCalled();
  });

  it('si no coincide marca la contraseña y avisa cuando quedan pocos intentos', async () => {
    await abrir();
    auth.login.mockRejectedValue(noCoincide());
    auth.intentosRestantes.mockReturnValue(4);
    await enviar('rrhh@empresa.cl', 'secret');
    expect(texto()).toContain('El correo o la contraseña no coinciden.');
    expect(texto()).not.toContain('Le quedan');
    expect(document.activeElement).toBe(campo('login-password'));
    expect(campo('login-email').value).toBe('rrhh@empresa.cl');

    auth.intentosRestantes.mockReturnValue(2);
    await enviar('rrhh@empresa.cl', 'secret');
    expect(texto()).toContain('Le quedan 2 intentos.');
  });

  it('distingue la falta de conexión y nunca muestra un error técnico', async () => {
    await abrir();
    auth.login.mockRejectedValueOnce(new ErrorIngreso('Sin red.', 'sin-conexion'));
    await enviar('rrhh@empresa.cl', 'secret');
    expect(texto()).toContain('Sin conexión. Lo escrito no se pierde.');
    expect(campo('login-password').value).toBe('secret');

    auth.login.mockRejectedValueOnce(new Error('raw auth error'));
    await enviar('rrhh@empresa.cl', 'secret');
    expect(texto()).toContain('No pudimos ingresar.');
    expect(texto()).not.toContain('raw auth error');
  });

  it('al quinto fallo detiene el botón, cuenta y devuelve el foco', async () => {
    await abrir();
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    auth.login.mockImplementationOnce(() => {
      auth.loginCooldownRemainingSec.mockReturnValue(45);
      return Promise.reject(noCoincide());
    });
    await enviar('rrhh@empresa.cl', 'secret');
    expect(texto()).toContain('Cinco intentos fallidos.');
    expect(boton().textContent).toContain('Espere 0:45');
    expect(boton().getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(boton());
    const anuncio = raiz().querySelector('[role="status"]')!;
    expect(anuncio.textContent).toContain('45 segundos');

    await enviar('rrhh@empresa.cl', 'secret');
    expect(auth.login).toHaveBeenCalledTimes(1);

    auth.loginCooldownRemainingSec.mockReturnValue(44);
    vi.advanceTimersByTime(1000);
    await refrescar();
    expect(boton().textContent).toContain('Espere 0:44');
    expect(anuncio.textContent).toContain('45 segundos');

    auth.loginCooldownRemainingSec.mockReturnValue(0);
    vi.advanceTimersByTime(1000);
    await refrescar();
    expect(boton().getAttribute('aria-disabled')).toBeNull();
    expect(anuncio.textContent).toContain('Ya puede ingresar de nuevo.');
    expect(document.activeElement).toBe(campo('login-password'));
    expect(vi.getTimerCount()).toBe(0);
  });

  it('el bloqueo sigue al volver de recuperar y no deja temporizadores', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    auth.loginCooldownRemainingSec.mockReturnValue(30);
    await abrir();
    expect(boton().textContent).toContain('Espere 0:30');
    await router.navigateByUrl('/recuperar-contrasena');
    await refrescar();
    expect(vi.getTimerCount()).toBe(0);

    auth.loginCooldownRemainingSec.mockReturnValue(12);
    await router.navigateByUrl('/login');
    await refrescar();
    expect(boton().textContent).toContain('Espere 0:12');
  });

  it('recuerda el correo solo si se pide', async () => {
    await abrir();
    await enviar('rrhh@empresa.cl', 'secret');
    expect(localStorage).toHaveLength(0);

    await router.navigateByUrl('/login');
    await refrescar();
    page = harness.routeDebugElement?.componentInstance as LoginPage;
    raiz().querySelector<HTMLInputElement>('.recordar input')!.click();
    await enviar('rrhh@empresa.cl', 'secret');
    expect({ ...localStorage }).toEqual({ 'erp-correo-recordado': 'rrhh@empresa.cl' });
  });

  it('con el correo recordado pide solo la contraseña', async () => {
    localStorage.setItem('erp-correo-recordado', 'rrhh@empresa.cl');
    await abrir();
    expect(raiz().querySelector('.cuenta')?.textContent).toContain('rrhh@empresa.cl');
    expect(campo('login-email')).toBeNull();
    const oculto = raiz().querySelector<HTMLInputElement>('input[autocomplete="username"]')!;
    expect(oculto.value).toBe('rrhh@empresa.cl');
    expect(oculto.readOnly).toBe(true);
    expect(document.activeElement).toBe(campo('login-password'));

    raiz().querySelector<HTMLButtonElement>('.cuenta button')!.click();
    await refrescar();
    expect(localStorage).toHaveLength(0);
    expect(campo('login-email').value).toBe('');
    expect(document.activeElement).toBe(campo('login-email'));
  });

  it('desmarcar borra el correo recordado', async () => {
    localStorage.setItem('erp-correo-recordado', 'rrhh@empresa.cl');
    await abrir();
    raiz().querySelector<HTMLInputElement>('.recordar input')!.click();
    expect(localStorage).toHaveLength(0);
  });

  it('dice qué pantalla se pedía solo si la conoce', async () => {
    await abrir('/login?returnUrl=%2Fempleados');
    expect(texto()).toContain('Ingrese para abrir Empleados.');
    await router.navigateByUrl('/otra');
    await router.navigateByUrl('/login?returnUrl=%2Fgane-un-premio');
    await refrescar();
    expect(texto()).not.toContain('Ingrese para abrir');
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

  it('si cambia el destino sin salir de la página, usa el último', async () => {
    await abrir('/login?returnUrl=%2Fotra');
    await router.navigateByUrl('/login?returnUrl=%2Fempleados');
    await refrescar();
    expect(texto()).toContain('Ingrese para abrir Empleados.');
    await enviar('rrhh@empresa.cl', 'secret');
    expect(router.url).toBe('/empleados');
  });

  it('con la sesión abierta pasa de largo', async () => {
    auth.getSession.mockResolvedValue({ user: { id: 'u1' } });
    await abrir();
    expect(router.url).toBe('/');
  });

  it('muestra la contraseña con el botón del ojo', async () => {
    await abrir();
    raiz().querySelector<HTMLButtonElement>('[aria-label="Mostrar contraseña"]')!.click();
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
    await abrir('/login', { contrasenaGuardada: true, correo: 'rrhh@empresa.cl' });
    expect(texto()).toContain('Contraseña guardada.');
    expect(campo('login-email').value).toBe('rrhh@empresa.cl');
  });

  it('ofrece la cuenta demo solo con la base de pruebas', async () => {
    await usarAmbiente('prod');
    await abrir();
    expect(texto()).not.toContain('Ver demo');
    expect(texto()).not.toContain('Usar demo');

    await router.navigateByUrl('/otra');
    await usarAmbiente('dev');
    await router.navigateByUrl('/login');
    await refrescar();
    expect(texto()).toContain('Ver demo');
    expect(raiz().querySelector('a[href="/usar-demo"]')).not.toBeNull();
  });

  it('la demo entra sin tocar el correo recordado', async () => {
    localStorage.setItem('erp-correo-recordado', 'rrhh@empresa.cl');
    await usarAmbiente('dev');
    await abrir();
    await page.loginDemo();
    expect(auth.login).toHaveBeenCalledWith('demo@demo.cl', expect.any(String));
    expect(localStorage.getItem('erp-correo-recordado')).toBe('rrhh@empresa.cl');
  });
});
