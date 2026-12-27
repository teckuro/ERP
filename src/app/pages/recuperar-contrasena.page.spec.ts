import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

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

describe('RecuperarContrasenaPage', () => {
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
    expect(texto()).toContain('Escriba un correo válido.');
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
});
