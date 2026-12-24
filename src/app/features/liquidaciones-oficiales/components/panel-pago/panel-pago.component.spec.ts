import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { crearFilas } from '../../testing/liquidaciones.fixtures';
import { PanelPagoComponent } from './panel-pago.component';

describe('PanelPagoComponent', () => {
  function crear() {
    const fixture = TestBed.createComponent(PanelPagoComponent);
    fixture.componentRef.setInput('filas', crearFilas({}));
    fixture.componentRef.setInput('hoy', '2026-11-30');
    const registrar = vi.fn();
    fixture.componentInstance.registrar.subscribe(registrar);
    fixture.detectChanges();
    return { fixture, panel: fixture.componentInstance, registrar };
  }

  it('propone transferencia con fecha de hoy', () => {
    const { panel, registrar } = crear();
    panel.guardar();
    expect(registrar).toHaveBeenCalledWith({
      formaPago: 'transferencia',
      fechaPago: '2026-11-30',
    });
  });

  it('no registra sin fecha ni a futuro, y muestra el motivo recién al intentar', () => {
    const { fixture, panel, registrar } = crear();
    const mensaje = () => fixture.nativeElement.querySelectorAll('.field-message')[1].textContent;
    for (const fecha of ['', '2026-12-01']) {
      panel.intentado.set(false);
      panel.fecha.set(fecha);
      fixture.detectChanges();
      expect(mensaje()).toBe('');
      panel.guardar();
      fixture.detectChanges();
      expect(mensaje()).not.toBe('');
    }
    expect(registrar).not.toHaveBeenCalled();
  });

  it('mientras guarda no se envía dos veces', () => {
    const { fixture, panel, registrar } = crear();
    fixture.componentRef.setInput('guardando', true);
    panel.guardar();
    expect(registrar).not.toHaveBeenCalled();
  });
});
