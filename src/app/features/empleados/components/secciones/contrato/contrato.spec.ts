import { inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { EmpleadosFormOrchestratorService } from '../../../services/empleados-form-orchestrator.service';
import { ContratoComponent } from './contrato';

const CASILLA = '#empleado-gratificacion-proporcional';

function crear(
  horas: number | null,
  gratificacion: 'LEGAL_ART_50' | 'LEGAL_ART_47' | 'VOLUNTARIA' = 'LEGAL_ART_50',
  marcada = false,
) {
  const form = TestBed.runInInjectionContext(() =>
    inject(EmpleadosFormOrchestratorService).createForm(),
  );
  const { controls } = form.controls.contrato;
  controls.horasSemanales.setValue(horas);
  controls.tipoGratificacion.setValue(gratificacion);
  if (marcada) controls.gratificacionProporcional.setValue(true);

  const fixture = TestBed.createComponent(ContratoComponent);
  fixture.componentInstance.formGroup = form.controls.contrato;
  fixture.detectChanges();
  const casilla = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(CASILLA);
  return { casilla, controls };
}

describe('ContratoComponent: tope de gratificación proporcional a la jornada', () => {
  it('con jornada parcial la ofrece desmarcada y guarda lo que se elija', () => {
    const { casilla, controls } = crear(30);
    expect(casilla?.checked).toBe(false);

    casilla?.click();

    expect(controls.gratificacionProporcional.value).toBe(true);
  });

  it.each([
    ['más de 30 horas', 31, 'LEGAL_ART_50'],
    ['sin horas', null, 'LEGAL_ART_50'],
    ['gratificación del artículo 47', 20, 'LEGAL_ART_47'],
  ] as const)('%s: no la ofrece', (_caso, horas, gratificacion) => {
    expect(crear(horas, gratificacion).casilla).toBeNull();
  });

  it('si ya estaba marcada se sigue viendo, para poder quitarla', () => {
    expect(crear(42, 'LEGAL_ART_50', true).casilla?.checked).toBe(true);
  });
});

describe('ContratoComponent: días de la semana corrida', () => {
  it('cambiar solo los días cuenta como cambio, para que la ficha lo guarde', () => {
    const form = TestBed.runInInjectionContext(() =>
      inject(EmpleadosFormOrchestratorService).createForm(),
    );
    form.controls.contrato.controls.semanaCorridaActiva.setValue(true);
    form.markAsPristine();
    const fixture = TestBed.createComponent(ContratoComponent);
    fixture.componentInstance.formGroup = form.controls.contrato;
    fixture.detectChanges();

    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('.weekday-grid button')
      ?.click();

    expect(form.controls.contrato.controls.semanaCorridaDiasLaborables.value).toEqual([1]);
    expect(form.dirty).toBe(true);
  });
});
