import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { personaFicticia } from '../../testing/vacaciones.fixtures';
import { PanelRegistrarComponent } from './panel-registrar.component';

describe('PanelRegistrarComponent', () => {
  let fixture: ComponentFixture<PanelRegistrarComponent>;
  const registrar = vi.fn();
  const revisar = vi.fn();

  function crear(ids: number[]) {
    registrar.mockReset();
    revisar.mockReset();
    fixture = TestBed.createComponent(PanelRegistrarComponent);
    fixture.componentRef.setInput('idsIniciales', ids);
    fixture.componentRef.setInput('personas', [
      personaFicticia(),
      personaFicticia({ idContrato: 11, nombre: 'Luis Ensayo', fechaInicio: '2026-11-02' }),
    ]);
    fixture.componentRef.setInput('hoy', '2026-12-25');
    fixture.componentInstance.registrar.subscribe(registrar);
    fixture.componentInstance.revisar.subscribe(revisar);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  function fechas(panel: PanelRegistrarComponent, desde: string, hasta: string) {
    panel.cambiarFecha('desde', desde);
    panel.cambiarFecha('hasta', hasta);
    fixture.detectChanges();
  }

  it('exige persona y fechas', () => {
    const panel = crear([]);
    panel.enviar();
    expect(panel.errores()).toEqual({
      persona: 'Elija a la persona.',
      desde: 'Indique la fecha.',
      hasta: 'Debe ser igual o posterior al inicio.',
    });
    expect(registrar).not.toHaveBeenCalled();
  });

  it('muestra días hábiles y regreso, pide la revisión y registra como pendiente', () => {
    const panel = crear([10]);
    fechas(panel, '2027-03-01', '2027-03-12');
    expect(panel.resumen()).toMatchObject({ dias: 10, regreso: '15-03-2027' });
    expect(revisar).toHaveBeenLastCalledWith({
      idsContrato: [10],
      desde: '2027-03-01',
      hasta: '2027-03-12',
    });
    panel.enviar();
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({ idsContrato: [10], aprobar: false, acuerdoAnticipo: false }),
    );
  });

  it('pedir más que el saldo no bloquea, pero exige el acuerdo escrito', () => {
    const panel = crear([11]);
    fechas(panel, '2027-03-01', '2027-03-12');
    expect(panel.una()?.bloqueos).toEqual([]);
    panel.enviar();
    expect(panel.errores().acuerdo).toBeDefined();
    expect(registrar).not.toHaveBeenCalled();
    panel.marcarAcuerdo(true);
    panel.enviar();
    const [{ anticipos, acuerdoAnticipo }] = registrar.mock.calls[0];
    expect(anticipos[11]).toBeGreaterThan(0);
    expect(acuerdoAnticipo).toBe(true);
  });

  it('con otra ausencia no registra', () => {
    const panel = crear([10]);
    fechas(panel, '2027-03-01', '2027-03-12');
    fixture.componentRef.setInput('conAusencia', new Set([10]));
    panel.enviar();
    expect(registrar).not.toHaveBeenCalled();
  });

  it('a varias deja fuera a quien no puede y aprueba al resto', () => {
    const panel = crear([10, 11]);
    fixture.componentRef.setInput('conAusencia', new Set([11]));
    fechas(panel, '2027-03-01', '2027-03-12');
    expect(panel.fuera().map((f) => f.persona.idContrato)).toEqual([11]);
    expect(panel.textoBoton()).toBe('Registrar y aprobar 1');
    panel.enviar();
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({ idsContrato: [10], aprobar: true, cierreColectivo: false }),
    );
  });

  it('un cierre de la empresa exige 15 días hábiles', () => {
    const panel = crear([10, 11]);
    fechas(panel, '2027-03-01', '2027-03-12');
    panel.cierre.set(true);
    panel.marcarAcuerdo(true);
    panel.enviar();
    expect(panel.bloqueosCierre()[0]).toContain('15 días hábiles');
    expect(registrar).not.toHaveBeenCalled();
  });

  it('art. 76: en el cierre anticipa sin pedir acuerdo escrito', () => {
    const panel = crear([10, 11]);
    fechas(panel, '2027-03-01', '2027-03-19');
    panel.cierre.set(true);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="acuerdo-anticipo"]')).toBeNull();
    expect(host.querySelector('[data-testid="anticipan-cierre"]')?.textContent).toContain(
      'Se les anticipan días: Luis Ensayo',
    );
    panel.enviar();
    const [registro] = registrar.mock.calls[0];
    expect(registro).toMatchObject({ cierreColectivo: true, acuerdoAnticipo: false });
    expect(registro.anticipos[11]).toBeGreaterThan(0);
  });
});
