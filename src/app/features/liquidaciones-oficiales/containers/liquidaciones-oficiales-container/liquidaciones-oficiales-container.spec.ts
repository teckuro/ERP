import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideErpPermisosStub } from '../../../../core/auth/testing/erp-permisos.stub';
import { DocumentoLiquidacionService } from '../../../../core/services/documento-liquidacion.service';
import { PeriodoActivoService } from '../../../../core/services/periodo-activo.service';
import { ShellPageContextService } from '../../../../layout/shell-page-context.service';
import { EmpleadosService } from '../../../empleados/services/empleados.service';
import { crearNominaResumen } from '../../../nomina-mensual/models/nomina-periodo.models';
import { NominaPeriodoService } from '../../../nomina-mensual/services/nomina-periodo.service';
import { PlazosService } from '../../../vencimientos/services/plazos.service';
import { PreviredExportService } from '../../../previred/services/previred-export.service';
import type { LiquidacionTrabajador } from '../../models/liquidacion-oficial.model';
import { ImpresionLiquidacionesService } from '../../services/impresion-liquidaciones.service';
import { LiquidacionesOficialesService } from '../../services/liquidaciones-oficiales.service';
import { crearConcepto, crearLiquidacion } from '../../testing/liquidaciones.fixtures';
import { LiquidacionesOficialesContainer } from './liquidaciones-oficiales-container';

const evidenciaCalculo = { idCalculoPeriodo: 1, versionCalculo: 1, calculoVigente: true };
const nomina = (id: string, periodo: string, estado = 'liquidada') =>
  crearNominaResumen({
    id,
    periodo,
    estado: estado as 'liquidada',
    totalTrabajadores: 2,
    evidenciaCalculo,
  });
const version = (id: number, numero: number, activo: boolean) => ({
  idLiquidacionPeriodo: id,
  idCalculoPeriodo: 1,
  version: numero,
  activo,
  fechaGeneracion: '2026-11-28T12:00:00Z',
  totalTrabajadores: 2,
  totalHaberes: 2000,
  totalDescuentos: 400,
  totalLiquido: 1600,
});

const ANA = { idLiquidacionTrabajador: 1, idPersona: 1, nombreTrabajador: 'Ana Prueba' };
const BETO = {
  idLiquidacionTrabajador: 2,
  idPersona: 2,
  nombreTrabajador: 'Beto Prueba',
  estadoRevision: 'autorizada' as const,
};

