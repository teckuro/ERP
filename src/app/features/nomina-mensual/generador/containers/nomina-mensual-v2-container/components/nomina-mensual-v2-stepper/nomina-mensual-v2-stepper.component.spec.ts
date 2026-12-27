import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import type { PayrollStepId } from '../../../../../models/nomina-generador.models';
import type { NominaPeriodo } from '../../../../../models/nomina-periodo.models';
import { NominaMensualV2StepperComponent } from './nomina-mensual-v2-stepper.component';

const NOMINA = {
  estado: 'en_revision',
  incidencias: [],
  trabajadorIds: ['1', '2'],
  evidenciaCalculo: { versionCalculo: 0, calculoVigente: false },
  maximoPasoCompletado: 'dotacion',
} as unknown as NominaPeriodo;

async function montar(entradas: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(NominaMensualV2StepperComponent);
  fixture.componentRef.setInput('pasoActual', 'movements');
  fixture.componentRef.setInput('nomina', NOMINA);
  for (const [nombre, valor] of Object.entries(entradas)) {
    fixture.componentRef.setInput(nombre, valor);
  }
  const elegidos: PayrollStepId[] = [];
  fixture.componentInstance.pasoSeleccionado.subscribe((paso) => elegidos.push(paso));
  await fixture.whenStable();
  const boton = (paso: PayrollStepId) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      `[data-testid="paso-${paso}"]`,
    )!;
  return { boton, elegidos };
}

describe('NominaMensualV2StepperComponent', () => {
  it('muestra los cinco pasos con su situación y marca el actual', async () => {
    const { boton } = await montar({ movimientosPendientes: 3 });
    expect(boton('dotacion').textContent).toContain('2 personas');
    expect(boton('movements').textContent).toContain('3 por cargar');
    expect(boton('movements').getAttribute('aria-current')).toBe('step');
    expect(boton('closure').getAttribute('aria-current')).toBeNull();
  });

  it('abre el paso elegido', async () => {
    const { boton, elegidos } = await montar();
    boton('dotacion').click();
    boton('movements').click();
    expect(elegidos).toEqual(['dotacion']);
  });

  it('no deja abrir un paso al que aún no se llega y dice por qué', async () => {
    const { boton, elegidos } = await montar({ indiceMaximoAccesible: 2 });
    expect(boton('calculation').disabled).toBe(true);
    expect(boton('calculation').title).toBe('Complete Movimientos para continuar.');
    boton('calculation').click();
    expect(elegidos).toEqual([]);
  });

  it('mientras guarda permite volver, pero no avanzar', async () => {
    const { boton } = await montar({ avanceDesdePasoActualBloqueado: true });
    expect(boton('dotacion').disabled).toBe(false);
    expect(boton('calculation').disabled).toBe(true);
  });
});
