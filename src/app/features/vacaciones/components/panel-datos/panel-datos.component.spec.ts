import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { personaFicticia } from '../../testing/vacaciones.fixtures';
import { PanelDatosComponent } from './panel-datos.component';

describe('PanelDatosComponent', () => {
  function crear() {
    const guardar = vi.fn();
    const fixture = TestBed.createComponent(PanelDatosComponent);
    fixture.componentRef.setInput('persona', personaFicticia());
    fixture.componentInstance.guardar.subscribe(guardar);
    fixture.detectChanges();
    return { fixture, panel: fixture.componentInstance, guardar };
  }

  it('el saldo de partida pide fecha y días juntos', () => {
    const { panel, guardar } = crear();
    panel.cambiar({ saldoDias: '7,5' });
    panel.enviar();
    expect(panel.errores().saldoFecha).toBeDefined();
    panel.cambiar({ saldoDias: '', saldoFecha: '2026-01-01' });
    panel.enviar();
    expect(panel.errores().saldoDias).toBeDefined();
    expect(guardar).not.toHaveBeenCalled();
  });

  it('entrega los números y deja nulo lo vacío', () => {
    const { panel, guardar } = crear();
    panel.cambiar({ saldoDias: '7,5', saldoFecha: '2026-01-01', mesesOtros: '48' });
    panel.enviar();
    expect(guardar).toHaveBeenCalledWith(
      expect.objectContaining({
        idContrato: 10,
        saldoInicialDias: 7.5,
        mesesOtrosEmpleadores: 48,
        mesesMismaEmpresa: 0,
        cuentaDesde: null,
      }),
    );
  });

  it('una recarga de la misma persona no borra lo escrito', () => {
    const { fixture, panel } = crear();
    panel.cambiar({ mesesOtros: '12' });
    fixture.componentRef.setInput('persona', personaFicticia());
    expect(panel.formulario().mesesOtros).toBe('12');
  });
});
