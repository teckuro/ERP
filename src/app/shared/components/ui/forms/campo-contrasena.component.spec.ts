import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { beforeEach, describe, expect, it } from 'vitest';

import { CampoContrasenaComponent } from './campo-contrasena.component';

let fixture: ComponentFixture<CampoContrasenaComponent>;
const raiz = () => fixture.nativeElement as HTMLElement;
const entrada = () => raiz().querySelector('input')!;

function pulsar(bloqMayus: boolean): void {
  entrada().dispatchEvent(new KeyboardEvent('keyup', { key: 'a', modifierCapsLock: bloqMayus }));
  fixture.detectChanges();
}

describe('CampoContrasenaComponent', () => {
  beforeEach(() => {
    fixture = TestBed.createComponent(CampoContrasenaComponent);
    fixture.componentRef.setInput('idCampo', 'clave');
    fixture.componentRef.setInput('control', new FormControl('Secreta1', { nonNullable: true }));
    fixture.detectChanges();
  });

  it('muestra y oculta la contraseña sin perder lo escrito', () => {
    const boton = raiz().querySelector('button')!;
    expect(entrada().type).toBe('password');

    boton.click();
    fixture.detectChanges();
    expect(entrada().type).toBe('text');
    expect(entrada().value).toBe('Secreta1');
    expect(boton.getAttribute('aria-label')).toBe('Ocultar contraseña');

    boton.click();
    fixture.detectChanges();
    expect(entrada().type).toBe('password');
  });

  it('avisa Bloq Mayús mientras se escribe y lo retira al apagarlo', () => {
    pulsar(true);
    expect(raiz().textContent).toContain('Bloq Mayús está activado.');
    expect(entrada().getAttribute('aria-describedby')).toBe('clave-mayus');

    pulsar(false);
    expect(raiz().textContent).not.toContain('Bloq Mayús');
  });

  it('no falla con el evento de teclado incompleto del autocompletado', () => {
    expect(() => entrada().dispatchEvent(new Event('keydown'))).not.toThrow();
  });

  it('asocia el error y la ayuda al campo', () => {
    fixture.componentRef.setInput('ayuda', 'requisitos');
    fixture.componentRef.setInput('error', 'Escriba su contraseña.');
    fixture.detectChanges();
    expect(entrada().getAttribute('aria-invalid')).toBe('true');
    expect(entrada().getAttribute('aria-describedby')).toBe('requisitos clave-error');
  });
});
