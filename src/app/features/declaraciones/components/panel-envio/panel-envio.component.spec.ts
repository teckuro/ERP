import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { PanelEnvioComponent } from './panel-envio.component';

describe('PanelEnvioComponent', () => {
  function crear(inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(PanelEnvioComponent);
    const datos = { tipo: 'previred', desde: '2026-11-01', hoy: '2026-12-10', ...inputs };
    for (const [clave, valor] of Object.entries(datos)) {
      fixture.componentRef.setInput(clave, valor);
    }
    const registrar = vi.fn();
    fixture.componentInstance.registrar.subscribe(registrar);
    fixture.detectChanges();
    return { panel: fixture.componentInstance, registrar };
  }

  it('pide el folio y propone la fecha de hoy', () => {
    const { panel, registrar } = crear();
    panel.guardar();
    expect(registrar).not.toHaveBeenCalled();
    expect(panel.errores().folio).toBeTruthy();
    panel.folio.set('48213377');
    panel.guardar();
    expect(registrar).toHaveBeenCalledWith({ folio: '48213377', fecha: '2026-12-10' });
  });

  it('no acepta fechas futuras ni anteriores al mes', () => {
    const { panel, registrar } = crear();
    panel.folio.set('1');
    for (const fecha of ['2026-12-11', '2026-10-31', '']) {
      panel.fecha.set(fecha);
      panel.guardar();
    }
    expect(registrar).not.toHaveBeenCalled();
  });

  it('para corregirlo parte con lo que ya estaba anotado y no guarda dos veces', () => {
    const { panel, registrar } = crear({
      envio: { folio: '777', fecha: '2026-12-09' },
      guardando: true,
    });
    expect(panel.folio()).toBe('777');
    panel.guardar();
    expect(registrar).not.toHaveBeenCalled();
  });
});
