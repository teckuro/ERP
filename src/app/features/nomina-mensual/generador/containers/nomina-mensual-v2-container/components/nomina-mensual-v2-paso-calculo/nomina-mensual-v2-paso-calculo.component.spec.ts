import { TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach, vi } from 'vitest';

import type { NominaPeriodo } from '../../../../../models/nomina-periodo.models';
import { crearNomina } from '../../../../../models/nomina-periodo.models';
import type {
  LiquidacionCalculada,
  MotorCalculoPeriodoResultado,
} from '../../../../../models/proceso-mensual.model';
import { NominaPeriodoCalculoAdapterService } from '../../../../../services/nomina-periodo-calculo-adapter.service';
import { NominaPeriodoService } from '../../../../../services/nomina-periodo.service';
import { UsuarioPreferenciaUiService } from '../../../../../../../core/services/usuario-preferencia-ui.service';
import { NominaMensualV2OrquestadorPort } from '../../facade/nomina-mensual-v2-orquestador.port';
import { NominaMensualV2TrazabilidadService } from '../../../../services/nomina-mensual-v2-trazabilidad.service';
import {
  presentarFilaCalculo,
} from '../../../../presenters/paso-calculo-fila.presenter';
import type { FilaCalculoTrabajador } from '../../../../presenters/paso-calculo-fila.presenter';
import { NominaMensualV2PasoCalculoComponent } from './nomina-mensual-v2-paso-calculo.component';
import { ErpPermisosRemuneracionesService } from '../../../../../../../core/auth/erp-permisos-remuneraciones.service';
import { provideErpPermisosStub } from '../../../../../../../core/auth/testing/erp-permisos.stub';
import { DocumentoLiquidacionService } from '../../../../../../../core/services/documento-liquidacion.service';
import { ParametrosGeneralesService } from '../../../../../../parametros-generales/services/parametros-generales.service';
import { NominaComparacionMensualService } from '../../../../../services/nomina-comparacion-mensual.service';
import { NominaBloqueosCalculoService } from '../../../../../services/nomina-bloqueos-calculo.service';
import { NominaCalculoVerificacionRepository } from '../../../../../data-access/nomina-calculo-verificacion.repository';
import {
  CALCULO_SERVIDOR_SOMBRA,
  type EstadoVerificacionServidor,
} from '../../../../../services/calculo-servidor-sombra.service';
import type { VerificacionCalculoServidor } from '../../../../../models/calculo-servidor-verificacion.models';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';

/** Empresa y UF/UTM de la previsualización de liquidación: no se prueban aquí. */
const stubsPreviewDocumento = [
  provideRouter([]),
  // Sin trabajadores que bloqueen el cálculo salvo que el test los defina.
  {
    provide: NominaBloqueosCalculoService,
    useValue: { listarBloqueos: vi.fn().mockResolvedValue({ trabajadores: [], parametros: [] }) },
  },
  // Sin mes anterior con qué comparar salvo que el test lo defina.
  {
    provide: NominaComparacionMensualService,
    useValue: {
      cargarMesAnterior: vi.fn().mockResolvedValue(null),
      cargarLiquidacion: vi.fn().mockResolvedValue(null),
    },
  },
  {
    provide: DocumentoLiquidacionService,
    useValue: { obtenerEmpresaDocumento: vi.fn().mockResolvedValue(null) },
  },
  {
    provide: ParametrosGeneralesService,
    useValue: { obtenerUltimoHastaPeriodo: vi.fn().mockResolvedValue(null) },
  },
  // CALC-SRV-01: sin verificación del servidor salvo que el test la defina.
  {
    provide: NominaCalculoVerificacionRepository,
    useValue: {
      obtenerUltima: vi.fn().mockResolvedValue(null),
      verificacionObligatoria: vi.fn().mockResolvedValue(false),
    },
  },
];

function seedCalculoEnComponente(
  cmp: NominaMensualV2PasoCalculoComponent,
  liquidaciones: LiquidacionCalculada[] = [liquidacionMock()],
): void {
  cmp.nomina.set(
    nominaMock({ evidenciaCalculo: { versionCalculo: 2, calculoVigente: true, idCalculoPeriodo: 55 } }),
  );
  const resumen = resultadoMock(liquidaciones).resumen;
  cmp.resumenCalculo.set({
    idCalculoPeriodo: 55,
    trabajadoresCalculados: resumen.totalTrabajadoresCalculados,
    totalHaberes: resumen.totalHaberes,
    totalDescuentos: resumen.totalDescuentos,
    totalLiquido: resumen.totalLiquidoPreliminar,
    conAdvertencias: resumen.totalConAdvertencias,
    conBloqueos: resumen.totalBloqueados,
  });
  cmp.filasGrilla.set(
    liquidaciones.map((liq) =>
      presentarFilaCalculo(liq, {
        afp: /Cuprum/i.test(liq.descuentosLegales.find((d) => d.codigo === 'AFP')?.descripcion ?? '')
          ? 'Cuprum'
          : null,
        salud: /Fonasa/i.test(liq.descuentosLegales.find((d) => d.codigo === 'SALUD')?.descripcion ?? '')
          ? 'Fonasa'
          : null,
      }),
    ),
  );
}

