import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService, ErrorIngreso } from '../core/auth/auth.service';
import { EmpresaActivaService } from '../core/services/empresa-activa.service';
import { PanelLateralComponent } from '../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { SesionVencidaComponent } from './sesion-vencida.component';

@Component({
  standalone: true,
  imports: [SesionVencidaComponent, PanelLateralComponent],
  template: `
    <app-sesion-vencida (aviso)="aviso.set($event)" />
    <textarea id="motivo"></textarea><input id="monto" />
    @if (panel()) {
      <app-panel-lateral titulo="Bono" (cerrar)="panel.set(false)"
        ><input id="en-panel"
      /></app-panel-lateral>
    }
  `,
})
class Anfitrion {
  readonly aviso = signal('');
  readonly panel = signal(false);
}

const vencida = signal(false);
const cierreAjeno = signal(false);
const usuario = signal<object | null>({ id: 'u1' });
const auth = {
  sesionVencida: vencida,
  cierreEnOtraPestana: cierreAjeno,
  atenderCierreEnOtraPestana: () => cierreAjeno.set(false),
  currentUser: usuario,
  currentEmail: signal('camila@empresa.test'),
  reingresar: vi.fn(),
  solicitarRecuperacionContrasena: vi.fn(),
  logout: vi.fn(),
  intentosRestantes: vi.fn(),
  loginCooldownRemainingSec: vi.fn(),
};
const limpiar = vi.fn();
let fixture: ComponentFixture<Anfitrion>;
let navegar: ReturnType<typeof vi.spyOn>;

const raiz = () => fixture.nativeElement as HTMLElement;
const ventana = () => raiz().querySelector('dialog');
const clave = () => raiz().querySelector<HTMLInputElement>('#sesion-clave')!;
const botonDe = (texto: string) =>
  [...raiz().querySelectorAll('button')].find((b) => b.textContent?.trim() === texto)!;

async function asentar(): Promise<void> {
  fixture.detectChanges();
  for (let i = 0; i < 5; i++) await Promise.resolve();
  fixture.detectChanges();
}

async function vencerEn(id: string): Promise<void> {
  raiz().querySelector<HTMLElement>(id)!.focus();
  vencida.set(true);
  await asentar();
}

async function ingresar(valor: string): Promise<void> {
  clave().value = valor;
  clave().dispatchEvent(new Event('input'));
  raiz()
    .querySelector('dialog form')!
    .dispatchEvent(new Event('submit', { cancelable: true }));
  await asentar();
}

function escape(): void {
  document.activeElement!.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vencida.set(false);
  cierreAjeno.set(false);
  usuario.set({ id: 'u1' });
  auth.reingresar.mockReset().mockImplementation(async () => vencida.set(false));
  auth.solicitarRecuperacionContrasena.mockReset().mockResolvedValue(undefined);
  auth.logout.mockReset().mockImplementation(async () => {
    usuario.set(null);
    vencida.set(false);
  });
  auth.intentosRestantes.mockReturnValue(5);
  auth.loginCooldownRemainingSec.mockReturnValue(0);
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: auth },
      { provide: EmpresaActivaService, useValue: { limpiar } },
    ],
  });
  navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  fixture = TestBed.createComponent(Anfitrion);
  document.body.append(fixture.nativeElement);
  fixture.detectChanges();
});

afterEach(() => {
  vi.useRealTimers();
  fixture.destroy();
});

