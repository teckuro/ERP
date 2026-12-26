import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CambiosMesService } from '../../../../core/services/cambios-mes.service';
import type { AvanceMes, EtapaMes, IdEtapaMes } from '../../models/avance-mes.model';
import { AvanceMesService } from '../../services/avance-mes.service';
import { FranjaMesComponent } from './franja-mes.component';

const etapa = (id: IdEtapaMes, nombre: string, datos: Partial<EtapaMes> = {}): EtapaMes => ({
  id,
  nombre,
  estado: 'lista',
  nota: 'Listos',
  titulo: nombre,
  detalle: `Detalle ${nombre}`,
  accion: 'Ver',
  pantalla: `/${id}`,
  ruta: '/otra',
  ...datos,
});

const pagos = etapa('pagos', 'Pagos', { estado: 'pendiente', nota: 'Falta 1 de 3' });
const AVANCE: AvanceMes = {
  etapas: [
    etapa('parametros', 'Parámetros'),
    pagos,
    etapa('declaraciones', 'Declaraciones', {
      estado: 'sin-datos',
      nota: 'Sin acceso',
      sinAcceso: true,
    }),
  ],
  listas: 1,
  siguiente: pagos,
};

describe('FranjaMesComponent', () => {
  const avance = signal<AvanceMes | null>(null);
  const asegurar = vi.fn(() => Promise.resolve());

  beforeEach(() => {
    asegurar.mockClear();
    avance.set(AVANCE);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AvanceMesService, useValue: { avance, clave: signal('a|2026-05'), asegurar } },
      ],
    });
  });

  function crear(actual: IdEtapaMes | 'resumen' = 'pagos') {
    const fixture = TestBed.createComponent(FranjaMesComponent);
    fixture.componentRef.setInput('etapa', actual);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('cada etapa dice cómo va y abre su pantalla; la actual queda marcada', () => {
    const { el } = crear();
    const enlaces = [...el.querySelectorAll('a')];
    expect(enlaces.map((a) => a.getAttribute('href'))).toEqual(['/parametros', '/pagos']);
    expect(enlaces[1].textContent).toContain('Falta 1 de 3');
    expect(enlaces.map((a) => a.getAttribute('aria-current'))).toEqual([null, 'step']);
  });

  it('un módulo que el perfil no ve se nombra sin enlace', () => {
    const { el } = crear();
    expect(el.querySelector('li:last-child a')).toBeNull();
    expect(el.querySelector('li:last-child')?.textContent).toContain('Sin acceso');
  });

  it('mientras consulta nombra las seis etapas sin decir cómo van', () => {
    avance.set(null);
    const { el } = crear();
    expect(el.querySelectorAll('li')).toHaveLength(6);
    expect(el.querySelector('li a')).toBeNull();
    expect(el.querySelector('ol')?.getAttribute('aria-busy')).toBe('true');
  });

  it('en celular la línea dice la etapa actual y despliega las demás', () => {
    const { fixture, el } = crear();
    const linea = el.querySelector('button')!;
    expect(linea.textContent).toContain('Pagos: falta 1 de 3');
    expect(linea.textContent).toContain('1 de 3 listas');
    linea.click();
    fixture.detectChanges();
    expect(linea.getAttribute('aria-expanded')).toBe('true');

    fixture.componentRef.setInput('etapa', 'parametros');
    fixture.detectChanges();
    expect(linea.getAttribute('aria-expanded')).toBe('false');
  });

  it('en Resumen ninguna es la actual y la línea dice qué sigue', () => {
    const { el } = crear('resumen');
    expect(el.querySelector('[aria-current]')).toBeNull();
    expect(el.querySelector('button')?.textContent).toContain('Sigue Pagos');
  });

  it('vuelve a consultar cuando una pantalla avisa que guardó', () => {
    const { fixture } = crear();
    expect(asegurar).toHaveBeenCalledTimes(1);
    TestBed.inject(CambiosMesService).avisar();
    fixture.detectChanges();
    expect(asegurar).toHaveBeenCalledTimes(2);
  });
});