function nominaMock(parcial: Partial<NominaPeriodo> = {}): NominaPeriodo {
  return crearNomina({
    id: 'np-1',
    periodo: '2026-06',
    empresaId: '7',
    empresaNombre: 'Demo',
    tipo: 'mensual',
    estado: 'calculada',
    segmentos: [],
    movimientos: [],
    incidencias: [],
    trabajadorIds: [],
    totalHaberes: 0,
    totalDescuentos: 0,
    totalLiquido: 0,
    createdAt: '2026-06-01T00:00:00Z',
    updatedAt: '2026-06-01T00:00:00Z',
    ...parcial,
  });
}

function liquidacionMock(parcial: Partial<LiquidacionCalculada> = {}): LiquidacionCalculada {
  return {
    periodo: '2026-05',
    idPersona: 2,
    rut: '25050001',
    nombreCompleto: 'Dependiente Activo Auditoria',
    haberesImponibles: [
      { codigo: 'SUELDO_BASE', descripcion: 'Sueldo base', monto: 900000, origen: 'contrato', imponible: true, tributable: true },
    ],
    haberesNoImponibles: [],
    descuentosLegales: [
      { codigo: 'AFP', descripcion: 'Cotización AFP Cuprum', monto: 124600, origen: 'afp_vigencia' },
      { codigo: 'SALUD', descripcion: 'Cotización salud Fonasa', monto: 76241, origen: 'salud' },
    ],
    descuentosVoluntarios: [],
    baseImponiblePrevisional: 1089157,
    baseTributable: 901782,
    gratificacionLegal: 189157,
    asignacionFamiliar: 0,
    cotizacionAfp: 124600,
    cotizacionSalud: 76241,
    cotizacionAfc: 0,
    cotizacionAfcEmpleador: 0,
    cotizacionSis: 17645,
    cotizacionSanna: 32674,
    cotizacionLey16744: 10128,
    impuestoUnico: 0,
    totalHaberes: 1089157,
    totalDescuentos: 200841,
    liquidoAPago: 888316,
    issues: [],
    trazabilidad: [],
    estado: 'calculado_preliminar',
    ...parcial,
  };
}

function resultadoMock(
  liquidaciones: LiquidacionCalculada[] = [liquidacionMock()],
): MotorCalculoPeriodoResultado {
  const totalHaberes = liquidaciones.reduce((acc, l) => acc + l.totalHaberes, 0);
  const totalDescuentos = liquidaciones.reduce((acc, l) => acc + l.totalDescuentos, 0);
  const totalLiquido = liquidaciones.reduce((acc, l) => acc + l.liquidoAPago, 0);
  return {
    periodo: '2026-05',
    estado: 'calculado_preliminar',
    generadoEn: '2026-06-01T00:00:00Z',
    resumen: {
      totalTrabajadoresCalculados: liquidaciones.length,
      totalBloqueados: liquidaciones.filter((l) => l.estado === 'con_bloqueos').length,
      totalConAdvertencias: liquidaciones.filter((l) => l.estado === 'con_advertencias').length,
      totalHaberes,
      totalDescuentos,
      totalLiquidoPreliminar: totalLiquido,
    },
    liquidaciones,
    issues: [],
  };
}

