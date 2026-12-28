import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../core/auth/auth.service';
import { provideErpPermisosStub } from '../core/auth/testing/erp-permisos.stub';
import { CambiosSinGuardarService } from '../core/cambios-sin-guardar/cambios-sin-guardar.service';
import { EmpresaActivaService } from '../core/services/empresa-activa.service';
import {
  avisoVencimientoDemo,
  esCuentaDemo,
  inicialesDe,
  nombreVisible,
  textoClaveNoCoincide,
} from './cuenta-usuario.rules';
import { MenuUsuarioComponent } from './menu-usuario.component';

const logout = vi.fn();
const limpiar = vi.fn();
let fixture: ComponentFixture<MenuUsuarioComponent>;

const raiz = () => fixture.nativeElement as HTMLElement;
const boton = () => raiz().querySelector<HTMLButtonElement>('.usuario')!;
const opciones = () => [...raiz().querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];

function tecla(key: string): KeyboardEvent {
  const evento = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  document.activeElement!.dispatchEvent(evento);
  fixture.detectChanges();
  return evento;
}

async function abrir(): Promise<void> {
  boton().click();
  fixture.detectChanges();
  await fixture.whenStable();
}

beforeEach(() => {
  vi.clearAllMocks();
  logout.mockResolvedValue(undefined);
  const user = { email: 'camila@empresa.test', user_metadata: { full_name: 'Camila Rojas' } };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideErpPermisosStub(),
      {
        provide: AuthService,
        useValue: { currentUser: signal(user), currentEmail: signal(user.email), logout },
      },
      { provide: EmpresaActivaService, useValue: { limpiar } },
    ],
  });
  vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  fixture = TestBed.createComponent(MenuUsuarioComponent);
  document.body.append(fixture.nativeElement);
  fixture.detectChanges();
});

describe('MenuUsuarioComponent', () => {
  it('muestra el correo y las dos opciones, con el foco en la primera', async () => {
    expect(boton().getAttribute('aria-expanded')).toBe('false');
    await abrir();
    expect(boton().getAttribute('aria-expanded')).toBe('true');
    expect(raiz().textContent).toContain('camila@empresa.test');
    expect(opciones().map((o) => o.textContent?.trim())).toEqual([
      'Cambiar contraseña',
      'Cerrar sesión',
    ]);
    expect(document.activeElement).toBe(opciones()[0]);
  });

  it('las flechas recorren las opciones; Escape cierra solo el menú y devuelve el foco', async () => {
    const afuera = vi.fn();
    document.addEventListener('keydown', afuera);
    await abrir();
    tecla('ArrowDown');
    expect(document.activeElement).toBe(opciones()[1]);
    tecla('ArrowDown');
    expect(document.activeElement).toBe(opciones()[0]);
    tecla('ArrowUp');
    expect(document.activeElement).toBe(opciones()[1]);

    afuera.mockClear();
    tecla('Escape');
    document.removeEventListener('keydown', afuera);
    expect(afuera).not.toHaveBeenCalled();
    expect(opciones()).toHaveLength(0);
    expect(document.activeElement).toBe(boton());
  });

  it('Tab y el clic afuera lo cierran', async () => {
    await abrir();
    expect(tecla('Tab').defaultPrevented).toBe(false);
    expect(opciones()).toHaveLength(0);

    await abrir();
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    fixture.detectChanges();
    expect(opciones()).toHaveLength(0);
  });

  it('cambiar contraseña avisa al armazón y deja el foco en el botón', async () => {
    const pedido = vi.fn();
    fixture.componentInstance.cambiarContrasena.subscribe(pedido);
    await abrir();
    opciones()[0].click();
    expect(pedido).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(boton());
  });

  it('cerrar sesión cierra, limpia la empresa y lleva a ingresar', async () => {
    await abrir();
    opciones()[1].click();
    await fixture.whenStable();
    expect(logout).toHaveBeenCalledTimes(1);
    expect(limpiar).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/login');
  });

  it('con algo escrito pregunta antes: seguir editando conserva la sesión', async () => {
    const cambios = TestBed.inject(CambiosSinGuardarService);
    TestBed.runInInjectionContext(() => cambios.registrar(() => true));
    await abrir();
    opciones()[1].click();
    await fixture.whenStable();
    expect(cambios.pregunta()).not.toBeNull();
    expect(logout).not.toHaveBeenCalled();
    cambios.seguirEditando();
    await fixture.whenStable();
    expect(logout).not.toHaveBeenCalled();

    opciones()[1].click();
    await fixture.whenStable();
    cambios.descartar();
    await vi.waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
  });

  it('si no se pudo cerrar la sesión lo dice', async () => {
    logout.mockRejectedValue(new Error('detalle'));
    await abrir();
    opciones()[1].click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(raiz().querySelector('[role="alert"]')?.textContent).toContain('No se pudo cerrar');
  });
});

describe('reglas de la cuenta', () => {
  it('cuenta los días que quedan', () => {
    const vence = '2026-12-31T12:00:00Z';
    expect(avisoVencimientoDemo(vence, new Date('2026-12-17T12:00:01Z'))).toContain(
      'Quedan 14 días',
    );
    expect(avisoVencimientoDemo(vence, new Date('2026-12-31T11:00:00Z'))).toContain('Queda 1 día');
    expect(avisoVencimientoDemo(vence, new Date(vence))).toBe('Su demo terminó.');
  });

  it('no avisa en una cuenta que no es demo', () => {
    expect(avisoVencimientoDemo(undefined, new Date())).toBeNull();
    expect(avisoVencimientoDemo('mañana', new Date())).toBeNull();
  });

  it('la demo es solo la cuenta de pruebas en el ambiente de pruebas', () => {
    expect(esCuentaDemo('demo@demo.cl', 'dev')).toBe(true);
    expect(esCuentaDemo('demo@demo.cl', null)).toBe(false);
    expect(esCuentaDemo('otra@demo.cl', 'dev')).toBe(false);
    expect(esCuentaDemo('ana@empresa.test', 'dev', { demo_vence: '2026-12-31' })).toBe(true);
  });

  it('nombre e iniciales, con y sin nombre completo', () => {
    const conNombre = { email: 'c@x.test', user_metadata: { full_name: ' Camila Rojas ' } };
    const soloCorreo = { email: 'camila@x.test', user_metadata: {} };
    expect([nombreVisible(conNombre), inicialesDe(conNombre)]).toEqual(['Camila Rojas', 'CR']);
    expect([nombreVisible(soloCorreo), inicialesDe(soloCorreo)]).toEqual(['camila', 'C']);
    expect([nombreVisible(null), inicialesDe(null)]).toEqual(['Usuario', 'U']);
  });

  it('avisa los intentos solo cuando quedan pocos', () => {
    expect([4, 2, 1].map(textoClaveNoCoincide)).toEqual([
      'No coincide.',
      'No coincide. Le quedan 2 intentos.',
      'No coincide. Le queda 1 intento.',
    ]);
  });
});
