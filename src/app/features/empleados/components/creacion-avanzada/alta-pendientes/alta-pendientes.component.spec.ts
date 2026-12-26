import { ComponentFixture, TestBed } from '@angular/core/testing';

import type { VmPendientesAlta } from '../../../models/empleado-alta-avanzada.vm';
import { AltaPendientesComponent } from './alta-pendientes.component';

const dato = {
  id: 'contract.salary',
  sectionTitle: 'Remuneración',
  fieldLabel: 'Sueldo base',
  detail: 'Ingrese un sueldo base válido.',
  actionLabel: 'Ir al campo',
  wizardStep: 3,
  controlPath: 'contrato.sueldoBase',
  severity: 'error' as const,
};

const revision = {
  id: 'coherencia.seguro',
  origen: 'coherencia' as const,
  stepIndex: 3,
  titulo: 'Seguro de Cesantía desactivado',
  detalle: 'Revise el contrato indefinido.',
  puedeAplicarCorreccion: true,
  bajoRevision: false,
};

function vm(overrides: Partial<VmPendientesAlta> = {}): VmPendientesAlta {
  return {
    pasos: [{ stepIndex: 3, label: 'Jornada y remuneración', datos: [dato] }],
    revisiones: [revision],
    ...overrides,
  };
}

describe('AltaPendientesComponent', () => {
  let fixture: ComponentFixture<AltaPendientesComponent>;
  const host = () => fixture.nativeElement as HTMLElement;
  const boton = (texto: string) =>
    [...host().querySelectorAll('button')].find((b) => b.textContent?.trim() === texto);

  function abrir(valor: VmPendientesAlta): void {
    fixture = TestBed.createComponent(AltaPendientesComponent);
    fixture.componentRef.setInput('vm', valor);
    fixture.detectChanges();
  }

  it('cuenta pasos y revisiones en el subtítulo', () => {
    abrir(vm());
    expect(host().textContent).toContain('1 paso por completar y 1 revisión legal');

    abrir(vm({ pasos: [], revisiones: [] }));
    expect(host().textContent).toContain('No queda nada por completar');
  });

  it('cada dato lleva a su campo y el pie al primer paso', () => {
    abrir(vm());
    const irADato = vi.fn();
    const irAPaso = vi.fn();
    fixture.componentInstance.irADato.subscribe(irADato);
    fixture.componentInstance.irAPaso.subscribe(irAPaso);

    boton('Ingrese un sueldo base válido.')?.click();
    boton('Ir a jornada y remuneración')?.click();

    expect(irADato).toHaveBeenCalledWith(dato);
    expect(irAPaso).toHaveBeenCalledWith(3);
  });

  it('una revisión legal se aplica o se deja en revisión', () => {
    abrir(vm());
    const aplicar = vi.fn();
    const dejar = vi.fn();
    fixture.componentInstance.aplicarRevision.subscribe(aplicar);
    fixture.componentInstance.dejarEnRevision.subscribe(dejar);

    boton('Aplicar sugerencia')?.click();
    boton('Dejar en revisión')?.click();

    expect(aplicar).toHaveBeenCalledWith(revision);
    expect(dejar).toHaveBeenCalledWith(revision);
  });

  it('la revisión ya aceptada lo dice y no se vuelve a ofrecer', () => {
    abrir(vm({ revisiones: [{ ...revision, bajoRevision: true }] }));

    expect(host().textContent).toContain('En revisión');
    expect(boton('Dejar en revisión')).toBeUndefined();
  });
});