describe('SesionVencidaComponent', () => {
  it('al vencer pide la contraseña y al ingresar devuelve el foco y avisa', async () => {
    expect(ventana()).toBeNull();
    await vencerEn('#motivo');
    expect(ventana()?.textContent).toContain('Su sesión venció');
    expect(ventana()?.textContent).toContain('camila@empresa.test');
    expect(document.activeElement).toBe(clave());

    await ingresar('Secreta1');
    expect(auth.reingresar).toHaveBeenCalledWith('Secreta1');
    expect(ventana()).toBeNull();
    expect(document.activeElement?.id).toBe('motivo');
    expect(fixture.componentInstance.aviso()).toBe(
      'Sesión abierta. Si estaba guardando, guarde de nuevo.',
    );
  });

  it('al cerrarla queda la franja y el foco vuelve a donde se siguió escribiendo', async () => {
    await vencerEn('#motivo');
    raiz().querySelector<HTMLButtonElement>('.x')!.click();
    await asentar();
    expect(ventana()).toBeNull();
    expect(raiz().querySelector('.franja')?.textContent).toContain('Lo escrito sigue aquí.');
    expect(document.activeElement).toBe(botonDe('Ingresar'));

    raiz().querySelector<HTMLElement>('#monto')!.focus();
    botonDe('Ingresar').focus();
    botonDe('Ingresar').click();
    await asentar();
    expect(document.activeElement).toBe(clave());
    await ingresar('Secreta1');
    expect(raiz().querySelector('.franja')).toBeNull();
    expect(document.activeElement?.id).toBe('monto');
  });

  it('Escape cierra solo la ventana, no el panel de abajo; Tab no se escapa a él', async () => {
    fixture.componentInstance.panel.set(true);
    fixture.detectChanges();
    await vencerEn('#en-panel');

    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    clave().dispatchEvent(tab);
    expect(tab.defaultPrevented).toBe(false);

    escape();
    await asentar();
    expect(ventana()).toBeNull();
    expect(fixture.componentInstance.panel()).toBe(true);
    expect(raiz().querySelector('.franja--encima')).not.toBeNull();

    escape();
    expect(fixture.componentInstance.panel()).toBe(false);
  });

  it('dice qué pasó cuando no coincide, cuando falta y sin conexión', async () => {
    await vencerEn('#motivo');
    await ingresar('');
    expect(ventana()?.textContent).toContain('Escriba su contraseña.');
    expect(auth.reingresar).not.toHaveBeenCalled();

    auth.reingresar.mockRejectedValue(new ErrorIngreso('x', 'no-coincide'));
    auth.intentosRestantes.mockReturnValue(1);
    await ingresar('mala');
    expect(ventana()?.textContent).toContain('No coincide. Le queda 1 intento.');

    auth.reingresar.mockRejectedValue(new ErrorIngreso('x', 'sin-conexion'));
    await ingresar('Secreta1');
    expect(ventana()?.textContent).toContain('Sin conexión.');
    expect(clave().value).toBe('Secreta1');
  });

  it('bloqueada cuenta hacia atrás, no envía y suelta el temporizador', async () => {
    vi.useFakeTimers();
    await vencerEn('#motivo');
    auth.reingresar.mockRejectedValue(new ErrorIngreso('x', 'no-coincide'));
    auth.intentosRestantes.mockReturnValue(0);
    auth.loginCooldownRemainingSec.mockReturnValue(45);
    await ingresar('mala');
    expect(ventana()?.textContent).toContain('Cinco intentos fallidos.');
    expect(ventana()?.textContent).toContain('Espere 0:45');
    await ingresar('otra');
    expect(auth.reingresar).toHaveBeenCalledTimes(1);

    auth.loginCooldownRemainingSec.mockReturnValue(0);
    vi.advanceTimersByTime(300);
    await asentar();
    expect(botonDe('Ingresar')).toBeTruthy();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('manda el enlace sin cerrar la ventana y muestra el rechazo si falla', async () => {
    await vencerEn('#motivo');
    botonDe('Olvidé mi contraseña').click();
    await asentar();
    expect(auth.solicitarRecuperacionContrasena).toHaveBeenCalledWith('camila@empresa.test');
    expect(ventana()?.textContent).toContain(
      'Enlace enviado. Cree su contraseña en otra pestaña y vuelva aquí.',
    );

    auth.solicitarRecuperacionContrasena.mockRejectedValue(new Error('Espere unos minutos.'));
    botonDe('Olvidé mi contraseña').click();
    await asentar();
    expect(ventana()?.textContent).toContain('Espere unos minutos.');
  });

  it('cerrar sesión sin guardar limpia la empresa y va a ingresar, sin avisar sesión abierta', async () => {
    await vencerEn('#motivo');
    botonDe('Cerrar sesión sin guardar').click();
    await asentar();
    expect(auth.logout).toHaveBeenCalledTimes(1);
    expect(limpiar).toHaveBeenCalledTimes(1);
    expect(navegar).toHaveBeenCalledWith('/login');
    expect(fixture.componentInstance.aviso()).toBe('');
  });

  it('mientras ingresa no se puede cerrar la sesión', async () => {
    auth.reingresar.mockReturnValue(new Promise(() => undefined));
    await vencerEn('#motivo');
    await ingresar('Secreta1');
    botonDe('Cerrar sesión sin guardar').click();
    await asentar();
    expect(auth.logout).not.toHaveBeenCalled();
  });

  it('si la sesión se cerró en otra pestaña lleva a ingresar', async () => {
    usuario.set(null);
    cierreAjeno.set(true);
    await asentar();
    expect(navegar).toHaveBeenCalledExactlyOnceWith('/login');
    expect(cierreAjeno()).toBe(false);
  });
});
