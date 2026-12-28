import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';

import { AuthService } from '../core/auth/auth.service';
import { ActualizarContrasenaPage } from './actualizar-contrasena.page';

function createAuthMock() {
  return {
    esperarSesionRecuperacion: vi.fn().mockResolvedValue(true),
    actualizarContrasena: vi.fn().mockResolvedValue(undefined),
    logout: vi.fn().mockResolvedValue(undefined),
    login: vi.fn().mockResolvedValue(undefined),
    currentEmail: vi.fn().mockReturnValue('rrhh@empresa.cl'),
    debeCambiarPassword: vi.fn().mockReturnValue(false),
  };
}

const GUARDADA = { state: { contrasenaGuardada: true, correo: 'rrhh@empresa.cl' } };

async function setup(auth = createAuthMock()) {
  TestBed.configureTestingModule({
    providers: [{ provide: AuthService, useValue: auth }, provideRouter([])],
  });
  const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  const fixture = TestBed.createComponent(ActualizarContrasenaPage);
  const comprobando = (fixture.detectChanges(), texto(fixture));
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, auth, navegar, comprobando };
}

const texto = (fixture: ComponentFixture<unknown>) =>
  (fixture.nativeElement as HTMLElement).textContent ?? '';

async function enviar(
  fixture: ComponentFixture<ActualizarContrasenaPage>,
  password: string,
  confirmPassword = password,
): Promise<void> {
  fixture.componentInstance.form.setValue({ password, confirmPassword });
  fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
  await fixture.whenStable();
  fixture.detectChanges();
}

describe('ActualizarContrasenaPage', () => {
  it('sin un enlace vigente ofrece pedir otro y no muestra el formulario', async () => {
    const auth = createAuthMock();
    auth.esperarSesionRecuperacion.mockResolvedValue(false);
    const { fixture, comprobando } = await setup(auth);

    expect(comprobando).toContain('Comprobando enlace');
    expect(comprobando).toContain('Pedir otro');
    expect(texto(fixture)).toContain('El enlace venció');
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    expect(fixture.nativeElement.querySelector('a.boton').getAttribute('href')).toBe(
      '/recuperar-contrasena',
    );

    await fixture.componentInstance.submit();
    expect(auth.actualizarContrasena).not.toHaveBeenCalled();
  });

  it('con contraseña temporal explica por qué debe cambiarla', async () => {
    const auth = createAuthMock();
    auth.debeCambiarPassword.mockReturnValue(true);
    const { fixture } = await setup(auth);
    expect(texto(fixture)).toContain('Entró con una contraseña temporal');
  });

  it('marca los requisitos mientras se escribe', async () => {
    const { fixture } = await setup();
    expect(texto(fixture)).toContain('8 o más caracteres, falta');

    fixture.componentInstance.form.controls.password.setValue('solo-letras');
    fixture.detectChanges();
    expect(texto(fixture)).toContain('8 o más caracteres, cumplido');
    expect(texto(fixture)).toContain('Letra y número, falta');
  });

  it('no guarda si faltan requisitos o no coinciden', async () => {
    const { fixture, auth } = await setup();
    await enviar(fixture, 'solo-letras');
    expect(texto(fixture)).toContain('Faltan requisitos.');

    await enviar(fixture, 'nueva-clave1', '');
    expect(texto(fixture)).toContain('Repita la contraseña.');

    await enviar(fixture, 'nueva-clave1', 'otra-clave1');
    expect(texto(fixture)).toContain('No son iguales.');
    expect(auth.actualizarContrasena).not.toHaveBeenCalled();
  });

  it('guarda, cierra la sesión y vuelve a ingresar', async () => {
    const { fixture, auth, navegar } = await setup();
    await enviar(fixture, 'nueva-clave1');
    expect(auth.actualizarContrasena).toHaveBeenCalledWith('nueva-clave1');
    expect(auth.logout).toHaveBeenCalled();
    expect(navegar).toHaveBeenCalledWith('/login', GUARDADA);
  });

  it('si falla solo el cierre de sesión, la contraseña igual quedó guardada', async () => {
    const auth = createAuthMock();
    auth.logout.mockRejectedValue(new Error('sin red'));
    const { fixture, navegar } = await setup(auth);
    await enviar(fixture, 'nueva-clave1');
    expect(navegar).toHaveBeenCalledWith('/login', GUARDADA);
  });

  it('con contraseña temporal entra directo al guardar', async () => {
    const auth = createAuthMock();
    auth.debeCambiarPassword.mockReturnValue(true);
    const { fixture, navegar } = await setup(auth);
    await enviar(fixture, 'nueva-clave1');
    expect(auth.login).toHaveBeenCalledWith('rrhh@empresa.cl', 'nueva-clave1');
    expect(auth.logout).not.toHaveBeenCalled();
    expect(navegar).toHaveBeenCalledWith('/');
  });

  it('con temporal, si no logra entrar vuelve a ingresar con el aviso', async () => {
    const auth = createAuthMock();
    auth.debeCambiarPassword.mockReturnValue(true);
    auth.login.mockRejectedValue(new Error('sin red'));
    const { fixture, navegar } = await setup(auth);
    await enviar(fixture, 'nueva-clave1');
    expect(auth.logout).toHaveBeenCalled();
    expect(navegar).toHaveBeenCalledWith('/login', GUARDADA);
  });

  it('una contraseña igual a la anterior se marca en su campo', async () => {
    const auth = createAuthMock();
    auth.actualizarContrasena.mockRejectedValue(
      new Error('La nueva contraseña debe ser distinta de la anterior.'),
    );
    const { fixture } = await setup(auth);
    await enviar(fixture, 'nueva-clave1');
    expect(texto(fixture)).toContain('Use una distinta de la anterior.');
    expect(fixture.nativeElement.querySelector('#new-password').getAttribute('aria-invalid')).toBe(
      'true',
    );
  });

  it('muestra el motivo del rechazo y conserva lo escrito', async () => {
    const auth = createAuthMock();
    auth.actualizarContrasena.mockRejectedValue(new Error('No fue posible guardar.'));
    const { fixture, navegar } = await setup(auth);
    await enviar(fixture, 'nueva-clave1');
    expect(texto(fixture)).toContain('No fue posible guardar.');
    expect(fixture.nativeElement.querySelector('#new-password').value).toBe('nueva-clave1');
    expect(navegar).not.toHaveBeenCalled();
  });

  it('Cancelar cierra la sesión antes de volver a ingresar', async () => {
    const { fixture, auth, navegar } = await setup();
    fixture.nativeElement.querySelector('button.enlace').click();
    await fixture.whenStable();
    expect(auth.logout).toHaveBeenCalled();
    expect(navegar).toHaveBeenCalledWith('/login');
  });
});