function configurarTestBed(
  overrides: {
    listarFilasCalculo?: ReturnType<typeof vi.fn>;
    obtenerResumenCalculo?: ReturnType<typeof vi.fn>;
  } = {},
): void {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      {
        provide: NominaPeriodoService,
        useValue: {
          obtenerNomina: vi.fn().mockResolvedValue(null),
          obtenerResumenValidacionNomina: vi.fn().mockResolvedValue(null),
          registrarEventoAuditoria: vi.fn().mockResolvedValue(undefined),
        },
      },
      {
        provide: NominaPeriodoCalculoAdapterService,
        useValue: {
          calcular: vi.fn().mockResolvedValue({ resultado: null }),
          listarFilasCalculo: overrides.listarFilasCalculo ?? vi.fn().mockResolvedValue([]),
          listarVersionesCalculo: vi.fn().mockResolvedValue([]),
          obtenerResumenCalculo:
            overrides.obtenerResumenCalculo ?? vi.fn().mockResolvedValue(null),
          obtenerDetalleTrabajadorCalculo: vi.fn().mockResolvedValue(null),
          listarPrevisionTrabajadores: vi.fn().mockResolvedValue(new Map()),
        },
      },
      {
        provide: UsuarioPreferenciaUiService,
        useValue: {
          estaEstablecida: vi.fn().mockResolvedValue(false),
          guardar: vi.fn().mockResolvedValue(undefined),
          obtener: vi.fn().mockResolvedValue(null),
        },
      },
      {
        provide: NominaMensualV2OrquestadorPort,
        useValue: { registrarEventoTrazabilidad: vi.fn() },
      },
      {
        provide: NominaMensualV2TrazabilidadService,
        useValue: {
          crearEventoLocal: vi.fn().mockReturnValue({ idEvento: 'local-test' }),
        },
      },
      ...stubsPreviewDocumento,
      provideErpPermisosStub(),
    ],
  });
}

