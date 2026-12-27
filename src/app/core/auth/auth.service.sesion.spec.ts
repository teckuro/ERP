import { AuthRetryableFetchError } from '@supabase/supabase-js';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SUPABASE_CLIENT } from '../services/supabase.service';
import { authChildGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { limpiarAlCambiarUsuario } from './limpiar-al-cambiar-usuario';
import { anotarCierre } from './sesion-almacen';

@Component({ standalone: true, template: '' })
class PaginaVacia {}

const sesionDe = (id: string) => ({ user: { id, email: `${id}@empresa.test` } });
const SESION = sesionDe('u1');
const RECHAZO = { data: { session: null }, error: { message: 'invalid login' } };
const SIN_RED = { data: { session: null }, error: new AuthRetryableFetchError('x', 0) };

let emitir: (evento: string, sesion: unknown) => void;
let guardada: unknown;
const limpiar = vi.fn();
const auth = {
  getSession: vi.fn(async () => ({ data: { session: guardada }, error: null })),
  signInWithPassword: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
  onAuthStateChange: vi.fn((aviso: typeof emitir) => {
    emitir = aviso;
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  }),
};

function crear(): AuthService {
  TestBed.configureTestingModule({
    providers: [
      { provide: SUPABASE_CLIENT, useValue: { auth, functions: { invoke: vi.fn() } } },
      provideRouter([
        { path: 'login', component: PaginaVacia },
        {
          path: '',
          canActivateChild: [authChildGuard],
          children: [{ path: 'pagos', component: PaginaVacia }],
        },
      ]),
    ],
  });
  return TestBed.inject(AuthService);
}

/** Aplicación abierta por `u1`, con un servicio que borra datos al cambiar de usuario. */
async function conSesion(): Promise<AuthService> {
  guardada = SESION;
  const service = crear();
  await vi.waitFor(() => expect(service.isReady()).toBe(true));
  TestBed.runInInjectionContext(() => limpiarAlCambiarUsuario(limpiar));
  TestBed.tick();
  return service;
}

function vencer(): void {
  guardada = null;
  emitir('SIGNED_OUT', null);
  TestBed.tick();
}

beforeEach(() => {
  vi.clearAllMocks();
  guardada = null;
  localStorage.clear();
  sessionStorage.clear();
  history.replaceState(null, '', '/empleados');
  auth.signOut.mockResolvedValue({ error: null });
  auth.updateUser.mockResolvedValue({ data: { user: SESION.user }, error: null });
  auth.signInWithPassword.mockImplementation(async () => {
    guardada = SESION;
    emitir('SIGNED_IN', SESION);
    return { data: { session: SESION }, error: null };
  });
});

afterEach(() => {
  vi.useRealTimers();
  history.replaceState(null, '', '/');
  localStorage.clear();
  sessionStorage.clear();
});

describe('AuthService: sesión vencida', () => {
  it('al vencer conserva al usuario y no borra nada; al reingresar tampoco', async () => {
    const service = await conSesion();
    vencer();
    expect(service.sesionVencida()).toBe(true);
    expect(service.currentEmail()).toBe('u1@empresa.test');

    await service.reingresar('Secreta1');
    TestBed.tick();
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'u1@empresa.test',
      password: 'Secreta1',
    });
    expect(service.sesionVencida()).toBe(false);
    expect(limpiar).not.toHaveBeenCalled();
  });

  it('cerrar sesión sí borra, y no se confunde con una sesión vencida', async () => {
    const service = await conSesion();
    auth.signOut.mockImplementation(async () => {
      emitir('SIGNED_OUT', null);
      return { error: null };
    });
    await service.logout();
    TestBed.tick();
    expect(service.sesionVencida()).toBe(false);
    expect(service.cierreEnOtraPestana()).toBe(false);
    expect(service.currentUser()).toBeNull();
    expect(limpiar).toHaveBeenCalledTimes(1);
  });

  it('cerrar sin conexión cierra al menos en este equipo', async () => {
    const service = await conSesion();
    auth.signOut.mockResolvedValueOnce({ error: new AuthRetryableFetchError('x', 0) });
    await service.logout();
    expect(auth.signOut).toHaveBeenLastCalledWith({ scope: 'local' });
    expect(service.currentUser()).toBeNull();
  });

  it('el cierre a propósito en otra pestaña vacía y pide salir, también si ya había vencido', async () => {
    const service = await conSesion();
    vencer();
    expect(service.sesionVencida()).toBe(true);

    anotarCierre();
    vencer();
    expect(service.currentUser()).toBeNull();
    expect(service.sesionVencida()).toBe(false);
    expect(service.cierreEnOtraPestana()).toBe(true);
    expect(limpiar).toHaveBeenCalledTimes(1);
  });

  it('un aviso de cierre que llega tarde igual saca de la pantalla', async () => {
    const service = await conSesion();
    anotarCierre();
    vi.useFakeTimers({ now: Date.now() + 10 * 60_000 });
    vencer();
    expect(service.sesionVencida()).toBe(false);
    expect(service.cierreEnOtraPestana()).toBe(true);
  });

  it('con la sesión abierta, si otra persona entra en otra pestaña borra y pide salir', async () => {
    const service = await conSesion();
    emitir('PASSWORD_RECOVERY', sesionDe('u2'));
    TestBed.tick();
    expect(service.cierreEnOtraPestana()).toBe(true);
    expect(limpiar).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['reingresar', (s: AuthService) => s.reingresar('Secreta1')],
    ['cambiar la contraseña', (s: AuthService) => s.cambiarContrasena('Secreta1', 'Nueva2027')],
  ])('%s y cerrar a la vez: la respuesta tardía no revive la sesión', async (_caso, accion) => {
    const service = await conSesion();
    auth.signOut.mockImplementation(async () => {
      guardada = null;
      emitir('SIGNED_OUT', null);
      return { error: null };
    });
    let responder = (): void => undefined;
    auth.signInWithPassword.mockImplementation(async () => {
      await new Promise<void>((listo) => (responder = listo));
      guardada = SESION;
      emitir('SIGNED_IN', SESION);
      return { data: { session: SESION }, error: null };
    });

    const enVuelo = accion(service);
    await service.logout();
    responder();
    await expect(enVuelo).rejects.toThrow('La sesión se cerró.');
    expect(guardada).toBeNull();
    expect(service.currentUser()).toBeNull();
    expect(service.sesionVencida()).toBe(false);
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it('cerrar mientras se guarda la contraseña nueva tampoco revive la sesión', async () => {
    const service = await conSesion();
    let responder = (): void => undefined;
    auth.updateUser.mockImplementation(async () => {
      await new Promise<void>((listo) => (responder = listo));
      emitir('USER_UPDATED', SESION);
      return { data: { user: SESION.user }, error: null };
    });
    const enVuelo = service.cambiarContrasena('Secreta1', 'Nueva2027');
    await vi.waitFor(() => expect(auth.updateUser).toHaveBeenCalled());
    await service.logout();
    responder();
    await expect(enVuelo).rejects.toThrow('La sesión se cerró.');
    expect(auth.signOut).toHaveBeenLastCalledWith({ scope: 'local' });
    expect(service.currentUser()).toBeNull();
  });

  it('la marca de cierre no lleva datos personales y caduca', async () => {
    const service = await conSesion();
    await service.logout();
    expect(localStorage.length).toBe(1);
    expect(localStorage.getItem(localStorage.key(0)!)).toMatch(/^\d+$/);

    localStorage.setItem('angular-erp-cierre', String(Date.now() - 10 * 60_000));
    emitir('SIGNED_IN', SESION);
    vencer();
    expect(service.sesionVencida()).toBe(true);
  });

  it('crear la contraseña en otra pestaña no vacía esta ni la deja sin salida', async () => {
    const service = await conSesion();
    vencer();

    // Lo que llega de la otra pestaña: abre el enlace, guarda y cierra su sesión.
    emitir('PASSWORD_RECOVERY', SESION);
    emitir('USER_UPDATED', SESION);
    emitir('SIGNED_OUT', null);
    TestBed.tick();
    expect(service.sesionVencida()).toBe(true);
    expect(service.isPasswordRecovery()).toBe(false);
    expect(service.currentEmail()).toBe('u1@empresa.test');

    await service.reingresar('Nueva2027');
    TestBed.tick();
    expect(service.sesionVencida()).toBe(false);
    expect(limpiar).not.toHaveBeenCalled();
  });

  it('volver mientras la otra pestaña aún crea la contraseña abre la sesión y luego la vence', async () => {
    const service = await conSesion();
    vencer();
    emitir('PASSWORD_RECOVERY', SESION);
    emitir('SIGNED_IN', SESION);
    expect(service.sesionVencida()).toBe(false);
    vencer();
    expect(service.sesionVencida()).toBe(true);
    expect(limpiar).not.toHaveBeenCalled();
  });

  it('con la sesión abierta, el enlace en otra pestaña no marca recuperación aquí', async () => {
    const service = await conSesion();
    emitir('PASSWORD_RECOVERY', SESION);
    expect(service.isPasswordRecovery()).toBe(false);
    vencer();
    expect(service.sesionVencida()).toBe(true);
  });

  it('la pestaña del enlace cierra sin anotar un cierre a propósito', async () => {
    history.replaceState(null, '', '/actualizar-contrasena');
    const service = await conSesion();
    emitir('PASSWORD_RECOVERY', SESION);
    await service.logout();
    expect(localStorage.getItem('angular-erp-cierre')).toBeNull();
  });

  it('ingresar en otra pestaña retoma esta; si entra otra persona, borra y pide salir', async () => {
    const service = await conSesion();
    vencer();
    emitir('SIGNED_IN', SESION);
    TestBed.tick();
    expect(service.sesionVencida()).toBe(false);
    expect(limpiar).not.toHaveBeenCalled();

    vencer();
    emitir('SIGNED_IN', sesionDe('u2'));
    TestBed.tick();
    expect(service.currentEmail()).toBe('u2@empresa.test');
    expect(service.cierreEnOtraPestana()).toBe(true);
    expect(limpiar).toHaveBeenCalledTimes(1);
  });

  it.each(['/login', '/recuperar-contrasena', '/actualizar-contrasena'])(
    'en %s vacía sin mostrar la ventana',
    async (ruta) => {
      const service = await conSesion();
      history.replaceState(null, '', ruta);
      vencer();
      expect(service.sesionVencida()).toBe(false);
      expect(service.currentUser()).toBeNull();
    },
  );

  it('sin usuario previo (recarga) no hay ventana', async () => {
    const service = crear();
    await vi.waitFor(() => expect(service.isReady()).toBe(true));
    vencer();
    expect(service.sesionVencida()).toBe(false);
  });

  it('navegar con la sesión vencida lleva a ingresar con el destino, y ahí se borra', async () => {
    const service = await conSesion();
    vencer();
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/pagos');
    TestBed.tick();
    expect(router.url).toBe('/login?returnUrl=%2Fpagos');
    expect(service.currentUser()).toBeNull();
    expect(limpiar).toHaveBeenCalledTimes(1);
  });

  it('reingresar cuenta los fallos y respeta el bloqueo hasta que pasa el tiempo', async () => {
    const service = await conSesion();
    vencer();
    vi.useFakeTimers();
    auth.signInWithPassword.mockResolvedValue(RECHAZO);
    expect(service.intentosRestantes()).toBe(5);
    await expect(service.reingresar('mala')).rejects.toMatchObject({ motivo: 'no-coincide' });
    expect(service.intentosRestantes()).toBe(4);
    for (let i = 0; i < 4; i++) await expect(service.reingresar('mala')).rejects.toThrow();
    expect(service.intentosRestantes()).toBe(0);
    await expect(service.reingresar('mala')).rejects.toMatchObject({ motivo: 'bloqueo' });
    expect(auth.signInWithPassword).toHaveBeenCalledTimes(5);
    expect(service.sesionVencida()).toBe(true);

    vi.advanceTimersByTime(45_001);
    expect(service.intentosRestantes()).toBe(5);
    expect(service.loginCooldownRemainingSec()).toBe(0);
  });
});

describe('AuthService: cambiar contraseña', () => {
  it('comprueba la actual, guarda la nueva y cierra las otras sesiones sin borrar datos', async () => {
    const service = await conSesion();
    await expect(service.cambiarContrasena('Vieja123', 'Nueva123')).resolves.toBe(true);
    TestBed.tick();
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'u1@empresa.test',
      password: 'Vieja123',
    });
    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'Nueva123' });
    expect(auth.signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'others' });
    expect(limpiar).not.toHaveBeenCalled();
  });

  it('si solo falla cerrar las otras sesiones, la contraseña quedó guardada', async () => {
    const service = await conSesion();
    auth.signOut.mockResolvedValueOnce({ error: { message: 'x' } });
    await expect(service.cambiarContrasena('a', 'b')).resolves.toBe(false);
    auth.signOut.mockRejectedValueOnce(new Error('x'));
    await expect(service.cambiarContrasena('a', 'b')).resolves.toBe(false);
  });

  it('si la actual no coincide no guarda, cuenta el intento y termina bloqueando', async () => {
    const service = await conSesion();
    auth.signInWithPassword.mockResolvedValue(RECHAZO);
    for (let i = 0; i < 5; i++) {
      await expect(service.cambiarContrasena('mala', 'Nueva123')).rejects.toMatchObject({
        motivo: 'no-coincide',
      });
    }
    await expect(service.cambiarContrasena('mala', 'Nueva123')).rejects.toMatchObject({
      motivo: 'bloqueo',
    });
    expect(auth.updateUser).not.toHaveBeenCalled();
    expect(service.isAuthenticated()).toBe(true);
  });

  it.each([
    [{ code: 'same_password' }, 'igual-anterior'],
    [{ code: 'weak_password' }, 'debil'],
    [new AuthRetryableFetchError('x', 0), 'sin-conexion'],
    [{ message: 'detalle interno' }, 'otro'],
  ])('traduce el rechazo de la nueva: %s', async (error, motivo) => {
    const service = await conSesion();
    auth.updateUser.mockResolvedValue({ data: { user: null }, error });
    await expect(service.cambiarContrasena('a', 'b')).rejects.toMatchObject({ motivo });
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it('sin conexión al comprobar la actual no gasta un intento', async () => {
    const service = await conSesion();
    auth.signInWithPassword.mockResolvedValue(SIN_RED);
    await expect(service.cambiarContrasena('a', 'b')).rejects.toMatchObject({
      motivo: 'sin-conexion',
    });
    expect(service.intentosRestantes()).toBe(5);
  });
});

