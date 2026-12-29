import { DestroyRef, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { EmpleadoFormCatalogos } from '../../../models/empleado-catalogos.model';
import { EmpleadosFormOrchestratorService } from '../../../services/empleados-form-orchestrator.service';
import { PrevisionSaludComponent } from './prevision-salud';

const ISAPRE = 70;
const FONASA = 71;
const PESOS = 80;
const UF = 81;

const CATALOGOS = {
  entidadesSalud: [
    { value: ISAPRE, label: 'Isapre Test', tipo: 'ISAPRE' },
    { value: FONASA, label: 'Fonasa', tipo: 'FONASA' },
  ],
  monedas: [
    { value: PESOS, label: 'Pesos', codigo: 'CLP' },
    { value: UF, label: 'Unidad de Fomento', codigo: 'UF' },
  ],
  exCajasPrevisionales: [],
  regimenesExCaja: [],
} as unknown as EmpleadoFormCatalogos;

function crear() {
  return TestBed.runInInjectionContext(() => {
    const orchestrator = inject(EmpleadosFormOrchestratorService);
    const form = orchestrator.createForm();
    orchestrator.configureFormBehavior(form, inject(DestroyRef), () => CATALOGOS);
    const grupo = form.controls.previsionSalud;
    grupo.controls.tipoRegimenPrevisional.setValue('AFP');

    const componente = new PrevisionSaludComponent();
    componente.formGroup = grupo;
    componente.entidadesSalud = CATALOGOS.entidadesSalud;
    componente.monedas = CATALOGOS.monedas;
    componente.perfilLaboral = form.controls.perfilLaboral;
    return { componente, controles: grupo.controls, perfil: form.controls.perfilLaboral.controls };
  });
}

describe('PrevisionSaludComponent: elegir Fonasa o isapre', () => {
  it('al pasar de Fonasa a isapre pide de nuevo moneda, plan y GES', () => {
    const { componente, controles } = crear();
    componente.elegirTipoSalud('FONASA');
    expect(controles.idMonedaPlan.value).toBe(PESOS);

    componente.elegirTipoSalud('ISAPRE');
    controles.idSalud.setValue(ISAPRE);

    for (const control of [
      controles.idMonedaPlan,
      controles.valorPlan,
      controles.adicionalAugeGes,
    ]) {
      expect(control.value).toBeNull();
      expect(control.hasError('required')).toBe(true);
    }
  });

  it('una ficha guardada en Fonasa también los limpia, aunque se cargue sin emitir eventos', () => {
    const { componente, controles } = crear();
    controles.idSalud.setValue(FONASA, { emitEvent: false });
    controles.idMonedaPlan.setValue(PESOS, { emitEvent: false });

    componente.elegirTipoSalud('ISAPRE');

    expect(controles.idMonedaPlan.value).toBeNull();
  });

  it('volver a elegir isapre conserva los datos del plan', () => {
    const { componente, controles } = crear();
    controles.idSalud.setValue(ISAPRE);
    controles.idMonedaPlan.setValue(UF);
    controles.valorPlan.setValue(4.2);
    controles.adicionalAugeGes.setValue(0.785);

    componente.elegirTipoSalud('ISAPRE');

    expect(controles.idSalud.value).toBe(ISAPRE);
    expect(controles.idMonedaPlan.value).toBe(UF);
    expect(controles.valorPlan.value).toBe(4.2);
    expect(controles.adicionalAugeGes.value).toBe(0.785);
  });
});

describe('PrevisionSaludComponent: motivo de «Sin previsión»', () => {
  it('empieza sin motivo y pide la salud', () => {
    const { componente, controles } = crear();
    controles.tipoRegimenPrevisional.setValue('NINGUNA');

    expect(componente.motivo).toBeNull();
    expect(componente.cotizaSalud).toBe(true);
    expect(controles.idSalud.hasError('required')).toBe(true);
  });

  it('el técnico extranjero no pide salud, y el exento por edad o pensión sí', () => {
    const { componente, controles, perfil } = crear();
    controles.tipoRegimenPrevisional.setValue('NINGUNA');

    componente.elegirMotivo('TECNICO_EXTRANJERO_EXENTO');
    expect(componente.cotizaSalud).toBe(false);
    expect(controles.idSalud.valid).toBe(true);

    componente.elegirMotivo('EXENTO_COTIZACION_PENSION');
    expect(perfil.tecnicoExtranjeroExento.value).toBe(false);
    expect(perfil.exentoCotizacionPension.value).toBe(true);
    expect(componente.cotizaSalud).toBe(true);
    expect(controles.idSalud.hasError('required')).toBe(true);
  });

  it('un técnico extranjero que conserva su AFP sigue informando salud', () => {
    const { componente, controles } = crear();
    componente.elegirMotivo('TECNICO_EXTRANJERO_EXENTO');

    expect(componente.cotizaSalud).toBe(true);
    expect(controles.idSalud.hasError('required')).toBe(true);
  });
});
