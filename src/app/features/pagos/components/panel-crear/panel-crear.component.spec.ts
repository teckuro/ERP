import { TestBed } from '@angular/core/testing';

import { PanelCrearArchivoComponent } from './panel-crear.component';

const CUENTAS = [
  { id: 1, nombre: 'Banco Uno 111' },
  { id: 2, nombre: 'Banco Dos 222' },
];

function crear(cuentas = CUENTAS) {
  const fixture = TestBed.createComponent(PanelCrearArchivoComponent);
  fixture.componentRef.setInput('pagos', []);
  fixture.componentRef.setInput('cuentas', cuentas);
  fixture.componentRef.setInput('hoy', '2026-12-26');
  fixture.detectChanges();
  return fixture;
}

describe('PanelCrearArchivoComponent: cambios sin guardar', () => {
  it('recién abierto no tiene cambios', () => {
    expect(crear().componentInstance.conCambios()).toBe(false);
  });

  it('elegir otra cuenta de la empresa cuenta como cambio, y volver a la inicial no', () => {
    const panel = crear().componentInstance;
    panel.idCuenta.set(2);
    expect(panel.conCambios()).toBe(true);
    panel.idCuenta.set(1);
    expect(panel.conCambios()).toBe(false);
  });

  it('la cuenta recién agregada queda elegida y no cuenta como cambio', () => {
    const fixture = crear();
    fixture.componentRef.setInput('cuentaNueva', 2);
    fixture.detectChanges();
    expect(fixture.componentInstance.idCuenta()).toBe(2);
    expect(fixture.componentInstance.conCambios()).toBe(false);
  });
});
