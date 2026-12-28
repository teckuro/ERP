import { AuthRetryableFetchError } from '@supabase/supabase-js';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SUPABASE_CLIENT } from '../services/supabase.service';
import { AuthService } from './auth.service';

function createSupabaseMock() {
  return {
    functions: { invoke: vi.fn() },
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      signInWithPassword: vi.fn(),
      verifyOtp: vi.fn(),
      resetPasswordForEmail: vi.fn(),
      updateUser: vi.fn(),
      signOut: vi.fn().mockResolvedValue({ error: null }),
      onAuthStateChange: vi.fn().mockReturnValue({
        data: { subscription: { unsubscribe: vi.fn() } },
      }),
    },
  };
}

describe('AuthService', () => {
  afterEach(() => {
    history.replaceState(null, '', '/');
    localStorage.removeItem('angular-erp-cierre');
    try {
      sessionStorage.removeItem('angular-erp-password-recovery');
      sessionStorage.removeItem('angular-erp-login-fail');
    } catch {
      // Sin DOM (p. ej. runner sin jsdom) no hay sessionStorage.
    }
    TestBed.resetTestingModule();
  });

  it('login exitoso llama Supabase Auth y expone usuario actual', async () => {
    const supabase = createSupabaseMock();
    supabase.auth.signInWithPassword.mockResolvedValue({
      data: { session: { user: { id: 'u1', email: 'rrhh@empresa.cl' } } },
      error: null,
    });

    TestBed.configureTestingModule({
      providers: [AuthService, { provide: SUPABASE_CLIENT, useValue: supabase }],
    });

    const service = TestBed.inject(AuthService);
    await service.login(' rrhh@empresa.cl ', 'secret');

    expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'rrhh@empresa.cl',
      password: 'secret',
    });
    expect(service.isAuthenticated()).toBe(true);
    expect(service.currentEmail()).toBe('rrhh@empresa.cl');
  });

  it('el pase de una demo inicia la sesión; si no sirve, no muestra el motivo técnico', async () => {
    const supabase = createSupabaseMock();
    supabase.auth.verifyOtp
      .mockResolvedValueOnce({ data: { session: null }, error: { message: 'otp_expired' } })
      .mockResolvedValueOnce({
        data: { session: { user: { id: 'u1', email: 'ana@empresa.test' } } },
        error: null,
      });
    TestBed.configureTestingModule({
      providers: [AuthService, { provide: SUPABASE_CLIENT, useValue: supabase }],
    });
    const service = TestBed.inject(AuthService);

    await expect(service.ingresarConPase('pase')).rejects.toThrow('No fue posible abrir la demo.');
    expect(service.isAuthenticated()).toBe(false);

    await service.ingresarConPase('pase');
    expect(supabase.auth.verifyOtp).toHaveBeenCalledWith({ type: 'magiclink', token_hash: 'pase' });
    expect(service.isAuthenticated()).toBe(true);
  });

  it('login fallido retorna error operativo sin exponer password ni tokens', async () => {
    const supabase = createSupabaseMock();
    supabase.auth.signInWithPassword.mockResolvedValue({
      data: { session: null },
      error: { message: 'invalid login' },
    });

    TestBed.configureTestingModule({
      providers: [AuthService, { provide: SUPABASE_CLIENT, useValue: supabase }],
    });

    const service = TestBed.inject(AuthService);
    await expect(service.login('rrhh@empresa.cl', 'super-secret')).rejects.toThrow(
      'El correo o la contraseña no coinciden.',
    );

    await expect(service.login('', '')).rejects.toThrow('Escriba su correo y su contraseña.');
  });

  it('SEC-06: tras 5 fallos de login aplica cooldown UX sin llamar Auth', async () => {
    const supabase = createSupabaseMock();
    supabase.auth.signInWithPassword.mockResolvedValue({
      data: { session: null },
      error: { message: 'invalid login' },
    });

    TestBed.configureTestingModule({
      providers: [AuthService, { provide: SUPABASE_CLIENT, useValue: supabase }],
    });

    const service = TestBed.inject(AuthService);
    for (let i = 0; i < 5; i++) {
      await expect(service.login('rrhh@empresa.cl', 'bad')).rejects.toThrow(
        'El correo o la contraseña no coinciden.',
      );
    }

    expect(supabase.auth.signInWithPassword).toHaveBeenCalledTimes(5);
    await expect(service.login('rrhh@empresa.cl', 'bad')).rejects.toThrow(/Demasiados intentos fallidos/);
    expect(supabase.auth.signInWithPassword).toHaveBeenCalledTimes(5);
    expect(service.loginCooldownRemainingSec()).toBeGreaterThan(0);
  });

  it('sin conexión lo dice y no cuenta como intento fallido', async () => {
    const supabase = createSupabaseMock();
    supabase.auth.signInWithPassword.mockResolvedValue({
      data: { session: null },
      error: new AuthRetryableFetchError('Failed to fetch', 0),
    });
    TestBed.configureTestingModule({
      providers: [AuthService, { provide: SUPABASE_CLIENT, useValue: supabase }],
    });

    const service = TestBed.inject(AuthService);
    for (let i = 0; i < 6; i++) {
      await expect(service.login('rrhh@empresa.cl', 'secret')).rejects.toThrow(
        'No pudimos conectarnos',
      );
    }
    expect(service.loginCooldownRemainingSec()).toBe(0);
  });

  it('avisa cuando se pidieron demasiados enlaces', async () => {
    const supabase = createSupabaseMock();
    supabase.auth.resetPasswordForEmail.mockResolvedValue({ data: null, error: { status: 429 } });
    TestBed.configureTestingModule({
      providers: [AuthService, { provide: SUPABASE_CLIENT, useValue: supabase }],
    });

    await expect(
      TestBed.inject(AuthService).solicitarRecuperacionContrasena('rrhh@empresa.cl'),
    ).rejects.toThrow('Ya se pidieron varios enlaces');
  });

  it('SEC-06: login exitoso limpia contador de fallos', async () => {
    const supabase = createSupabaseMock();
    supabase.auth.signInWithPassword
      .mockResolvedValueOnce({
        data: { session: null },
        error: { message: 'invalid login' },
      })
      .mockResolvedValueOnce({
        data: { session: { user: { id: 'u1', email: 'rrhh@empresa.cl' } } },
        error: null,
      });

    TestBed.configureTestingModule({
      providers: [AuthService, { provide: SUPABASE_CLIENT, useValue: supabase }],
    });

    const service = TestBed.inject(AuthService);
    await expect(service.login('rrhh@empresa.cl', 'bad')).rejects.toThrow();
    await service.login('rrhh@empresa.cl', 'secret');
    expect(service.loginCooldownRemainingSec()).toBe(0);
  });

  it('logout limpia la sesion local', async () => {
    const supabase = createSupabaseMock();
    supabase.auth.signInWithPassword.mockResolvedValue({
      data: { session: { user: { id: 'u1', email: 'rrhh@empresa.cl' } } },
      error: null,
    });

    TestBed.configureTestingModule({
      providers: [AuthService, { provide: SUPABASE_CLIENT, useValue: supabase }],
    });

    const service = TestBed.inject(AuthService);
    await service.login('rrhh@empresa.cl', 'secret');
    await service.logout();

    expect(supabase.auth.signOut).toHaveBeenCalled();
    expect(service.isAuthenticated()).toBe(false);
    expect(service.currentUser()).toBeNull();
  });

  it('getSession devuelve la sesion actual si existe', async () => {
    const supabase = createSupabaseMock();
    const session = { user: { id: 'u1', email: 'rrhh@empresa.cl' } };
    supabase.auth.getSession.mockResolvedValue({ data: { session }, error: null });

    TestBed.configureTestingModule({
      providers: [AuthService, { provide: SUPABASE_CLIENT, useValue: supabase }],
    });

    const service = TestBed.inject(AuthService);
    await expect(service.getSession()).resolves.toEqual(session);
    expect(service.currentEmail()).toBe('rrhh@empresa.cl');
  });

  it('solicita recuperacion de contrasena con redirect publico', async () => {
    const supabase = createSupabaseMock();
    supabase.auth.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });

    TestBed.configureTestingModule({
      providers: [AuthService, { provide: SUPABASE_CLIENT, useValue: supabase }],
    });

    const service = TestBed.inject(AuthService);
    await service.solicitarRecuperacionContrasena(' rrhh@empresa.cl ');

    expect(supabase.auth.resetPasswordForEmail).toHaveBeenCalledWith('rrhh@empresa.cl', {
      redirectTo: `${globalThis.location.origin}/actualizar-contrasena`,
    });
  });

  it('actualiza contrasena solo con sesion PASSWORD_RECOVERY', async () => {
    history.replaceState(null, '', '/actualizar-contrasena');
    const supabase = createSupabaseMock();
    const session = { user: { id: 'u1', email: 'rrhh@empresa.cl' } };
    supabase.auth.updateUser.mockResolvedValue({ data: { user: session.user }, error: null });
    supabase.auth.getSession.mockResolvedValue({ data: { session }, error: null });

    const authListeners: Array<(event: string, session: unknown) => void> = [];
    supabase.auth.onAuthStateChange.mockImplementation((cb: (event: string, session: unknown) => void) => {
      authListeners.push(cb);
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });

    TestBed.configureTestingModule({
      providers: [AuthService, { provide: SUPABASE_CLIENT, useValue: supabase }],
    });

    const service = TestBed.inject(AuthService);
    await expect(service.actualizarContrasena('nueva-clave')).rejects.toThrow(
      'El enlace de recuperación no está activo o ya expiró',
    );

    for (const listener of authListeners) {
      listener('PASSWORD_RECOVERY', session);
    }
    supabase.auth.updateUser.mockResolvedValueOnce({
      data: { user: null },
      error: { code: 'same_password' },
    });
    await expect(service.actualizarContrasena('nueva-clave')).rejects.toThrow(
      'distinta de la anterior',
    );

    // Se guarda tal como se escribió: al ingresar tampoco se recortan los espacios.
    await service.actualizarContrasena('nueva-clave ');

    expect(supabase.auth.updateUser).toHaveBeenLastCalledWith({ password: 'nueva-clave ' });
    expect(service.currentEmail()).toBe('rrhh@empresa.cl');
    expect(service.isPasswordRecovery()).toBe(true);
  });

  it('la contraseña temporal se reemplaza en el servidor y conserva el motivo del rechazo', async () => {
    const supabase = createSupabaseMock();
    const session = { user: { id: 'u1', app_metadata: { debe_cambiar_password: true } } };
    supabase.auth.getSession.mockResolvedValue({ data: { session }, error: null });
    supabase.functions.invoke.mockResolvedValueOnce({
      data: null,
      error: {
        context: new Response(JSON.stringify({ error: 'Debe ser distinta de la temporal' }), {
          status: 400,
        }),
      },
    });
    supabase.functions.invoke.mockResolvedValueOnce({ data: { ok: true }, error: null });
    TestBed.configureTestingModule({
      providers: [AuthService, { provide: SUPABASE_CLIENT, useValue: supabase }],
    });
    const service = TestBed.inject(AuthService);

    expect(await service.esperarSesionRecuperacion(500)).toBe(true);
    await expect(service.actualizarContrasena('temporal123')).rejects.toThrow(
      'Debe ser distinta de la temporal',
    );
    await service.actualizarContrasena('nueva-clave1');

    expect(supabase.functions.invoke).toHaveBeenLastCalledWith('admin-usuarios', {
      body: { accion: 'cambiar_password_inicial', password: 'nueva-clave1' },
    });
    expect(supabase.auth.updateUser).not.toHaveBeenCalled();
  });

  it('esperarSesionRecuperacion reconoce PASSWORD_RECOVERY', async () => {
    const supabase = createSupabaseMock();
    const session = { user: { id: 'u1', email: 'rrhh@empresa.cl' } };
    supabase.auth.getSession.mockResolvedValue({ data: { session }, error: null });

    const authListeners: Array<(event: string, session: unknown) => void> = [];
    supabase.auth.onAuthStateChange.mockImplementation((cb: (event: string, session: unknown) => void) => {
      authListeners.push(cb);
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });

    TestBed.configureTestingModule({
      providers: [AuthService, { provide: SUPABASE_CLIENT, useValue: supabase }],
    });

    const service = TestBed.inject(AuthService);
    const pending = service.esperarSesionRecuperacion(500);
    for (const listener of authListeners) {
      listener('PASSWORD_RECOVERY', session);
    }
    await expect(pending).resolves.toBe(true);
    expect(service.tieneSesionRecuperacion()).toBe(true);
  });
});
