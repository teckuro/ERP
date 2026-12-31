import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AvisoInfoComponent } from './aviso-info.component';

describe('AvisoInfoComponent', () => {
  let fixture: ComponentFixture<AvisoInfoComponent>;
  const host = () => fixture.nativeElement as HTMLElement;
  const boton = () => host().querySelector('button');
  const globo = () => host().querySelector<HTMLElement>('[popover]')!;
  const cambiar = (newState: string) =>
    globo().dispatchEvent(Object.assign(new Event('toggle'), { newState }));
  const escape = () => {
    const evento = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    document.body.dispatchEvent(evento);
    return evento.defaultPrevented;
  };

  async function poner(avisos: string[]) {
    fixture.componentRef.setInput('avisos', avisos);
    await fixture.whenStable();
  }

  beforeEach(() => {
    fixture = TestBed.createComponent(AvisoInfoComponent);
  });

  it('sin avisos no muestra nada', async () => {
    await poner([]);
    expect(boton()).toBeNull();
  });

  it('con uno, el botón abre el globo que lo explica', async () => {
    await poner(['El sueldo baja.']);
    expect(boton()?.getAttribute('popovertarget')).toBe(globo().id);
    expect(boton()?.getAttribute('aria-label')).toBe('Ver qué revisar');
    expect(boton()?.textContent?.trim()).toBe('');
    expect(globo().textContent).toContain('El sueldo baja.');
  });

  it('con varios, dice cuántos son y los lista', async () => {
    await poner(['Uno', 'Dos']);
    expect(boton()?.getAttribute('aria-label')).toBe('Ver qué revisar (2)');
    expect(boton()?.textContent?.trim()).toBe('2');
    expect([...globo().querySelectorAll('li')].map((li) => li.textContent)).toEqual(['Uno', 'Dos']);
  });

  it('abierto, Escape cierra solo el globo; cerrado, no toca la tecla', async () => {
    await poner(['Uno']);
    const ocultar = vi.fn();
    globo().hidePopover = ocultar;
    expect(escape()).toBe(false);

    cambiar('open');
    const panel = vi.fn();
    document.addEventListener('keydown', panel);
    expect(escape()).toBe(true);
    expect(ocultar).toHaveBeenCalledOnce();
    expect(panel).not.toHaveBeenCalled();
    document.removeEventListener('keydown', panel);

    cambiar('closed');
    expect(escape()).toBe(false);
  });

  it('se cierra al desplazar la página, no al desplazar su propio texto', async () => {
    await poner(['Uno']);
    const ocultar = vi.fn();
    globo().hidePopover = ocultar;
    cambiar('open');
    globo().dispatchEvent(new Event('scroll'));
    expect(ocultar).not.toHaveBeenCalled();
    document.dispatchEvent(new Event('scroll'));
    expect(ocultar).toHaveBeenCalledOnce();
  });
});
