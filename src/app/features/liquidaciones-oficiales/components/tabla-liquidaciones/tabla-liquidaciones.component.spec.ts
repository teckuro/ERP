import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { crearFilas } from '../../testing/liquidaciones.fixtures';
import { TablaLiquidacionesComponent } from './tabla-liquidaciones.component';

const FILAS = crearFilas(
  { idLiquidacionTrabajador: 1, nombreTrabajador: 'Ana' },
  { idLiquidacionTrabajador: 2, nombreTrabajador: 'Beto', estadoRevision: 'autorizada' },
  {
    idLiquidacionTrabajador: 3,
    nombreTrabajador: 'Carla',
    estadoRevision: 'pago_registrado',
    fechaPago: '2026-11-30',
  },
);

describe('TablaLiquidacionesComponent', () => {
  beforeEach(() => localStorage.clear());

  function crear(puedeEscribir = true) {
    const fixture = TestBed.createComponent(TablaLiquidacionesComponent);
    fixture.componentRef.setInput('filas', FILAS);
    fixture.componentRef.setInput('vista', 'todas');
    fixture.componentRef.setInput('puedeEscribir', puedeEscribir);
    fixture.detectChanges();
    return { fixture, tabla: fixture.componentInstance };
  }

  it('cuenta las pestañas y filtra por la elegida', () => {
    const { fixture, tabla } = crear();
    expect(tabla.pestanas().map((pestana) => pestana.count)).toEqual([3, 2, 1]);
    fixture.componentRef.setInput('vista', 'por-pagar');
    expect(tabla.visibles().map((fila) => fila.nombre)).toEqual(['Ana', 'Beto']);
  });

  it('la selección ofrece solo lo que se puede hacer con ella', () => {
    const { tabla } = crear();
    const etiquetas = (filas = FILAS) => tabla.accionesSeleccion(filas).map((a) => a.label);
    expect(etiquetas()).toEqual(['Autorizar 1', 'Registrar 1 pago', 'Imprimir']);
    expect(etiquetas([FILAS[2]])).toEqual(['Imprimir']);
    expect(
      crear(false)
        .tabla.accionesSeleccion(FILAS)
        .map((a) => a.label),
    ).toEqual(['Imprimir']);
  });

  it('al aplicar deja fuera las filas a las que no corresponde la acción', () => {
    const { tabla } = crear();
    const pedir = vi.fn();
    tabla.pedir.subscribe(pedir);
    const evento = { rows: FILAS, label: '', scope: 'page' as const };
    tabla.aplicarSeleccion({ ...evento, action: 'registrar_pago' });
    tabla.aplicarSeleccion({ ...evento, action: 'imprimir' });
    expect(pedir.mock.calls.map(([p]) => p.filas.length)).toEqual([1, 3]);
  });

  it('elige nómina solo si el mes tiene más de una', () => {
    const { fixture } = crear();
    const selector = () => fixture.nativeElement.querySelector('[aria-label="Nómina del mes"]');
    expect(selector()).toBeNull();
    fixture.componentRef.setInput('nominas', [
      { id: 'a', etiqueta: 'Nómina del mes' },
      { id: 'b', etiqueta: 'Rectificación' },
    ]);
    fixture.detectChanges();
    expect(selector()).toBeTruthy();
  });
});
