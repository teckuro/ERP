import { TestBed } from '@angular/core/testing';

import { SeleccionNominaExportableModalComponent } from './seleccion-nomina-exportable-modal.component';

describe('SeleccionNominaExportableModalComponent', () => {
  it('muestra el líquido en pesos chilenos y no el número crudo', () => {
    const fixture = TestBed.createComponent(SeleccionNominaExportableModalComponent);
    fixture.componentRef.setInput('persistenceKey', 'spec');
    const modal = fixture.componentInstance;

    expect(modal.montoClp(2608836.61)).toBe('$2.608.837');
    expect(modal.montoClp(0)).toBe('$0');
    expect(modal.montoClp(null)).toBe('—');
  });
});
