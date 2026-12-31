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

describe('ContratoComponent: textos de ayuda', () => {
  function crearSeccion(idSucursal: number | null) {
    const form = TestBed.runInInjectionContext(() =>
      inject(EmpleadosFormOrchestratorService).createForm(),
    );
    form.controls.contrato.controls.idSucursal.setValue(idSucursal);
    const fixture = TestBed.createComponent(ContratoComponent);
    fixture.componentInstance.formGroup = form.controls.contrato;
    fixture.componentInstance.tramosCarga = [
      { value: 1, tramo: 'A', desde: 0, hasta: 649038, valor: 22601, periodo: '2026-12' },
      { value: 2, tramo: 'D', desde: 1478540, hasta: null, valor: 0, periodo: '2026-12' },
    ];
    fixture.detectChanges();
    return fixture;
  }

  it.each([
    [null, 'Elija primero la sucursal.'],
    [7, 'No hay departamentos para la sucursal seleccionada.'],
  ])('sucursal %s: %s', (idSucursal, texto) => {
    expect((crearSeccion(idSucursal).nativeElement as HTMLElement).textContent).toContain(texto);
  });

  it('los tramos van en pesos y el mes con su nombre', () => {
    const { componentInstance } = crearSeccion(7);
    expect(componentInstance.tramosCargaSelectOptions.map((o) => o.label)).toEqual(
      expect.arrayContaining(['A ($0 a $649.038)', 'D ($1.478.540 a sin tope)']),
    );
    expect(componentInstance.periodoTramoVigente).toBe('diciembre 2026');
  });
});