describe('LiquidacionesOficialesContainer', () => {
  let fixture: ComponentFixture<LiquidacionesOficialesContainer>;
  let trabajadores: LiquidacionTrabajador[];
  let parametros: BehaviorSubject<Record<string, string>>;
  const service = {
    listarTrabajadoresLiquidacion: vi.fn(),
    obtenerDetalleTrabajador: vi.fn(),
    consultarHistorialRevisionTrabajador: vi.fn(),
    consultarHistorialRevisionPeriodo: vi.fn(),
    aplicarAccionLote: vi.fn(),
    listarConPagoPrevio: vi.fn(),
    listarPagosAnteriores: vi.fn(),
    guardarEstadoRevisionTrabajador: vi.fn(),
    ubicarLiquidacion: vi.fn(),
  };
  const nominas = {
    listarResumenes: vi.fn(),
    listarLiquidacionesNomina: vi.fn(),
    generarLiquidacionesNomina: vi.fn(),
  };
  const empleados = { listar: vi.fn() };
  const impresion = { preparar: vi.fn() };
  const leerPlazos = vi.fn();
  const navigate = vi.fn();

  beforeEach(() => {
    localStorage.clear();
    vi.resetAllMocks();
    trabajadores = [crearLiquidacion(ANA), crearLiquidacion(BETO)];
    parametros = new BehaviorSubject<Record<string, string>>({});
    leerPlazos.mockResolvedValue({ hoy: '2026-12-29', vencimientos: [], conNomina: true });
    service.listarTrabajadoresLiquidacion.mockImplementation(() => Promise.resolve(trabajadores));
    service.obtenerDetalleTrabajador.mockResolvedValue([crearConcepto()]);
    service.consultarHistorialRevisionTrabajador.mockResolvedValue({ eventos: [], emisiones: [] });
    service.listarConPagoPrevio.mockResolvedValue([]);
    service.listarPagosAnteriores.mockResolvedValue(new Map());
    service.aplicarAccionLote.mockImplementation((ids: number[]) =>
      Promise.resolve({ aceptadas: ids, rechazadas: [] }),
    );
    nominas.listarResumenes.mockResolvedValue([nomina('oct', '2026-10'), nomina('nov', '2026-11')]);
    nominas.listarLiquidacionesNomina.mockResolvedValue([
      version(22, 2, true),
      version(21, 1, false),
    ]);
    empleados.listar.mockResolvedValue([
      { id: 1, departamento: 'Ventas', cargo: 'Vendedor', rut: '11.111.111-1' },
    ]);
  });

  afterEach(() => localStorage.clear());

  async function crear(opciones: { soloConsulta?: boolean; mes?: string } = {}) {
    TestBed.configureTestingModule({
      imports: [LiquidacionesOficialesContainer],
      providers: [
        provideErpPermisosStub(opciones),
        { provide: LiquidacionesOficialesService, useValue: service },
        { provide: NominaPeriodoService, useValue: nominas },
        { provide: ImpresionLiquidacionesService, useValue: impresion },
        { provide: PlazosService, useValue: { leer: leerPlazos } },
        { provide: EmpleadosService, useValue: empleados },
        { provide: PreviredExportService, useValue: {} },
        {
          provide: DocumentoLiquidacionService,
          useValue: {
            obtenerEmpresaDocumento: vi.fn().mockResolvedValue({ razonSocial: 'Empresa Prueba' }),
          },
        },
        { provide: Router, useValue: { navigate } },
        { provide: ActivatedRoute, useValue: { queryParams: parametros } },
      ],
    });
    TestBed.inject(PeriodoActivoService).setPeriodoYm(opciones.mes ?? '2026-11');
    fixture = TestBed.createComponent(LiquidacionesOficialesContainer);
    await estable();
    return fixture.componentInstance;
  }

  /** Sin zone.js, `whenStable` no espera las promesas de los servicios simulados. */
  async function estable() {
    fixture.detectChanges();
    await new Promise((listo) => setTimeout(listo));
    fixture.detectChanges();
  }

  const host = () => fixture.nativeElement as HTMLElement;
  const texto = () => host().textContent?.replace(/\s+/g, ' ') ?? '';
  const porId = (id: string) => host().querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
  const cabecera = () => TestBed.inject(ShellPageContextService);
  async function tocar(id: string) {
    const boton = porId(id);
    expect(boton, id).toBeTruthy();
    boton!.click();
    await estable();
  }
  async function confirmar(etiqueta: string) {
    const boton = [...host().querySelectorAll<HTMLButtonElement>('app-message-box button')].find(
      (b) => b.textContent?.trim() === etiqueta,
    );
    expect(boton, etiqueta).toBeTruthy();
    boton!.click();
    await estable();
  }

  it('abre el mes de trabajo con la versión vigente y dice cuánto falta por pagar', async () => {
    await crear();
    expect(service.listarTrabajadoresLiquidacion).toHaveBeenCalledWith(22);
    expect(texto()).toContain('Ana Prueba');
    expect(texto()).toContain('Ventas');
    expect(cabecera().mes()?.etiqueta).toBe('Noviembre 2026');
    expect(cabecera().aviso()).toMatchObject({
      titulo: 'Quedan $1.600 por pagar',
      accion: { label: 'Autorizar 1 liquidación' },
    });
  });

  it('si no se pueden leer los plazos, oculta el calendario y sigue', async () => {
    leerPlazos.mockRejectedValue(new Error('caído'));
    await crear();
    expect(host().querySelector('app-regla-dias')).toBeNull();
    expect(texto()).toContain('Ana Prueba');
  });

  it('la flecha cambia el mes de todo el ERP', async () => {
    await crear();
    cabecera().mes()?.anterior?.();
    expect(navigate).toHaveBeenCalledWith(['/remuneraciones/liquidaciones'], {
      queryParams: { periodo: '2026-10' },
      replaceUrl: true,
    });
    parametros.next({ periodo: '2026-10' });
    await estable();
    expect(cabecera().mes()?.etiqueta).toBe('Octubre 2026');
    expect(TestBed.inject(PeriodoActivoService).periodoYm()).toBe('2026-10');
    expect(texto()).toContain('Ana Prueba');
    // Cambiar de mes no vuelve a pedir la lista de nóminas ni las fichas, y carga una sola vez.
    expect(nominas.listarResumenes).toHaveBeenCalledOnce();
    expect(empleados.listar).toHaveBeenCalledOnce();
    expect(nominas.listarLiquidacionesNomina).toHaveBeenCalledTimes(2);
  });

  it('un mes sin liquidaciones lo dice en vez de mostrar otro, y lleva al último que tiene', async () => {
    const pantalla = await crear({ mes: '2026-12' });
    expect(cabecera().mes()?.etiqueta).toBe('Diciembre 2026');
    expect(texto()).toContain('No hay nómina de diciembre 2026');
    expect(texto()).not.toContain('Ana Prueba');
    pantalla.seguirDesdeVacio();
    expect(navigate).toHaveBeenCalledWith(['/remuneraciones/liquidaciones'], {
      queryParams: { periodo: '2026-11' },
      replaceUrl: true,
    });
  });

  it('autoriza desde el panel, previa confirmación, y sigue en la misma liquidación', async () => {
    const pantalla = await crear();
    await tocar('ver-liquidacion');
    await tocar('liquidacion-autorizar');
    expect(service.aplicarAccionLote).not.toHaveBeenCalled();
    trabajadores = [crearLiquidacion({ ...ANA, estadoRevision: 'autorizada' }), trabajadores[1]];
    await confirmar('Autorizar');

    expect(service.aplicarAccionLote).toHaveBeenCalledWith([1], 'autorizar', undefined);
    expect(pantalla.avisoBreve()).toBe('1 liquidación autorizada');
    expect(porId('liquidacion-registrar_pago')).toBeTruthy();
  });

  it('marca a quien ya cobró con una versión anterior, en la fila y en su panel', async () => {
    service.listarPagosAnteriores.mockResolvedValue(
      new Map([[1, { version: 1, fecha: '2026-11-30', monto: 800 }]]),
    );
    await crear();
    const [, version, versiones] = service.listarPagosAnteriores.mock.calls[0];
    expect([version, versiones.length]).toEqual([2, 2]);
    expect(porId('pago-anterior')?.textContent).toContain('Con la versión 1');
    expect(cabecera().aviso()?.titulo).toBe('Quedan $800 por pagar');
    host()
      .querySelector<HTMLButtonElement>('[aria-label="Ver la liquidación de Ana Prueba"]')!
      .click();
    await estable();
    expect(porId('aviso-pago-anterior')?.textContent).toContain('No lo pague otra vez.');
  });

  it.each([
    ['todo', 800, false],
    ['una parte', 500, true],
  ])(
    'a quien ya cobró %s con otra versión, el panel ofrece pagar: %s, %s',
    async (_c, monto, ofrece) => {
      trabajadores = [crearLiquidacion({ ...ANA, estadoRevision: 'autorizada' }), trabajadores[1]];
      service.listarPagosAnteriores.mockResolvedValue(
        new Map([[1, { version: 1, fecha: '2026-11-30', monto }]]),
      );
      const pantalla = await crear();
      pantalla.ver(pantalla.filas().find((fila) => fila.id === 1)!);
      await estable();
      expect(porId('aviso-pago-anterior')).toBeTruthy();
      expect(!!porId('liquidacion-registrar_pago')).toBe(ofrece);
    },
  );

  it('avisa si el sueldo ya se pagó con una versión anterior', async () => {
    trabajadores = [crearLiquidacion({ ...ANA, estadoRevision: 'autorizada' }), trabajadores[1]];
    service.listarConPagoPrevio.mockResolvedValue([1]);
    await crear();
    cabecera().aviso()?.accion?.ejecutar();
    await estable();
    expect(service.listarConPagoPrevio).toHaveBeenCalledWith([1, 2]);
    expect(porId('pago-previo')?.textContent).toContain('Ya se pagó una versión anterior');
  });

  it('registra el pago de varias con forma y fecha', async () => {
    trabajadores = [crearLiquidacion({ ...ANA, estadoRevision: 'autorizada' }), trabajadores[1]];
    const pantalla = await crear();
    cabecera().aviso()?.accion?.ejecutar();
    await estable();
    expect(texto()).toContain('Registrar 2 pagos');
    await tocar('pago-registrar');

    const [ids, accion, pago] = service.aplicarAccionLote.mock.calls[0];
    expect([ids, accion]).toEqual([[1, 2], 'registrar_pago']);
    expect(pago).toEqual({ formaPago: 'transferencia', fechaPago: pantalla.hoy });
    expect(pantalla.panel()).toBeNull();
    expect(pantalla.avisoBreve()).toBe('2 pagos registrados');
  });

  it('si la base rechaza una fila dice cuál y por qué, sin cerrar el panel', async () => {
    const pantalla = await crear();
    service.aplicarAccionLote.mockResolvedValue({
      aceptadas: [],
      rechazadas: [{ id: 1, motivo: 'Transición no permitida.' }],
    });
    await tocar('ver-liquidacion');
    await tocar('liquidacion-autorizar');
    await confirmar('Autorizar');
    expect(pantalla.errorPanel()).toBe('Transición no permitida.');
    expect(pantalla.panelLiquidacion()?.id).toBe(1);
    expect(pantalla.avisoBreve()).toBe('');
  });

  it('un error al guardar se muestra traducido y libera la pantalla', async () => {
    const pantalla = await crear();
    service.aplicarAccionLote.mockRejectedValue({ code: '42501', message: 'row-level security' });
    await tocar('fila-autorizar');
    await confirmar('Autorizar');
    expect(pantalla.errorAccion()).toBeTruthy();
    expect(pantalla.errorAccion()).not.toContain('row-level');
    expect(pantalla.ocupado()).toBe(false);
  });

  it('guardó pero no pudo recargar: lo dice así', async () => {
    const pantalla = await crear();
    await tocar('fila-autorizar');
    service.listarTrabajadoresLiquidacion.mockRejectedValue(new Error('red'));
    await confirmar('Autorizar');
    expect(pantalla.errorCarga()).toContain('Se guardó, pero la lista no se actualizó.');
  });

  it('solicitar rectificación marca la liquidación y luego lleva a la nómina', async () => {
    trabajadores = [trabajadores[1]];
    const pantalla = await crear();
    await tocar('ver-liquidacion');
    await tocar('liquidacion-solicitar_rectificacion');
    trabajadores = [crearLiquidacion({ ...BETO, estadoRevision: 'rectificacion_solicitada' })];
    await confirmar('Solicitar rectificación');
    expect(service.guardarEstadoRevisionTrabajador).toHaveBeenCalledWith(
      2,
      'rectificacion_solicitada',
      'solicitar_rectificacion',
    );
    pantalla.cerrarPanel();
    await estable();
    await tocar('fila-rectificar_nomina');
    expect(navigate).toHaveBeenCalledWith(['/remuneraciones/nominas'], {
      queryParams: { rectificar: 'nov' },
    });
  });

  it('en solo consulta se puede ver e imprimir, pero no cambiar nada', async () => {
    await crear({ soloConsulta: true });
    expect(porId('fila-autorizar')).toBeNull();
    expect(porId('fila-registrar_pago')).toBeNull();
    expect(porId('fila-imprimir')).toBeTruthy();
    expect(cabecera().aviso()?.accion).toBeUndefined();
    await tocar('ver-liquidacion');
    expect(porId('liquidacion-autorizar')).toBeNull();
    expect(porId('liquidacion-solicitar_rectificacion')).toBeNull();
    expect(porId('liquidacion-imprimir')).toBeTruthy();
  });

  it('una versión superada es solo consulta y ofrece volver a la vigente', async () => {
    const pantalla = await crear();
    await pantalla.cambiarVersion(21);
    await estable();
    expect(service.listarTrabajadoresLiquidacion).toHaveBeenLastCalledWith(21);
    expect(porId('fila-autorizar')).toBeNull();
    expect(cabecera().aviso()?.accion?.label).toBe('Ver la versión 2');
  });

  it('con la nómina cerrada se autoriza y se paga: el cierre crea las liquidaciones', async () => {
    nominas.listarResumenes.mockResolvedValue([nomina('nov', '2026-11', 'cerrada')]);
    const pantalla = await crear();
    expect(porId('fila-autorizar')).toBeTruthy();
    expect(cabecera().aviso()?.accion?.label).toContain('Autorizar');
    await pantalla.cambiarVersion(21);
    await estable();
    expect(porId('fila-autorizar')).toBeNull();
  });

  it('una nómina anulada no admite cambios', async () => {
    nominas.listarResumenes.mockResolvedValue([nomina('nov', '2026-11', 'anulada')]);
    await crear();
    expect(porId('fila-autorizar')).toBeNull();
  });

  it('una nómina reabierta permite generar otra versión', async () => {
    nominas.listarResumenes.mockResolvedValue([nomina('nov', '2026-11', 'reabierta')]);
    nominas.generarLiquidacionesNomina.mockResolvedValue({ version: 3 });
    const pantalla = await crear();
    cabecera().aviso()?.accion?.ejecutar();
    await estable();
    expect(texto()).toContain('Generar la versión 3');
    await confirmar('Generar');
    expect(nominas.generarLiquidacionesNomina).toHaveBeenCalledWith('nov');
    expect(pantalla.avisoBreve()).toBe('Versión 3 generada');
  });

  it('imprimir registra primero y avisa lo que quedó fuera', async () => {
    const pantalla = await crear();
    impresion.preparar.mockResolvedValue({
      hojas: [],
      fallos: [{ nombre: 'Ana Prueba', motivo: 'No tiene detalle para imprimir.' }],
    });
    cabecera()
      .iconos()
      .find((icono) => icono.id === 'imprimir-todas')
      ?.ejecutar();
    await estable();
    expect(impresion.preparar).not.toHaveBeenCalled();
    await confirmar('Imprimir 2');
    expect(impresion.preparar.mock.calls[0][0]).toHaveLength(2);
    expect(pantalla.errorAccion()).toBe(
      'No se incluyó 1 de 2. Ana Prueba: No tiene detalle para imprimir.',
    );
    expect(pantalla.preparandoImpresion()).toBe(0);
  });

  it('un enlace a una liquidación abre su nómina, su versión y su panel una sola vez', async () => {
    service.ubicarLiquidacion.mockResolvedValue({ idNomina: 'oct', idLiquidacionPeriodo: 21 });
    parametros.next({ liquidacion: '2' });
    const pantalla = await crear();
    expect(cabecera().mes()?.etiqueta).toBe('Octubre 2026');
    expect(pantalla.idVersion()).toBe(21);
    expect(pantalla.panelLiquidacion()?.nombre).toBe('Beto Prueba');
    expect(TestBed.inject(PeriodoActivoService).periodoYm()).toBe('2026-10');

    // Actualizar la lista sigue en la nómina del enlace, sin abrir otra vez el panel.
    await pantalla.cargar(true);
    await estable();
    expect(pantalla.nomina()?.id).toBe('oct');
    expect(pantalla.panel()).toBeNull();
  });

  it('un enlace que ya no existe lo dice en vez de mostrar otra nómina', async () => {
    parametros.next({ nominaPeriodoId: 'borrada' });
    const pantalla = await crear();
    expect(pantalla.errorCarga()).toBe('Esta nómina no tiene liquidaciones o ya no existe.');
    expect(texto()).not.toContain('Ana Prueba');
  });

  it('sin nóminas liquidadas explica qué falta y lleva a Nóminas', async () => {
    nominas.listarResumenes.mockResolvedValue([nomina('dic', '2026-12', 'en_revision')]);
    const pantalla = await crear();
    expect(texto()).toContain('No hay nómina de noviembre 2026');
    pantalla.seguirDesdeVacio();
    expect(navigate).toHaveBeenCalledWith(['/remuneraciones/nominas']);
  });

  it('si falla la carga muestra el error y permite reintentar', async () => {
    nominas.listarResumenes.mockRejectedValueOnce(new Error('red'));
    const pantalla = await crear();
    expect(pantalla.errorCarga()).toBeTruthy();
    await pantalla.cargar(true);
    await estable();
    expect(pantalla.errorCarga()).toBe('');
    expect(texto()).toContain('Ana Prueba');
  });

  it('sin fichas de empleados el listado funciona igual', async () => {
    empleados.listar.mockRejectedValue(new Error('red'));
    await crear();
    expect(texto()).toContain('Ana Prueba');
    expect(texto()).toContain('Sin centro de costo');
  });

  it('descarta la respuesta de un mes que ya no se está viendo', async () => {
    await crear();
    let responder: (filas: LiquidacionTrabajador[]) => void = () => undefined;
    service.listarTrabajadoresLiquidacion.mockImplementationOnce(
      () => new Promise((listo) => (responder = listo)),
    );
    const lenta = fixture.componentInstance.cambiarVersion(21);
    await fixture.componentInstance.cambiarVersion(22);
    parametros.next({ nominaPeriodoId: 'oct' });
    await estable();
    responder([crearLiquidacion({ nombreTrabajador: 'Respuesta vieja' })]);
    await lenta;
    await estable();
    expect(texto()).not.toContain('Respuesta vieja');
    expect(fixture.componentInstance.cargando()).toBe(false);
  });
});
