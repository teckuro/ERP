import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService, ErrorIngreso, type MotivoRechazo } from '../core/auth/auth.service';
import { CambiarContrasenaComponent } from './cambiar-contrasena.component';

const cambiarContrasena = vi.fn();
const guardada = vi.fn();
const cerrar = vi.fn();
let espera = 0;
let restantes = 5;
let fixture: ComponentFixture<CambiarContrasenaComponent>;

const raiz = () => fixture.nativeElement as HTMLElement;
const campo = (id: string) => raiz().querySelector<HTMLInputElement>(`#cambiar-${id}`)!;
const boton = () => raiz().querySelector<HTMLButtonElement>('button[type="submit"]')!;

function escribir(id: string, valor: string): void {
  campo(id).value = valor;
  campo(id).dispatchEvent(new Event('input'));
  fixture.detectChanges();
}

async function enviar(actual: string, nueva: string, repetir = nueva): Promise<void> {
  escribir('actual', actual);
  escribir('nueva', nueva);
  escribir('repetir', repetir);
  raiz().querySelector('form')!.dispatchEvent(new Event('submit'));
  await Promise.resolve();
  await Promise.resolve();
  fixture.detectChanges();
}

const rechazar = (motivo: MotivoRechazo, texto = 'texto') =>
  cambiarContrasena.mockRejectedValue(new ErrorIngreso(texto, motivo));

beforeEach(() => {
  vi.clearAllMocks();
  espera = 0;
  restantes = 5;
  cambiarContrasena.mockReset().mockResolvedValue(true);
  TestBed.configureTestingModule({
    providers: [
      {
        provide: AuthService,
        useValue: {
          currentEmail: signal('camila@empresa.test'),
          cambiarContrasena,
          intentosRestantes: () => restantes,
          loginCooldownRemainingSec: () => espera,
        },
      },
    ],
  });
  fixture = TestBed.createComponent(CambiarContrasenaComponent);
  document.body.append(fixture.nativeElement);
  fixture.componentInstance.guardada.subscribe(guardada);
  fixture.componentInstance.cerrar.subscribe(cerrar);
  fixture.detectChanges();
});

afterEach(() => vi.useRealTimers());

describe('CambiarContrasenaComponent', () => {
  it('abre con el foco en la actual y marca los requisitos mientras se escribe', () => {
    expect(document.activeElement).toBe(campo('actual'));
    expect(raiz().textContent).toContain('Al guardarla se cierran sus otras sesiones.');
    const cumplidos = () => raiz().querySelectorAll('li.cumple').length;
    expect(cumplidos()).toBe(0);
    escribir('nueva', 'abcdefgh');
    expect(cumplidos()).toBe(1);
    escribir('nueva', 'abcdefg1');
    expect(cumplidos()).toBe(2);
  });

  it('guarda y confirma; si las otras sesiones siguen abiertas, lo dice', async () => {
    await enviar('Vieja123', 'Nueva123');
    expect(cambiarContrasena).toHaveBeenCalledWith('Vieja123', 'Nueva123');
    expect(guardada).toHaveBeenLastCalledWith('Contraseña guardada.');

    cambiarContrasena.mockResolvedValue(false);
    await enviar('Vieja123', 'Nueva123');
    expect(guardada).toHaveBeenLastCalledWith(expect.stringContaining('No se pudieron cerrar'));
  });

  it.each([
    ['', 'Nueva123', 'Nueva123', 'actual', 'Escriba su contraseña actual.'],
    ['Vieja123', 'corta', 'corta', 'nueva', 'Faltan requisitos.'],
    ['Vieja123', 'Nueva123', '', 'repetir', 'Repita la contraseña.'],
    ['Vieja123', 'Nueva123', 'Nueva124', 'repetir', 'No son iguales.'],
  ])('revisa antes de enviar (%s, %s, %s)', async (actual, nueva, repetir, id, texto) => {
    await enviar(actual, nueva, repetir);
    expect(cambiarContrasena).not.toHaveBeenCalled();
    expect(raiz().querySelector(`#cambiar-${id}-error`)?.textContent).toContain(texto);
    expect(document.activeElement).toBe(campo(id));
  });

  it('pone cada rechazo donde se corrige y conserva lo escrito', async () => {
    rechazar('no-coincide');
    restantes = 2;
    await enviar('mala', 'Nueva123');
    expect(raiz().querySelector('#cambiar-actual-error')?.textContent).toContain(
      'No coincide. Le quedan 2 intentos.',
    );
    expect(campo('nueva').value).toBe('Nueva123');

    rechazar('igual-anterior', 'Use una distinta de la anterior.');
    await enviar('Vieja123', 'Vieja123');
    expect(raiz().querySelector('#cambiar-nueva-error')?.textContent).toContain('Use una distinta');

    rechazar('sin-conexion', 'No pudimos conectarnos.');
    await enviar('Vieja123', 'Nueva123');
    expect(raiz().querySelector('.nota--error')?.textContent).toContain('No pudimos conectarnos');
    expect(guardada).not.toHaveBeenCalled();
  });

  it('no muestra el texto de un error inesperado', async () => {
    cambiarContrasena.mockRejectedValue(new Error('detalle interno'));
    await enviar('Vieja123', 'Nueva123');
    expect(raiz().textContent).not.toContain('detalle interno');
    expect(raiz().textContent).toContain('No fue posible guardar');
  });

  it('bloqueado cuenta hacia atrás y vuelve a dejar guardar', async () => {
    vi.useFakeTimers();
    rechazar('no-coincide');
    restantes = 0;
    espera = 45;
    await enviar('mala', 'Nueva123');
    expect(boton().disabled).toBe(true);
    expect(boton().textContent).toContain('Espere 0:45');
    espera = 0;
    vi.advanceTimersByTime(300);
    fixture.detectChanges();
    expect(boton().disabled).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('no se cierra mientras guarda', async () => {
    let terminar!: (valor: boolean) => void;
    cambiarContrasena.mockReturnValue(new Promise((resolver) => (terminar = resolver)));
    const equis = raiz().querySelector<HTMLButtonElement>('[aria-label="Cerrar"]')!;
    await enviar('Vieja123', 'Nueva123');
    equis.click();
    expect(cerrar).not.toHaveBeenCalled();
    terminar(true);
    await fixture.whenStable();
    equis.click();
    expect(cerrar).toHaveBeenCalledTimes(1);
  });
});
