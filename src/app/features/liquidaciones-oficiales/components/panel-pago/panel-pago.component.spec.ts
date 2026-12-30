import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';

import { crearFilas } from '../../testing/liquidaciones.fixtures';
import { PanelPagoComponent } from './panel-pago.component';

describe('PanelPagoComponent', () => {
  function crear() {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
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

  it('no acepta un pago anterior a la última autorización', () => {
    const { fixture, panel, registrar } = crear();
    const autorizadaEl = (registradoEn: string) =>
      crearFilas({ metadata: { autorizacion: { registradoEn } } })[0];
    fixture.componentRef.setInput('filas', [
      autorizadaEl('2026-11-20T15:00:00Z'),
      autorizadaEl('2026-11-25T15:00:00Z'),
    ]);
    panel.fecha.set('2026-11-24');
    panel.guardar();
    fixture.detectChanges();
    expect(registrar).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Se autorizó el 25-11-2026');
    panel.fecha.set('2026-11-25');
    panel.guardar();
    expect(registrar).toHaveBeenCalledOnce();
  });

  it('mientras guarda no se envía dos veces', () => {
    const { fixture, panel, registrar } = crear();
    fixture.componentRef.setInput('guardando', true);
    panel.guardar();
    expect(registrar).not.toHaveBeenCalled();
  });
});
