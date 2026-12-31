import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';

import { EMPTY_EMPLEADO_FORM_CATALOGOS, type EmpleadoFormCatalogos } from '../../models/empleado-catalogos.model';
import { EmpleadosCatalogosService } from '../../services/empleados-catalogos.service';
import { EmpleadosService } from '../../services/empleados.service';
import { ShellPageContextService } from '../../../../layout/shell-page-context.service';
import { FormEmpleadoComponent } from './form-empleado';

function shellPageContextMock() {
  let token = 0;
  return {
    claimOwnership: vi.fn(() => ++token),
    releaseOwnership: vi.fn(),
    setContextWithToken: vi.fn(),
    registerPrimaryActionHandlerWithToken: vi.fn(),
    setPageContext: vi.fn(),
    setContext: vi.fn(),
    registerPrimaryActionHandler: vi.fn(),
    setBindingActive: vi.fn(),
    clearContext: vi.fn(),
    applyRouteFallback: vi.fn(),
  };
}

describe('FormEmpleadoComponent - completitud de borrador avanzado', () => {
  beforeEach(() => {
    HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  function catalogoMinimoBorrador(): EmpleadoFormCatalogos {
    return {
      ...EMPTY_EMPLEADO_FORM_CATALOGOS,
      tiposTrabajador: [{ value: 10, label: 'Dependiente' }],
      tiposJornada: [{ value: 20, label: 'Completa' }],
      paises: [{ value: 1, label: 'Chile' }],
      comunas: [{ value: 100, label: 'Santiago' }],
      bancos: [{ value: 5, label: 'Banco Test' }],
      tiposCuentaBancaria: [{ value: 6, label: 'Corriente' }],
      regimenesPrevisionales: [{ value: 202, label: 'NINGUNA' }],
    };
  }

  async function setup(catalogos = EMPTY_EMPLEADO_FORM_CATALOGOS) {
    const queryParamMapGet = vi.fn().mockReturnValue(null);
    await TestBed.configureTestingModule({
      imports: [FormEmpleadoComponent],
      providers: [
        {
          provide: EmpleadosService,
          useValue: {
            obtenerPorId: vi.fn(),
            guardarBorradorAvanzado: vi.fn(),
            finalizarAltaAvanzadaExistente: vi.fn(),
            crear: vi.fn(),
            crearBasico: vi.fn(),
          },
        },
        {
          provide: EmpleadosCatalogosService,
          useValue: {
            obtenerFormulario: vi.fn().mockResolvedValue(catalogos),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: {
                get: queryParamMapGet,
              },
            },
          },
        },
        {
          provide: Router,
          useValue: {
            navigate: vi.fn(),
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(FormEmpleadoComponent);
    const component = fixture.componentInstance;
    component.cargandoCatalogos.set(false);
    component.modo.set('avanzado');
    return component;
  }

  async function setupFixture(options: { modo?: 'basico' | 'avanzado' } = {}) {
    const queryParamMapGet = vi.fn((key: string) => {
      if (key === 'modo' && options.modo === 'basico') return 'basico';
      return null;
    });
    await TestBed.configureTestingModule({
      imports: [FormEmpleadoComponent],
      providers: [
        {
          provide: EmpleadosService,
          useValue: {
            obtenerPorId: vi.fn(),
            guardarBorradorAvanzado: vi.fn(),
            finalizarAltaAvanzadaExistente: vi.fn(),
            crear: vi.fn(),
            crearBasico: vi.fn(),
          },
        },
        {
          provide: EmpleadosCatalogosService,
          useValue: {
            obtenerFormulario: vi.fn().mockResolvedValue(EMPTY_EMPLEADO_FORM_CATALOGOS),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: { get: queryParamMapGet },
            },
          },
        },
        {
          provide: Router,
          useValue: {
            navigate: vi.fn(),
            url: '/empleados/nuevo',
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(FormEmpleadoComponent);
    const component = fixture.componentInstance;
    component.cargandoCatalogos.set(false);
    // Producto: alta siempre avanzada. `modo: 'basico'` solo simula query legacy.
    component.modo.set('avanzado');
    fixture.detectChanges();
    return { fixture, component, shell: TestBed.inject(ShellPageContextService) };
  }

  it('cargo Sin cargo no completa el paso Contrato y organizacion', async () => {
    const component = await setup();
    component.form.patchValue({
      contrato: {
        cargo: 'Sin cargo',
        idSucursal: 1,
        tipoContrato: 'INDEFINIDO',
        fechaIngreso: '2026-05-02',
        fechaContrato: '2026-05-02',
      },
    } as never);

    const summary = component.obtenerResumenValidacionPasoAsistente(2);

    expect(summary.blockingPending).toBeGreaterThan(0);
    expect(component.tipoUiPasoAsistente(2)).toBe('pendiente');
    expect(component.cargoVisible()).toBe('Sin información');
  });

  it('sueldo base cero no completa Jornada y remuneracion', async () => {
    const component = await setup();
    component.form.patchValue({
      contrato: {
        idTipoTrabajador: 1,
        idTipoJornada: 1,
        sueldoBase: 0,
        idMoneda: 1,
        horasSemanales: 45,
        diasSemanales: 5,
      },
    } as never);

    const summary = component.obtenerResumenValidacionPasoAsistente(3);

    expect(summary.blockingPending).toBeGreaterThan(0);
    expect(component.tipoUiPasoAsistente(3)).toBe('pendiente');
  });

  it('jornada semanal parte pendiente y no usa 45 como default tecnico', async () => {
    const component = await setup();

    expect(component.form.controls.contrato.controls.horasSemanales.value).toBeNull();
    expect(component.obtenerResumenValidacionPasoAsistente(3).blockingPending).toBeGreaterThan(0);
  });

  it('cuenta DRAFT no completa el paso Bancario', async () => {
    const component = await setup();
    component.form.patchValue({
      bancario: {
        idBanco: 1,
        idTipoCuentaBancaria: 1,
        numeroCuenta: 'DRAFT-ABC123',
      },
    } as never);

    const summary = component.obtenerResumenValidacionPasoAsistente(7);

    expect(summary.blockingPending).toBeGreaterThan(0);
    expect(component.tipoUiPasoAsistente(7)).toBe('pendiente');
  });

  it('la cabecera ofrece Guardar borrador solo cuando hay algo escrito', async () => {
    const { component, fixture, shell } = await setupFixture();
    expect(shell.primaryAction()).toBeUndefined();

    component.form.controls.datosPersonales.controls.nombres.setValue('Ana');
    fixture.detectChanges();

    expect(shell.primaryAction()?.label).toBe('Guardar borrador');
    expect(shell.primaryAction()?.tono).toBe('secundario');
    expect(shell.primaryAction()?.actionId).toBe('empleado-alta-avanzada-guardar');
  });

  it('el botón de la cabecera guarda el borrador, también en el resumen', async () => {
    const { component, fixture, shell } = await setupFixture();
    const guardar = vi.spyOn(component, 'onGuardarBorrador').mockResolvedValue(true);
    component.form.controls.datosPersonales.controls.nombres.setValue('Ana');
    component.seleccionarPasoAsistente(component.indicePasoResumenAsistente());
    fixture.detectChanges();

    shell.invokePrimaryAction();

    expect(guardar).toHaveBeenCalled();
  });

  it('la cabecera dice en qué paso va el alta', async () => {
    const { component, fixture, shell } = await setupFixture();
    component.seleccionarPasoAsistente(5);
    fixture.detectChanges();

    expect(shell.nota()).toBe('Paso 6 de 10');
  });

  it('en el resumen con pendientes el botón lleva al primer dato que falta', async () => {
    const { component, fixture } = await setupFixture();
    const enviar = vi.spyOn(component, 'enviarFormulario').mockResolvedValue();
    component.seleccionarPasoAsistente(component.indicePasoResumenAsistente());
    fixture.detectChanges();
    const boton = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '[data-testid="empleado-alta-finalizar"]',
    );

    expect(boton?.textContent?.trim()).toBe('Completar lo que falta');
    boton?.click();

    expect(component.pasoWizardActivo()).toBe(0);
    expect(enviar).not.toHaveBeenCalled();
  });

  it('en el resumen sin pendientes el botón finaliza el alta', async () => {
    const { component } = await setupFixture();
    const enviar = vi.spyOn(component, 'enviarFormulario').mockResolvedValue();
    vi.spyOn(component, 'pendientesAlta').mockReturnValue({ pasos: [], revisiones: [] });

    expect(component.etiquetaAccionFinalAsistente()).toBe('Finalizar alta');
    component.form.controls.contrato.controls.relacionLaboral.setValue('HONORARIOS');
    expect(component.etiquetaAccionFinalAsistente()).toBe('Finalizar honorarios');
    component.finalizarOCompletar();

    expect(enviar).toHaveBeenCalled();
  });

  it('modo=basico en URL se normaliza a creación avanzada (fuera de producto)', async () => {
    const { component } = await setupFixture({ modo: 'basico' });

    expect(component.modo()).toBe('avanzado');
  });

  it('cerrar sin cambios vuelve al listado', async () => {
    const { component } = await setupFixture();

    component.cerrarAlta();

    expect(component.modalAccionAvanzada()).toBeNull();
    expect(TestBed.inject(Router).navigate).toHaveBeenCalled();
  });

  it('si finalizar falla se queda en la ficha, con el error y lo escrito', async () => {
    const { component } = await setupFixture();
    component.form.controls.datosPersonales.controls.nombres.setValue('Ana');
    component.form.markAsDirty();

    await component.enviarModoAvanzado();

    expect(component.mensajeError()).toBeTruthy();
    expect(component.mensajeExito()).toBeNull();
    expect(component.form.dirty).toBe(true);
    expect(component.form.controls.datosPersonales.controls.nombres.value).toBe('Ana');
    expect(TestBed.inject(Router).navigate).not.toHaveBeenCalled();
  });

  it('cerrar con cambios pregunta antes y no pierde lo escrito', async () => {
    const { component } = await setupFixture();
    component.form.controls.datosPersonales.controls.nombres.setValue('Ana');
    component.form.markAsDirty();

    component.cerrarAlta();

    expect(component.modalAccionAvanzada()).not.toBeNull();
    expect(TestBed.inject(Router).navigate).not.toHaveBeenCalled();
    expect(component.form.controls.datosPersonales.controls.nombres.value).toBe('Ana');
  });

  it('Siguiente con bloqueos: primario enfoca el primer fieldItem del modal', async () => {
    const { component, fixture } = await setupFixture();
    const scrollIntoView = vi.fn();
    HTMLElement.prototype.scrollIntoView = scrollIntoView;
    // Los specs comparten jsdom (isolate: false): sin restaurar, el focus() falso rompía
    // otros archivos que corrían después en el mismo worker (p. ej. QA-FOC-01 de dotación).
    const focus = vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(() => undefined);
    onTestFinished(() => focus.mockRestore());

    component.irAPestanaSiguiente();
    const firstPath = component.modalAccionAvanzada()?.fieldItems?.[0]?.controlPath;
    expect(firstPath).toBe('datosPersonales.rut');

    component.manejarPrimariaModalAccionAvanzada();
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => window.setTimeout(resolve, 120));
    fixture.detectChanges();

    expect(component.modalAccionAvanzada()).toBeNull();
    expect(component.pasoWizardActivo()).toBe(0);
    expect(
      fixture.nativeElement.querySelector(
        `[data-field-path="${firstPath}"]`,
      ),
    ).toBeTruthy();
    expect(scrollIntoView).toHaveBeenCalled();
    expect(focus).toHaveBeenCalled();
  });

  it('Siguiente con bloqueos: secundario continua con pendiente', async () => {
    const component = await setup();

    component.irAPestanaSiguiente();

    expect(component.modalAccionAvanzada()?.secondaryLabel).toBe('Continuar con pendiente');

    component.manejarSecundariaModalAccionAvanzada();

    expect(component.modalAccionAvanzada()).toBeNull();
    expect(component.pasoWizardActivo()).toBe(1);
  });

  it('el paso Contrato no pide activar la ficha ni deja en rojo el paso de jornada', async () => {
    const component = await setup();
    component.seleccionarPasoAsistente(2);

    component.irAPestanaSiguiente();

    const { contrato } = component.form.controls;
    const pedidos = component.modalAccionAvanzada()?.fieldItems?.map((item) => item.id) ?? [];
    expect(pedidos).toContain('contract.contract-type');
    expect(pedidos).not.toContain('employee.status');
    expect(contrato.controls.cargo.touched).toBe(true);
    expect(contrato.controls.idTipoJornada.touched).toBe(false);
    expect(contrato.controls.sueldoBase.touched).toBe(false);
  });

  it.each([
    ['una sola', [{ value: 7, label: 'Casa Matriz' }], 7],
    ['varias', [{ value: 7, label: 'Casa Matriz' }, { value: 8, label: 'Norte' }], null],
  ])('sucursal con %s en la empresa', async (_caso, sucursales, esperada) => {
    const component = await setup({ ...EMPTY_EMPLEADO_FORM_CATALOGOS, sucursales });
    await component.loadCatalogos();

    expect(component.form.controls.contrato.controls.idSucursal.value).toBe(esperada);
  });

  it('Siguiente mantiene fieldItems para foco sin listado embebido', async () => {
    const { component, fixture } = await setupFixture();

    component.irAPestanaSiguiente();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const modal = component.modalAccionAvanzada();
    expect(modal?.kind).toBe('next-step-review');
    expect(modal?.fieldItems?.length).toBeGreaterThan(1);
    expect(modal?.fieldItems?.[0]).toMatchObject({
      sectionTitle: 'Identificacion legal',
      actionLabel: 'Ir al campo',
      controlPath: 'datosPersonales.rut',
    });
    expect(modal?.message).toContain('Datos personales');
  });

  it('accion de pendiente del modal navega al paso y cierra el modal', async () => {
    const { component } = await setupFixture();
    component.seleccionarPasoAsistente(component.indicePasoResumenAsistente());

    await component.enviarFormulario();

    const bankItem = component
      .modalAccionAvanzada()
      ?.fieldItems?.find((item) => item.controlPath === 'bancario.idBanco');
    expect(bankItem).toBeTruthy();

    component.manejarItemCampoModalAvanzada(bankItem!);

    expect(component.modalAccionAvanzada()).toBeNull();
    expect(component.pasoWizardActivo()).toBe(7);
  });

  it('Guardar borrador usa MsgBox cuando falta validacion minima', async () => {
    const component = await setup();

    await component.onGuardarBorrador();

    const modal = component.modalAccionAvanzada();
    expect(modal?.kind).toBe('draft-invalid');
    expect(modal?.title).toBe('No se puede guardar el borrador');
    expect(modal?.sections?.length).toBe(1);
    expect(modal?.fieldItems?.length).toBeGreaterThan(0);
    expect(modal?.fieldItems?.[0]?.controlPath).toBe('datosPersonales.rut');
    expect(modal?.sections?.[0]?.items?.[0]).toMatch(/RUT/);
    expect(component.mensajeError()).toBeNull();
  });

  it('Guardar borrador persiste el mayor paso visitado aunque el activo sea el primero', async () => {
    const component = await setup(catalogoMinimoBorrador());
    component.modo.set('avanzado');
    component.catalogos.set(catalogoMinimoBorrador());
    const empleadosService = TestBed.inject(EmpleadosService) as unknown as {
      guardarBorradorAvanzado: ReturnType<typeof vi.fn>;
    };
    empleadosService.guardarBorradorAvanzado.mockResolvedValue({
      id: 123,
      pasoAltaAvanzada: 7,
    });
    component.form.patchValue({
      datosPersonales: {
        rut: '12.345.678-5',
        nombres: 'Test',
        apellidoPaterno: 'Borrador',
        fechaNacimiento: '1990-01-01',
        sexo: 'F',
        estadoCivil: 'SOLTERO',
        idPais: 1,
      },
      contacto: {
        email: 'borrador@test.cl',
        telefono: '56912345678',
      },
    } as never);

    component.seleccionarPasoAsistente(7);
    component.seleccionarPasoAsistente(0);
    await component.onGuardarBorrador();

    expect(empleadosService.guardarBorradorAvanzado).toHaveBeenCalledWith(
      null,
      expect.objectContaining({ rut: '12.345.678-5', estado: 'borrador' }),
      7,
    );
  });

  it('Finalizar alta usa MsgBox y no cambia de paso hasta elegir ir al bloqueo', async () => {
    const component = await setup();
    component.seleccionarPasoAsistente(8);

    await component.enviarFormulario();

    expect(component.pasoWizardActivo()).toBe(8);
    expect(component.modalAccionAvanzada()?.kind).toBe('finish-invalid');

    component.manejarPrimariaModalAccionAvanzada();

    expect(component.modalAccionAvanzada()).toBeNull();
    expect(component.pasoWizardActivo()).toBe(0);
  });

  it('Finalizar alta lista bloqueos de distintas secciones como campos accionables', async () => {
    const { component, fixture } = await setupFixture();
    component.seleccionarPasoAsistente(component.indicePasoResumenAsistente());

    await component.enviarFormulario();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const modal = component.modalAccionAvanzada();
    const sectionTitles = new Set(
      modal?.fieldItems?.map((item) => item.sectionTitle) ?? [],
    );
    expect(modal?.kind).toBe('finish-invalid');
    expect(modal?.fieldItems?.length).toBeGreaterThan(5);
    expect(sectionTitles.size).toBeGreaterThan(1);
    expect(modal?.sections?.[0]?.items ?? []).not.toContain('Además hay');
  });


  it('Boleta de honorarios omite pasos laborales dependientes en la navegacion lineal', async () => {
    const component = await setup();

    component.form.controls.contrato.controls.relacionLaboral.setValue('HONORARIOS');

    expect(component.secuenciaLinealAsistente()).toEqual([0, 1, 2, 3, 7, 9]);
    expect(component.tipoUiPasoAsistente(4)).toBe('no-aplica');
    expect(component.tipoUiPasoAsistente(5)).toBe('no-aplica');
    expect(component.tipoUiPasoAsistente(6)).toBe('no-aplica');
  });

  it('Boleta de honorarios incompleta bloquea finalizacion sin modal de borrador', async () => {
    const component = await setup();

    component.form.controls.contrato.controls.relacionLaboral.setValue('HONORARIOS');
    component.seleccionarPasoAsistente(8);

    await component.enviarFormulario();

    expect(component.modalAccionAvanzada()?.kind).toBe('finish-invalid');
    expect(component.modalAccionAvanzada()?.primaryAction).toBe('focus-first-blocking');
  });

  it('Confirmar honorarios mueve una etapa no aplicable al siguiente paso util', async () => {
    const component = await setup();
    await component.ngOnInit();

    component.seleccionarPasoAsistente(5);
    component.form.controls.contrato.controls.relacionLaboral.setValue('HONORARIOS');

    expect(component.modalAccionAvanzada()?.kind).toBe('honorarios-confirm');

    component.manejarPrimariaModalAccionAvanzada();

    expect(component.pasoWizardActivo()).toBe(7);
  });

  it('Pasar a honorarios quita el tope de gratificación proporcional', async () => {
    const component = await setup();
    await component.ngOnInit();
    const { controls } = component.form.controls.contrato;
    controls.gratificacionProporcional.setValue(true);

    component.seleccionarPasoAsistente(5);
    controls.relacionLaboral.setValue('HONORARIOS');

    expect(controls.gratificacionProporcional.value).toBe(false);
  });

  it('Boleta de honorarios completa muestra la ventana de éxito y su botón va al listado', async () => {
    const finalizarAltaAvanzadaExistente = vi.fn().mockResolvedValue(undefined);
    const catalogos = {
      ...EMPTY_EMPLEADO_FORM_CATALOGOS,
      tiposTrabajador: [
        { value: 1, label: 'DEPENDIENTE' },
        { value: 2, label: 'INDEPENDIENTE' },
      ],
      tiposJornada: [{ value: 20, label: 'Completa' }],
      monedas: [{ value: 1, label: 'CLP', codigo: 'CLP' }],
      bancos: [{ value: 5, label: 'Banco Test' }],
      tiposCuentaBancaria: [{ value: 6, label: 'Corriente' }],
      regimenesPrevisionales: [{ value: 202, label: 'NINGUNA' }],
    };
    const queryParamMapGet = vi.fn().mockReturnValue(null);
    await TestBed.configureTestingModule({
      imports: [FormEmpleadoComponent],
      providers: [
        {
          provide: EmpleadosService,
          useValue: {
            obtenerPorId: vi.fn(),
            guardarBorradorAvanzado: vi.fn(),
            finalizarAltaAvanzadaExistente,
            crear: vi.fn(),
            crearBasico: vi.fn(),
          },
        },
        {
          provide: EmpleadosCatalogosService,
          useValue: {
            obtenerFormulario: vi.fn().mockResolvedValue(catalogos),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: { get: queryParamMapGet } },
          },
        },
        { provide: Router, useValue: { navigate: vi.fn() } },
        {
          provide: ShellPageContextService,
          useValue: shellPageContextMock(),
        },
      ],
    }).compileComponents();

    const component = TestBed.createComponent(FormEmpleadoComponent).componentInstance;
    component.cargandoCatalogos.set(false);
    component.modo.set('avanzado');
    component.borradorPersonaId.set(99);
    component.catalogos.set(catalogos);
    await component.ngOnInit();

    component.form.patchValue({
      datosPersonales: {
        rut: '12.345.678-5',
        nombres: 'Prestador',
        apellidoPaterno: 'Honorarios',
        fechaNacimiento: '1990-01-01',
        sexo: 'M',
        estadoCivil: 'SOLTERO',
        idPais: 1,
      },
      contacto: {
        email: 'honorarios@test.local',
        telefono: '56912345678',
        direccion: 'Calle 1',
        idComuna: 100,
      },
    } as never);

    component.form.controls.contrato.controls.relacionLaboral.setValue('HONORARIOS');
    expect(component.modalAccionAvanzada()?.kind).toBe('honorarios-confirm');
    component.manejarPrimariaModalAccionAvanzada();

    component.form.patchValue({
      contrato: {
        cargo: 'Servicio consultoria E2E',
        fechaIngreso: '2024-06-01',
        sueldoBase: 500000,
        idMoneda: 1,
      },
      bancario: {
        idBanco: 5,
        idTipoCuentaBancaria: 6,
        numeroCuenta: '123456789012',
      },
    } as never);

    component.seleccionarPasoAsistente(component.indicePasoResumenAsistente());
    await component.enviarFormulario();

    expect(component.modalAccionAvanzada()?.kind).toBe('finish-confirm');
    expect(component.modalAccionAvanzada()?.primaryLabel).toBe('Finalizar honorarios');

    await component.manejarPrimariaModalAccionAvanzada();

    expect(finalizarAltaAvanzadaExistente).toHaveBeenCalledWith(
      99,
      expect.objectContaining({ relacionLaboral: 'HONORARIOS', tipoPrevision: 'NINGUNA' }),
    );
    expect(component.mensajeExito()).toBe('La ficha quedó activa.');

    // El botón de la ventana cierra el aviso y lleva al listado.
    component.manejarAccionExito();
    expect(component.mensajeExito()).toBeNull();
    expect(component.form.dirty).toBe(false);
    expect(TestBed.inject(Router).navigate).toHaveBeenLastCalledWith(['/empleados']);
  });

  it('Siguiente muestra MsgBox de coherencia y permite activar seguro de cesantía', async () => {
    const component = await setup();
    component.seleccionarPasoAsistente(3);
    component.form.patchValue({
      contrato: {
        tipoContrato: 'INDEFINIDO',
        idTipoJornada: 1,
        sueldoBase: 500000,
        idMoneda: 1,
        horasSemanales: 42,
        diasSemanales: 5,
        seguroCesantia: false,
      },
    } as never);

    component.irAPestanaSiguiente();

    expect(component.modalAccionAvanzada()?.kind).toBe('coherence-decision');
    expect(component.modalAccionAvanzada()?.primaryLabel).toBe('Activar seguro de cesantía');

    component.manejarPrimariaModalAccionAvanzada();

    expect(component.form.controls.contrato.controls.seguroCesantia.value).toBe(true);
    expect(component.pasoWizardActivo()).toBe(3);
  });

  it('Mantener revision de coherencia permite continuar sin cambiar el dato', async () => {
    const component = await setup();
    component.seleccionarPasoAsistente(3);
    component.form.patchValue({
      contrato: {
        tipoContrato: 'INDEFINIDO',
        idTipoJornada: 1,
        sueldoBase: 500000,
        idMoneda: 1,
        horasSemanales: 42,
        diasSemanales: 5,
        seguroCesantia: false,
      },
    } as never);

    component.irAPestanaSiguiente();
    component.manejarSecundariaModalAccionAvanzada();

    expect(component.form.controls.contrato.controls.seguroCesantia.value).toBe(false);
    expect(component.pasoWizardActivo()).toBe(4);
    expect(component.coherenciaResumenItems()).toContain('Seguro de Cesantía desactivado en contrato indefinido.');
  });

  it('honorarios con datos minimos deja el formulario valido tras confirmar modalidad', async () => {
    const component = await setup({
      ...EMPTY_EMPLEADO_FORM_CATALOGOS,
      tiposTrabajador: [
        { value: 1, label: 'DEPENDIENTE' },
        { value: 2, label: 'INDEPENDIENTE' },
      ],
      tiposJornada: [{ value: 20, label: 'Completa' }],
      monedas: [{ value: 1, label: 'CLP', codigo: 'CLP' }],
      bancos: [{ value: 5, label: 'Banco Test' }],
      tiposCuentaBancaria: [{ value: 6, label: 'Corriente' }],
      regimenesPrevisionales: [{ value: 202, label: 'NINGUNA' }],
    });

    await component.ngOnInit();

    component.form.patchValue({
      datosPersonales: {
        rut: '12.345.678-5',
        nombres: 'Prestador',
        apellidoPaterno: 'Honorarios',
        fechaNacimiento: '1990-01-01',
        sexo: 'M',
        estadoCivil: 'SOLTERO',
        idPais: 1,
      },
      contacto: {
        email: 'honorarios@test.local',
        telefono: '56912345678',
        direccion: 'Calle 1',
        idComuna: 100,
      },
      contrato: {
        cargo: 'Servicio consultoria E2E',
        fechaIngreso: '2024-06-01',
        sueldoBase: 500000,
        idMoneda: 1,
      },
      bancario: {
        idBanco: 5,
        idTipoCuentaBancaria: 6,
        numeroCuenta: '123456789012',
      },
    } as never);

    component.form.controls.contrato.controls.relacionLaboral.setValue('HONORARIOS');
    expect(component.modalAccionAvanzada()?.kind).toBe('honorarios-confirm');
    component.manejarPrimariaModalAccionAvanzada();

    expect(component.form.valid).toBe(true);
  });

  it('sincroniza tipo trabajador base desde relacion laboral', async () => {
    const component = await setup({
      ...EMPTY_EMPLEADO_FORM_CATALOGOS,
      tiposTrabajador: [
        { value: 1, label: 'DEPENDIENTE' },
        { value: 2, label: 'INDEPENDIENTE' },
      ],
    });

    await component.ngOnInit();

    expect(component.form.controls.contrato.controls.idTipoTrabajador.value).toBe(1);

    component.form.controls.contrato.controls.relacionLaboral.setValue('HONORARIOS');

    expect(component.form.controls.contrato.controls.idTipoTrabajador.value).toBe(2);
    expect(component.modalAccionAvanzada()?.kind).toBe('honorarios-confirm');

    component.manejarSecundariaModalAccionAvanzada();

    expect(component.form.controls.contrato.controls.relacionLaboral.value).toBe('CONTRATO');
    expect(component.form.controls.contrato.controls.idTipoTrabajador.value).toBe(1);
  });
});

describe('FormEmpleadoComponent - pendientes y recorrido', () => {
  beforeEach(() => {
    HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  async function setupAvanzado() {
    const queryParamMapGet = vi.fn().mockReturnValue(null);
    await TestBed.configureTestingModule({
      imports: [FormEmpleadoComponent],
      providers: [
        {
          provide: EmpleadosService,
          useValue: {
            obtenerPorId: vi.fn(),
            guardarBorradorAvanzado: vi.fn(),
            finalizarAltaAvanzadaExistente: vi.fn(),
            crear: vi.fn(),
            crearBasico: vi.fn(),
          },
        },
        {
          provide: EmpleadosCatalogosService,
          useValue: {
            obtenerFormulario: vi.fn().mockResolvedValue(EMPTY_EMPLEADO_FORM_CATALOGOS),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: { get: queryParamMapGet } },
          },
        },
        {
          provide: Router,
          useValue: { navigate: vi.fn(), url: '/empleados/nuevo' },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(FormEmpleadoComponent);
    const component = fixture.componentInstance;
    component.cargandoCatalogos.set(false);
    component.modo.set('avanzado');
    return { fixture, component };
  }

  it('pendientesAlta agrupa por paso los datos que faltan y separa las revisiones legales', async () => {
    const { component } = await setupAvanzado();
    component.form.patchValue({
      contrato: { cargo: 'Sin cargo', sueldoBase: 0, horasSemanales: 45, diasSemanales: 5, idMoneda: 1 },
    } as never);

    const { pasos, revisiones } = component.pendientesAlta();

    expect(pasos[0]).toMatchObject({ stepIndex: 0, label: 'Datos personales' });
    expect(pasos.every((paso) => paso.datos.length > 0)).toBe(true);
    expect(revisiones.length).toBeGreaterThan(0);
  });

  it('el recorrido muestra los 10 pasos y no marca faltantes antes de tiempo', async () => {
    const { fixture } = await setupAvanzado();
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelectorAll('.advanced-wizard-map__item')).toHaveLength(10);
    expect(host.querySelector('.advanced-wizard-map')?.textContent).not.toContain('Faltan datos');
  });

  it('al cambiar de paso enfoca el primer campo, no el botón de ayuda', async () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const { fixture, component } = await setupAvanzado();
    document.body.appendChild(fixture.nativeElement);
    onTestFinished(() => fixture.nativeElement.remove());
    component.seleccionarPasoAsistente(7);
    fixture.detectChanges();
    vi.runAllTimers();

    const activo = document.activeElement as HTMLElement;
    expect(activo.closest('.step-panel')).not.toBeNull();
    expect(activo.classList.contains('erp-field-help-tip__trigger')).toBe(false);
  });

  it('el recorrido dice con texto qué paso quedó con datos pendientes', async () => {
    const { fixture, component } = await setupAvanzado();
    component.pasosAsistenteIntentados.set(new Set([0]));
    component.seleccionarPasoAsistente(1);
    fixture.detectChanges();
    const pasos = (fixture.nativeElement as HTMLElement).querySelectorAll('.advanced-wizard-map__item');

    expect(pasos[0].querySelector('.advanced-wizard-map__state')?.textContent).toBe('Faltan datos');
    expect(pasos[0].getAttribute('aria-label')).toBe('Datos personales: Faltan datos');
    expect(pasos[1].getAttribute('aria-current')).toBe('step');
  });
});
