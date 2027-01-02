import { TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach, vi } from 'vitest';

import type {
  FilaTrabajadorMovimientos,
  ItemMovimientoTrabajador,
} from '../../../../../models/movimiento-nomina.models';
import type { FilaTrabajadorNominaResumen } from '../../../../../models/nomina-periodo.models';
import { NominaPeriodoService } from '../../../../../services/nomina-periodo.service';
import { HaberesDescuentosService } from '../../../../../../haberes-descuentos/services/haberes-descuentos.service';
import { NominaMensualV2PasoMovimientosComponent } from './nomina-mensual-v2-paso-movimientos.component';
import { RegistroMovimientosService } from '../../../../../novedades/services/registro-movimientos.service';
import { AuthService } from '../../../../../../../core/auth/auth.service';
import { NovedadesMensualesService } from '../../../../../novedades/services/novedades-mensuales.service';
import { provideErpPermisosStub } from '../../../../../../../core/auth/testing/erp-permisos.stub';

const CONCEPTOS_CATALOGO_MOCK = [
  {
    idConcepto: 9,
    codigo: 'BONO',
    nombre: 'Bono',
    tipo: 'HABER',
    naturaleza: null,
    imponible: true,
    tributable: true,
    codigoLre: null,
  },
  {
    idConcepto: 12,
    codigo: 'PRESTAMO',
    nombre: 'Préstamo',
    tipo: 'DESCUENTO',
    naturaleza: null,
    imponible: false,
    tributable: false,
    codigoLre: null,
  },
];

function dotacionMock(parcial: Partial<FilaTrabajadorNominaResumen> = {}): FilaTrabajadorNominaResumen {
  return {
    trabajadorId: 'tr-1',
    nombre: 'Carlos Soto',
    rut: '17.222.333-4',
    estado: 'listo',
    totalIncidenciasCriticas: 0,
    totalAdvertencias: 0,
    totalMovimientos: 1,
    tieneDatosBancarios: true,
    tieneDatosPrevisionales: true,
    ...parcial,
  };
}

function itemMock(parcial: Partial<ItemMovimientoTrabajador> = {}): ItemMovimientoTrabajador {
  return {
    itemId: 'cfg::tr-1::rec-1::BONO',
    origen: 'configurado',
    estado: 'pendiente',
    concepto: 'BONO',
    categoria: 'haber',
    monto: 1000,
    recurrenteId: 'rec-1',
    ...parcial,
  };
}

function filaMock(parcial: Partial<FilaTrabajadorMovimientos> = {}): FilaTrabajadorMovimientos {
  return {
    trabajadorId: 'tr-1',
    nombre: 'Carlos Soto',
    rut: '17.222.333-4',
    cargo: 'Operario',
    centroCosto: 'CC',
    totalHaberes: 0,
    totalDescuentos: 0,
    cuentaAusencias: 0,
    cuentaInformativos: 0,
    cuentaPendientes: 0,
    cuentaAplicados: 0,
    cuentaOmitidos: 0,
    cuentaManualesAplicados: 0,
    items: [],
    ...parcial,
  };
}

const registro = { registrar: vi.fn() };

function configurarTestBed(
  servicio: Record<string, unknown>,
  haberesDescuentos: Record<string, unknown> = {
    listarConceptos: vi.fn().mockResolvedValue(CONCEPTOS_CATALOGO_MOCK),
  },
): void {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideErpPermisosStub(),
      { provide: NominaPeriodoService, useValue: servicio },
      { provide: NovedadesMensualesService, useValue: {} },
      { provide: RegistroMovimientosService, useValue: registro },
      { provide: AuthService, useValue: { currentUser: () => ({ id: 'usuario-1' }) } },
      { provide: HaberesDescuentosService, useValue: haberesDescuentos },
    ],
  });
}

