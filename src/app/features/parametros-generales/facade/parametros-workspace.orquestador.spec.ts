import { ChangeDetectorRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { PeriodoActivoService } from '../../../core/services/periodo-activo.service';
import { ParametrosGeneralesService } from '../services/parametros-generales.service';
import { EmpresasService } from '../../empresas/services/empresas.service';
import { ParametrosPresentacionFacade } from './parametros-presentacion.facade';
import { ParametrosWorkspaceOrquestador } from './parametros-workspace.orquestador';
import { provideErpPermisosStub } from '../../../core/auth/testing/erp-permisos.stub';

describe('ParametrosWorkspaceOrquestador', () => {
  const setPeriodoYm = vi.fn();

  function crearOrquestador(
    periodo = '2026-05',
    opciones: { soloConsulta?: boolean; configAnterior?: { descuentosBasePorDia: boolean | null } | null } = {},
  ) {
    TestBed.configureTestingModule({
      providers: [
        provideErpPermisosStub({ soloConsulta: opciones.soloConsulta }),
        ParametrosPresentacionFacade,
        ParametrosWorkspaceOrquestador,
        {
          provide: ParametrosGeneralesService,
          useValue: {
            invalidarCache: vi.fn(),
            listarPeriodos: vi.fn().mockResolvedValue([]),
            listarPeriodosConDatosMensuales: vi.fn().mockResolvedValue([]),
            obtenerUltimaClienteConfigAnterior: vi
              .fn()
              .mockResolvedValue(opciones.configAnterior ?? null),
          },
        },
        {
          provide: EmpresasService,
          useValue: {
            obtenerDatosLaboralesEmpresaActiva: vi.fn().mockResolvedValue({
              idMutual: null,
              metodoDescuentoAusencias: 'BASE_30',
            }),
          },
        },
        {
          provide: PeriodoActivoService,
          useValue: { periodoYm: signal(periodo), setPeriodoYm },
        },
        {
          provide: ChangeDetectorRef,
          useValue: { markForCheck: vi.fn(), detectChanges: vi.fn() },
        },
      ],
    });

    const orq = TestBed.inject(ParametrosWorkspaceOrquestador);
    const presentacion = TestBed.inject(ParametrosPresentacionFacade);
    presentacion.seleccionarPeriodo(periodo);
    return orq;
  }

  it('gridPersistenceKey incluye el periodo seleccionado', () => {
    const orq = crearOrquestador('2026-03');
    expect(orq.gridPersistenceKey('parametros.ccaf')).toBe('parametros.ccaf.2026-03');
  });

  it('seleccionarPeriodo sincroniza el periodo global', async () => {
    setPeriodoYm.mockClear();
    const orq = crearOrquestador('2025-11');
    await orq.seleccionarPeriodo('2026-01');
    expect(setPeriodoYm).toHaveBeenCalledWith('2026-01');
  });

  it('inicializar con periodo de ruta sincroniza periodo global y formulario', async () => {
    setPeriodoYm.mockClear();
    const svc = {
      listarPeriodos: vi.fn().mockResolvedValue([]),
      listarPeriodosConDatosMensuales: vi.fn().mockResolvedValue([]),
      invalidarCache: vi.fn(),
      listar: vi.fn().mockResolvedValue([]),
      listarCatalogos: vi.fn().mockResolvedValue({}),
      obtenerPeriodoRemuneracion: vi.fn().mockResolvedValue(null),
      obtenerClienteConfig: vi.fn().mockResolvedValue(null),
      obtenerReferenciaVisualMensual: vi.fn().mockResolvedValue({}),
    };
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideErpPermisosStub(),
        ParametrosPresentacionFacade,
        ParametrosWorkspaceOrquestador,
        { provide: ParametrosGeneralesService, useValue: svc },
        {
          provide: EmpresasService,
          useValue: {
            obtenerDatosLaboralesEmpresaActiva: vi.fn().mockResolvedValue({
              idMutual: null,
              metodoDescuentoAusencias: 'BASE_30',
            }),
          },
        },
        {
          provide: PeriodoActivoService,
          useValue: { periodoYm: signal('2025-11'), setPeriodoYm },
        },
        {
          provide: ChangeDetectorRef,
          useValue: { markForCheck: vi.fn(), detectChanges: vi.fn() },
        },
      ],
    });
    const orq = TestBed.inject(ParametrosWorkspaceOrquestador);
    await orq.inicializar('2026-04');
    expect(setPeriodoYm).toHaveBeenCalledWith('2026-04');
    expect(orq.selectedPeriodo()).toBe('2026-04');
  });

  it('seleccionarTab delega en presentacion', () => {
    const orq = crearOrquestador();
    const presentacion = TestBed.inject(ParametrosPresentacionFacade);
    orq.seleccionarTab('salud');
    expect(presentacion.activeTab()).toBe('salud');
    expect(presentacion.activeArea()).toBe('catalogosVigencias');
  });

  it('avisa una sola vez por período cuando el mes no tiene carga oficial', () => {
    const orq = crearOrquestador();
    orq.isLoading.set(false);
    vi.spyOn(orq, 'periodoCargaEstado').mockReturnValue('referencia_anterior');
    expect(orq.avisoSinCargaOficial()?.titulo).toBe('Sin carga oficial del mes');

    orq.cerrarAvisoSinCargaOficial();
    expect(orq.avisoSinCargaOficial()).toBeNull();
  });

  it('no avisa cuando el mes ya tiene carga oficial', () => {
    const orq = crearOrquestador();
    orq.isLoading.set(false);
    vi.spyOn(orq, 'periodoCargaEstado').mockReturnValue('cargado');
    expect(orq.avisoSinCargaOficial()).toBeNull();
  });

  it('F-13: cambiar solo la CCAF marca cambios sin guardar y salir pide confirmación', async () => {
    const orq = crearOrquestador();
    orq.generalesEditando.set(true);
    expect(orq.tieneCambiosSinGuardar()).toBe(false);

    orq.seleccionarCcaf(3);
    expect(orq.tieneCambiosSinGuardar()).toBe(true);

    const salida = orq.confirmarSalida();
    expect(orq.dialogState()?.kind).toBe('confirmar-abandonar-edicion');
    expect(orq.dialogState()?.primaryLabel).toBe('Descartar y salir');

    orq.onDialogoAccionSecundaria();
    await expect(salida).resolves.toBe(false);
  });

  it('F-13: sin cambios, salir no pregunta', async () => {
    const orq = crearOrquestador();
    orq.generalesEditando.set(true);
    await expect(orq.confirmarSalida()).resolves.toBe(true);
    expect(orq.dialogState()).toBeNull();
  });

  it('F-13: descartar los cambios deja salir', async () => {
    const orq = crearOrquestador();
    orq.generalesEditando.set(true);
    orq.seleccionarCcaf(3);
    const salida = orq.confirmarSalida();
    orq.onDialogoAccionPrimaria();
    await expect(salida).resolves.toBe(true);
  });

  it('I-12: el éxito se informa en el cuadro de mensajes con el botón Cerrar', () => {
    const orq = crearOrquestador();
    orq['mostrarExitoSincronizacion'](false);
    expect(orq.dialogState()).toMatchObject({
      variant: 'success',
      title: 'Datos sincronizados',
      primaryLabel: 'Cerrar',
    });

    orq.onDialogoAccionPrimaria();
    expect(orq.dialogState()).toBeNull();
  });

  it('perfil consulta: no se le ofrece el aviso de diferencias, cuyos botones guardan', () => {
    const orq = crearOrquestador('2026-05', { soloConsulta: true });
    const comparar = vi.spyOn(orq, 'oficialComparacionResuelto');
    expect(orq.puedeEditarParametros()).toBe(false);

    orq['mostrarAvisoReconciliacionSiCorresponde']();

    expect(comparar).not.toHaveBeenCalled();
    expect(orq.dialogState()).toBeNull();
  });

  it('perfil con edición sí evalúa el aviso de diferencias', () => {
    const orq = crearOrquestador();
    const comparar = vi.spyOn(orq, 'oficialComparacionResuelto').mockReturnValue(null);

    orq['mostrarAvisoReconciliacionSiCorresponde']();

    expect(comparar).toHaveBeenCalled();
  });

  it('ausencias: elegir otra opción marca el formulario como modificado', () => {
    const orq = crearOrquestador();
    orq.generalesEditando.set(true);
    orq.setDescuentosBase(true);
    expect(orq.form.controls.descuentosBasePorDia.value).toBe(true);
    expect(orq.tieneCambiosSinGuardar()).toBe(true);
  });

  it('ausencias: sin modo edición no se puede cambiar el método', () => {
    const orq = crearOrquestador();
    orq.setDescuentosBase(true);
    expect(orq.form.controls.descuentosBasePorDia.value).toBe(false);
  });

  it('ausencias: cambiar el método respecto del mes anterior pide confirmar antes de guardar', async () => {
    const orq = crearOrquestador('2026-05', { configAnterior: { descuentosBasePorDia: false } });
    orq.generalesEditando.set(true);
    orq.setDescuentosBase(true);

    const pide = await orq['mostrarConfirmacionCambioMetodoAusenciasSiCorresponde']();

    expect(pide).toBe(true);
    expect(orq.dialogState()).toMatchObject({
      kind: 'confirmar-cambio-metodo-ausencias',
      primaryLabel: 'Cambiar método',
      secondaryLabel: 'Cancelar',
    });
    expect(orq.dialogState()?.message).toContain('En base a los días del mes');
  });

  it('ausencias: mantener el método del mes anterior guarda sin preguntar', async () => {
    const orq = crearOrquestador('2026-05', { configAnterior: { descuentosBasePorDia: false } });
    orq.generalesEditando.set(true);

    await expect(orq['mostrarConfirmacionCambioMetodoAusenciasSiCorresponde']()).resolves.toBe(false);
    expect(orq.dialogState()).toBeNull();
  });

  it('ausencias: sin mes anterior compara con el valor inicial de la ficha de la empresa', async () => {
    const orq = crearOrquestador('2026-05', { configAnterior: null });
    orq.datosLaboralesEmpresa.set({ idMutual: null, metodoDescuentoAusencias: 'BASE_30' });
    orq.generalesEditando.set(true);
    orq.setDescuentosBase(true);

    await expect(orq['mostrarConfirmacionCambioMetodoAusenciasSiCorresponde']()).resolves.toBe(true);
  });

  it('ausencias: una configuración nueva parte con el método de la ficha de la empresa', () => {
    const orq = crearOrquestador();
    orq.datosLaboralesEmpresa.set({ idMutual: null, metodoDescuentoAusencias: 'DIAS_MES' });
    orq['aplicarClienteConfigDraft'](null);
    expect(orq.form.controls.descuentosBasePorDia.value).toBe(true);
  });

  it('inicia en area Cierre del periodo', () => {
    const orq = crearOrquestador();
    expect(orq.activeArea()).toBe('cierrePeriodo');
  });

  it('money y decimal formatean valores nulos como guion', () => {
    const orq = crearOrquestador();
    expect(orq.money(null)).toBe('—');
    expect(orq.decimal(null)).toBe('—');
  });

  it('periodoBandaPendienteVisible oculta pendiente si ya viene en el detalle', () => {
    const orq = crearOrquestador();
    vi.spyOn(orq, 'cierrePendientePrincipal').mockReturnValue('Falta completar mutual.');
    vi.spyOn(orq, 'periodoEstadoDetalle').mockReturnValue('Período parcial. Falta completar mutual.');
    expect(orq.periodoBandaPendienteVisible()).toBe(false);
  });

  it('periodoBandaPendienteVisible muestra pendiente si aporta un texto distinto', () => {
    const orq = crearOrquestador();
    orq.activeArea.set('datosOficiales');
    vi.spyOn(orq, 'cierrePendientePrincipal').mockReturnValue('Completar configuración cliente.');
    vi.spyOn(orq, 'periodoEstadoDetalle').mockReturnValue('Período listo para revisar.');
    expect(orq.periodoBandaPendienteVisible()).toBe(true);
  });

  it('periodoBandaPendienteVisible no repite el pendiente en Cierre del período', () => {
    const orq = crearOrquestador();
    vi.spyOn(orq, 'cierrePendientePrincipal').mockReturnValue('Completar configuración cliente.');
    vi.spyOn(orq, 'periodoEstadoDetalle').mockReturnValue('Período listo para revisar.');
    expect(orq.periodoBandaPendienteVisible()).toBe(false);
  });

  it('cierreDetalleGrupo muestra primero el grupo con pendientes y lleva a su área', () => {
    const orq = crearOrquestador();
    const detalle = orq.cierreDetalleGrupo();
    expect(detalle.grupo.completo).toBe(false);
    expect(detalle.items.length).toBeGreaterThan(0);

    orq.elegirGrupoCierre('configuracionCliente');
    expect(orq.cierreDetalleGrupo().grupo.id).toBe('configuracionCliente');
    orq.abrirAreaGrupoCierre();
    expect(orq.activeArea()).toBe('configuracionCliente');
  });
});