describe('NominaMensualV2PasoCalculoComponent (CAL-INV-05)', () => {
  beforeEach(() => {
    configurarTestBed();
  });

  it('no marca cálculo no vigente si la nómina no tiene evidencia', () => {
    const fixture = TestBed.createComponent(NominaMensualV2PasoCalculoComponent);
    const cmp = fixture.componentInstance;

    cmp.nomina.set(nominaMock({ evidenciaCalculo: undefined }));
    expect(cmp.calculoNoVigente()).toBe(false);
    expect(cmp.versionCalculo()).toBe(0);
  });

  it('no marca cálculo no vigente si versionCalculo es 0 (aún sin calcular)', () => {
    const fixture = TestBed.createComponent(NominaMensualV2PasoCalculoComponent);
    const cmp = fixture.componentInstance;

    cmp.nomina.set(
      nominaMock({ evidenciaCalculo: { versionCalculo: 0, calculoVigente: false } }),
    );
    expect(cmp.calculoNoVigente()).toBe(false);
  });

  it('no marca cálculo no vigente si calculoVigente es true', () => {
    const fixture = TestBed.createComponent(NominaMensualV2PasoCalculoComponent);
    const cmp = fixture.componentInstance;

    cmp.nomina.set(
      nominaMock({ evidenciaCalculo: { versionCalculo: 3, calculoVigente: true } }),
    );
    expect(cmp.calculoNoVigente()).toBe(false);
  });

  it('rehidrata el cálculo guardado al cargar la nómina con evidencia vigente', async () => {
    const persistido = resultadoMock();
    const nomina = nominaMock({
      evidenciaCalculo: { versionCalculo: 2, calculoVigente: true, idCalculoPeriodo: 55 },
    });
    const filaListado = {
      idCalculoTrabajador: 901,
      trabajadorId: '2',
      idPersona: 2,
      rut: '25050001',
      nombre: 'Dependiente Activo Auditoria',
      estado: 'calculado_preliminar',
      sueldoBase: 900000,
      totalHaberes: 1089157,
      totalDescuentos: 200841,
      liquidoAPago: 888316,
      baseImponiblePrevisional: 1089157,
      baseTributable: 901782,
      cotizacionSis: 17645,
      cotizacionSanna: 32674,
      cotizacionLey16744: 10128,
      cuentaIssues: 0,
      detalleCargado: false,
    };
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: NominaPeriodoService,
          useValue: {
            obtenerNomina: vi.fn().mockResolvedValue(nomina),
            obtenerResumenValidacionNomina: vi.fn().mockResolvedValue({
              puedeCalcular: true,
              bloqueos: [],
              advertencias: [],
            }),
            registrarEventoAuditoria: vi.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: NominaPeriodoCalculoAdapterService,
          useValue: {
            calcular: vi.fn(),
            listarFilasCalculo: vi.fn().mockResolvedValue([filaListado]),
            obtenerResumenCalculo: vi.fn().mockResolvedValue({
              idCalculoPeriodo: 55,
              trabajadoresCalculados: persistido.resumen.totalTrabajadoresCalculados,
              totalHaberes: persistido.resumen.totalHaberes,
              totalDescuentos: persistido.resumen.totalDescuentos,
              totalLiquido: persistido.resumen.totalLiquidoPreliminar,
              conAdvertencias: 0,
              conBloqueos: 0,
            }),
            obtenerDetalleTrabajadorCalculo: vi.fn(),
            listarPrevisionTrabajadores: vi.fn().mockResolvedValue(
              new Map([[filaListado.idPersona, { afp: 'Cuprum', salud: 'Fonasa' }]]),
            ),
          },
        },
        {
          provide: UsuarioPreferenciaUiService,
          useValue: {
            estaEstablecida: vi.fn().mockResolvedValue(false),
            guardar: vi.fn().mockResolvedValue(undefined),
            obtener: vi.fn().mockResolvedValue(null),
          },
        },
        {
          provide: NominaMensualV2OrquestadorPort,
          useValue: { registrarEventoTrazabilidad: vi.fn() },
        },
        {
          provide: NominaMensualV2TrazabilidadService,
          useValue: {
            crearEventoLocal: vi.fn().mockReturnValue({ idEvento: 'local-test' }),
          },
        },
        ...stubsPreviewDocumento,
        provideErpPermisosStub(),
      ],
    });

    const fixture = TestBed.createComponent(NominaMensualV2PasoCalculoComponent);
    const cmp = fixture.componentInstance;
    fixture.componentRef.setInput('nominaPeriodoId', 'np-1');
    fixture.detectChanges();
    await vi.waitFor(() => expect(cmp.calculoDisponible()).toBe(true));

    expect(cmp.puedeAvanzar()).toBe(true);
    expect(cmp.accionPropia()).toBeNull();
    expect(cmp.filasGrilla()).toHaveLength(1);
    expect(cmp.filasGrilla()[0].afp).toBe('Cuprum');
    expect(cmp.filasGrilla()[0].salud).toBe('Fonasa');
  });

  it('activa la banda de cálculo no vigente con version > 0 y calculoVigente = false', () => {
    const fixture = TestBed.createComponent(NominaMensualV2PasoCalculoComponent);
    const cmp = fixture.componentInstance;

    cmp.nomina.set(
      nominaMock({ evidenciaCalculo: { versionCalculo: 3, calculoVigente: false } }),
    );
    expect(cmp.calculoNoVigente()).toBe(true);
    expect(cmp.estadoVacio().titulo).toBe('Hay que recalcular la nómina');
    expect(cmp.versionCalculo()).toBe(3);
  });

  describe('avanzar() — comando único (AG-NAV-03)', () => {
    it('retorna ok:false si no hay resultado de cálculo', async () => {
      const fixture = TestBed.createComponent(NominaMensualV2PasoCalculoComponent);
      const cmp = fixture.componentInstance;
      cmp.resumenCalculo.set(null);

      const resultado = await cmp.avanzar();

      expect(resultado).toEqual({
        ok: false,
        razon: 'Procese el cálculo antes de continuar.',
      });
    });

    it('retorna ok:false si el cálculo no está vigente', async () => {
      const fixture = TestBed.createComponent(NominaMensualV2PasoCalculoComponent);
      const cmp = fixture.componentInstance;
      cmp.nomina.set(
        nominaMock({ evidenciaCalculo: { versionCalculo: 2, calculoVigente: false } }),
      );

      const resultado = await cmp.avanzar();

      expect(resultado.ok).toBe(false);
      if (!resultado.ok) {
        expect(resultado.razon).toMatch(/no está vigente/i);
      }
    });

    it('retorna ok:true cuando hay resultado y el cálculo está vigente', async () => {
      const fixture = TestBed.createComponent(NominaMensualV2PasoCalculoComponent);
      const cmp = fixture.componentInstance;
      seedCalculoEnComponente(cmp);

      const resultado = await cmp.avanzar();

      expect(resultado).toEqual({ ok: true });
    });
  });

  describe('puedeContinuar() — validación pura', () => {
    it('retorna ok:false sin resultado', () => {
      const fixture = TestBed.createComponent(NominaMensualV2PasoCalculoComponent);
      const cmp = fixture.componentInstance;
      cmp.resumenCalculo.set(null);
      const r = cmp.puedeContinuar();
      expect(r.ok).toBe(false);
    });

    it('retorna ok:false si el cálculo no está vigente', () => {
      const fixture = TestBed.createComponent(NominaMensualV2PasoCalculoComponent);
      const cmp = fixture.componentInstance;
      cmp.nomina.set(
        nominaMock({ evidenciaCalculo: { versionCalculo: 2, calculoVigente: false } }),
      );
      const r = cmp.puedeContinuar();
      expect(r.ok).toBe(false);
    });
  });

  describe('rediseño NOIA-CALC-DESGLOSE-01', () => {
    it('explica por qué «Recalcular» está deshabilitado aunque haya cálculo vigente', () => {
      const fixture = TestBed.createComponent(NominaMensualV2PasoCalculoComponent);
      const cmp = fixture.componentInstance;
      seedCalculoEnComponente(cmp);
      cmp.preValidacion.set({
        totalTrabajadores: 1,
        listosParaCalculo: 0,
        conIncidenciasCriticas: 1,
        conAdvertencias: 0,
        conMovimientosEspeciales: 0,
        puedeCalcular: false,
        puedeCerrar: false,
        incidenciasCriticas: [],
        advertencias: [],
      });

      expect(cmp.calculoDisponible()).toBe(true);
      expect(cmp.puedeCalcular()).toBe(false);
      expect(cmp.avisos()).toEqual([
        expect.objectContaining({ tono: 'revisar', texto: expect.stringContaining('recalcular') }),
      ]);
    });

    it('una diferencia de decimales se muestra como «Igual»', () => {
      const cmp = TestBed.createComponent(NominaMensualV2PasoCalculoComponent).componentInstance;
      const cambio = (monto: number, relativo: number) =>
        cmp.cambioDeFila({ cambio: monto, cambioRelativo: relativo } as FilaCalculoTrabajador);

      expect(cambio(0.4, 0.0000004).monto).toBe('Igual');
      expect(cambio(-0.4, -0.0000004).monto).toBe('Igual');
      expect(cambio(0, 0).monto).toBe('Igual');
      expect(cambio(-1, -0.000001).monto).toBe('−$1');
      expect(cmp.cambioDeFila({ cambio: null } as FilaCalculoTrabajador).monto).toBe('Nuevo');
    });

    it('expone filas presentadas en el orden en que se guardaron', () => {
      const fixture = TestBed.createComponent(NominaMensualV2PasoCalculoComponent);
      const cmp = fixture.componentInstance;
      seedCalculoEnComponente(cmp, [
        liquidacionMock({ idPersona: 2, liquidoAPago: 900000 }),
        liquidacionMock({ idPersona: 3, liquidoAPago: 800000 }),
        liquidacionMock({ idPersona: 1, liquidoAPago: 700000 }),
      ]);

      const filas = cmp.filasGrilla();
      expect(filas.map((f) => f.idPersona)).toEqual([2, 3, 1]);
    });

    it('infiere el nombre de la AFP desde la descripción del descuento legal', () => {
      const fixture = TestBed.createComponent(NominaMensualV2PasoCalculoComponent);
      const cmp = fixture.componentInstance;
      seedCalculoEnComponente(cmp);

      const fila = cmp.filasGrilla()[0];
      expect(fila.afp).toBe('Cuprum');
      expect(fila.salud).toBe('Fonasa');
    });

    it('abre el desglose de un trabajador y lo cierra', async () => {
      const fixture = TestBed.createComponent(NominaMensualV2PasoCalculoComponent);
      const cmp = fixture.componentInstance;
      seedCalculoEnComponente(cmp);
      const [fila] = cmp.filas();

      await cmp.abrirDetalle(fila);
      expect(cmp.filaDetalle()?.trabajadorId).toBe(fila.trabajadorId);

      cmp.cerrarDetalle();
      expect(cmp.filaDetalle()).toBeNull();
    });

    it('muestra el estado vacío cuando no hay resultado y no está cargando', () => {
      const fixture = TestBed.createComponent(NominaMensualV2PasoCalculoComponent);
      const cmp = fixture.componentInstance;
      cmp.cargando.set(false);
      cmp.resumenCalculo.set(null);
      fixture.detectChanges();

      const html = (fixture.nativeElement as HTMLElement).textContent ?? '';
      expect(html).toContain('Aún no se ha calculado');
    });

    it('renderiza la grilla del paso cuando hay resultado', () => {
      const fixture = TestBed.createComponent(NominaMensualV2PasoCalculoComponent);
      const cmp = fixture.componentInstance;
      seedCalculoEnComponente(cmp);
      fixture.detectChanges();

      const grid = (fixture.nativeElement as HTMLElement).querySelector('app-data-grid');
      expect(grid).not.toBeNull();
    });

    it('«Versiones» muestra cada cálculo guardado y cuánto cambió el líquido', async () => {
      const fixture = TestBed.createComponent(NominaMensualV2PasoCalculoComponent);
      const cmp = fixture.componentInstance;
      seedCalculoEnComponente(cmp);
      const adaptador = TestBed.inject(NominaPeriodoCalculoAdapterService);
      const guardado = { totalTrabajadores: 1, fechaGeneracion: '2026-06-02T12:00:00Z' };
      vi.mocked(adaptador.listarVersionesCalculo).mockResolvedValue([
        { ...guardado, idCalculoPeriodo: 55, totalLiquido: 888316 },
        { ...guardado, idCalculoPeriodo: 54, totalLiquido: 800000 },
      ] as never);
      fixture.detectChanges();

      (fixture.nativeElement as HTMLElement)
        .querySelector<HTMLButtonElement>('[data-testid="ver-versiones"]')!
        .click();
      await vi.waitFor(() => expect(cmp.versiones()).toHaveLength(2));
      fixture.detectChanges();

      expect(cmp.versiones()![0]).toMatchObject({
        titulo: 'Versión 2, vigente',
        cambio: '+$88.316 que el anterior',
      });
      expect(fixture.nativeElement.textContent).toContain('Cálculo anterior');
    });

    it('si no se pueden leer las versiones, lo dice en el panel', async () => {
      const cmp = TestBed.createComponent(NominaMensualV2PasoCalculoComponent).componentInstance;
      seedCalculoEnComponente(cmp);
      vi.mocked(
        TestBed.inject(NominaPeriodoCalculoAdapterService).listarVersionesCalculo,
      ).mockRejectedValue(new Error('sin red'));

      await cmp.abrirVersiones();

      expect(cmp.versiones()).toBeNull();
      expect(cmp.errorVersiones()).toContain('las versiones del cálculo');
    });

    it('ofrece «Calcular nómina» solo mientras no hay un cálculo vigente', () => {
      const cmp = TestBed.createComponent(NominaMensualV2PasoCalculoComponent).componentInstance;
      cmp.nomina.set(nominaMock({ estado: 'en_revision' }));
      expect(cmp.accionPropia()).toMatchObject({ id: 'calcular' });

      seedCalculoEnComponente(cmp);
      expect(cmp.accionPropia()).toBeNull();
    });

    it('un perfil de solo consulta no puede calcular', () => {
      TestBed.overrideProvider(ErpPermisosRemuneracionesService, {
        useValue: (provideErpPermisosStub({ soloConsulta: true }) as { useValue: unknown })
          .useValue,
      });
      const cmp = TestBed.createComponent(NominaMensualV2PasoCalculoComponent).componentInstance;
      cmp.nomina.set(nominaMock({ estado: 'en_revision' }));
      expect(cmp.accionPropia()).toBeNull();
    });

    it('con mes anterior calcula el cambio de cada persona', () => {
      const cmp = TestBed.createComponent(NominaMensualV2PasoCalculoComponent).componentInstance;
      seedCalculoEnComponente(cmp, [
        liquidacionMock({ idPersona: 1, liquidoAPago: 900000 }),
        liquidacionMock({ idPersona: 2, liquidoAPago: 500000 }),
      ]);
      expect(cmp.filas().every((f) => f.cambio == null)).toBe(true);

      cmp.mesAnterior.set({
        periodo: '2026-05',
        filas: new Map([
          [
            1,
            { idPersona: 1, liquidoAPago: 600000, totalHaberes: 700000, totalDescuentos: 100000 },
          ],
        ]) as never,
      });

      const [conPrevia, nueva] = cmp.filas();
      expect(conPrevia).toMatchObject({ cambio: 300000, cambioRelativo: 0.5 });
      expect(nueva.cambio).toBeNull();
      cmp.pestana.set('cambios');
      expect(cmp.filasVisibles().map((f) => f.idPersona)).toEqual([1]);
    });
  });
  describe('verificación del servidor (CALC-SRV-01)', () => {
    function verificacion(cambios: Partial<VerificacionCalculoServidor> = {}): VerificacionCalculoServidor {
      return {
        nominaPeriodoId: 'nom-1',
        idCalculoPeriodo: 55,
        coincide: true,
        trabajadoresComparados: 1,
        trabajadoresConDiferencia: 0,
        verificadoAt: '2026-12-06T15:00:00Z',
        diferencias: [],
        ...cambios,
      };
    }

    function crearConSombra(
      enVivo: VerificacionCalculoServidor | null,
      identidades: unknown[] = [],
      opciones: { estado?: EstadoVerificacionServidor | null; verificar?: ReturnType<typeof vi.fn> } = {},
    ) {
      const repo = {
        obtenerUltima: vi.fn().mockResolvedValue(null),
        verificacionObligatoria: vi.fn().mockResolvedValue(false),
        listarIdentidades: vi.fn().mockResolvedValue(identidades),
      };
      TestBed.overrideProvider(NominaCalculoVerificacionRepository, { useValue: repo });
      const sombra = {
        comparar: vi.fn(),
        verificar: opciones.verificar ?? vi.fn().mockResolvedValue(true),
        disponible: () => true,
        ultimaVerificacion: signal(enVivo),
        estado: signal<EstadoVerificacionServidor | null>(opciones.estado ?? null),
      };
      TestBed.overrideProvider(CALCULO_SERVIDOR_SOMBRA, { useValue: sombra });
      const fixture = TestBed.createComponent(NominaMensualV2PasoCalculoComponent);
      fixture.componentRef.setInput('nominaPeriodoId', 'nom-1');
      return Object.assign(fixture.componentInstance, { repo, sombra });
    }

    it('avisa, sin bloquear, si el servidor obtuvo montos distintos en el cálculo vigente', () => {
      const cmp = crearConSombra(verificacion({ coincide: false, trabajadoresConDiferencia: 2 }));
      seedCalculoEnComponente(cmp);

      const aviso = cmp.avisos().find((a) => a.id === 'verificacion-servidor');
      expect(aviso?.tono).toBe('revisar');
      expect(aviso?.texto).toContain('2 trabajadores');
      expect(cmp.vistaVerificacion().verificado).toBe(false);
      expect(cmp.puedeAvanzar()).toBe(true);
    });

    it('marca verificado si el servidor coincide con el cálculo vigente', () => {
      const cmp = crearConSombra(verificacion());
      seedCalculoEnComponente(cmp);

      expect(cmp.vistaVerificacion().verificado).toBe(true);
      expect(cmp.avisos().some((a) => a.id === 'verificacion-servidor')).toBe(false);
    });

    it('el aviso abre el panel con las diferencias de cada trabajador', async () => {
      const cmp = crearConSombra(
        verificacion({
          coincide: false,
          trabajadoresConDiferencia: 1,
          diferencias: [{ idPersona: 2, campo: 'liquidoAPago', guardado: 900000, servidor: 888316 }],
        }),
        [{ idPersona: 2, rut: '25050001', nombre: 'Dependiente Activo' }],
      );
      seedCalculoEnComponente(cmp);
      const aviso = cmp.avisos().find((a) => a.id === 'verificacion-servidor')!;
      expect(aviso.accion).toBeTruthy();

      cmp.resolverAviso(aviso);
      await vi.waitFor(() => expect(cmp.diferenciasModal()).not.toBeNull());

      const [trabajador] = cmp.diferenciasModal()!;
      expect(trabajador.nombre).toBe('Dependiente Activo');
      expect(trabajador.lineas[0]).toMatchObject({ campo: 'Líquido a pago', diferencia: '-$11.684' });

      cmp.cerrarDiferencias();
      expect(cmp.diferenciasModal()).toBeNull();
    });

    it('muestra «verificando» mientras el servidor responde, sin aviso', () => {
      const cmp = crearConSombra(null, [], { estado: { nominaPeriodoId: 'nom-1', fase: 'verificando' } });
      seedCalculoEnComponente(cmp);

      expect(cmp.vistaVerificacion().verificando).toBe(true);
      expect(cmp.avisos().some((a) => a.id.startsWith('verific'))).toBe(false);
    });

    it('si la verificación falló, el aviso permite verificar de nuevo y recarga la verificación', async () => {
      const cmp = crearConSombra(null, [], { estado: { nominaPeriodoId: 'nom-1', fase: 'error' } });
      seedCalculoEnComponente(cmp);

      const aviso = cmp.avisos().find((a) => a.id === 'verificar-servidor')!;
      expect(aviso.texto).toBe('No fue posible verificar el cálculo en el servidor.');
      cmp.resolverAviso(aviso);

      await vi.waitFor(() => expect(cmp.repo.obtenerUltima).toHaveBeenCalledWith('nom-1'));
      expect(cmp.sombra.verificar).toHaveBeenCalledWith('nom-1');
    });

    it('ignora una verificación de otro cálculo', () => {
      const cmp = crearConSombra(verificacion({ idCalculoPeriodo: 54, coincide: false, trabajadoresConDiferencia: 1 }));
      seedCalculoEnComponente(cmp);

      expect(cmp.avisos().some((a) => a.id === 'verificacion-servidor')).toBe(false);
      expect(cmp.vistaVerificacion().verificado).toBe(false);
    });
  });
});

