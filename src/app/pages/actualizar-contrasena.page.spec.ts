import { importProvidersFrom } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { ArrowLeft, Building2, Check, Eye, Lock, Mail, Unlock } from 'lucide-angular/src/icons';
import { describe, expect, it, vi } from 'vitest';

import { AuthService } from '../core/auth/auth.service';
import { ActualizarContrasenaPage } from './actualizar-contrasena.page';

function createAuthMock() {
  return {
    esperarSesionRecuperacion: vi.fn().mockResolvedValue(true),
    actualizarContrasena: vi.fn().mockResolvedValue(undefined),
    logout: vi.fn().mockResolvedValue(undefined),
    debeCambiarPassword: vi.fn().mockReturnValue(false),
  };
}

async function setup(auth = createAuthMock()): Promise<{
  fixture: ComponentFixture<ActualizarContrasenaPage>;
  auth: ReturnType<typeof createAuthMock>;
}> {
  await TestBed.configureTestingModule({
    imports: [ActualizarContrasenaPage],
    providers: [
      { provide: AuthService, useValue: auth },
      provideRouter([]),
      importProvidersFrom(
        LucideAngularModule.pick({
          ArrowLeft,
          Building2,
          Check,
          Eye,
          Lock,
          Mail,
          Unlock,
        }),
      ),
    ],
  }).compileComponents();

  const fixture = TestBed.createComponent(ActualizarContrasenaPage);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();

  return { fixture, auth };
}

describe('ActualizarContrasenaPage', () => {
  it('bloquea guardado si no hay sesion de recuperacion', async () => {
    const auth = createAuthMock();
    auth.esperarSesionRecuperacion.mockResolvedValue(false);
    const { fixture } = await setup(auth);

    fixture.componentInstance.form.setValue({
      password: 'nueva-clave1',
      confirmPassword: 'nueva-clave1',
    });
    await fixture.componentInstance.submit();
    fixture.detectChanges();

    expect(auth.actualizarContrasena).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Solicite un nuevo enlace');
  });

  it('con contraseña temporal explica por qué debe cambiarla', async () => {
    const auth = createAuthMock();
    auth.debeCambiarPassword.mockReturnValue(true);
    const { fixture } = await setup(auth);
    expect(fixture.nativeElement.textContent).toContain('Ingresó con una contraseña temporal');
  });

  it('exige letras y números', async () => {
    const { fixture, auth } = await setup();
    fixture.componentInstance.form.setValue({
      password: 'solo-letras',
      confirmPassword: 'solo-letras',
    });
    await fixture.componentInstance.submit();
    expect(auth.actualizarContrasena).not.toHaveBeenCalled();
  });

  it('valida coincidencia de contrasenas', async () => {
    const { fixture, auth } = await setup();

    fixture.componentInstance.form.setValue({
      password: 'nueva-clave1',
      confirmPassword: 'otra-clave1',
    });
    await fixture.componentInstance.submit();
    fixture.detectChanges();

    expect(auth.actualizarContrasena).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Revise la nueva contraseña antes de guardar.');
  });

  it('actualiza contrasena y cierra sesion temporal', async () => {
    const { fixture, auth } = await setup();

    fixture.componentInstance.form.setValue({
      password: 'nueva-clave1',
      confirmPassword: 'nueva-clave1',
    });
    await fixture.componentInstance.submit();
    fixture.detectChanges();

    expect(auth.actualizarContrasena).toHaveBeenCalledWith('nueva-clave1');
    expect(auth.logout).toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Contraseña actualizada');
  });
});