describe('AuthService: esperar el enlace del correo', () => {
  it('sin sesión contesta tras una gracia corta', async () => {
    vi.useFakeTimers();
    const service = crear();
    const listo = vi.fn();
    void service.esperarSesionRecuperacion().then(listo);
    await vi.advanceTimersByTimeAsync(900);
    expect(listo).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(300);
    expect(listo).toHaveBeenCalledWith(false);
  });

  it('el evento del enlace que llega dentro de la gracia vale', async () => {
    vi.useFakeTimers();
    history.replaceState(null, '', '/actualizar-contrasena');
    const service = crear();
    const espera = service.esperarSesionRecuperacion();
    await vi.advanceTimersByTimeAsync(600);
    emitir('PASSWORD_RECOVERY', SESION);
    await vi.advanceTimersByTimeAsync(100);
    await expect(espera).resolves.toBe(true);
  });

  it('si Auth aún no responde, sigue esperando más allá de la gracia', async () => {
    vi.useFakeTimers();
    auth.getSession.mockReturnValueOnce(new Promise(() => undefined));
    const service = crear();
    const espera = service.esperarSesionRecuperacion();
    await vi.advanceTimersByTimeAsync(4000);
    emitir('PASSWORD_RECOVERY', SESION);
    await vi.advanceTimersByTimeAsync(100);
    await expect(espera).resolves.toBe(true);
  });
});

describe('AuthService: servidor saturado o con fallas', () => {
  it.each([429, 500])('un %s no cuenta como contraseña equivocada', async (status) => {
    const service = crear();
    auth.signInWithPassword.mockResolvedValue({
      data: { session: null },
      error: { message: 'x', status },
    });

    for (let i = 0; i < 6; i++) {
      await expect(service.login('u1@empresa.test', 'Secreta1')).rejects.toMatchObject({
        motivo: 'otro',
      });
    }
    expect(service.intentosRestantes()).toBe(5);
    expect(service.loginCooldownRemainingSec()).toBe(0);
  });

  it('una contraseña equivocada (400) sí cuenta', async () => {
    const service = crear();
    auth.signInWithPassword.mockResolvedValue({
      data: { session: null },
      error: { message: 'x', status: 400 },
    });
    await expect(service.login('u1@empresa.test', 'x')).rejects.toMatchObject({
      motivo: 'no-coincide',
    });
    expect(service.intentosRestantes()).toBe(4);
  });
});