describe('NominaMensualV2PasoCalculoComponent · cálculo rechazado', () => {
  const nominaId = '3f2b8c1e-0000-4000-8000-0123456789ab';
  const bloqueo = {
    idPersona: 8,
    nombre: 'Rosa Prueba',
    rut: '8-0',
    problemas: [
      {
        mensaje: 'Falta la AFP vigente.',
        seccion: 'prevision',
      },
    ],
    seCorrigeEnFicha: true,
  };

  async function calcularConRechazo(
    listarBloqueos: ReturnType<typeof vi.fn>,
    soloConsulta = false,
  ) {
    configurarTestBed();
    TestBed.overrideProvider(NominaBloqueosCalculoService, { useValue: { listarBloqueos } });
    TestBed.overrideProvider(NominaPeriodoCalculoAdapterService, {
      useValue: {
        calcular: vi.fn().mockRejectedValue(new Error('El cálculo preliminar tiene bloqueos.')),
        listarFilasCalculo: vi.fn().mockResolvedValue([]),
        obtenerResumenCalculo: vi.fn().mockResolvedValue(null),
      },
    });
    if (soloConsulta) {
      TestBed.overrideProvider(ErpPermisosRemuneracionesService, {
        useValue: (provideErpPermisosStub({ soloConsulta: true }) as { useValue: unknown }).useValue,
      });
    }
    const fixture = TestBed.createComponent(NominaMensualV2PasoCalculoComponent);
    fixture.detectChanges();
    fixture.componentRef.setInput('nominaPeriodoId', nominaId);
    await fixture.whenStable();
    fixture.componentInstance.nomina.set(nominaMock({ id: nominaId, estado: 'en_revision' }));
    await fixture.componentInstance.calcular();
    fixture.detectChanges();
    return fixture;
  }

  it('dice qué trabajador lo impide, qué falta y lleva a la sección de su ficha', async () => {
    const fixture = await calcularConRechazo(vi.fn().mockResolvedValue({ trabajadores: [bloqueo], parametros: [] }));
    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain('1 trabajador impide calcular la nómina.');
    expect(texto).toContain('Rosa Prueba');
    expect(texto).toContain('Falta la AFP vigente.');
    expect(
      fixture.nativeElement.getElementsByClassName('paso-calc__bloqueo-accion')[0]?.getAttribute('href'),
    ).toBe(`/empleados/8?desdeNomina=${nominaId}&seccion=prevision`);
    expect(fixture.componentInstance.error()).toBeNull();
  });

  it('si además faltan parámetros del período, no los oculta', async () => {
    const fixture = await calcularConRechazo(
      vi.fn().mockResolvedValue({
        trabajadores: [bloqueo],
        parametros: ['Falta la fila oficial del período.'],
      }),
    );
    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain('También faltan parámetros del período');
    expect(texto).toContain('Falta la fila oficial del período.');
  });

  it('si solo faltan parámetros del período, los muestra sin hablar de fichas', async () => {
    const fixture = await calcularConRechazo(
      vi.fn().mockResolvedValue({
        trabajadores: [],
        parametros: ['Falta la fila oficial del período.'],
      }),
    );
    const cmp = fixture.componentInstance;
    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain('Faltan parámetros del período para calcular la nómina.');
    expect(texto).toContain('Falta la fila oficial del período.');
    expect(texto).not.toContain('También faltan');
    expect(texto).not.toContain('cada ficha');
    expect(cmp.error()).toBeNull();
    expect(cmp.avisos().some((a) => a.accion === 'Ver qué falta')).toBe(true);
  });

  it('al cerrar el aviso queda a mano en la pantalla y se puede volver a abrir', async () => {
    const fixture = await calcularConRechazo(vi.fn().mockResolvedValue({ trabajadores: [bloqueo], parametros: [] }));
    const cmp = fixture.componentInstance;
    cmp.bloqueosAbierto.set(false);
    const aviso = cmp.avisos().find((a) => a.accion === 'Ver qué falta');
    expect(aviso?.texto).toBe('1 trabajador impide calcular la nómina.');
    cmp.resolverAviso(aviso!);
    expect(cmp.bloqueosAbierto()).toBe(true);
  });

  it('sin permiso sobre Empleados muestra el problema, pero no el enlace', async () => {
    const fixture = await calcularConRechazo(vi.fn().mockResolvedValue({ trabajadores: [bloqueo], parametros: [] }), true);
    expect(fixture.nativeElement.textContent).toContain('Rosa Prueba');
    expect(fixture.nativeElement.querySelector('.paso-calc__bloqueo-accion')).toBeNull();
  });

  it.each([
    ['no hay nada que lo explique', () => vi.fn().mockResolvedValue({ trabajadores: [], parametros: [] })],
    ['no se pudo averiguar', () => vi.fn().mockRejectedValue(new Error('sin red'))],
  ])('si %s, muestra el motivo original', async (_caso, crear) => {
    const { componentInstance } = await calcularConRechazo(crear());
    expect(componentInstance.bloqueosAbierto()).toBe(false);
    expect(componentInstance.error()).toContain('El cálculo preliminar tiene bloqueos');
  });
});
