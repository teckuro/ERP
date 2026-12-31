import { inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { UsoEmpresaStore } from '../../../../../core/empresa-uso/uso-empresa.store';
import { EmpleadosFormOrchestratorService } from '../../../services/empleados-form-orchestrator.service';
import { PerfilLaboralComponent } from './perfil-laboral';

describe('PerfilLaboralComponent: técnico extranjero (USO-01)', () => {
  function ofrece(usa: boolean | undefined, yaLoEs = false): boolean {
    TestBed.inject(UsoEmpresaStore).respuestas.set(
      usa === undefined ? {} : { tecnico_extranjero: usa },
    );
    const form = TestBed.runInInjectionContext(() =>
      inject(EmpleadosFormOrchestratorService).createForm(),
    );
    form.controls.perfilLaboral.controls.tecnicoExtranjeroExento.setValue(yaLoEs);
    const { componentInstance } = TestBed.createComponent(PerfilLaboralComponent);
    componentInstance.formGroup = form.controls.perfilLaboral;
    return componentInstance.condiciones.some((c) => c.controlName === 'tecnicoExtranjeroExento');
  }

  it.each([
    ['la empresa sí tiene', true, false, true],
    ['la empresa no sabe', undefined, false, true],
    ['la empresa no tiene', false, false, false],
    ['la empresa no tiene, pero la persona ya lo es', false, true, true],
  ])('%s', (_caso, usa, yaLoEs, esperado) => {
    expect(ofrece(usa, yaLoEs)).toBe(esperado);
  });
});