describe('NominaMensualV2PasoMovimientosComponent (UI unificada)', () => {
  let servicio: Record<string, unknown>;

  const RESUMEN_VACIO = {
    trabajadoresConMovimientos: 0,
    trabajadoresConPendientes: 0,
    totalHaberes: 0,
    totalDescuentos: 0,
    totalPendientes: 0,
    totalAplicados: 0,
  };

  beforeEach(() => {
    servicio = {
      filtrarMovimientosPorTrabajador: vi.fn().mockResolvedValue({ filas: [], total: 0 }),
      obtenerResumenMovimientos: vi.fn().mockResolvedValue(RESUMEN_VACIO),
      listarItemsMovimientosDeTrabajador: vi.fn().mockResolvedValue([]),
      filtrarDotacion: vi.fn().mockResolvedValue({
        filas: [
          dotacionMock({ trabajadorId: 'tr-1', nombre: 'Carlos Soto', rut: '17.222.333-4' }),
          dotacionMock({ trabajadorId: 'tr-2', nombre: 'María Rojas', rut: '18.444.555-6' }),
        ],
        total: 2,
      }),
      aplicarRecurrentesANomina: vi.fn().mockResolvedValue([]),
      aplicarRecurrentesDeTrabajador: vi.fn().mockResolvedValue([]),
      aplicarRecurrenteIndividual: vi.fn().mockResolvedValue(null),
      omitirMovimiento: vi.fn().mockResolvedValue(undefined),
      aplicarMovimiento: vi.fn().mockResolvedValue(undefined),
      eliminarMovimientoManual: vi.fn().mockResolvedValue(undefined),
      agregarMovimientoManual: vi.fn().mockResolvedValue(undefined),
    };
  });

  it('cargar() hidrata filasTrabajadores y stats desde el servidor (BKL-02)', async () => {
    const filas = [
      filaMock({ trabajadorId: 'tr-1', cuentaPendientes: 2, itemsCargados: false, cuentaItems: 2 }),
      filaMock({ trabajadorId: 'tr-2', nombre: 'María Rojas', totalHaberes: 5000, cuentaAplicados: 1 }),
    ];
    (servicio['filtrarMovimientosPorTrabajador'] as ReturnType<typeof vi.fn>).mockResolvedValue({
      filas,
      total: 2,
    });
    (servicio['obtenerResumenMovimientos'] as ReturnType<typeof vi.fn>).mockResolvedValue({
      ...RESUMEN_VACIO,
      trabajadoresConPendientes: 1,
      totalHaberes: 5000,
      totalPendientes: 2,
      totalAplicados: 1,
    });

    configurarTestBed(servicio);
    const fixture = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent);
    fixture.componentRef.setInput('nominaPeriodoId', 'np-1');
    const cmp = fixture.componentInstance;

    await cmp.cargar();

    expect(servicio['filtrarMovimientosPorTrabajador']).toHaveBeenCalledWith(
      'np-1',
      {},
      expect.objectContaining({ page: 1, pageSize: 25 }),
    );
    expect(cmp.filasTrabajadores()).toEqual(filas);
    expect(cmp.totalFiltrado()).toBe(2);
    expect(cmp.statsGlobales().trabajadoresConPendientes).toBe(1);
    expect(cmp.statsGlobales().totalHaberes).toBe(5000);
  });

  it('CTA "Cargar todos los pendientes" deshabilitado cuando no hay pendientes', async () => {
    configurarTestBed(servicio);
    const fixture = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent);
    fixture.componentRef.setInput('nominaPeriodoId', 'np-1');
    const cmp = fixture.componentInstance;
    await cmp.cargar();

    expect(cmp.hayPendientesGlobales()).toBe(false);
    expect(cmp.statsGlobales().totalPendientes).toBe(0);
  });

  it('sin nómina activa, «Agregar movimiento» no abre el modal', () => {
    configurarTestBed(servicio);
    const fixture = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent);
    const abrir = vi.spyOn(fixture.componentInstance, 'abrirModalManual');
    fixture.detectChanges();

    const nativo = fixture.nativeElement as HTMLElement;
    // «Agregar movimiento» vive en la barra de la grilla, no sobre la pantalla.
    const boton = nativo.querySelector<HTMLButtonElement>('app-data-grid .data-grid-primary-action');
    boton?.click();

    expect(boton === null || boton.disabled).toBe(true);
    expect(abrir).not.toHaveBeenCalled();
  });

  it('manejarConsultaServidor traduce filtros de grilla y recarga la página', async () => {
    configurarTestBed(servicio);
    const fixture = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent);
    fixture.componentRef.setInput('nominaPeriodoId', 'np-1');
    const cmp = fixture.componentInstance;

    await cmp.manejarConsultaServidor({
      page: 2,
      pageSize: 50,
      filterValues: { estado: 'con-pendientes', buscar: ' ana ' },
    });

    expect(servicio['filtrarMovimientosPorTrabajador']).toHaveBeenLastCalledWith(
      'np-1',
      { estado: 'con-pendientes', busqueda: 'ana' },
      expect.objectContaining({ page: 2, pageSize: 50 }),
    );
  });

  it('abrir el detalle sin items los hidrata vía listarItemsMovimientosDeTrabajador', async () => {
    const fila = filaMock({ trabajadorId: 'tr-1', itemsCargados: false, cuentaItems: 1 });
    (servicio['filtrarMovimientosPorTrabajador'] as ReturnType<typeof vi.fn>).mockResolvedValue({
      filas: [fila],
      total: 1,
    });
    const items = [itemMock({ estado: 'aplicado', movimientoNominaId: 'mov-1' })];
    (servicio['listarItemsMovimientosDeTrabajador'] as ReturnType<typeof vi.fn>).mockResolvedValue(items);

    configurarTestBed(servicio);
    const fixture = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent);
    fixture.componentRef.setInput('nominaPeriodoId', 'np-1');
    const cmp = fixture.componentInstance;
    await cmp.cargar();

    await cmp.abrirDetalle(cmp.filasTrabajadores()[0]);

    expect(servicio['listarItemsMovimientosDeTrabajador']).toHaveBeenCalledWith('np-1', 'tr-1');
    const actualizada = cmp.filasTrabajadores()[0];
    expect(actualizada.items).toEqual(items);
    expect(actualizada.itemsCargados).toBe(true);
  });

  describe('lo registrado en Movimientos', () => {
    const abrir = async (periodo: string | null, novedades = vi.fn()) => {
      (servicio['filtrarMovimientosPorTrabajador'] as ReturnType<typeof vi.fn>).mockResolvedValue({
        filas: [filaMock({ trabajadorId: '10', itemsCargados: false })],
        total: 1,
      });
      (
        servicio['listarItemsMovimientosDeTrabajador'] as ReturnType<typeof vi.fn>
      ).mockResolvedValue([]);
      configurarTestBed(servicio);
      TestBed.overrideProvider(NovedadesMensualesService, {
        useValue: { listarNovedadesPeriodoYPersona: novedades },
      });
      const fixture = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent);
      fixture.componentRef.setInput('nominaPeriodoId', 'np-1');
      fixture.componentRef.setInput('periodoRegistrados', periodo);
      const cmp = fixture.componentInstance;
      await cmp.cargar();
      await cmp.abrirDetalle(cmp.filasTrabajadores()[0]);
      return cmp;
    };

    it('la licencia del mes aparece en el detalle de la persona', async () => {
      const novedades = vi.fn().mockResolvedValue([
        {
          idNovedad: 7,
          idConcepto: null,
          categoria: 'licencia_permiso',
          tipoMovimiento: 'informativo',
          codigoMotivoAusencia: 'LICENCIA_MEDICA',
          cantidad: 5,
          unidad: 'dias',
          monto: null,
          fechaEvento: '2026-12-21',
          estado: 'aprobada',
        },
      ]);
      const cmp = await abrir('2026-12', novedades);
      expect(novedades).toHaveBeenCalledWith('2026-12', 10);
      expect(cmp.filaDetalle()?.items.map((i) => i.origen)).toEqual(['registrado']);
    });

    it('un anticipo no los consulta, porque su cálculo no los usa', async () => {
      const novedades = vi.fn();
      const cmp = await abrir(null, novedades);
      expect(novedades).not.toHaveBeenCalled();
      expect(cmp.filaDetalle()?.items).toEqual([]);
    });

    it('si no se pueden leer, avisa en vez de mostrar que no hay', async () => {
      const cmp = await abrir('2026-12', vi.fn().mockRejectedValue(new Error('sin red')));
      expect(cmp.error()).not.toBeNull();
      expect(cmp.filaDetalle()).toBeNull();
    });
  });

  it('el panel se cierra si el trabajador sale de la página', async () => {
    (servicio['filtrarMovimientosPorTrabajador'] as ReturnType<typeof vi.fn>).mockResolvedValue({
      filas: [],
      total: 0,
    });
    configurarTestBed(servicio);
    const fixture = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent);
    fixture.componentRef.setInput('nominaPeriodoId', 'np-1');
    const cmp = fixture.componentInstance;
    cmp.trabajadorDetalle.set('tr-1');

    await cmp.cargar();

    expect(cmp.trabajadorDetalle()).toBeNull();
  });

  it('cargarPendientesGlobales delega en aplicarRecurrentesANomina y compone mensaje humano', async () => {
    (servicio['aplicarRecurrentesANomina'] as ReturnType<typeof vi.fn>).mockResolvedValue([
      { id: 'a', estado: 'aplicado' },
      { id: 'b', estado: 'aplicado' },
    ]);
    configurarTestBed(servicio);
    const fixture = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent);
    fixture.componentRef.setInput('nominaPeriodoId', 'np-1');
    const cmp = fixture.componentInstance;

    await cmp.cargarPendientesGlobales();

    expect(servicio['aplicarRecurrentesANomina']).toHaveBeenCalledWith('np-1');
    expect(cmp.mensaje()).toMatch(/Se cargaron 2 movimientos/);
    expect(cmp.error()).toBeNull();
  });

  it('cargarPendientesGlobales muestra "sin pendientes" cuando no aplica nada', async () => {
    (servicio['aplicarRecurrentesANomina'] as ReturnType<typeof vi.fn>).mockResolvedValue([]);
    configurarTestBed(servicio);
    const fixture = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent);
    fixture.componentRef.setInput('nominaPeriodoId', 'np-1');
    const cmp = fixture.componentInstance;

    await cmp.cargarPendientesGlobales();
    expect(cmp.mensaje()).toBe('No había pendientes por cargar.');
  });

  it('cargarPendientesDeTrabajador llama al servicio con el trabajadorId correcto', async () => {
    (servicio['aplicarRecurrentesDeTrabajador'] as ReturnType<typeof vi.fn>).mockResolvedValue([
      { id: 'a', estado: 'aplicado' },
    ]);
    configurarTestBed(servicio);
    const fixture = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent);
    fixture.componentRef.setInput('nominaPeriodoId', 'np-1');
    const cmp = fixture.componentInstance;

    await cmp.cargarPendientesDeTrabajador('tr-77');

    expect(servicio['aplicarRecurrentesDeTrabajador']).toHaveBeenCalledWith('np-1', 'tr-77');
    expect(cmp.mensaje()).toBe('Se cargó 1 movimiento al trabajador.');
  });

  describe('acciones por item', () => {
    it('cargarItem llama aplicarRecurrenteIndividual con (nominaId, trabajadorId, recurrenteId)', async () => {
      configurarTestBed(servicio);
      const fixture = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent);
      fixture.componentRef.setInput('nominaPeriodoId', 'np-1');
      const cmp = fixture.componentInstance;
      const item = itemMock({ estado: 'pendiente', recurrenteId: 'rec-9' });

      await cmp.cargarItem(item, 'tr-3');

      expect(servicio['aplicarRecurrenteIndividual']).toHaveBeenCalledWith('np-1', 'tr-3', 'rec-9');
    });

    it('cargarItem ignora items que no están pendientes', async () => {
      configurarTestBed(servicio);
      const fixture = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent);
      fixture.componentRef.setInput('nominaPeriodoId', 'np-1');
      const cmp = fixture.componentInstance;
      const item = itemMock({ estado: 'aplicado', movimientoNominaId: 'mov-1' });

      await cmp.cargarItem(item, 'tr-1');
      expect(servicio['aplicarRecurrenteIndividual']).not.toHaveBeenCalled();
    });

    it('omitirItem llama omitirMovimiento con el movimientoNominaId', async () => {
      configurarTestBed(servicio);
      const fixture = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent);
      const cmp = fixture.componentInstance;
      await cmp.omitirItem(itemMock({ estado: 'aplicado', movimientoNominaId: 'mov-1' }));
      expect(servicio['omitirMovimiento']).toHaveBeenCalledWith('mov-1');
    });

    it('reaplicarItem llama aplicarMovimiento', async () => {
      configurarTestBed(servicio);
      const fixture = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent);
      const cmp = fixture.componentInstance;
      await cmp.reaplicarItem(itemMock({ estado: 'omitido', movimientoNominaId: 'mov-2' }));
      expect(servicio['aplicarMovimiento']).toHaveBeenCalledWith('mov-2');
    });

    it('eliminarItemManual solo opera con items manuales', async () => {
      configurarTestBed(servicio);
      const fixture = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent);
      const cmp = fixture.componentInstance;

      await cmp.eliminarItemManual(
        itemMock({ origen: 'manual', estado: 'aplicado', movimientoNominaId: 'mov-3' }),
      );
      expect(servicio['eliminarMovimientoManual']).toHaveBeenCalledWith('mov-3');

      (servicio['eliminarMovimientoManual'] as ReturnType<typeof vi.fn>).mockClear();

      await cmp.eliminarItemManual(
        itemMock({ origen: 'configurado', estado: 'aplicado', movimientoNominaId: 'mov-4' }),
      );
      expect(servicio['eliminarMovimientoManual']).not.toHaveBeenCalled();
    });
  });

  describe('modal manual', () => {
    it('abrirModalManual marca el flag y preselecciona trabajador opcional', () => {
      configurarTestBed(servicio);
      const fixture = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent);
      const cmp = fixture.componentInstance;

      cmp.abrirModalManual('tr-99');
      expect(cmp.modalManualAbierto()).toBe(true);
      expect(cmp.borradorManual().trabajadorId).toBe('tr-99');

      cmp.cerrarModalManual();
      expect(cmp.modalManualAbierto()).toBe(false);
    });

    it('crearMovimientoManual exige concepto del catálogo para haberes (F08)', async () => {
      configurarTestBed(servicio);
      const fixture = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent);
      fixture.componentRef.setInput('nominaPeriodoId', 'np-1');
      const cmp = fixture.componentInstance;
      const cabecera = vi.fn();
      cmp.nominaCabeceraCambiada.subscribe(cabecera);
      cmp.abrirModalManual('tr-1');
      cmp.actualizarMontoManual(5000);

      // Sin concepto seleccionado: no guarda.
      await cmp.crearMovimientoManual();
      expect(servicio['agregarMovimientoManual']).not.toHaveBeenCalled();

      cmp.conceptosCatalogo.set(CONCEPTOS_CATALOGO_MOCK);
      cmp.elegirConcepto('cat:9');
      await cmp.crearMovimientoManual();

      expect(servicio['agregarMovimientoManual']).toHaveBeenCalledWith(
        expect.objectContaining({
          nominaPeriodoId: 'np-1',
          trabajadorId: 'tr-1',
          tipo: 'BONO',
          categoria: 'haber',
          conceptoId: 9,
          monto: 5000,
          estado: 'aplicado',
        }),
      );
      // El cálculo pierde vigencia: la cabecera se vuelve a leer una sola vez, al guardar.
      expect(cabecera).toHaveBeenCalledTimes(1);
      expect(cmp.modalManualAbierto()).toBe(false);
      expect(cmp.mensaje()).toBe('Movimiento agregado a la nómina.');
    });

    describe('ausencia', () => {
      function abrirAusencia() {
        configurarTestBed(servicio);
        const fixture = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent);
        fixture.componentRef.setInput('nominaPeriodoId', 'np-1');
        fixture.componentRef.setInput('periodoRegistrados', '2026-12');
        const cmp = fixture.componentInstance;
        cmp.abrirModalManual('7');
        cmp.elegirConcepto('op:AUSENCIA');
        return cmp;
      }

      beforeEach(() => registro.registrar.mockReset());

      it('pide motivo y fechas antes de guardar', async () => {
        const cmp = abrirAusencia();
        expect(cmp.erroresAusencia()).toEqual({});
        await cmp.crearMovimientoManual();
        expect(Object.keys(cmp.erroresAusencia())).toEqual(['motivo', 'desde', 'hasta']);
        expect(registro.registrar).not.toHaveBeenCalled();
      });

      it('queda en Movimientos con sus días, no como un monto suelto de la nómina', async () => {
        registro.registrar.mockResolvedValue({ guardados: 1, fallos: [] });
        const cmp = abrirAusencia();
        const cabecera = vi.fn();
        cmp.nominaCabeceraCambiada.subscribe(cabecera);
        cmp.cambiarAusencia({
          motivo: 'AUSENCIA_INJUSTIFICADA',
          desde: '2026-12-10',
          hasta: '2026-12-11',
        });
        await cmp.crearMovimientoManual();
        expect(registro.registrar).toHaveBeenCalledWith(
          expect.objectContaining({
            tipo: 'ausencia',
            personas: [7],
            motivo: 'AUSENCIA_INJUSTIFICADA',
            desde: '2026-12-10',
            hasta: '2026-12-11',
          }),
          { periodo: '2026-12', usuario: 'usuario-1', concepto: null },
        );
        expect(servicio['agregarMovimientoManual']).not.toHaveBeenCalled();
        expect(cmp.modalManualAbierto()).toBe(false);
        expect(cabecera).toHaveBeenCalledTimes(1);
      });

      it('si no se puede, dice por qué y conserva lo escrito', async () => {
        registro.registrar.mockResolvedValue({
          guardados: 0,
          fallos: [{ idPersona: 7, motivo: 'Ya tiene registrado' }],
        });
        const cmp = abrirAusencia();
        cmp.cambiarAusencia({ motivo: 'PERMISO_LEGAL', desde: '2026-12-10', hasta: '2026-12-10' });
        await cmp.crearMovimientoManual();
        expect(cmp.errorManual()).toBe('Ya tiene registrado');
        expect(cmp.modalManualAbierto()).toBe(true);
        expect(cmp.ausencia().desde).toBe('2026-12-10');
      });

      it('en un anticipo no se ofrece', () => {
        const ofrecidas = (periodo: string | null) => {
          configurarTestBed(servicio);
          const fixture = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent);
          fixture.componentRef.setInput('periodoRegistrados', periodo);
          return fixture.componentInstance.opcionesConcepto().map((opcion) => opcion.value);
        };
        expect(ofrecidas('2026-12')).toContain('op:AUSENCIA');
        expect(ofrecidas(null)).not.toContain('op:AUSENCIA');
      });
    });

    it('al elegir un concepto toma su categoría; al quitarlo, no deja guardar', () => {
      configurarTestBed(servicio);
      const fixture = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent);
      const cmp = fixture.componentInstance;
      cmp.conceptosCatalogo.set(CONCEPTOS_CATALOGO_MOCK);
      cmp.abrirModalManual('tr-1');
      cmp.actualizarMontoManual(5000);

      cmp.elegirConcepto('cat:12');
      expect(cmp.borradorManual()).toMatchObject({ categoria: 'descuento', conceptoId: 12 });
      expect(cmp.puedeGuardarManual()).toBe(true);

      cmp.elegirConcepto(null);
      expect(cmp.puedeGuardarManual()).toBe(false);
    });

    it('un haber sin monto no se puede guardar', () => {
      configurarTestBed(servicio);
      const cmp = TestBed.createComponent(
        NominaMensualV2PasoMovimientosComponent,
      ).componentInstance;
      cmp.conceptosCatalogo.set(CONCEPTOS_CATALOGO_MOCK);
      cmp.abrirModalManual('tr-1');
      cmp.elegirConcepto('cat:9');
      expect(cmp.puedeGuardarManual()).toBe(false);

      cmp.actualizarMontoManual(0);
      expect(cmp.puedeGuardarManual()).toBe(false);
    });

    it('crearMovimientoManual no llama al servicio si no hay trabajadorId', async () => {
      configurarTestBed(servicio);
      const fixture = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent);
      fixture.componentRef.setInput('nominaPeriodoId', 'np-1');
      const cmp = fixture.componentInstance;
      cmp.abrirModalManual();

      await cmp.crearMovimientoManual();
      expect(servicio['agregarMovimientoManual']).not.toHaveBeenCalled();
    });
  });

  it('la cabecera ofrece cargar los pendientes, solo si los hay y el perfil puede editar', async () => {
    configurarTestBed(servicio);
    const cmp = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent).componentInstance;
    expect(cmp.accionPropia()).toBeNull();

    cmp.resumen.set({ ...RESUMEN_VACIO, totalPendientes: 3 });
    expect(cmp.accionPropia()).toMatchObject({ etiqueta: 'Cargar 3 pendientes', bloqueada: null });
  });

  describe('puedeContinuar() / avanzar()', () => {
    async function crearCargado() {
      configurarTestBed(servicio);
      const fixture = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent);
      fixture.componentRef.setInput('nominaPeriodoId', 'np-1');
      await fixture.componentInstance.cargar();
      return fixture;
    }

    it('un mes sin ningún movimiento deja continuar', async () => {
      const fixture = await crearCargado();
      expect(fixture.componentInstance.puedeContinuar()).toEqual({ ok: true });
    });

    it('con pendientes y nada cargado no deja continuar y dice por qué', async () => {
      (servicio['obtenerResumenMovimientos'] as ReturnType<typeof vi.fn>).mockResolvedValue({
        ...RESUMEN_VACIO,
        totalPendientes: 2,
      });
      const fixture = await crearCargado();
      expect(fixture.componentInstance.puedeContinuar()).toEqual({
        ok: false,
        razon: 'Cargue los movimientos pendientes antes de continuar.',
      });
    });

    it('antes de cargar el resumen no deja continuar', () => {
      configurarTestBed(servicio);
      const fixture = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent);
      expect(fixture.componentInstance.puedeContinuar().ok).toBe(false);
    });

    it('si el resumen falla, el cero inicial no cuenta como «sin movimientos»', async () => {
      (servicio['obtenerResumenMovimientos'] as ReturnType<typeof vi.fn>).mockRejectedValue(
        new Error('red caída'),
      );
      const fixture = await crearCargado();
      expect(fixture.componentInstance.puedeContinuar().ok).toBe(false);
    });

    it('al cambiar de nómina, el resumen de la anterior no sirve', async () => {
      const fixture = await crearCargado();
      fixture.componentRef.setInput('nominaPeriodoId', 'np-2');
      expect(fixture.componentInstance.puedeContinuar().ok).toBe(false);
    });

    it('retorna ok:true cuando el resumen global reporta aplicados', async () => {
      (servicio['obtenerResumenMovimientos'] as ReturnType<typeof vi.fn>).mockResolvedValue({
        ...RESUMEN_VACIO,
        totalAplicados: 1,
      });
      configurarTestBed(servicio);
      const fixture = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent);
      fixture.componentRef.setInput('nominaPeriodoId', 'np-1');
      const cmp = fixture.componentInstance;
      await cmp.cargar();
      expect(cmp.puedeContinuar()).toEqual({ ok: true });
    });

    it('avanzar() devuelve el mismo resultado que puedeContinuar()', async () => {
      configurarTestBed(servicio);
      const fixture = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent);
      const cmp = fixture.componentInstance;
      cmp.aplicando.set(true);

      const r = await cmp.avanzar();
      expect(r).toEqual({ ok: false, razon: 'Hay movimientos aplicándose.' });
    });
  });

  describe('cache de identidades (compat con specs previos)', () => {
    it('hidrata cache al cargar', async () => {
      (servicio['filtrarMovimientosPorTrabajador'] as ReturnType<typeof vi.fn>).mockResolvedValue({
        filas: [
          filaMock({ trabajadorId: 'tr-1', nombre: 'Carlos Soto', rut: '17.222.333-4' }),
          filaMock({ trabajadorId: 'tr-2', nombre: 'María Rojas', rut: '18.444.555-6' }),
        ],
        total: 2,
      });
      configurarTestBed(servicio);
      const fixture = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent);
      fixture.componentRef.setInput('nominaPeriodoId', 'np-1');
      const cmp = fixture.componentInstance;

      await cmp.cargar();
      expect(cmp.nombreTrabajador('tr-1')).toBe('Carlos Soto');
      expect(cmp.rutTrabajador('tr-2')).toBe('18.444.555-6');
    });

    it('fallback explícito cuando el trabajador no está en cache', () => {
      configurarTestBed(servicio);
      const fixture = TestBed.createComponent(NominaMensualV2PasoMovimientosComponent);
      const cmp = fixture.componentInstance;

      expect(cmp.nombreTrabajador('tr-no-cargado')).toBe('Trabajador sin identificar');
      expect(cmp.rutTrabajador('tr-no-cargado')).toBe('');
    });
  });
});
