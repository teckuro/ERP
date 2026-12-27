import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import type { CatalogoLreOpcion } from '../../../haberes-descuentos/models/haber-descuento-asignacion.model';
import { presentarLibro } from '../../presenters/declaraciones-vista.presenter';
import { crearLibro } from '../../testing/declaraciones.fixtures';
import { PanelDeclaracionComponent, type PermisosCorreccion } from './panel-declaracion.component';

const opcion = (idCatalogoLre: number, codigoLre: string): CatalogoLreOpcion => ({
  idCatalogoLre,
  codigoLre,
  nombreLre: `Nombre ${codigoLre}`,
  moduloLre: '',
  grupoLre: null,
  clasificacionLre: null,
});
const TODO: PermisosCorreccion = { comuna: true, codigo: true, ficha: true };
const COMUNA = { codigo: '1106', campo: 'Comuna', motivo: 'La empresa no tiene comuna.' };
const CAUSAL = { codigo: '1104', campo: 'Causal', motivo: 'Falta la causal de término.' };

describe('PanelDeclaracionComponent', () => {
  function crear(libro: Parameters<typeof crearLibro>[0], puede: PermisosCorreccion = TODO) {
    const fixture = TestBed.createComponent(PanelDeclaracionComponent);
    fixture.componentRef.setInput('fila', presentarLibro(crearLibro(libro), new Map())[0]);
    fixture.componentRef.setInput('bloques', []);
    fixture.componentRef.setInput('catalogo', [opcion(1, '2113'), opcion(2, '3185')]);
    fixture.componentRef.setInput('puede', puede);
    const corregir = vi.fn();
    const completarFicha = vi.fn();
    fixture.componentInstance.corregir.subscribe(corregir);
    fixture.componentInstance.completarFicha.subscribe(completarFicha);
    fixture.detectChanges();
    const boton = (id: string) =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        `[data-testid="${id}"]`,
      );
    return { panel: fixture.componentInstance, corregir, completarFicha, boton };
  }

  it('no guarda sin elegir la comuna', () => {
    const { panel, corregir } = crear({ pendientes: [COMUNA] });
    panel.guardar();
    expect(panel.intentado()).toBe(true);
    expect(corregir).not.toHaveBeenCalled();
    panel.comuna.set('Curicó');
    panel.guardar();
    expect(corregir).toHaveBeenCalledWith({ tipo: 'comuna', comuna: 'Curicó' });
  });

  it('para un haber ofrece solo códigos de haberes', () => {
    const { panel, corregir } = crear({ sinCodigo: true });
    expect(panel.codigos().map((codigo) => codigo.value)).toEqual([1]);
    panel.codigo.set(1);
    panel.guardar();
    expect(corregir).toHaveBeenCalledWith({ tipo: 'codigo', idConcepto: 20, idCatalogoLre: 1 });
  });

  it('lo que está en la ficha se completa allá, en su sección', () => {
    const { boton, completarFicha } = crear({ pendientes: [CAUSAL] });
    expect(boton('guardar-correccion')).toBeNull();
    boton('completar-ficha')!.click();
    expect(completarFicha).toHaveBeenCalledWith('laboral');
  });

  it('sin permisos muestra qué falta, sin botones para cambiarlo', () => {
    const { boton } = crear(
      { pendientes: [COMUNA, CAUSAL], sinCodigo: true },
      { comuna: false, codigo: false, ficha: false },
    );
    expect(boton('guardar-correccion')).toBeNull();
    expect(boton('completar-ficha')).toBeNull();
  });
});
