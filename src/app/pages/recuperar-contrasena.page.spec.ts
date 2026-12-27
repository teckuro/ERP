import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../core/auth/auth.service';
import { RecuperarContrasenaPage } from './recuperar-contrasena.page';

const auth = { solicitarRecuperacionContrasena: vi.fn() };
let harness: RouterTestingHarness;
let page: RecuperarContrasenaPage;

async function refrescar(): Promise<void> {
  await harness.fixture.whenStable();
  harness.fixture.detectChanges();
}

const raiz = () => harness.routeNativeElement as HTMLElement;
const texto = () => raiz().textContent ?? '';

async function enviar(email: string): Promise<void> {
  page.form.setValue({ email });
  raiz().querySelector('form')!.dispatchEvent(new Event('submit'));
  await refrescar();
}

const reenviar = () => raiz().querySelector<HTMLButtonElement>('button.boton')!;

/** Pasa la espera de 60 segundos y pide otro enlace. */
async function reenviarTrasEspera(): Promise<void> {
  vi.advanceTimersByTime(60_000);
  await refrescar();
  reenviar().click();
  await refrescar();
}

describe('RecuperarContrasenaPage', () => {
  afterEach(() => vi.useRealTimers());

  beforeEach(async () => {
    auth.solicitarRecuperacionContrasena.mockReset().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: auth },
        provideRouter([{ path: 'recuperar', component: RecuperarContrasenaPage }]),
      ],
    });
    harness = await RouterTestingHarness.create();
    await TestBed.inject(Router).navigateByUrl('/recuperar', {
      state: { correo: 'rrhh@empresa.cl' },
    });
    await refrescar();
    page = harness.routeDebugElement?.componentInstance as RecuperarContrasenaPage;
  });

  it('trae el correo escrito al ingresar', () => {
    expect(raiz().querySelector<HTMLInputElement>('#recovery-email')?.value).toBe(
      'rrhh@empresa.cl',
    );
  });

  it('valida el correo antes de pedir el enlace', async () => {
    await enviar('');
    expect(auth.solicitarRecuperacionContrasena).not.toHaveBeenCalled();
    expect(texto()).toContain('Escriba su correo.');
    await enviar('rrhh@empresa');
    expect(texto()).toContain('El correo está incompleto.');
    expect(auth.solicitarRecuperacionContrasena).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(raiz().querySelector('#recovery-email'));
  });

  it('confirma el envío sin revelar si el correo existe y permite usar otro', async () => {
    await enviar('rrhh@empresa.cl');
    expect(auth.solicitarRecuperacionContrasena).toHaveBeenCalledWith('rrhh@empresa.cl');
    expect(texto()).toContain('Revise su correo');
    expect(texto()).toContain('Si rrhh@empresa.cl tiene acceso');
    expect(raiz().querySelector('form')).toBeNull();

    raiz().querySelector<HTMLButtonElement>('button.enlace')!.click();
    await refrescar();
    expect(raiz().querySelector('#recovery-email')).not.toBeNull();
  });

  it('muestra por qué no se pudo enviar', async () => {
    auth.solicitarRecuperacionContrasena.mockRejectedValue(new Error('Espere unos minutos.'));
    await enviar('rrhh@empresa.cl');
    expect(raiz().querySelector('[role="alert"]')?.textContent).toContain('Espere unos minutos.');
    expect(raiz().querySelector('form')).not.toBeNull();
  });

  it('deja reenviar cada 60 segundos y al tercero pide esperar', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    await enviar('rrhh@empresa.cl');
    expect(reenviar().textContent).toContain('Reenviar en 1:00');
    reenviar().click();
    expect(auth.solicitarRecuperacionContrasena).toHaveBeenCalledTimes(1);

    await reenviarTrasEspera();
    await reenviarTrasEspera();
    expect(texto()).not.toContain('Espere unos minutos');
    await reenviarTrasEspera();
    expect(auth.solicitarRecuperacionContrasena).toHaveBeenCalledTimes(4);
    expect(texto()).toContain('Espere unos minutos para pedir otro.');
    expect(reenviar()).toBeNull();
  });

  it('si el servidor responde que hay demasiados pedidos, pide esperar', async () => {
    auth.solicitarRecuperacionContrasena.mockRejectedValue(
      new Error('Ya se pidieron varios enlaces. Espere unos minutos e intente nuevamente.'),
    );
    await enviar('rrhh@empresa.cl');
    expect(texto()).toContain('Espere unos minutos para pedir otro.');
    expect(texto()).not.toContain('Revise su correo');
  });
});
