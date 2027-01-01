import { DestroyRef, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { TEMAS_USO, type RespuestasUso } from '../../../../../core/empresa-uso/uso-empresa.rules';
import { UsoEmpresaStore } from '../../../../../core/empresa-uso/uso-empresa.store';
import { EMPTY_EMPLEADO_FORM_CATALOGOS } from '../../../models/empleado-catalogos.model';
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

describe('ContratoComponent: lo que la empresa no usa (USO-01)', () => {
  const NADA = Object.fromEntries(TEMAS_USO.map((tema) => [tema, false])) as RespuestasUso;
  type Controles = ReturnType<
    EmpleadosFormOrchestratorService['createForm']
  >['controls']['contrato']['controls'];

  function crearCon(respuestas: RespuestasUso | null, preparar?: (c: Controles) => void) {
    TestBed.inject(UsoEmpresaStore).respuestas.set(respuestas);
    const form = TestBed.runInInjectionContext(() =>
      inject(EmpleadosFormOrchestratorService).createForm(),
    );
    preparar?.(form.controls.contrato.controls);
    const fixture = TestBed.createComponent(ContratoComponent);
    fixture.componentInstance.formGroup = form.controls.contrato;
    fixture.detectChanges();
    const html = fixture.nativeElement as HTMLElement;
    return {
      pesado: !!html.querySelector('#empleado-trabajo-pesado'),
      variable: !!html.querySelector('#empleado-sueldo-variable'),
      honorarios: html.textContent!.includes('Boleta de honorarios'),
      casa: fixture.componentInstance.tiposContratoDisponibles.some(
        (t) => t.value === 'CASA_PARTICULAR',
      ),
      semana: !!html.querySelector('[formControlName="semanaCorridaActiva"]'),
      zona: !!html.querySelector('[formControlName="zonaExtremaActiva"]'),
    };
  }
  const todo = (valor: boolean) => ({
    pesado: valor,
    variable: valor,
    honorarios: valor,
    casa: valor,
    semana: valor,
    zona: valor,
  });

  it('sin respuestas, o con «No sé», muestra todo', () => {
    expect(crearCon(null)).toEqual(todo(true));
    expect(crearCon({})).toEqual(todo(true));
  });

  it('con todo en «No», en una ficha nueva oculta los seis', () => {
    expect(crearCon(NADA)).toEqual(todo(false));
  });

  it('lo que la persona ya tiene se sigue viendo', () => {
    const vista = crearCon(NADA, (c) => {
      c.tipoTrabajoPesado.setValue('PESADO');
      c.sueldoVariable.setValue(true);
      c.semanaCorridaActiva.setValue(true);
      c.zonaExtremaActiva.setValue(true);
      c.tipoContrato.setValue('CASA_PARTICULAR');
    });
    expect(vista).toEqual({ ...todo(true), honorarios: false });
    // Con honorarios el contrato no aplica: se prueba aparte.
    const aHonorarios = crearCon(NADA, (c) => c.relacionLaboral.setValue('HONORARIOS'));
    expect(aHonorarios.honorarios).toBe(true);
  });
});

describe('ContratoComponent: cargas por tipo y paso a indefinido', () => {
  function crearFicha() {
    const servicio = TestBed.inject(EmpleadosFormOrchestratorService);
    const form = servicio.createForm();
    TestBed.runInInjectionContext(() =>
      servicio.configureFormBehavior(form, inject(DestroyRef), () => EMPTY_EMPLEADO_FORM_CATALOGOS),
    );
    const fixture = TestBed.createComponent(ContratoComponent);
    fixture.componentInstance.formGroup = form.controls.contrato;
    fixture.componentInstance.enFicha = true;
    const ver = () => {
      fixture.changeDetectorRef.markForCheck();
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    };
    return { servicio, form, controls: form.controls.contrato.controls, ver };
  }

  it('pide los tipos solo si hay cargas, y no deja pasar del total', () => {
    const { controls, ver } = crearFicha();
    expect(ver().querySelector('#empleado-cargas-invalidas')).toBeNull();

    controls.cargas.setValue(2);
    controls.cargasMaternales.setValue(1);
    controls.cargasInvalidas.setValue(2);
    controls.cargasInvalidas.markAsTouched();
    expect(ver().textContent).toContain('Supera el total de cargas.');
    expect(controls.cargasMaternales.valid).toBe(false);

    controls.cargasInvalidas.setValue(1);
    expect(controls.cargasMaternales.valid && controls.cargasInvalidas.valid).toBe(true);

    controls.cargas.setValue(0);
    expect([controls.cargasMaternales.value, controls.cargasInvalidas.value]).toEqual([0, 0]);
  });

  it('exige la fecha si el contrato guardado era a plazo fijo', () => {
    const { servicio, form, controls, ver } = crearFicha();
    controls.fechaIngreso.setValue('2026-06-01');
    controls.tipoContrato.setValue('PLAZO_FIJO');
    servicio.recordarTipoGuardado(form, 'PLAZO_FIJO');
    expect(ver().querySelector('#empleado-indefinido-desde')).toBeNull();
    expect(controls.indefinidoDesde.valid).toBe(true);

    controls.tipoContrato.setValue('INDEFINIDO');
    controls.indefinidoDesde.markAsTouched();
    expect(ver().textContent).toContain('Indique desde cuándo el contrato es indefinido.');

    controls.indefinidoDesde.setValue('2026-05-31');
    expect(ver().textContent).toContain('No puede ser anterior a la fecha de ingreso.');

    controls.indefinidoDesde.setValue('2026-11-15');
    expect(controls.indefinidoDesde.valid).toBe(true);

    controls.tipoContrato.setValue('PLAZO_FIJO');
    expect(controls.indefinidoDesde.value).toBe('');
  });

  it('en un contrato que ya era indefinido es opcional', () => {
    const { servicio, form, controls } = crearFicha();
    controls.tipoContrato.setValue('INDEFINIDO');
    servicio.recordarTipoGuardado(form, 'INDEFINIDO');
    expect(controls.indefinidoDesde.valid).toBe(true);
  });
});
