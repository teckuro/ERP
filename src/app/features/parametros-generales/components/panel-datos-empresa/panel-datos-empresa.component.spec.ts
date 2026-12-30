import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { SIN_CAJA, type DatosEmpresaMes } from '../../models/parametros-vista.model';
import { catalogosCompletos } from '../../testing/parametros.fixtures';
import { PanelDatosEmpresaComponent } from './panel-datos-empresa.component';

const DATOS: DatosEmpresaMes = {
  caja: null,
  idMutual: 1,
  tasaAdicional: 1.02,
  ausencias: 'BASE_30',
  gratificacion: true,
};

describe('PanelDatosEmpresaComponent', () => {
  async function crear(inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(PanelDatosEmpresaComponent);
    const { ccafEntidades, organismosLey16744 } = catalogosCompletos();
    const todos = {
      periodo: '2026-05',
      datos: DATOS,
      cajas: ccafEntidades,
      mutuales: organismosLey16744,
      tasaBasica: 0.9,
      ...inputs,
    };
    for (const [clave, valor] of Object.entries(todos)) {
      fixture.componentRef.setInput(clave, valor);
    }
    const confirmar = vi.fn();
    fixture.componentInstance.confirmar.subscribe(confirmar);
    fixture.detectChanges();
    await new Promise((listo) => setTimeout(listo));
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    return { panel: fixture.componentInstance, confirmar, elemento, fixture };
  }

  it('no confirma hasta elegir la caja o decir que no tiene', async () => {
    const { panel, confirmar } = await crear();
    panel.guardar();
    expect(confirmar).not.toHaveBeenCalled();
    panel.caja.set(SIN_CAJA);
    panel.guardar();
    expect(confirmar).toHaveBeenCalledWith({ ...DATOS, caja: SIN_CAJA });
  });

  it('suma la tasa básica y la adicional mientras se escribe', async () => {
    const { panel } = await crear();
    expect(panel.tasa()).toBe('1,02');
    expect(panel.textoTasa().replaceAll('\u00a0', ' ')).toContain('suma 1,92 %');
    panel.tasa.set('9');
    panel.caja.set(1);
    panel.guardar();
    expect(panel.errores().tasa).toBeTruthy();
  });

  it('dice de qué mes vienen los datos solo mientras falta confirmar', async () => {
    const { panel, fixture } = await crear({ vienenDe: '2026-04' });
    expect(panel.nota()).toContain('abril 2026');
    fixture.componentRef.setInput('confirmado', true);
    expect(panel.nota()).toBe('');
  });

  it('en solo lectura no se puede escribir ni confirmar', async () => {
    const { panel, confirmar, elemento } = await crear({
      soloLectura: true,
      datos: { ...DATOS, caja: 1 },
    });
    expect(elemento.querySelector('[data-testid="confirmar-datos-empresa"]')).toBeNull();
    expect(elemento.querySelector<HTMLInputElement>('#empresa-tasa')?.disabled).toBe(true);
    panel.guardar();
    expect(confirmar).not.toHaveBeenCalled();
  });

  it('sin permiso de Empresas solo se cambian la caja y la gratificación', async () => {
    const { elemento } = await crear({ puedeEditarEmpresa: false });
    const deshabilitado = (id: string) =>
      elemento.querySelector<HTMLSelectElement>(`#${id}`)?.disabled;
    expect(deshabilitado('empresa-caja')).toBe(false);
    expect(deshabilitado('empresa-mutual')).toBe(true);
    expect(deshabilitado('empresa-tasa')).toBe(true);
    expect(elemento.textContent).toContain('las cambia el administrador del ERP');
  });
});
